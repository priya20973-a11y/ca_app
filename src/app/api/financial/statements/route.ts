import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, UserModel } from "@/models";
import { TaskModel, TaskStatus } from "@/models/task-models";
import {
  getFinancialYearBounds,
  getFinancialYearForDate,
  round2,
  toNumber,
} from "@/lib/financial-constants";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const clientGroupId = searchParams.get("clientGroupId") || "";
  const clientId = searchParams.get("clientId") || "";
  const billingEntityId = searchParams.get("billingEntityId") || "";
  const financialYear =
    searchParams.get("financialYear") || getFinancialYearForDate(new Date());
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";

  if (!clientGroupId && !clientId) {
    return NextResponse.json(
      { error: "Please select a Client or Client Group." },
      { status: 400 }
    );
  }

  const { startDate: fyStart, endDate: fyEnd } = getFinancialYearBounds(financialYear);
  const fromDate = dateFrom ? new Date(dateFrom) : fyStart;
  const toDate = dateTo
    ? new Date(new Date(dateTo).setHours(23, 59, 59, 999))
    : fyEnd;

  // Resolve all clientIds in scope
  let targetClientIds: string[] = [];
  let accountTitle = "";
  let groupInfo: { id: string; name: string; code: string } | null = null;

  if (clientGroupId) {
    const grp = await prisma.clientGroup.findFirst({
      where: { id: clientGroupId, firmId },
      include: { members: true },
    });
    if (!grp) {
      return NextResponse.json({ error: "Client group not found." }, { status: 404 });
    }
    groupInfo = { id: grp.id, name: grp.name, code: grp.code };
    accountTitle = `${grp.name} (${grp.code})`;
    targetClientIds = grp.members.map((m) => m.clientId);
  } else if (clientId) {
    targetClientIds = [clientId];
  }

  await connectDB();
  const clientDocs = targetClientIds.length
    ? await ClientModel.find({
        _id: {
          $in: targetClientIds
            .filter((id) => mongoose.isValidObjectId(id))
            .map((id) => new mongoose.Types.ObjectId(id)),
        },
        firmId: new mongoose.Types.ObjectId(firmId),
      })
        .select("_id name clientId gstin pan mobile email")
        .lean()
    : [];

  if (!accountTitle) {
    accountTitle = clientDocs[0]?.name || "Client Account";
  }

  const scopeWhere = {
    firmId,
    ...(targetClientIds.length ? { clientId: { in: targetClientIds } } : {}),
    ...(billingEntityId ? { billingEntityId } : {}),
  };

  const [
    openings,
    invoices,
    notes,
    receipts,
    adjustments,
    estimates,
    expenses,
    taskOverrides,
    mongoTasks,
  ] = await Promise.all([
    prisma.openingBalance.findMany({
      where: { ...scopeWhere, financialYear },
      include: { billingEntity: { select: { id: true, name: true, code: true } } },
    }),
    prisma.invoice.findMany({
      where: { ...scopeWhere, status: { notIn: ["CANCELLED", "DRAFT"] } },
      include: {
        billingEntity: { select: { id: true, name: true, code: true } },
        debitCreditNotes: true,
        receiptAllocations: true,
        advanceAdjustments: true,
      },
      orderBy: { invoiceDate: "asc" },
    }),
    prisma.debitCreditNote.findMany({
      where: scopeWhere,
      include: { billingEntity: { select: { id: true, name: true, code: true } } },
      orderBy: { noteDate: "asc" },
    }),
    prisma.receipt.findMany({
      where: scopeWhere,
      include: {
        billingEntity: { select: { id: true, name: true, code: true } },
        advanceAdjustments: true,
      },
      orderBy: { receiptDate: "asc" },
    }),
    prisma.advanceAdjustment.findMany({
      where: {
        firmId,
        ...(targetClientIds.length ? { clientId: { in: targetClientIds } } : {}),
      },
      include: { invoice: { select: { invoiceNumber: true, billingEntityId: true } } },
      orderBy: { adjustmentDate: "asc" },
    }),
    prisma.serviceEstimate.findMany({
      where: {
        ...scopeWhere,
        status: { in: ["DRAFT", "SENT", "ACCEPTED"] },
      },
      orderBy: { estimateDate: "desc" },
    }),
    prisma.clientExpense.findMany({
      where: scopeWhere,
      orderBy: { expenseDate: "desc" },
    }),
    prisma.taskBillingOverride.findMany({
      where: { firmId },
    }),
    targetClientIds.length
      ? TaskModel.find({
          firmId,
          clientId: { $in: targetClientIds },
        })
          .sort({ dueDate: 1 })
          .lean()
      : Promise.resolve([]),
  ]);

  // Resolve staff names for tasks
  const staffIds = Array.from(
    new Set(
      mongoTasks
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
  const staffNameMap = new Map(staffDocs.map((u) => [u._id.toString(), u.name]));

  // Build Running Account Statement Ledger
  type LedgerEntry = {
    id: string;
    date: string;
    refNo: string;
    type: string;
    clientName: string;
    billingEntity: string;
    particulars: string;
    debit: number;
    credit: number;
    runningBalance: number;
  };

  const rawEntries: Omit<LedgerEntry, "runningBalance">[] = [];

  for (const ob of openings) {
    if (ob.balanceType === "ADVANCE_RECEIPT") continue;
    rawEntries.push({
      id: `ob-${ob.id}`,
      date: ob.asOfDate.toISOString(),
      refNo: ob.referenceNo || "OPENING",
      type: ob.balanceType === "INVOICED_DUE" ? "Opening Invoiced" : "Opening Billless",
      clientName: ob.clientName,
      billingEntity: ob.billingEntity.name,
      particulars: ob.notes || `Opening Balance (${ob.balanceType})`,
      debit: round2(toNumber(ob.amount)),
      credit: 0,
    });
  }

  for (const inv of invoices) {
    if (inv.invoiceDate < fromDate || inv.invoiceDate > toDate) continue;
    rawEntries.push({
      id: `inv-${inv.id}`,
      date: inv.invoiceDate.toISOString(),
      refNo: inv.invoiceNumber,
      type: inv.isDirectBill ? "Direct Bill" : "Tax Invoice",
      clientName: inv.clientName,
      billingEntity: inv.billingEntity.name,
      particulars: `${inv.segment}${inv.taskCode ? ` (${inv.taskCode})` : ""}`,
      debit: round2(toNumber(inv.totalAmount)),
      credit: 0,
    });
  }

  for (const n of notes) {
    if (n.noteDate < fromDate || n.noteDate > toDate) continue;
    const isDebit = n.noteType === "DEBIT_NOTE";
    rawEntries.push({
      id: `note-${n.id}`,
      date: n.noteDate.toISOString(),
      refNo: n.noteNumber,
      type: isDebit ? "Debit Note" : "Credit Note",
      clientName: n.clientName,
      billingEntity: n.billingEntity.name,
      particulars: n.reason,
      debit: isDebit ? round2(toNumber(n.totalAmount)) : 0,
      credit: isDebit ? 0 : round2(toNumber(n.totalAmount)),
    });
  }

  for (const r of receipts) {
    if (r.receiptDate < fromDate || r.receiptDate > toDate) continue;
    if (r.receiptType === "ADVANCE_RECEIPT") continue;
    const totalSettled = round2(toNumber(r.totalSettlement));
    rawEntries.push({
      id: `rcp-${r.id}`,
      date: r.receiptDate.toISOString(),
      refNo: r.receiptNumber,
      type: r.receiptType === "DIRECT_RECEIPT" ? "Direct Receipt" : "Receipt",
      clientName: r.clientName,
      billingEntity: r.billingEntity.name,
      particulars: `${r.paymentMode}${toNumber(r.tdsAmount) > 0 ? ` (TDS ₹${toNumber(r.tdsAmount)})` : ""}${toNumber(r.discountAllowed) > 0 ? ` (Disc ₹${toNumber(r.discountAllowed)})` : ""}`,
      debit: 0,
      credit: totalSettled,
    });
  }

  for (const adj of adjustments) {
    if (adj.adjustmentDate < fromDate || adj.adjustmentDate > toDate) continue;
    if (billingEntityId && adj.invoice.billingEntityId !== billingEntityId) continue;
    rawEntries.push({
      id: `adj-${adj.id}`,
      date: adj.adjustmentDate.toISOString(),
      refNo: adj.invoice.invoiceNumber,
      type: "Advance Adjusted",
      clientName: accountTitle,
      billingEntity: "-",
      particulars: adj.notes || `Advance settled against ${adj.invoice.invoiceNumber}`,
      debit: 0,
      credit: round2(toNumber(adj.adjustedAmount)),
    });
  }

  rawEntries.sort((a, b) => a.date.localeCompare(b.date));
  let balance = 0;
  const ledger: LedgerEntry[] = rawEntries.map((e) => {
    balance = round2(balance + e.debit - e.credit);
    return { ...e, runningBalance: balance };
  });

  // Unpaid Bills
  const unpaidBills = invoices
    .map((inv) => {
      let dn = 0;
      let cn = 0;
      for (const n of inv.debitCreditNotes) {
        if (n.noteType === "DEBIT_NOTE") dn += toNumber(n.totalAmount);
        else cn += toNumber(n.totalAmount);
      }
      const net = round2(toNumber(inv.totalAmount) + dn - cn);
      const paid = round2(
        inv.receiptAllocations.reduce((s, a) => s + toNumber(a.totalAllocated), 0) +
          inv.advanceAdjustments.reduce((s, a) => s + toNumber(a.adjustedAmount), 0)
      );
      const due = round2(Math.max(0, net - paid));
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        invoiceDate: inv.invoiceDate.toISOString(),
        dueDate: inv.dueDate.toISOString(),
        clientName: inv.clientName,
        billingEntity: inv.billingEntity.name,
        segment: inv.segment,
        netBilled: net,
        paidAmount: paid,
        outstandingAmount: due,
        status: inv.status,
      };
    })
    .filter((i) => i.outstandingAmount > 0.01);

  // Collection Breakdown (Cash, Cheque, Bank Transfer, UPI/Other, TDS)
  const fyReceipts = receipts.filter(
    (r) => r.receiptDate >= fromDate && r.receiptDate <= toDate
  );
  const collectionBreakdown = {
    cash: 0,
    cheque: 0,
    bankTransfer: 0,
    upiCardOther: 0,
    tds: 0,
    discountAllowed: 0,
    totalCollection: 0,
  };
  for (const r of fyReceipts) {
    collectionBreakdown.tds = round2(collectionBreakdown.tds + toNumber(r.tdsAmount));
    if (r.receiptType === "ADVANCE_RECEIPT") continue;
    const amt = toNumber(r.amountReceived);
    collectionBreakdown.discountAllowed = round2(
      collectionBreakdown.discountAllowed + toNumber(r.discountAllowed)
    );
    if (r.paymentMode === "CASH") {
      collectionBreakdown.cash = round2(collectionBreakdown.cash + amt);
    } else if (r.paymentMode === "CHEQUE") {
      collectionBreakdown.cheque = round2(collectionBreakdown.cheque + amt);
    } else if (r.paymentMode === "BANK_TRANSFER") {
      collectionBreakdown.bankTransfer = round2(collectionBreakdown.bankTransfer + amt);
    } else {
      collectionBreakdown.upiCardOther = round2(collectionBreakdown.upiCardOther + amt);
    }
  }
  collectionBreakdown.totalCollection = round2(
    collectionBreakdown.cash +
      collectionBreakdown.cheque +
      collectionBreakdown.bankTransfer +
      collectionBreakdown.upiCardOther +
      collectionBreakdown.tds
  );

  // Advance Receipts with settled & unapplied balances
  const advances = [
    ...openings
      .filter((o) => o.balanceType === "ADVANCE_RECEIPT")
      .map((o) => {
        const total = toNumber(o.amount);
        const settled = adjustments
          .filter((a) => a.openingAdvanceId === o.id)
          .reduce((s, a) => s + toNumber(a.adjustedAmount), 0);
        return {
          id: o.id,
          referenceNo: o.referenceNo || "OPENING-ADV",
          date: o.asOfDate.toISOString(),
          clientName: o.clientName,
          billingEntity: o.billingEntity.name,
          totalAmount: round2(total),
          settledAmount: round2(settled),
          unappliedAmount: round2(Math.max(0, total - settled)),
        };
      }),
    ...receipts
      .filter((r) => r.receiptType === "ADVANCE_RECEIPT")
      .map((r) => {
        const total = toNumber(r.amountReceived) + toNumber(r.tdsAmount);
        const settled = r.advanceAdjustments.reduce(
          (s, a) => s + toNumber(a.adjustedAmount),
          0
        );
        return {
          id: r.id,
          referenceNo: r.receiptNumber,
          date: r.receiptDate.toISOString(),
          clientName: r.clientName,
          billingEntity: r.billingEntity.name,
          totalAmount: round2(total),
          settledAmount: round2(settled),
          unappliedAmount: round2(Math.max(0, total - settled)),
        };
      }),
  ];

  // Open Tasks & Free-of-charge tasks
  const overrideMap = new Map(taskOverrides.map((o) => [o.taskId, o]));
  const openTasks = mongoTasks
    .filter((t) => t.status !== TaskStatus.COMPLETED)
    .map((t) => ({
      id: t._id.toString(),
      taskCode: t.taskCode,
      title: t.title,
      clientName: t.clientName,
      serviceName: t.serviceName,
      status: t.status,
      dueDate: t.dueDate.toISOString(),
      staffInCharge: t.assignedStaffId
        ? staffNameMap.get(t.assignedStaffId) || "Assigned Staff"
        : "Unassigned",
      isFreeOfCharge: overrideMap.get(t._id.toString())?.isFreeOfCharge ?? false,
    }));

  const freeTasks = mongoTasks
    .filter((t) => overrideMap.get(t._id.toString())?.isFreeOfCharge)
    .map((t) => {
      const ov = overrideMap.get(t._id.toString())!;
      return {
        id: t._id.toString(),
        taskCode: t.taskCode,
        title: t.title,
        clientName: t.clientName,
        serviceName: t.serviceName,
        status: t.status,
        freeReason: ov.freeReason || "Complimentary / Free of charge",
        staffInCharge: t.assignedStaffId
          ? staffNameMap.get(t.assignedStaffId) || "Assigned Staff"
          : "Unassigned",
      };
    });

  // Analytics for charts (monthly billing vs collection)
  const monthlyMap = new Map<string, { month: string; billing: number; collection: number }>();
  for (const inv of invoices) {
    if (inv.invoiceDate < fromDate || inv.invoiceDate > toDate) continue;
    const key = inv.invoiceDate.toISOString().slice(0, 7);
    if (!monthlyMap.has(key)) monthlyMap.set(key, { month: key, billing: 0, collection: 0 });
    monthlyMap.get(key)!.billing = round2(
      monthlyMap.get(key)!.billing + toNumber(inv.totalAmount)
    );
  }
  for (const r of fyReceipts) {
    if (r.receiptType === "ADVANCE_RECEIPT") continue;
    const key = r.receiptDate.toISOString().slice(0, 7);
    if (!monthlyMap.has(key)) monthlyMap.set(key, { month: key, billing: 0, collection: 0 });
    monthlyMap.get(key)!.collection = round2(
      monthlyMap.get(key)!.collection + toNumber(r.amountReceived) + toNumber(r.tdsAmount)
    );
  }

  return NextResponse.json({
    accountTitle,
    groupInfo,
    clients: clientDocs.map((c) => ({
      id: c._id.toString(),
      clientId: c.clientId,
      name: c.name,
      gstin: c.gstin,
      pan: c.pan,
      mobile: c.mobile,
      email: c.email,
    })),
    financialYear,
    closingBalance: balance,
    ledger,
    unpaidBills,
    collectionBreakdown,
    directBills: invoices
      .filter((i) => i.isDirectBill && i.invoiceDate >= fromDate && i.invoiceDate <= toDate)
      .map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        date: i.invoiceDate.toISOString(),
        clientName: i.clientName,
        totalAmount: toNumber(i.totalAmount),
      })),
    directReceipts: fyReceipts
      .filter((r) => r.receiptType === "DIRECT_RECEIPT")
      .map((r) => ({
        id: r.id,
        receiptNumber: r.receiptNumber,
        date: r.receiptDate.toISOString(),
        clientName: r.clientName,
        paymentMode: r.paymentMode,
        amountReceived: toNumber(r.amountReceived),
        tdsAmount: toNumber(r.tdsAmount),
      })),
    advances,
    unbilledEstimates: estimates.map((e) => ({
      ...e,
      totalAmount: toNumber(e.totalAmount),
    })),
    expenses: expenses.map((ex) => ({
      ...ex,
      amount: toNumber(ex.amount),
    })),
    openTasks,
    freeTasks,
    analytics: {
      monthlyTrend: Array.from(monthlyMap.values()).sort((a, b) =>
        a.month.localeCompare(b.month)
      ),
    },
  });
}
