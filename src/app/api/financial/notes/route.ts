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

const createNoteSchema = z.object({
  billingEntityId: z.string().min(1),
  noteType: z.enum(["DEBIT_NOTE", "CREDIT_NOTE"]),
  noteDate: z.string().min(1),
  invoiceId: z.string().optional().nullable(),
  clientId: z.string().min(1),
  segment: z.string().trim().max(80).default("General"),
  amountExclTax: z.number().positive("Amount must be greater than zero"),
  gstRate: z.number().min(0).max(28).default(18),
  isInterState: z.boolean().default(false),
  reason: z.string().trim().min(2).max(300),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const financialYear = searchParams.get("financialYear") || undefined;
  const noteType = searchParams.get("noteType") as "DEBIT_NOTE" | "CREDIT_NOTE" | null;
  const billingEntityId = searchParams.get("billingEntityId") || undefined;
  const clientId = searchParams.get("clientId") || undefined;

  const notes = await prisma.debitCreditNote.findMany({
    where: {
      firmId: user.firmId!,
      ...(financialYear ? { financialYear } : {}),
      ...(noteType ? { noteType } : {}),
      ...(billingEntityId ? { billingEntityId } : {}),
      ...(clientId ? { clientId } : {}),
    },
    include: {
      billingEntity: { select: { id: true, name: true, code: true } },
      invoice: { select: { id: true, invoiceNumber: true } },
    },
    orderBy: [{ noteDate: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    notes: notes.map((n) => ({
      ...n,
      amountExclTax: toNumber(n.amountExclTax),
      gstRate: toNumber(n.gstRate),
      cgstAmount: toNumber(n.cgstAmount),
      sgstAmount: toNumber(n.sgstAmount),
      igstAmount: toNumber(n.igstAmount),
      taxAmount: toNumber(n.taxAmount),
      totalAmount: toNumber(n.totalAmount),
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
  const parsed = createNoteSchema.safeParse(body);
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
  let linkedInvoice = null;
  if (data.invoiceId) {
    linkedInvoice = await prisma.invoice.findFirst({
      where: { id: data.invoiceId, firmId },
    });
    if (!linkedInvoice) {
      return NextResponse.json({ error: "Linked invoice not found." }, { status: 404 });
    }
  }

  const noteDateObj = new Date(data.noteDate);
  const financialYear = getFinancialYearForDate(noteDateObj);
  const amountExclTax = round2(data.amountExclTax);
  const gstRate = round2(data.gstRate);

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  if (data.isInterState) {
    igstAmount = round2((amountExclTax * gstRate) / 100);
  } else {
    cgstAmount = round2((amountExclTax * (gstRate / 2)) / 100);
    sgstAmount = round2((amountExclTax * (gstRate / 2)) / 100);
  }
  const taxAmount = round2(cgstAmount + sgstAmount + igstAmount);
  const totalAmount = round2(amountExclTax + taxAmount);

  const noteNumber = await generateNextFinancialNumber({
    firmId,
    prefix:
      data.noteType === "DEBIT_NOTE"
        ? entity.debitNotePrefix
        : entity.creditNotePrefix,
    financialYear,
    kind: data.noteType,
  });

  const note = await prisma.debitCreditNote.create({
    data: {
      firmId,
      billingEntityId: entity.id,
      noteNumber,
      noteType: data.noteType,
      financialYear,
      noteDate: noteDateObj,
      invoiceId: linkedInvoice?.id || null,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGroupId: clientSnap.clientGroupId,
      segment: linkedInvoice?.segment || data.segment,
      amountExclTax,
      gstRate,
      cgstAmount,
      sgstAmount,
      igstAmount,
      taxAmount,
      totalAmount,
      reason: data.reason,
      notes: data.notes || null,
      createdById: user.id,
    },
  });

  if (linkedInvoice) {
    await syncInvoicePaymentStatus(linkedInvoice.id);
  }

  await logFinancialAudit({
    firmId,
    entityType: data.noteType,
    entityId: note.id,
    action: "CREATE",
    summary: `Issued ${data.noteType === "DEBIT_NOTE" ? "Debit Note" : "Credit Note"} ${note.noteNumber} for ${clientSnap.clientName} (₹${totalAmount})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ note }, { status: 201 });
}
