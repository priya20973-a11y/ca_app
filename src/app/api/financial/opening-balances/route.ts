import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { logFinancialAudit, resolveClientSnapshot } from "@/lib/financial-helpers";
import { round2 } from "@/lib/financial-constants";

const createOpeningSchema = z.object({
  financialYear: z.string().regex(/^\d{4}-\d{2}$/, "Invalid financial year"),
  billingEntityId: z.string().min(1),
  clientId: z.string().min(1),
  balanceType: z.enum(["INVOICED_DUE", "BILLLESS_DUE", "ADVANCE_RECEIPT"]),
  amount: z.number().positive("Amount must be greater than zero"),
  asOfDate: z.string().min(1),
  referenceNo: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const financialYear = searchParams.get("financialYear") || undefined;
  const billingEntityId = searchParams.get("billingEntityId") || undefined;
  const clientId = searchParams.get("clientId") || undefined;

  const rows = await prisma.openingBalance.findMany({
    where: {
      firmId: user.firmId!,
      ...(financialYear ? { financialYear } : {}),
      ...(billingEntityId ? { billingEntityId } : {}),
      ...(clientId ? { clientId } : {}),
    },
    include: {
      billingEntity: { select: { id: true, name: true, code: true } },
      clientGroup: { select: { id: true, name: true } },
      receiptAllocations: true,
      advanceAdjustments: true,
    },
    orderBy: [{ asOfDate: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ openingBalances: rows });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createOpeningSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;

  const entity = await prisma.billingEntity.findFirst({
    where: { id: data.billingEntityId, firmId, isActive: true },
  });
  if (!entity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  const clientSnap = await resolveClientSnapshot(firmId, data.clientId);

  const created = await prisma.openingBalance.create({
    data: {
      firmId,
      financialYear: data.financialYear,
      billingEntityId: entity.id,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGroupId: clientSnap.clientGroupId,
      balanceType: data.balanceType,
      amount: round2(data.amount),
      asOfDate: new Date(data.asOfDate),
      referenceNo: data.referenceNo || null,
      notes: data.notes || null,
      createdById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "OPENING_BALANCE",
    entityId: created.id,
    action: "CREATE",
    summary: `Added ${data.balanceType} opening balance of ₹${round2(data.amount)} for ${clientSnap.clientName} (${data.financialYear})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ openingBalance: created }, { status: 201 });
}
