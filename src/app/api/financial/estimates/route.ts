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
} from "@/lib/financial-helpers";

const estimateItemSchema = z.object({
  serviceId: z.string().optional().nullable(),
  serviceName: z.string().trim().min(1).max(160),
  segment: z.string().trim().max(80).default("General"),
  description: z.string().trim().max(300).optional().nullable(),
  sacCode: z.string().trim().max(20).optional().nullable(),
  quantity: z.number().positive().default(1),
  rate: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  gstRate: z.number().min(0).max(28).default(18),
});

const createEstimateSchema = z.object({
  billingEntityId: z.string().optional(),
  estimateDate: z.string().min(1),
  validUntil: z.string().optional().nullable(),
  clientId: z.string().min(1),
  segment: z.string().trim().max(80).default("General"),
  isInterState: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(estimateItemSchema).min(1),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const financialYear = searchParams.get("financialYear") || undefined;
  const status = searchParams.get("status") || undefined;
  const clientId = searchParams.get("clientId") || undefined;
  const billingEntityId = searchParams.get("billingEntityId") || undefined;

  const estimates = await prisma.serviceEstimate.findMany({
    where: {
      firmId: user.firmId!,
      ...(financialYear ? { financialYear } : {}),
      ...(status ? { status: status as never } : {}),
      ...(clientId ? { clientId } : {}),
      ...(billingEntityId ? { billingEntityId } : {}),
    },
    include: { items: { orderBy: { sortOrder: "asc" } } },
    orderBy: [{ estimateDate: "desc" }, { createdAt: "desc" }],
  });

  const summary = {
    totalCount: estimates.length,
    totalValue: round2(estimates.reduce((s, e) => s + toNumber(e.totalAmount), 0)),
    unbilledCount: estimates.filter((e) =>
      ["DRAFT", "SENT", "ACCEPTED"].includes(e.status)
    ).length,
    unbilledValue: round2(
      estimates
        .filter((e) => ["DRAFT", "SENT", "ACCEPTED"].includes(e.status))
        .reduce((s, e) => s + toNumber(e.totalAmount), 0)
    ),
    convertedCount: estimates.filter((e) => e.status === "CONVERTED").length,
  };

  return NextResponse.json({
    estimates: estimates.map((e) => ({
      ...e,
      subtotal: toNumber(e.subtotal),
      discountAmount: toNumber(e.discountAmount),
      taxableAmount: toNumber(e.taxableAmount),
      taxAmount: toNumber(e.taxAmount),
      totalAmount: toNumber(e.totalAmount),
    })),
    summary,
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const firmId = user.firmId!;

  // One-click conversion into Invoice
  if (body?.action === "convert" && typeof body?.estimateId === "string") {
    const est = await prisma.serviceEstimate.findFirst({
      where: { id: body.estimateId, firmId },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
    if (!est) {
      return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
    }
    if (est.status === "CONVERTED" && est.convertedInvoiceId) {
      return NextResponse.json(
        { error: "Estimate has already been converted to an invoice." },
        { status: 400 }
      );
    }

    const entity = await prisma.billingEntity.findFirst({
      where: { id: est.billingEntityId, firmId },
    });
    if (!entity) {
      return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
    }

    const clientSnap = await resolveClientSnapshot(firmId, est.clientId);
    const invDate = new Date();
    const dueDate = new Date(Date.now() + 15 * 86400000);
    const fy = getFinancialYearForDate(invDate);
    const invoiceNumber = await generateNextFinancialNumber({
      firmId,
      prefix: entity.invoicePrefix,
      financialYear: fy,
      kind: "INVOICE",
    });

    const isNoTax =
      entity.taxRegistrationType === "UNREGISTERED" ||
      entity.taxRegistrationType === "COMPOSITION";
    const isInterState = Boolean(
      entity.state &&
        clientSnap.clientState &&
        entity.state.trim().toLowerCase() !== clientSnap.clientState.trim().toLowerCase()
    );

    let cgstSum = 0;
    let sgstSum = 0;
    let igstSum = 0;
    const invItems = est.items.map((it, idx) => {
      const taxAmt = isNoTax ? 0 : toNumber(it.taxAmount);
      const cgst = isNoTax || isInterState ? 0 : round2(taxAmt / 2);
      const sgst = isNoTax || isInterState ? 0 : round2(taxAmt / 2);
      const igst = isNoTax || !isInterState ? 0 : taxAmt;
      cgstSum += cgst;
      sgstSum += sgst;
      igstSum += igst;
      return {
        firmId,
        serviceId: it.serviceId,
        serviceName: it.serviceName,
        segment: it.segment,
        description: it.description,
        sacCode: it.sacCode || "998221",
        quantity: toNumber(it.quantity),
        rate: toNumber(it.rate),
        discountAmount: toNumber(it.discountAmount),
        taxableAmount: toNumber(it.taxableAmount),
        gstRate: isNoTax ? 0 : toNumber(it.gstRate),
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        taxAmount: taxAmt,
        totalAmount: round2(toNumber(it.taxableAmount) + taxAmt),
        sortOrder: idx,
      };
    });

    const finalTax = round2(cgstSum + sgstSum + igstSum);
    const totalAmt = Math.round(toNumber(est.taxableAmount) + finalTax);

    const invoice = await prisma.invoice.create({
      data: {
        firmId,
        billingEntityId: entity.id,
        invoiceNumber,
        invoiceType: "TAX_INVOICE",
        financialYear: fy,
        invoiceDate: invDate,
        dueDate,
        clientId: clientSnap.clientId,
        clientName: clientSnap.clientName,
        clientGstin: clientSnap.clientGstin,
        clientPan: clientSnap.clientPan,
        clientAddress: clientSnap.clientAddress,
        clientState: clientSnap.clientState,
        clientGroupId: clientSnap.clientGroupId,
        isDirectBill: false,
        segment: est.segment,
        subtotal: toNumber(est.subtotal),
        discountAmount: toNumber(est.discountAmount),
        taxableAmount: toNumber(est.taxableAmount),
        cgstAmount: round2(cgstSum),
        sgstAmount: round2(sgstSum),
        igstAmount: round2(igstSum),
        taxAmount: finalTax,
        roundOff: round2(totalAmt - (toNumber(est.taxableAmount) + finalTax)),
        totalAmount: totalAmt,
        status: "ISSUED",
        notes: est.notes,
        createdById: user.id,
        items: { create: invItems },
      },
    });

    await prisma.serviceEstimate.update({
      where: { id: est.id },
      data: { status: "CONVERTED", convertedInvoiceId: invoice.id },
    });

    await logFinancialAudit({
      firmId,
      entityType: "INVOICE",
      entityId: invoice.id,
      action: "CREATE",
      summary: `Converted Estimate ${est.estimateNumber} to Invoice ${invoice.invoiceNumber} (₹${totalAmt})`,
      performedById: user.id,
      performedByName: user.name,
    });

    return NextResponse.json({ invoice, estimateId: est.id }, { status: 201 });
  }

  // Create new Service Estimate
  const parsed = createEstimateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const entity = data.billingEntityId
    ? await prisma.billingEntity.findFirst({
        where: { id: data.billingEntityId, firmId, isActive: true },
      })
    : await ensureDefaultBillingEntity(firmId, user.id);

  if (!entity) {
    return NextResponse.json({ error: "Billing entity not found." }, { status: 404 });
  }

  const clientSnap = await resolveClientSnapshot(firmId, data.clientId);
  const estDate = new Date(data.estimateDate);
  const fy = getFinancialYearForDate(estDate);

  const existingCount = await prisma.serviceEstimate.count({
    where: { firmId, financialYear: fy },
  });
  const estimateNumber = `EST-${fy.replace("-", "")}-${String(existingCount + 1).padStart(4, "0")}`;

  const isNoTax =
    entity.taxRegistrationType === "UNREGISTERED" ||
    entity.taxRegistrationType === "COMPOSITION";

  let subtotal = 0;
  let discount = 0;
  let taxable = 0;
  let tax = 0;
  const items = data.items.map((it, idx) => {
    const calc = computeLineItemTax({
      quantity: it.quantity,
      rate: it.rate,
      discountAmount: it.discountAmount,
      gstRate: isNoTax ? 0 : it.gstRate,
      isInterState: data.isInterState,
    });
    subtotal += calc.lineGross;
    discount += calc.discountAmount;
    taxable += calc.taxableAmount;
    tax += calc.taxAmount;
    return {
      firmId,
      serviceId: it.serviceId || null,
      serviceName: it.serviceName,
      segment: it.segment || data.segment,
      description: it.description || null,
      sacCode: it.sacCode || "998221",
      quantity: round2(it.quantity),
      rate: round2(it.rate),
      discountAmount: calc.discountAmount,
      taxableAmount: calc.taxableAmount,
      gstRate: isNoTax ? 0 : round2(it.gstRate),
      taxAmount: calc.taxAmount,
      totalAmount: calc.totalAmount,
      sortOrder: idx,
    };
  });

  const estimate = await prisma.serviceEstimate.create({
    data: {
      firmId,
      billingEntityId: entity.id,
      estimateNumber,
      financialYear: fy,
      estimateDate: estDate,
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      clientId: clientSnap.clientId,
      clientName: clientSnap.clientName,
      clientGroupId: clientSnap.clientGroupId,
      segment: data.segment,
      subtotal: round2(subtotal),
      discountAmount: round2(discount),
      taxableAmount: round2(taxable),
      taxAmount: round2(tax),
      totalAmount: round2(taxable + tax),
      status: "SENT",
      notes: data.notes || null,
      createdById: user.id,
      items: { create: items },
    },
    include: { items: true },
  });

  await logFinancialAudit({
    firmId,
    entityType: "ESTIMATE",
    entityId: estimate.id,
    action: "CREATE",
    summary: `Created Service Estimate ${estimate.estimateNumber} for ${clientSnap.clientName} (₹${round2(taxable + tax)})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ estimate }, { status: 201 });
}
