import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { getFinancialYearForDate, round2, toNumber } from "@/lib/financial-constants";
import {
  ensureDefaultBillingEntity,
  logFinancialAudit,
  resolveClientSnapshot,
} from "@/lib/financial-helpers";

const createExpenseSchema = z.object({
  billingEntityId: z.string().optional(),
  clientId: z.string().min(1),
  taskId: z.string().optional().nullable(),
  taskCode: z.string().optional().nullable(),
  expenseDate: z.string().min(1),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(2).max(300),
  amount: z.number().positive(),
  isBillable: z.boolean().default(true),
});

const patchExpenseSchema = z.object({
  id: z.string().min(1),
  approvalStatus: z.enum(["APPROVED", "REJECTED"]).optional(),
  billedStatus: z.enum(["UNBILLED", "BILLED", "NON_BILLABLE"]).optional(),
  invoiceId: z.string().optional().nullable(),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const financialYear = searchParams.get("financialYear") || undefined;
  const clientId = searchParams.get("clientId") || undefined;
  const billedStatus = searchParams.get("billedStatus") || undefined;
  const approvalStatus = searchParams.get("approvalStatus") || undefined;

  const expenses = await prisma.clientExpense.findMany({
    where: {
      firmId: user.firmId!,
      ...(financialYear ? { financialYear } : {}),
      ...(clientId ? { clientId } : {}),
      ...(billedStatus ? { billedStatus: billedStatus as never } : {}),
      ...(approvalStatus ? { approvalStatus: approvalStatus as never } : {}),
    },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
  });

  const summary = {
    unbilledTotal: round2(
      expenses
        .filter((e) => e.billedStatus === "UNBILLED")
        .reduce((s, e) => s + toNumber(e.amount), 0)
    ),
    billedTotal: round2(
      expenses
        .filter((e) => e.billedStatus === "BILLED")
        .reduce((s, e) => s + toNumber(e.amount), 0)
    ),
    nonBillableTotal: round2(
      expenses
        .filter((e) => e.billedStatus === "NON_BILLABLE")
        .reduce((s, e) => s + toNumber(e.amount), 0)
    ),
  };

  return NextResponse.json({
    expenses: expenses.map((e) => ({ ...e, amount: toNumber(e.amount) })),
    summary,
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;
  const entity = data.billingEntityId
    ? await prisma.billingEntity.findFirst({ where: { id: data.billingEntityId, firmId } })
    : await ensureDefaultBillingEntity(firmId, user.id);

  if (!entity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  const clientSnap = await resolveClientSnapshot(firmId, data.clientId);
  const expDate = new Date(data.expenseDate);
  const fy = getFinancialYearForDate(expDate);

  const expense = await prisma.clientExpense.create({
    data: {
      firmId,
      billingEntityId: entity.id,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGroupId: clientSnap.clientGroupId,
      taskId: data.taskId || null,
      taskCode: data.taskCode || null,
      expenseDate: expDate,
      financialYear: fy,
      category: data.category,
      description: data.description,
      amount: round2(data.amount),
      isBillable: data.isBillable,
      approvalStatus: "PENDING",
      billedStatus: data.isBillable ? "UNBILLED" : "NON_BILLABLE",
      createdById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "CLIENT_EXPENSE",
    entityId: expense.id,
    action: "CREATE",
    summary: `Logged ${data.isBillable ? "billable" : "non-billable"} expense ₹${round2(data.amount)} for ${clientSnap.clientName}`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ expense }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.APPROVE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = patchExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const existing = await prisma.clientExpense.findFirst({
    where: { id: parsed.data.id, firmId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Expense not found." }, { status: 404 });
  }

  const updated = await prisma.clientExpense.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.approvalStatus
        ? {
            approvalStatus: parsed.data.approvalStatus,
            approvedById: user.id,
            approvedAt: new Date(),
          }
        : {}),
      ...(parsed.data.billedStatus ? { billedStatus: parsed.data.billedStatus } : {}),
      ...(parsed.data.invoiceId !== undefined ? { invoiceId: parsed.data.invoiceId } : {}),
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "CLIENT_EXPENSE",
    entityId: existing.id,
    action: "UPDATE",
    summary: `Updated expense ${existing.description} (${parsed.data.approvalStatus || parsed.data.billedStatus || "updated"})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ expense: updated });
}
