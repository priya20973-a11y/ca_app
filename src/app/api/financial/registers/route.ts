import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { ClientServiceModel, ServiceModel, UserModel } from "@/models";
import { TaskModel, TaskTimeLogModel } from "@/models/task-models";
import {
  getFinancialYearForDate,
  round2,
  toNumber,
} from "@/lib/financial-constants";
import {
  computeFinancialReportFromDataset,
  loadFirmFinancialDataset,
} from "@/lib/financial-engine";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const reportType = searchParams.get("reportType") || "bill_register";
  const financialYear =
    searchParams.get("financialYear") || getFinancialYearForDate(new Date());
  const billingEntityId = searchParams.get("billingEntityId") || undefined;
  const branchName = searchParams.get("branchName") || undefined;
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;

  if (reportType === "bill_register") {
    const invoices = await prisma.invoice.findMany({
      where: {
        firmId,
        financialYear,
        ...(billingEntityId ? { billingEntityId } : {}),
        ...(dateFrom || dateTo
          ? {
              invoiceDate: {
                ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
                ...(dateTo
                  ? { lte: new Date(new Date(dateTo).setHours(23, 59, 59, 999)) }
                  : {}),
              },
            }
          : {}),
      },
      include: {
        billingEntity: { select: { id: true, name: true, code: true, branchName: true } },
        receiptAllocations: true,
        advanceAdjustments: true,
      },
      orderBy: { invoiceDate: "desc" },
    });

    const filtered = branchName
      ? invoices.filter(
          (i) => (i.billingEntity.branchName || "").toLowerCase() === branchName.toLowerCase()
        )
      : invoices;

    const rows = filtered.map((inv) => {
      const total = toNumber(inv.totalAmount);
      const cost = toNumber(inv.costAmount);
      const taxable = toNumber(inv.taxableAmount);
      const paid = round2(
        inv.receiptAllocations.reduce((s, a) => s + toNumber(a.totalAllocated), 0) +
          inv.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0)
      );
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate.toISOString(),
        clientName: inv.clientName,
        billingEntity: inv.billingEntity.name,
        branchName: inv.billingEntity.branchName || "Main",
        segment: inv.segment,
        taxableAmount: taxable,
        taxAmount: toNumber(inv.taxAmount),
        totalAmount: total,
        paidAmount: paid,
        outstanding: round2(Math.max(0, total - paid)),
        costAmount: cost,
        profitLoss: round2(taxable - cost),
        status: inv.status,
        sentStatus: inv.sentStatus,
      };
    });

    const summary = {
      count: rows.length,
      taxableTotal: round2(rows.reduce((s, r) => s + r.taxableAmount, 0)),
      taxTotal: round2(rows.reduce((s, r) => s + r.taxAmount, 0)),
      grandTotal: round2(rows.reduce((s, r) => s + r.totalAmount, 0)),
      costTotal: round2(rows.reduce((s, r) => s + r.costAmount, 0)),
      profitLossTotal: round2(rows.reduce((s, r) => s + r.profitLoss, 0)),
    };

    return NextResponse.json({ reportType, rows, summary });
  }

  if (reportType === "receipt_register") {
    const receipts = await prisma.receipt.findMany({
      where: {
        firmId,
        financialYear,
        ...(billingEntityId ? { billingEntityId } : {}),
      },
      include: {
        billingEntity: { select: { id: true, name: true, branchName: true } },
      },
      orderBy: { receiptDate: "desc" },
    });

    const rows = receipts.map((r) => ({
      id: r.id,
      receiptNumber: r.receiptNumber,
      receiptDate: r.receiptDate.toISOString(),
      clientName: r.clientName,
      billingEntity: r.billingEntity.name,
      branchName: r.billingEntity.branchName || "Main",
      receiptType: r.receiptType,
      paymentMode: r.paymentMode,
      amountReceived: toNumber(r.amountReceived),
      tdsAmount: toNumber(r.tdsAmount),
      discountAllowed: toNumber(r.discountAllowed),
      totalSettlement: toNumber(r.totalSettlement),
      referenceNo: r.referenceNo || "-",
    }));

    const modeSummary: Record<string, number> = {};
    for (const r of rows) {
      modeSummary[r.paymentMode] = round2((modeSummary[r.paymentMode] || 0) + r.amountReceived);
    }

    return NextResponse.json({
      reportType,
      rows,
      summary: {
        count: rows.length,
        totalReceived: round2(rows.reduce((s, r) => s + r.amountReceived, 0)),
        totalTds: round2(rows.reduce((s, r) => s + r.tdsAmount, 0)),
        totalDiscount: round2(rows.reduce((s, r) => s + r.discountAllowed, 0)),
        modeSummary,
      },
    });
  }

  if (reportType === "note_register") {
    const notes = await prisma.debitCreditNote.findMany({
      where: {
        firmId,
        financialYear,
        ...(billingEntityId ? { billingEntityId } : {}),
      },
      include: {
        billingEntity: { select: { name: true } },
        invoice: { select: { invoiceNumber: true } },
      },
      orderBy: { noteDate: "desc" },
    });
    return NextResponse.json({
      reportType,
      rows: notes.map((n) => ({
        id: n.id,
        noteNumber: n.noteNumber,
        noteType: n.noteType,
        noteDate: n.noteDate.toISOString(),
        clientName: n.clientName,
        billingEntity: n.billingEntity.name,
        invoiceNumber: n.invoice?.invoiceNumber || "-",
        segment: n.segment,
        amountExclTax: toNumber(n.amountExclTax),
        taxAmount: toNumber(n.taxAmount),
        totalAmount: toNumber(n.totalAmount),
        reason: n.reason,
      })),
    });
  }

  if (reportType === "narration_segment") {
    // Segment-wise revenue by invoice item narration (supporting multiple segments within one invoice)
    const items = await prisma.invoiceItem.findMany({
      where: {
        firmId,
        invoice: {
          financialYear,
          status: { notIn: ["CANCELLED", "DRAFT"] },
          ...(billingEntityId ? { billingEntityId } : {}),
        },
      },
      include: {
        invoice: { select: { invoiceNumber: true, clientName: true, invoiceDate: true } },
      },
    });

    const segMap = new Map<
      string,
      { segment: string; lineCount: number; taxableAmount: number; taxAmount: number; totalAmount: number }
    >();
    for (const it of items) {
      const seg = it.segment || "General";
      if (!segMap.has(seg)) {
        segMap.set(seg, { segment: seg, lineCount: 0, taxableAmount: 0, taxAmount: 0, totalAmount: 0 });
      }
      const row = segMap.get(seg)!;
      row.lineCount += 1;
      row.taxableAmount = round2(row.taxableAmount + toNumber(it.taxableAmount));
      row.taxAmount = round2(row.taxAmount + toNumber(it.taxAmount));
      row.totalAmount = round2(row.totalAmount + toNumber(it.totalAmount));
    }
    return NextResponse.json({
      reportType,
      rows: Array.from(segMap.values()).sort((a, b) => b.totalAmount - a.totalAmount),
    });
  }

  if (reportType === "net_outstanding") {
    const dataset = await loadFirmFinancialDataset(firmId);
    const report = computeFinancialReportFromDataset(dataset, {
      financialYear,
      billingEntityId,
    });
    return NextResponse.json({
      reportType,
      rows: report.topOutstandingClients,
      summary: {
        netOutstandingBeforeAdvance: report.summary.netOutstandingBeforeAdvance,
        unappliedAdvance: report.reconciliation.unappliedAdvanceLiability,
        netOutstandingAfterAdvance: report.summary.netOutstandingAfterAdvance,
      },
    });
  }

  if (reportType === "unbilled_tasks") {
    // Filter up to 5 financial years & 10 task types
    const fyList = (searchParams.get("financialYears") || financialYear)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    const taskTypeList = (searchParams.get("taskTypes") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    await connectDB();
    const firmObjId = new mongoose.Types.ObjectId(firmId);
    const [tasks, timeLogs, services, clientServices, invoices, overrides] =
      await Promise.all([
        TaskModel.find({
          firmId,
          ...(taskTypeList.length ? { serviceId: { $in: taskTypeList } } : {}),
        })
          .sort({ dueDate: -1 })
          .limit(300)
          .lean(),
        TaskTimeLogModel.find({ firmId }).lean(),
        ServiceModel.find({ firmId: firmObjId }).lean(),
        ClientServiceModel.find({ firmId: firmObjId }).lean(),
        prisma.invoice.findMany({
          where: { firmId, status: { not: "CANCELLED" }, taskId: { not: null } },
          select: { taskId: true },
        }),
        prisma.taskBillingOverride.findMany({ where: { firmId } }),
      ]);

    const billedTaskIds = new Set(invoices.map((i) => i.taskId!));
    const overrideMap = new Map(overrides.map((o) => [o.taskId, o]));
    const svcMap = new Map(services.map((s) => [s._id.toString(), s]));

    const secondsByTask = new Map<string, number>();
    for (const log of timeLogs) {
      secondsByTask.set(
        log.taskId,
        (secondsByTask.get(log.taskId) || 0) + (log.durationSeconds || 0)
      );
    }

    const staffIds = Array.from(
      new Set(
        tasks
          .map((t) => t.assignedStaffId)
          .filter((id): id is string => Boolean(id && mongoose.isValidObjectId(id)))
      )
    );
    const staffDocs = staffIds.length
      ? await UserModel.find({
          _id: { $in: staffIds.map((id) => new mongoose.Types.ObjectId(id)) },
        })
          .select("_id name")
          .lean()
      : [];
    const staffMap = new Map(staffDocs.map((u) => [u._id.toString(), u.name]));

    const rows = tasks
      .map((t) => {
        const id = t._id.toString();
        const fy = getFinancialYearForDate(t.dueDate);
        if (billedTaskIds.has(id)) return null;
        if (fyList.length && !fyList.includes(fy)) return null;

        const ov = overrideMap.get(id);
        if (ov?.isFreeOfCharge) return null;

        const staffHours = round2((secondsByTask.get(id) || 0) / 3600);
        const mappedFee =
          clientServices.find(
            (cs) =>
              cs.clientId.toString() === t.clientId &&
              cs.serviceId.toString() === t.serviceId
          )?.fees ?? 0;
        const expectedFee = mappedFee || svcMap.get(t.serviceId)?.defaultFees || 0;
        const hourlyRate = ov ? toNumber(ov.hourlyRate) : 500;
        const billableCost =
          ov && toNumber(ov.billableCost) > 0
            ? toNumber(ov.billableCost)
            : round2(staffHours * hourlyRate);
        const projectedProfit = round2(expectedFee - billableCost);

        return {
          taskId: id,
          taskCode: t.taskCode,
          title: t.title,
          clientName: t.clientName,
          serviceId: t.serviceId,
          serviceName: t.serviceName,
          financialYear: fy,
          status: t.status,
          staffInCharge: t.assignedStaffId
            ? staffMap.get(t.assignedStaffId) || "Staff"
            : "Unassigned",
          staffHours,
          billableCost,
          expectedFee,
          projectedProfit,
        };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    return NextResponse.json({
      reportType,
      rows,
      availableTaskTypes: services.map((s) => ({ id: s._id.toString(), name: s.name })),
    });
  }

  return NextResponse.json({ error: "Unknown reportType" }, { status: 400 });
}
