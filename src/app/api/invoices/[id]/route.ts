import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { logFinancialAudit, syncInvoicePaymentStatus } from "@/lib/financial-helpers";
import { round2, toNumber } from "@/lib/financial-constants";

const patchInvoiceSchema = z.object({
  status: z.enum(["DRAFT", "ISSUED", "CANCELLED"]).optional(),
  dueDate: z.string().optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  termsAndConditions: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const [invoice, caProfile] = await Promise.all([
    prisma.invoice.findFirst({
      where: { id, firmId: user.firmId! },
      include: {
        billingEntity: true,
        clientGroup: true,
        items: { orderBy: { sortOrder: "asc" } },
        debitCreditNotes: { orderBy: { noteDate: "desc" } },
        receiptAllocations: {
          include: { receipt: true },
          orderBy: { createdAt: "desc" },
        },
        advanceAdjustments: {
          include: { advanceReceipt: true, openingAdvance: true },
          orderBy: { adjustmentDate: "desc" },
        },
      },
    }),
    prisma.cAProfile.findUnique({
      where: { firmId: user.firmId! },
      select: {
        logoUrl: true,
        bankName: true,
        bankAccountNo: true,
        bankIfsc: true,
        bankBranch: true,
      },
    }),
  ]);

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  let debitNotesTotal = 0;
  let creditNotesTotal = 0;
  for (const n of invoice.debitCreditNotes) {
    if (n.noteType === "DEBIT_NOTE") debitNotesTotal += toNumber(n.totalAmount);
    else creditNotesTotal += toNumber(n.totalAmount);
  }
  const netBilled = round2(
    toNumber(invoice.totalAmount) + debitNotesTotal - creditNotesTotal
  );
  const receiptSettled = invoice.receiptAllocations.reduce(
    (s, a) => s + toNumber(a.totalAllocated),
    0
  );
  const advanceSettled = invoice.advanceAdjustments.reduce(
    (s, a) => s + toNumber(a.adjustedAmount),
    0
  );
  const paidAmount = round2(receiptSettled + advanceSettled);
  const outstandingAmount = round2(Math.max(0, netBilled - paidAmount));

  return NextResponse.json({
    firmLogoUrl: caProfile?.logoUrl ?? null,
    profileBankDetails: caProfile
      ? {
          bankName: caProfile.bankName,
          bankAccountNo: caProfile.bankAccountNo,
          bankIfsc: caProfile.bankIfsc,
          bankBranch: caProfile.bankBranch,
        }
      : null,
    invoice: {
      ...invoice,
      subtotal: toNumber(invoice.subtotal),
      discountAmount: toNumber(invoice.discountAmount),
      taxableAmount: toNumber(invoice.taxableAmount),
      cgstAmount: toNumber(invoice.cgstAmount),
      sgstAmount: toNumber(invoice.sgstAmount),
      igstAmount: toNumber(invoice.igstAmount),
      taxAmount: toNumber(invoice.taxAmount),
      roundOff: toNumber(invoice.roundOff),
      totalAmount: toNumber(invoice.totalAmount),
      debitNotesTotal: round2(debitNotesTotal),
      creditNotesTotal: round2(creditNotesTotal),
      netBilled,
      paidAmount,
      outstandingAmount,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.EDIT
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const firmId = user.firmId!;
  const existing = await prisma.invoice.findFirst({ where: { id, firmId } });
  if (!existing) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const updated = await prisma.invoice.update({
    where: { id },
    data: {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.dueDate ? { dueDate: new Date(parsed.data.dueDate) } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.termsAndConditions !== undefined
        ? { termsAndConditions: parsed.data.termsAndConditions }
        : {}),
    },
  });

  if (parsed.data.status !== "CANCELLED") {
    await syncInvoicePaymentStatus(id);
  }

  await logFinancialAudit({
    firmId,
    entityType: "INVOICE",
    entityId: id,
    action: parsed.data.status === "CANCELLED" ? "CANCEL" : "UPDATE",
    summary: `Updated invoice ${existing.invoiceNumber}`,
    changes: parsed.data,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ invoice: updated });
}
