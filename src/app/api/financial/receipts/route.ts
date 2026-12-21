import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { getFinancialYearForDate, round2, toNumber } from "@/lib/financial-constants";
import {
  generateNextFinancialNumber,
  logFinancialAudit,
  resolveClientSnapshot,
  syncInvoicePaymentStatus,
} from "@/lib/financial-helpers";

const allocationSchema = z.object({
  invoiceId: z.string().optional().nullable(),
  debitNoteId: z.string().optional().nullable(),
  openingBalanceId: z.string().optional().nullable(),
  allocatedAmount: z.number().min(0),
  tdsAllocated: z.number().min(0).default(0),
  discountAllocated: z.number().min(0).default(0),
});

const createReceiptSchema = z.object({
  billingEntityId: z.string().min(1),
  receiptDate: z.string().min(1),
  clientId: z.string().min(1),
  receiptType: z.enum([
    "INVOICE_RECEIPT",
    "DIRECT_RECEIPT",
    "BILLLESS_OPENING_RECEIPT",
    "ADVANCE_RECEIPT",
  ]),
  paymentMode: z.enum([
    "CASH",
    "BANK_TRANSFER",
    "CHEQUE",
    "UPI",
    "CARD",
    "OTHER",
  ]),
  amountReceived: z.number().min(0),
  tdsAmount: z.number().min(0).default(0),
  discountAllowed: z.number().min(0).default(0),
  referenceNo: z.string().trim().max(80).optional().nullable(),
  bankName: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  allocations: z.array(allocationSchema).default([]),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const financialYear = searchParams.get("financialYear") || undefined;
  const billingEntityId = searchParams.get("billingEntityId") || undefined;
  const clientId = searchParams.get("clientId") || undefined;
  const receiptType = searchParams.get("receiptType") || undefined;

  const receipts = await prisma.receipt.findMany({
    where: {
      firmId: user.firmId!,
      ...(financialYear ? { financialYear } : {}),
      ...(billingEntityId ? { billingEntityId } : {}),
      ...(clientId ? { clientId } : {}),
      ...(receiptType ? { receiptType: receiptType as never } : {}),
    },
    include: {
      billingEntity: { select: { id: true, name: true, code: true } },
      clientGroup: { select: { id: true, name: true } },
      allocations: {
        include: {
          invoice: { select: { id: true, invoiceNumber: true } },
          openingBalance: { select: { id: true, balanceType: true, referenceNo: true } },
        },
      },
      advanceAdjustments: true,
    },
    orderBy: [{ receiptDate: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    receipts: receipts.map((r) => ({
      ...r,
      amountReceived: toNumber(r.amountReceived),
      tdsAmount: toNumber(r.tdsAmount),
      discountAllowed: toNumber(r.discountAllowed),
      totalSettlement: toNumber(r.totalSettlement),
    })),
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createReceiptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;

  if (data.amountReceived + data.tdsAmount + data.discountAllowed <= 0) {
    return NextResponse.json(
      { error: "Total receipt settlement must be greater than zero." },
      { status: 400 }
    );
  }

  const entity = await prisma.billingEntity.findFirst({
    where: { id: data.billingEntityId, firmId, isActive: true },
  });
  if (!entity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  const clientSnap = await resolveClientSnapshot(firmId, data.clientId);
  const receiptDateObj = new Date(data.receiptDate);
  const financialYear = getFinancialYearForDate(receiptDateObj);

  const receiptNumber = await generateNextFinancialNumber({
    firmId,
    prefix: entity.receiptPrefix,
    financialYear,
    kind: "RECEIPT",
  });

  const amountReceived = round2(data.amountReceived);
  const tdsAmount = round2(data.tdsAmount);
  const discountAllowed =
    data.receiptType === "ADVANCE_RECEIPT" ? 0 : round2(data.discountAllowed);
  const totalSettlement = round2(amountReceived + tdsAmount + discountAllowed);

  const allocRows =
    data.receiptType === "ADVANCE_RECEIPT" || data.receiptType === "DIRECT_RECEIPT"
      ? []
      : data.allocations.map((a) => ({
          firmId,
          invoiceId: a.invoiceId || null,
          debitNoteId: a.debitNoteId || null,
          openingBalanceId: a.openingBalanceId || null,
          allocatedAmount: round2(a.allocatedAmount),
          tdsAllocated: round2(a.tdsAllocated),
          discountAllocated: round2(a.discountAllocated),
          totalAllocated: round2(
            a.allocatedAmount + a.tdsAllocated + a.discountAllocated
          ),
        }));

  const receipt = await prisma.receipt.create({
    data: {
      firmId,
      billingEntityId: entity.id,
      receiptNumber,
      financialYear,
      receiptDate: receiptDateObj,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGroupId: clientSnap.clientGroupId,
      receiptType: data.receiptType,
      paymentMode: data.paymentMode,
      amountReceived,
      tdsAmount,
      discountAllowed,
      totalSettlement,
      referenceNo: data.referenceNo || null,
      bankName: data.bankName || null,
      notes: data.notes || null,
      createdById: user.id,
      allocations: allocRows.length ? { create: allocRows } : undefined,
    },
    include: { allocations: true },
  });

  const touchedInvoiceIds = Array.from(
    new Set(allocRows.map((a) => a.invoiceId).filter((id): id is string => Boolean(id)))
  );
  for (const invId of touchedInvoiceIds) {
    await syncInvoicePaymentStatus(invId);
  }

  await logFinancialAudit({
    firmId,
    entityType: "RECEIPT",
    entityId: receipt.id,
    action: "CREATE",
    summary: `Recorded ${data.receiptType} ${receipt.receiptNumber} (${data.paymentMode}) for ${clientSnap.clientName}: Received ₹${amountReceived}, TDS ₹${tdsAmount}, Discount ₹${discountAllowed}`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ receipt }, { status: 201 });
}
