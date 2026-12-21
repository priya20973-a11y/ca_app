import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { getFinancialYearForDate, round2, toNumber } from "@/lib/financial-constants";
import { logFinancialAudit, syncInvoicePaymentStatus } from "@/lib/financial-helpers";

const adjustAdvanceSchema = z.object({
  adjustmentDate: z.string().min(1),
  advanceReceiptId: z.string().optional().nullable(),
  openingAdvanceId: z.string().optional().nullable(),
  invoiceId: z.string().min(1, "Target invoice is required"),
  adjustedAmount: z.number().positive("Adjusted amount must be positive"),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId") || undefined;

  const [advReceipts, openingAdvances, adjustments] = await Promise.all([
    prisma.receipt.findMany({
      where: { firmId, receiptType: "ADVANCE_RECEIPT", ...(clientId ? { clientId } : {}) },
      include: {
        billingEntity: { select: { id: true, name: true, code: true } },
        advanceAdjustments: true,
      },
      orderBy: { receiptDate: "desc" },
    }),
    prisma.openingBalance.findMany({
      where: { firmId, balanceType: "ADVANCE_RECEIPT", ...(clientId ? { clientId } : {}) },
      include: {
        billingEntity: { select: { id: true, name: true, code: true } },
        advanceAdjustments: true,
      },
      orderBy: { asOfDate: "desc" },
    }),
    prisma.advanceAdjustment.findMany({
      where: { firmId, ...(clientId ? { clientId } : {}) },
      include: {
        invoice: { select: { id: true, invoiceNumber: true, clientName: true } },
        advanceReceipt: { select: { id: true, receiptNumber: true } },
        openingAdvance: { select: { id: true, referenceNo: true } },
      },
      orderBy: { adjustmentDate: "desc" },
    }),
  ]);

  const unappliedAdvances = [
    ...advReceipts.map((r) => {
      const total = round2(toNumber(r.amountReceived) + toNumber(r.tdsAmount));
      const settled = round2(
        r.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0)
      );
      return {
        sourceType: "RECEIPT" as const,
        id: r.id,
        referenceNo: r.receiptNumber,
        date: r.receiptDate,
        clientId: r.clientId,
        clientName: r.clientName,
        billingEntityName: r.billingEntity.name,
        totalAmount: total,
        settledAmount: settled,
        unappliedAmount: round2(Math.max(0, total - settled)),
      };
    }),
    ...openingAdvances.map((o) => {
      const total = round2(toNumber(o.amount));
      const settled = round2(
        o.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0)
      );
      return {
        sourceType: "OPENING" as const,
        id: o.id,
        referenceNo: o.referenceNo || "OPENING-ADV",
        date: o.asOfDate,
        clientId: o.clientId,
        clientName: o.clientName,
        billingEntityName: o.billingEntity.name,
        totalAmount: total,
        settledAmount: settled,
        unappliedAmount: round2(Math.max(0, total - settled)),
      };
    }),
  ];

  return NextResponse.json({
    unappliedAdvances,
    adjustments: adjustments.map((a) => ({
      ...a,
      adjustedAmount: toNumber(a.adjustedAmount),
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
  const parsed = adjustAdvanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;
  if (!data.advanceReceiptId && !data.openingAdvanceId) {
    return NextResponse.json(
      { error: "Specify either an advance receipt or opening advance." },
      { status: 400 }
    );
  }

  const invoice = await prisma.invoice.findFirst({
    where: { id: data.invoiceId, firmId },
  });
  if (!invoice || invoice.status === "CANCELLED") {
    return NextResponse.json({ error: "Valid target invoice not found." }, { status: 404 });
  }

  let available = 0;
  if (data.advanceReceiptId) {
    const r = await prisma.receipt.findFirst({
      where: { id: data.advanceReceiptId, firmId, receiptType: "ADVANCE_RECEIPT" },
      include: { advanceAdjustments: true },
    });
    if (!r) {
      return NextResponse.json({ error: "Advance receipt not found." }, { status: 404 });
    }
    const used = r.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0);
    available = round2(toNumber(r.amountReceived) + toNumber(r.tdsAmount) - used);
  } else if (data.openingAdvanceId) {
    const ob = await prisma.openingBalance.findFirst({
      where: { id: data.openingAdvanceId, firmId, balanceType: "ADVANCE_RECEIPT" },
      include: { advanceAdjustments: true },
    });
    if (!ob) {
      return NextResponse.json({ error: "Opening advance not found." }, { status: 404 });
    }
    const used = ob.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0);
    available = round2(toNumber(ob.amount) - used);
  }

  const adjustedAmount = round2(data.adjustedAmount);
  if (adjustedAmount > available + 0.01) {
    return NextResponse.json(
      { error: `Adjustment ₹${adjustedAmount} exceeds available unapplied advance ₹${available}.` },
      { status: 400 }
    );
  }

  const adjDateObj = new Date(data.adjustmentDate);
  const financialYear = getFinancialYearForDate(adjDateObj);

  const adjustment = await prisma.advanceAdjustment.create({
    data: {
      firmId,
      financialYear,
      adjustmentDate: adjDateObj,
      clientId: invoice.clientId,
      clientGroupId: invoice.clientGroupId,
      advanceReceiptId: data.advanceReceiptId || null,
      openingAdvanceId: data.openingAdvanceId || null,
      invoiceId: invoice.id,
      adjustedAmount,
      notes: data.notes || null,
      createdById: user.id,
    },
  });

  await syncInvoicePaymentStatus(invoice.id);

  await logFinancialAudit({
    firmId,
    entityType: "ADVANCE_ADJUSTMENT",
    entityId: adjustment.id,
    action: "ADJUST",
    summary: `Settled advance of ₹${adjustedAmount} against invoice ${invoice.invoiceNumber} (${invoice.clientName})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ adjustment }, { status: 201 });
}
