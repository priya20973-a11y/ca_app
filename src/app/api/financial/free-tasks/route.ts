import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import { TaskModel, TaskTimeLogModel } from "@/models/task-models";
import { getFinancialYearForDate, round2, toNumber } from "@/lib/financial-constants";
import { logFinancialAudit } from "@/lib/financial-helpers";

const overrideSchema = z.object({
  taskId: z.string().min(1),
  isFreeOfCharge: z.boolean().default(false),
  freeReason: z.string().trim().max(300).optional().nullable(),
  hourlyRate: z.number().min(0).default(0),
  billableCost: z.number().min(0).default(0),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const onlyFree = searchParams.get("onlyFree") === "1";

  await connectDB();
  const [overrides, tasks, timeLogs] = await Promise.all([
    prisma.taskBillingOverride.findMany({ where: { firmId } }),
    TaskModel.find({ firmId }).sort({ createdAt: -1 }).limit(300).lean(),
    TaskTimeLogModel.find({ firmId }).lean(),
  ]);

  const staffIds = Array.from(
    new Set(
      tasks
        .map((t) => t.assignedStaffId)
        .filter((id): id is string => Boolean(id && mongoose.isValidObjectId(id)))
    )
  );
  const staffDocs = staffIds.length
    ? await UserModel.find({
        _id: { $in: staffIds.map((id) => new mongoose.Types.ObjectId(id)) },
      })
        .select("_id name")
        .lean()
    : [];
  const staffMap = new Map(staffDocs.map((u) => [u._id.toString(), u.name]));

  const secondsByTask = new Map<string, number>();
  for (const log of timeLogs) {
    secondsByTask.set(
      log.taskId,
      (secondsByTask.get(log.taskId) || 0) + (log.durationSeconds || 0)
    );
  }

  const overrideMap = new Map(overrides.map((o) => [o.taskId, o]));
  const rows = tasks
    .map((t) => {
      const id = t._id.toString();
      const ov = overrideMap.get(id);
      const staffHours = round2((secondsByTask.get(id) || 0) / 3600);
      return {
        taskId: id,
        taskCode: t.taskCode,
        title: t.title,
        clientId: t.clientId,
        clientName: t.clientName,
        serviceId: t.serviceId,
        serviceName: t.serviceName,
        status: t.status,
        financialYear: getFinancialYearForDate(t.dueDate),
        dueDate: t.dueDate.toISOString(),
        staffInCharge: t.assignedStaffId
          ? staffMap.get(t.assignedStaffId) || "Staff"
          : "Unassigned",
        staffHours,
        isFreeOfCharge: ov?.isFreeOfCharge ?? false,
        freeReason: ov?.freeReason ?? null,
        hourlyRate: ov ? toNumber(ov.hourlyRate) : 0,
        billableCost: ov ? toNumber(ov.billableCost) : 0,
      };
    })
    .filter((r) => (onlyFree ? r.isFreeOfCharge : true));

  return NextResponse.json({ tasks: rows });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.EDIT
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = overrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;

  const saved = await prisma.taskBillingOverride.upsert({
    where: { firmId_taskId: { firmId, taskId: data.taskId } },
    update: {
      isFreeOfCharge: data.isFreeOfCharge,
      freeReason: data.freeReason || null,
      hourlyRate: round2(data.hourlyRate),
      billableCost: round2(data.billableCost),
      updatedById: user.id,
    },
    create: {
      firmId,
      taskId: data.taskId,
      isFreeOfCharge: data.isFreeOfCharge,
      freeReason: data.freeReason || null,
      hourlyRate: round2(data.hourlyRate),
      billableCost: round2(data.billableCost),
      updatedById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "TASK_BILLING",
    entityId: saved.id,
    action: "UPDATE",
    summary: `Updated task billing override (${data.isFreeOfCharge ? "Free-of-charge" : "Billable"}, cost ₹${round2(data.billableCost)})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ override: saved });
}
