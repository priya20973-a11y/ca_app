import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import {
  computeLineItemTax,
  getFinancialYearForDate,
  round2,
} from "@/lib/financial-constants";
import {
  generateNextFinancialNumber,
  logFinancialAudit,
  resolveClientSnapshot,
} from "@/lib/financial-helpers";

const sendInvoiceSchema = z.object({
  action: z.literal("send_invoices"),
  invoiceIds: z.array(z.string().min(1)).min(1),
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]).default("EMAIL"),
});

const batchCreateSchema = z.object({
  action: z.literal("batch_create"),
  transactionType: z.enum([
    "INVOICE",
    "RECEIPT",
    "DEBIT_NOTE",
    "CREDIT_NOTE",
    "ADVANCE_RECEIPT",
  ]),
  billingEntityId: z.string().min(1),
  date: z.string().min(1),
  entries: z
    .array(
      z.object({
        clientId: z.string().min(1),
        amount: z.number().positive(),
        gstRate: z.number().min(0).max(28).default(18),
        paymentMode: z
          .enum(["CASH", "BANK_TRANSFER", "CHEQUE", "UPI", "CARD", "OTHER"])
          .default("BANK_TRANSFER"),
        tdsAmount: z.number().min(0).default(0),
        segment: z.string().default("General"),
        description: z.string().default("Batch entry"),
      })
    )
    .min(1),
  sendAfterCreate: z.boolean().default(false),
});

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const body = await req.json();

  if (body?.action === "send_invoices") {
    const parsed = sendInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid send payload" }, { status: 400 });
    }
    const now = new Date();
    const res = await prisma.invoice.updateMany({
      where: { id: { in: parsed.data.invoiceIds }, firmId },
      data: {
        sentStatus: "SENT",
        sentAt: now,
        sentVia: parsed.data.channel,
      },
    });
    await logFinancialAudit({
      firmId,
      entityType: "INVOICE",
      entityId: parsed.data.invoiceIds[0],
      action: "SEND",
      summary: `Sent ${res.count} invoice(s) via ${parsed.data.channel}`,
      performedById: user.id,
      performedByName: user.name,
    });
    return NextResponse.json({ sentCount: res.count });
  }

  const parsed = batchCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }
  const data = parsed.data;
  const entity = await prisma.billingEntity.findFirst({
    where: { id: data.billingEntityId, firmId, isActive: true },
  });
  if (!entity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  const dateObj = new Date(data.date);
  const fy = getFinancialYearForDate(dateObj);
  const createdIds: string[] = [];

  for (const entry of data.entries) {
    const clientSnap = await resolveClientSnapshot(firmId, entry.clientId);

    if (data.transactionType === "INVOICE") {
      const isNoTax =
        entity.taxRegistrationType === "UNREGISTERED" ||
        entity.taxRegistrationType === "COMPOSITION";
      const calc = computeLineItemTax({
        quantity: 1,
        rate: entry.amount,
        discountAmount: 0,
        gstRate: isNoTax ? 0 : entry.gstRate,
        isInterState: false,
      });
      const invoiceNumber = await generateNextFinancialNumber({
        firmId,
        prefix: entity.invoicePrefix,
        financialYear: fy,
        kind: "INVOICE",
      });
      const inv = await prisma.invoice.create({
        data: {
          firmId,
          billingEntityId: entity.id,
          invoiceNumber,
          invoiceType: "TAX_INVOICE",
          financialYear: fy,
          invoiceDate: dateObj,
          dueDate: new Date(dateObj.getTime() + 15 * 86400000),
          clientId: clientSnap.clientId,
          clientName: clientSnap.clientName,
          clientGroupId: clientSnap.clientGroupId,
          isDirectBill: true,
          segment: entry.segment,
          subtotal: calc.lineGross,
          discountAmount: 0,
          taxableAmount: calc.taxableAmount,
          cgstAmount: calc.cgstAmount,
          sgstAmount: calc.sgstAmount,
          igstAmount: calc.igstAmount,
          taxAmount: calc.taxAmount,
          totalAmount: calc.totalAmount,
          status: "ISSUED",
          sentStatus: data.sendAfterCreate ? "SENT" : "NOT_SENT",
          sentAt: data.sendAfterCreate ? new Date() : null,
          sentVia: data.sendAfterCreate ? "EMAIL" : null,
          createdById: user.id,
          items: {
            create: [
              {
                firmId,
                serviceName: entry.description,
                segment: entry.segment,
                quantity: 1,
                rate: round2(entry.amount),
                taxableAmount: calc.taxableAmount,
                gstRate: isNoTax ? 0 : entry.gstRate,
                cgstAmount: calc.cgstAmount,
                sgstAmount: calc.sgstAmount,
                igstAmount: calc.igstAmount,
                taxAmount: calc.taxAmount,
                totalAmount: calc.totalAmount,
              },
            ],
          },
        },
      });
      createdIds.push(inv.id);
    } else if (
      data.transactionType === "DEBIT_NOTE" ||
      data.transactionType === "CREDIT_NOTE"
    ) {
      const noteNumber = await generateNextFinancialNumber({
        firmId,
        prefix:
          data.transactionType === "DEBIT_NOTE"
            ? entity.debitNotePrefix
            : entity.creditNotePrefix,
        financialYear: fy,
        kind: data.transactionType,
      });
      const tax = round2((entry.amount * entry.gstRate) / 100);
      const note = await prisma.debitCreditNote.create({
        data: {
          firmId,
          billingEntityId: entity.id,
          noteNumber,
          noteType: data.transactionType,
          financialYear: fy,
          noteDate: dateObj,
          clientId: clientSnap.clientId,
          clientName: clientSnap.clientName,
          clientGroupId: clientSnap.clientGroupId,
          segment: entry.segment,
          amountExclTax: round2(entry.amount),
          gstRate: entry.gstRate,
          cgstAmount: round2(tax / 2),
          sgstAmount: round2(tax / 2),
          taxAmount: tax,
          totalAmount: round2(entry.amount + tax),
          reason: entry.description,
          createdById: user.id,
        },
      });
      createdIds.push(note.id);
    } else {
      const receiptNumber = await generateNextFinancialNumber({
        firmId,
        prefix: entity.receiptPrefix,
        financialYear: fy,
        kind: "RECEIPT",
      });
      const rType =
        data.transactionType === "ADVANCE_RECEIPT"
          ? "ADVANCE_RECEIPT"
          : "DIRECT_RECEIPT";
      const rcp = await prisma.receipt.create({
        data: {
          firmId,
          billingEntityId: entity.id,
          receiptNumber,
          financialYear: fy,
          receiptDate: dateObj,
          clientId: clientSnap.clientId,
          clientName: clientSnap.clientName,
          clientGroupId: clientSnap.clientGroupId,
          receiptType: rType,
          paymentMode: entry.paymentMode,
          amountReceived: round2(entry.amount),
          tdsAmount: round2(entry.tdsAmount),
          discountAllowed: 0,
          totalSettlement: round2(entry.amount + entry.tdsAmount),
          notes: entry.description,
          createdById: user.id,
        },
      });
      createdIds.push(rcp.id);
    }
  }

  await logFinancialAudit({
    firmId,
    entityType: "BATCH_TRANSACTION",
    entityId: createdIds[0] || "BATCH",
    action: "CREATE",
    summary: `Batch created ${createdIds.length} ${data.transactionType} record(s)`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ createdCount: createdIds.length, createdIds }, { status: 201 });
}
