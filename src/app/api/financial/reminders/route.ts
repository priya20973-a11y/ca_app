import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { ClientModel } from "@/models";
import {
  getFinancialYearForDate,
  round2,
  toNumber,
} from "@/lib/financial-constants";
import {
  computeFinancialReportFromDataset,
  loadFirmFinancialDataset,
} from "@/lib/financial-engine";
import { logFinancialAudit } from "@/lib/financial-helpers";

const configSchema = z.object({
  isEnabled: z.boolean(),
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]),
  intervalDays: z.number().int().min(1).max(90),
  minOutstandingAmount: z.number().min(0),
  templateMessage: z.string().trim().min(5).max(1000),
});

const sendRemindersSchema = z.object({
  channel: z.enum(["WHATSAPP", "SMS", "EMAIL"]),
  clientIds: z.array(z.string()).optional(),
});

export async function GET() {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const [configs, logs, dataset] = await Promise.all([
    prisma.reminderConfig.findMany({ where: { firmId } }),
    prisma.reminderLog.findMany({
      where: { firmId },
      orderBy: { sentAt: "desc" },
      take: 100,
    }),
    loadFirmFinancialDataset(firmId),
  ]);

  const fy = getFinancialYearForDate(new Date());
  const report = computeFinancialReportFromDataset(dataset, { financialYear: fy });

  await connectDB();
  const clients = await ClientModel.find({
    firmId: new mongoose.Types.ObjectId(firmId),
  })
    .select("_id name mobile email")
    .lean();
  const clientContactMap = new Map(
    clients.map((c) => [c._id.toString(), { name: c.name, mobile: c.mobile, email: c.email }])
  );

  // Eligible outstanding clients
  const minThreshold = configs[0] ? toNumber(configs[0].minOutstandingAmount) : 1000;
  const eligibleClients = report.topOutstandingClients
    .filter((c) => c.outstanding >= minThreshold)
    .map((c) => {
      const rawId = c.clientGroupKey.startsWith("client:")
        ? c.clientGroupKey.replace("client:", "")
        : "";
      const contact = rawId ? clientContactMap.get(rawId) : null;
      return {
        key: c.clientGroupKey,
        clientId: rawId || c.clientGroupKey,
        name: c.clientGroupName,
        outstanding: c.outstanding,
        mobile: contact?.mobile || "-",
        email: contact?.email || "-",
      };
    });

  return NextResponse.json({
    configs: configs.map((c) => ({
      ...c,
      minOutstandingAmount: toNumber(c.minOutstandingAmount),
    })),
    logs: logs.map((l) => ({
      ...l,
      outstandingAmount: toNumber(l.outstandingAmount),
    })),
    eligibleClients,
  });
}

export async function PUT(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.EDIT
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = configSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;
  const config = await prisma.reminderConfig.upsert({
    where: { firmId_channel: { firmId, channel: data.channel } },
    update: {
      isEnabled: data.isEnabled,
      intervalDays: data.intervalDays,
      minOutstandingAmount: round2(data.minOutstandingAmount),
      templateMessage: data.templateMessage,
      updatedById: user.id,
    },
    create: {
      firmId,
      isEnabled: data.isEnabled,
      channel: data.channel,
      intervalDays: data.intervalDays,
      minOutstandingAmount: round2(data.minOutstandingAmount),
      templateMessage: data.templateMessage,
      updatedById: user.id,
    },
  });

  return NextResponse.json({ config });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = sendRemindersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const firmId = user.firmId!;
  const { channel, clientIds } = parsed.data;

  const [config, dataset] = await Promise.all([
    prisma.reminderConfig.findUnique({ where: { firmId_channel: { firmId, channel } } }),
    loadFirmFinancialDataset(firmId),
  ]);

  const minThreshold = config ? toNumber(config.minOutstandingAmount) : 0;
  const template =
    config?.templateMessage ||
    "Dear {{client}}, your outstanding balance is ₹{{amount}}. Kindly arrange payment at the earliest.";

  const report = computeFinancialReportFromDataset(dataset, {
    financialYear: getFinancialYearForDate(new Date()),
  });

  const targets = report.topOutstandingClients.filter((c) => {
    if (c.outstanding < minThreshold) return false;
    if (clientIds?.length) {
      const id = c.clientGroupKey.replace("client:", "");
      return clientIds.includes(id) || clientIds.includes(c.clientGroupKey);
    }
    return true;
  });

  const logs = [];
  for (const t of targets) {
    const msg = template
      .replace("{{client}}", t.clientGroupName)
      .replace("{{amount}}", String(t.outstanding));
    const log = await prisma.reminderLog.create({
      data: {
        firmId,
        clientId: t.clientGroupKey.replace("client:", ""),
        clientName: t.clientGroupName,
        channel,
        recipient: t.clientGroupName,
        outstandingAmount: round2(t.outstanding),
        message: msg,
        status: "SENT",
        sentById: user.id,
      },
    });
    logs.push(log);
  }

  await logFinancialAudit({
    firmId,
    entityType: "REMINDER",
    entityId: logs[0]?.id || "REMINDER",
    action: "SEND",
    summary: `Sent ${logs.length} outstanding reminder(s) via ${channel}`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ sentCount: logs.length, logs }, { status: 201 });
}
