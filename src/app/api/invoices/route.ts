import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import {
  computeLineItemTax,
  getFinancialYearForDate,
  round2,
  toNumber,
} from "@/lib/financial-constants";
import {
  ensureDefaultBillingEntity,
  generateNextFinancialNumber,
  logFinancialAudit,
  resolveClientSnapshot,
  resolveServiceSegmentMap,
} from "@/lib/financial-helpers";

const invoiceItemSchema = z.object({
  serviceId: z.string().optional().nullable(),
  serviceName: z.string().trim().min(1, "Service/item name is required").max(160),
  segment: z.string().trim().max(80).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  sacCode: z.string().trim().max(20).optional().nullable(),
  quantity: z.number().positive().default(1),
  rate: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  gstRate: z.number().min(0).max(28).default(18),
});

const createInvoiceSchema = z.object({
  billingEntityId: z.string().optional(),
  invoiceType: z.enum(["TAX_INVOICE", "DIRECT_BILL"]).default("TAX_INVOICE"),
  isDirectBill: z.boolean().default(false),
  invoiceDate: z.string().min(1, "Invoice date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  clientId: z.string().min(1, "Client is required"),
  taskId: z.string().optional().nullable(),
  taskCode: z.string().optional().nullable(),
  segment: z.string().trim().max(80).optional(),
  isInterState: z.boolean().default(false),
  invoiceDiscount: z.number().min(0).default(0),
  status: z.enum(["DRAFT", "ISSUED"]).default("ISSUED"),
  notes: z.string().trim().max(1000).optional().nullable(),
  termsAndConditions: z.string().trim().max(1000).optional().nullable(),
  items: z.array(invoiceItemSchema).min(1, "At least one line item is required"),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const clientId = searchParams.get("clientId") || "";
  const billingEntityId = searchParams.get("billingEntityId") || "";
  const financialYear = searchParams.get("financialYear") || "";
  const status = searchParams.get("status") || "";
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
  const sortBy = searchParams.get("sortBy") || "invoiceDate";
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = { firmId };
  if (clientId) where.clientId = clientId;
  if (billingEntityId) where.billingEntityId = billingEntityId;
  if (financialYear) where.financialYear = financialYear;
  if (status) where.status = status;
  if (dateFrom || dateTo) {
    where.invoiceDate = {
      ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
      ...(dateTo ? { lte: new Date(new Date(dateTo).setHours(23, 59, 59, 999)) } : {}),
    };
  }
  if (search) {
    where.OR = [
      { invoiceNumber: { contains: search, mode: "insensitive" } },
      { clientName: { contains: search, mode: "insensitive" } },
      { taskCode: { contains: search, mode: "insensitive" } },
      { segment: { contains: search, mode: "insensitive" } },
    ];
  }

  const allowedSort: Record<string, string> = {
    invoiceDate: "invoiceDate",
    dueDate: "dueDate",
    totalAmount: "totalAmount",
    invoiceNumber: "invoiceNumber",
    clientName: "clientName",
  };
  const orderField = allowedSort[sortBy] || "invoiceDate";

  const [total, invoices] = await Promise.all([
    prisma.invoice.count({ where: where as never }),
    prisma.invoice.findMany({
      where: where as never,
      include: {
        billingEntity: { select: { id: true, name: true, code: true } },
        clientGroup: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: "asc" } },
        debitCreditNotes: true,
        receiptAllocations: true,
        advanceAdjustments: true,
      },
      orderBy: { [orderField]: sortDir },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const enriched = invoices.map((inv) => {
    let debitNotes = 0;
    let creditNotes = 0;
    for (const n of inv.debitCreditNotes) {
      if (n.noteType === "DEBIT_NOTE") debitNotes += toNumber(n.totalAmount);
      else creditNotes += toNumber(n.totalAmount);
    }
    const netBilled = round2(toNumber(inv.totalAmount) + debitNotes - creditNotes);
    const receiptSettled = inv.receiptAllocations.reduce(
      (s, a) => s + toNumber(a.totalAllocated),
      0
    );
    const advanceSettled = inv.advanceAdjustments.reduce(
      (s, a) => s + toNumber(a.adjustedAmount),
      0
    );
    const paidAmount = round2(receiptSettled + advanceSettled);
    const outstandingAmount = round2(Math.max(0, netBilled - paidAmount));

    return {
      ...inv,
      subtotal: toNumber(inv.subtotal),
      discountAmount: toNumber(inv.discountAmount),
      taxableAmount: toNumber(inv.taxableAmount),
      cgstAmount: toNumber(inv.cgstAmount),
      sgstAmount: toNumber(inv.sgstAmount),
      igstAmount: toNumber(inv.igstAmount),
      taxAmount: toNumber(inv.taxAmount),
      roundOff: toNumber(inv.roundOff),
      totalAmount: toNumber(inv.totalAmount),
      debitNotesTotal: round2(debitNotes),
      creditNotesTotal: round2(creditNotes),
      netBilled,
      paidAmount,
      outstandingAmount,
    };
  });

  return NextResponse.json({
    invoices: enriched,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;

  const billingEntity = data.billingEntityId
    ? await prisma.billingEntity.findFirst({
        where: { id: data.billingEntityId, firmId, isActive: true },
      })
    : await ensureDefaultBillingEntity(firmId, user.id);

  if (!billingEntity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  let clientSnap;
  try {
    clientSnap = await resolveClientSnapshot(firmId, data.clientId);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid client" },
      { status: 400 }
    );
  }

  const serviceIds = data.items
    .map((i) => i.serviceId)
    .filter((id): id is string => Boolean(id));
  const serviceMap = await resolveServiceSegmentMap(firmId, serviceIds);

  const invoiceDateObj = new Date(data.invoiceDate);
  const dueDateObj = new Date(data.dueDate);
  const financialYear = getFinancialYearForDate(invoiceDateObj);

  const isInterState =
    data.isInterState ||
    Boolean(
      billingEntity.state &&
        clientSnap.clientState &&
        billingEntity.state.trim().toLowerCase() !==
          clientSnap.clientState.trim().toLowerCase()
    );

  let subtotal = 0;
  let lineDiscounts = 0;
  let taxableSum = 0;
  let cgstSum = 0;
  let sgstSum = 0;
  let igstSum = 0;
  let taxSum = 0;

  const computedItems = data.items.map((item, idx) => {
    const svcInfo = item.serviceId ? serviceMap.get(item.serviceId) : undefined;
    const calc = computeLineItemTax({
      quantity: item.quantity,
      rate: item.rate,
      discountAmount: item.discountAmount,
      gstRate: item.gstRate,
      isInterState,
    });
    subtotal += calc.lineGross;
    lineDiscounts += calc.discountAmount;
    taxableSum += calc.taxableAmount;
    cgstSum += calc.cgstAmount;
    sgstSum += calc.sgstAmount;
    igstSum += calc.igstAmount;
    taxSum += calc.taxAmount;

    return {
      firmId,
      serviceId: item.serviceId || null,
      serviceName: item.serviceName || svcInfo?.name || "Service",
      segment: item.segment || svcInfo?.segment || data.segment || "General",
      description: item.description || null,
      sacCode: item.sacCode || "998221",
      quantity: round2(item.quantity),
      rate: round2(item.rate),
      discountAmount: calc.discountAmount,
      taxableAmount: calc.taxableAmount,
      gstRate: round2(item.gstRate),
      cgstAmount: calc.cgstAmount,
      sgstAmount: calc.sgstAmount,
      igstAmount: calc.igstAmount,
      taxAmount: calc.taxAmount,
      totalAmount: calc.totalAmount,
      sortOrder: idx,
    };
  });

  const extraDiscount = round2(Math.min(taxableSum, Math.max(0, data.invoiceDiscount)));
  const totalDiscount = round2(lineDiscounts + extraDiscount);
  const netTaxable = round2(taxableSum - extraDiscount);
  const discountRatio = taxableSum > 0 ? netTaxable / taxableSum : 1;

  const finalCgst = round2(cgstSum * discountRatio);
  const finalSgst = round2(sgstSum * discountRatio);
  const finalIgst = round2(igstSum * discountRatio);
  const finalTax = round2(finalCgst + finalSgst + finalIgst);
  const exactTotal = round2(netTaxable + finalTax);
  const roundedTotal = Math.round(exactTotal);
  const roundOff = round2(roundedTotal - exactTotal);

  const invoiceNumber = await generateNextFinancialNumber({
    firmId,
    prefix: billingEntity.invoicePrefix,
    financialYear,
    kind: "INVOICE",
  });

  const primarySegment = data.segment || computedItems[0]?.segment || "General";
  const isDirectBill = data.isDirectBill || data.invoiceType === "DIRECT_BILL" || !data.taskId;

  const invoice = await prisma.invoice.create({
    data: {
      firmId,
      billingEntityId: billingEntity.id,
      invoiceNumber,
      invoiceType: isDirectBill ? "DIRECT_BILL" : data.invoiceType,
      financialYear,
      invoiceDate: invoiceDateObj,
      dueDate: dueDateObj,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGstin: clientSnap.clientGstin,
      clientPan: clientSnap.clientPan,
      clientAddress: clientSnap.clientAddress,
      clientState: clientSnap.clientState,
      clientGroupId: clientSnap.clientGroupId,
      taskId: data.taskId || null,
      taskCode: data.taskCode || null,
      isDirectBill,
      segment: primarySegment,
      subtotal: round2(subtotal),
      discountAmount: totalDiscount,
      taxableAmount: netTaxable,
      cgstAmount: finalCgst,
      sgstAmount: finalSgst,
      igstAmount: finalIgst,
      taxAmount: finalTax,
      roundOff,
      totalAmount: roundedTotal,
      status: data.status,
      notes: data.notes || null,
      termsAndConditions: data.termsAndConditions || null,
      createdById: user.id,
      items: { create: computedItems },
    },
    include: {
      billingEntity: true,
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "INVOICE",
    entityId: invoice.id,
    action: "CREATE",
    summary: `Created ${isDirectBill ? "Direct Bill" : "Tax Invoice"} ${invoice.invoiceNumber} for ${clientSnap.clientName} (₹${roundedTotal})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ invoice }, { status: 201 });
}
