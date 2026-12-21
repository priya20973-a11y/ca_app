import mongoose from "mongoose";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, FirmModel, ServiceCategoryModel, ServiceModel } from "@/models";
import { getFinancialYearForDate, round2, toNumber } from "@/lib/financial-constants";
import { InvoiceStatus } from "@prisma/client";

export async function logFinancialAudit(params: {
  firmId: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  changes?: unknown;
  performedById: string;
  performedByName: string;
}) {
  await prisma.financialAuditLog.create({
    data: {
      firmId: params.firmId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      summary: params.summary,
      changes: (params.changes ?? undefined) as never,
      performedById: params.performedById,
      performedByName: params.performedByName,
    },
  });
}

export async function ensureDefaultBillingEntity(firmId: string, createdById: string) {
  const existing = await prisma.billingEntity.findFirst({
    where: { firmId, isActive: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  if (existing) return existing;

  await connectDB();
  const firm = mongoose.isValidObjectId(firmId)
    ? await FirmModel.findById(firmId).lean()
    : null;

  return prisma.billingEntity.create({
    data: {
      firmId,
      name: firm?.name || "Primary CA Firm",
      code: "MAIN",
      address: firm?.address || null,
      email: firm?.email || null,
      phone: firm?.mobile || null,
      invoicePrefix: "INV",
      debitNotePrefix: "DN",
      creditNotePrefix: "CN",
      receiptPrefix: "RCP",
      isDefault: true,
      isActive: true,
      createdById,
    },
  });
}

export async function generateNextFinancialNumber(params: {
  firmId: string;
  prefix: string;
  financialYear: string;
  kind: "INVOICE" | "DEBIT_NOTE" | "CREDIT_NOTE" | "RECEIPT";
}): Promise<string> {
  const fyShort = params.financialYear.replace("-", "");

  if (params.kind === "INVOICE") {
    const profile = await prisma.cAProfile.findUnique({
      where: { firmId: params.firmId },
      select: {
        invoicePrefix: true,
        invoiceNextSeq: true,
        invoiceSeqPadding: true,
      },
    });

    const hasProfile = Boolean(profile);
    const prefix = hasProfile
      ? (profile?.invoicePrefix ?? "").trim()
      : (params.prefix || "INV").trim();
    const padding = Math.min(10, Math.max(1, profile?.invoiceSeqPadding ?? 4));
    const minSeq = Math.max(1, profile?.invoiceNextSeq ?? 1);

    const fullPrefix = prefix ? `${prefix}-` : "";
    const rows = await prisma.invoice.findMany({
      where: {
        firmId: params.firmId,
        ...(fullPrefix ? { invoiceNumber: { startsWith: fullPrefix } } : {}),
      },
      select: { invoiceNumber: true },
    });

    let maxSeq = 0;
    for (const r of rows) {
      if (fullPrefix && !r.invoiceNumber.startsWith(fullPrefix)) continue;
      const suffix = r.invoiceNumber.slice(fullPrefix.length);
      if (!/^\d+$/.test(suffix)) continue;
      const num = parseInt(suffix, 10);
      if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
    }

    const nextSeq = Math.max(maxSeq + 1, minSeq);
    return `${fullPrefix}${String(nextSeq).padStart(padding, "0")}`;
  }

  const fullPrefix = `${params.prefix}-${fyShort}-`;
  let existingCodes: string[] = [];

  if (params.kind === "DEBIT_NOTE" || params.kind === "CREDIT_NOTE") {
    const rows = await prisma.debitCreditNote.findMany({
      where: { firmId: params.firmId, noteNumber: { startsWith: fullPrefix } },
      select: { noteNumber: true },
    });
    existingCodes = rows.map((r) => r.noteNumber);
  } else {
    const rows = await prisma.receipt.findMany({
      where: { firmId: params.firmId, receiptNumber: { startsWith: fullPrefix } },
      select: { receiptNumber: true },
    });
    existingCodes = rows.map((r) => r.receiptNumber);
  }

  let maxSeq = 0;
  for (const code of existingCodes) {
    const suffix = code.slice(fullPrefix.length);
    const num = parseInt(suffix, 10);
    if (!Number.isNaN(num) && num > maxSeq) maxSeq = num;
  }

  return `${fullPrefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export async function resolveClientSnapshot(firmId: string, clientId: string) {
  if (!mongoose.isValidObjectId(clientId)) {
    throw new Error("Invalid client ID");
  }
  await connectDB();
  const client = await ClientModel.findOne({
    _id: new mongoose.Types.ObjectId(clientId),
    firmId: new mongoose.Types.ObjectId(firmId),
  }).lean();

  if (!client) {
    throw new Error("Client not found in this firm");
  }

  const groupMember = await prisma.clientGroupMember.findUnique({
    where: { firmId_clientId: { firmId, clientId } },
    include: { clientGroup: true },
  });

  return {
    clientId: client._id.toString(),
    clientCode: client.clientId,
    clientName: client.name,
    clientGstin: client.gstin ?? null,
    clientPan: client.pan ?? null,
    clientAddress: [client.address, client.city, client.state, client.pincode]
      .filter(Boolean)
      .join(", ") || null,
    clientState: client.state ?? null,
    clientGroupId: groupMember?.clientGroupId ?? null,
    clientGroupName: groupMember?.clientGroup.name ?? client.name,
  };
}

export async function resolveServiceSegmentMap(
  firmId: string,
  serviceIds: string[]
): Promise<Map<string, { name: string; segment: string }>> {
  const validIds = serviceIds.filter((id) => mongoose.isValidObjectId(id));
  const map = new Map<string, { name: string; segment: string }>();
  if (validIds.length === 0) return map;

  await connectDB();
  const services = await ServiceModel.find({
    _id: { $in: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
    firmId: new mongoose.Types.ObjectId(firmId),
  }).lean();

  const catIds = services.map((s) => s.categoryId).filter(Boolean);
  const categories = catIds.length
    ? await ServiceCategoryModel.find({ _id: { $in: catIds } }).lean()
    : [];
  const catMap = new Map(categories.map((c) => [c._id.toString(), c.name]));

  for (const s of services) {
    map.set(s._id.toString(), {
      name: s.name,
      segment: catMap.get(s.categoryId?.toString() || "") || "General",
    });
  }
  return map;
}

/**
 * Recomputes and persists an Invoice's status based on its total, debit/credit notes,
 * receipt allocations, advance adjustments, and dueDate.
 */
export async function syncInvoicePaymentStatus(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      debitCreditNotes: true,
      receiptAllocations: true,
      advanceAdjustments: true,
    },
  });
  if (!invoice || invoice.status === InvoiceStatus.CANCELLED || invoice.status === InvoiceStatus.DRAFT) {
    return;
  }

  let debitTotal = 0;
  let creditTotal = 0;
  for (const n of invoice.debitCreditNotes) {
    if (n.noteType === "DEBIT_NOTE") debitTotal += toNumber(n.totalAmount);
    else creditTotal += toNumber(n.totalAmount);
  }

  const netBilled = round2(toNumber(invoice.totalAmount) + debitTotal - creditTotal);
  const settledFromReceipts = invoice.receiptAllocations.reduce(
    (sum, a) => sum + toNumber(a.totalAllocated),
    0
  );
  const settledFromAdvances = invoice.advanceAdjustments.reduce(
    (sum, a) => sum + toNumber(a.adjustedAmount),
    0
  );
  const totalSettled = round2(settledFromReceipts + settledFromAdvances);
  const outstanding = round2(Math.max(0, netBilled - totalSettled));

  let nextStatus: InvoiceStatus = InvoiceStatus.ISSUED;
  if (outstanding <= 0.01) {
    nextStatus = InvoiceStatus.PAID;
  } else if (totalSettled > 0) {
    nextStatus = InvoiceStatus.PARTIALLY_PAID;
  } else if (invoice.dueDate < new Date()) {
    nextStatus = InvoiceStatus.OVERDUE;
  }

  if (nextStatus !== invoice.status) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: nextStatus },
    });
  }
}

export function deriveFinancialYear(dateStr: string | Date): string {
  const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
  return getFinancialYearForDate(d);
}
