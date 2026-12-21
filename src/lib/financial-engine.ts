import { prisma } from "@/lib/prisma";
import {
  FinancialCardKey,
  getFinancialYearBounds,
  round2,
  toNumber,
} from "@/lib/financial-constants";

export interface FinancialFilters {
  financialYear: string;
  billingEntityId?: string;
  clientId?: string;
  clientGroupId?: string;
  dateFrom?: string;
  dateTo?: string;
  includeOlderBillsSegment?: boolean;
}

export interface EngineBillingEntity {
  id: string;
  name: string;
  code: string;
}

export interface EngineClientGroup {
  id: string;
  name: string;
  code: string;
}

export interface EngineClientGroupMember {
  clientId: string;
  clientName: string;
  clientGroupId: string;
}

export interface EngineOpeningBalance {
  id: string;
  financialYear: string;
  billingEntityId: string;
  clientId: string;
  clientName: string;
  clientGroupId: string | null;
  balanceType: "INVOICED_DUE" | "BILLLESS_DUE" | "ADVANCE_RECEIPT";
  amount: number;
  asOfDate: Date;
  referenceNo: string | null;
  notes: string | null;
}

export interface EngineInvoice {
  id: string;
  billingEntityId: string;
  invoiceNumber: string;
  invoiceType: "TAX_INVOICE" | "DIRECT_BILL";
  financialYear: string;
  invoiceDate: Date;
  dueDate: Date;
  clientId: string;
  clientName: string;
  clientGroupId: string | null;
  isDirectBill: boolean;
  segment: string;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
  status: string;
}

export interface EngineDebitCreditNote {
  id: string;
  billingEntityId: string;
  noteNumber: string;
  noteType: "DEBIT_NOTE" | "CREDIT_NOTE";
  financialYear: string;
  noteDate: Date;
  invoiceId: string | null;
  clientId: string;
  clientName: string;
  clientGroupId: string | null;
  segment: string;
  amountExclTax: number;
  taxAmount: number;
  totalAmount: number;
  reason: string;
}

export interface EngineReceiptAllocation {
  id: string;
  receiptId: string;
  invoiceId: string | null;
  debitNoteId: string | null;
  openingBalanceId: string | null;
  allocatedAmount: number;
  tdsAllocated: number;
  discountAllocated: number;
  totalAllocated: number;
}

export interface EngineReceipt {
  id: string;
  billingEntityId: string;
  receiptNumber: string;
  financialYear: string;
  receiptDate: Date;
  clientId: string;
  clientName: string;
  clientGroupId: string | null;
  receiptType:
    | "INVOICE_RECEIPT"
    | "DIRECT_RECEIPT"
    | "BILLLESS_OPENING_RECEIPT"
    | "ADVANCE_RECEIPT";
  paymentMode: "CASH" | "BANK_TRANSFER" | "CHEQUE" | "UPI" | "CARD" | "OTHER";
  amountReceived: number;
  tdsAmount: number;
  discountAllowed: number;
  totalSettlement: number;
  referenceNo: string | null;
  allocations: EngineReceiptAllocation[];
}

export interface EngineAdvanceAdjustment {
  id: string;
  financialYear: string;
  adjustmentDate: Date;
  clientId: string;
  clientGroupId: string | null;
  advanceReceiptId: string | null;
  openingAdvanceId: string | null;
  invoiceId: string;
  adjustedAmount: number;
  notes: string | null;
}

export interface FinancialDataset {
  billingEntities: EngineBillingEntity[];
  clientGroups: EngineClientGroup[];
  clientGroupMembers: EngineClientGroupMember[];
  openingBalances: EngineOpeningBalance[];
  invoices: EngineInvoice[];
  debitCreditNotes: EngineDebitCreditNote[];
  receipts: EngineReceipt[];
  advanceAdjustments: EngineAdvanceAdjustment[];
}

export interface SummaryCards {
  openingBalance: number; // 1
  totalBillingForYear: number; // 2
  totalCollectionForYear: number; // 3
  discountAllowed: number; // 4
  creditNotesIssued: number; // 5
  outstandingBeforeAdvance: number; // 6
  openingInvoicedDues: number; // 7
  openingBilllessDues: number; // 8
  collectionAgainstBillless: number; // 9
  billingAndDebitNotes: number; // 10
  directBills: number; // 11
  collectionCurrentYearBills: number; // 12
  collectionEarlierYearBills: number; // 13
  directReceipts: number; // 14
  tdsDeductedByClients: number; // 15
  netOutstandingBeforeAdvance: number; // 16
  openingAdvanceReceipts: number; // 17
  advanceReceiptsTaken: number; // 18
  advanceReceiptsSettled: number; // 19
  netOutstandingAfterAdvance: number; // 20
}

export interface AgeingBucketRow {
  bucket: string;
  count: number;
  amount: number;
}

export interface TopClientRow {
  clientGroupKey: string;
  clientGroupName: string;
  totalBilling: number;
  collection: number;
  outstanding: number;
}

export interface BillingByFirmRow {
  billingEntityId: string;
  firmName: string;
  firmCode: string;
  billsExclTax: number;
  billsTax: number;
  billsTotal: number;
  debitNotesTotal: number;
  creditNotesTotal: number;
  netBilling: number;
}

export interface CollectionByFirmRow {
  billingEntityId: string;
  firmName: string;
  firmCode: string;
  cashCollection: number;
  bankCollection: number;
  tdsCollection: number;
  totalCollection: number;
  advanceCash: number;
  advanceBank: number;
}

export interface SegmentRevenueRow {
  segment: string;
  billsExclTax: number;
  debitNotesExclTax: number;
  tax: number;
  receipts: number;
  receiptTax: number;
  discounts: number;
  creditNotes: number;
  outstanding: number;
}

export interface OlderBillsSegmentRow {
  segment: string;
  receipts: number;
  receiptTax: number;
  cashCollection: number;
  bankCollection: number;
  tdsCollection: number;
  discounts: number;
}

export interface AdvanceByClientGroupRow {
  clientGroupKey: string;
  clientGroupName: string;
  openingAdvance: number;
  advancesReceived: number;
  advancesSettled: number;
  netUnappliedAdvance: number;
}

export interface DrilldownTransactionRow {
  id: string;
  date: string;
  referenceNo: string;
  type: string;
  clientName: string;
  clientGroupName: string;
  billingEntityName: string;
  segment: string;
  amount: number;
  taxAmount?: number;
  tdsAmount?: number;
  discountAmount?: number;
  notes?: string;
}

export interface FinancialReportResult {
  financialYear: string;
  summary: SummaryCards;
  reconciliation: {
    formulaExpectedNetBeforeAdvance: number;
    actualNetBeforeAdvance: number;
    isReconciled: boolean;
    unappliedAdvanceLiability: number;
  };
  ageing: AgeingBucketRow[];
  topOutstandingClients: TopClientRow[];
  billingByFirm: BillingByFirmRow[];
  collectionByFirm: CollectionByFirmRow[];
  segmentRevenueThisYear: SegmentRevenueRow[];
  segmentRevenueOlderBills: OlderBillsSegmentRow[] | null;
  advancesByClientGroup: AdvanceByClientGroupRow[];
}

function resolveGroupKeyAndName(
  clientId: string,
  clientName: string,
  clientGroupId: string | null | undefined,
  groupMap: Map<string, EngineClientGroup>,
  memberMap: Map<string, EngineClientGroupMember>
): { key: string; name: string } {
  const member = memberMap.get(clientId);
  const effectiveGroupId = clientGroupId || member?.clientGroupId || null;
  if (effectiveGroupId && groupMap.has(effectiveGroupId)) {
    const g = groupMap.get(effectiveGroupId)!;
    return { key: `group:${g.id}`, name: g.name };
  }
  return { key: `client:${clientId}`, name: clientName };
}

function inDateRange(d: Date, from?: Date, to?: Date): boolean {
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export function computeFinancialReportFromDataset(
  dataset: FinancialDataset,
  filters: FinancialFilters
): FinancialReportResult {
  const { startDate: fyStart, endDate: fyEnd } = getFinancialYearBounds(
    filters.financialYear
  );
  const filterFrom = filters.dateFrom ? new Date(filters.dateFrom) : fyStart;
  const filterTo = filters.dateTo
    ? new Date(new Date(filters.dateTo).setHours(23, 59, 59, 999))
    : fyEnd;
  const asOfDate = filters.dateTo ? filterTo : new Date();

  const entityMap = new Map(dataset.billingEntities.map((e) => [e.id, e]));
  const groupMap = new Map(dataset.clientGroups.map((g) => [g.id, g]));
  const memberMap = new Map(
    dataset.clientGroupMembers.map((m) => [m.clientId, m])
  );

  const matchesScope = (item: {
    billingEntityId?: string;
    clientId: string;
    clientGroupId?: string | null;
  }) => {
    if (
      filters.billingEntityId &&
      item.billingEntityId &&
      item.billingEntityId !== filters.billingEntityId
    ) {
      return false;
    }
    if (filters.clientId && item.clientId !== filters.clientId) {
      return false;
    }
    if (filters.clientGroupId) {
      const member = memberMap.get(item.clientId);
      const effectiveGroup = item.clientGroupId || member?.clientGroupId || null;
      if (effectiveGroup !== filters.clientGroupId) return false;
    }
    return true;
  };

  // Pre-index invoices & notes
  const validInvoices = dataset.invoices.filter(
    (inv) => inv.status !== "CANCELLED" && inv.status !== "DRAFT" && matchesScope(inv)
  );
  const invoiceMap = new Map(validInvoices.map((i) => [i.id, i]));

  const validNotes = dataset.debitCreditNotes.filter((n) => matchesScope(n));
  const validReceipts = dataset.receipts.filter((r) => matchesScope(r));
  const validOpenings = dataset.openingBalances.filter(
    (o) => o.financialYear === filters.financialYear && matchesScope(o)
  );
  const validAdjustments = dataset.advanceAdjustments.filter((a) => {
    if (filters.clientId && a.clientId !== filters.clientId) return false;
    if (filters.clientGroupId) {
      const member = memberMap.get(a.clientId);
      const effectiveGroup = a.clientGroupId || member?.clientGroupId || null;
      if (effectiveGroup !== filters.clientGroupId) return false;
    }
    if (filters.billingEntityId) {
      const inv = invoiceMap.get(a.invoiceId);
      if (!inv || inv.billingEntityId !== filters.billingEntityId) return false;
    }
    return true;
  });

  // -------------------------------------------------------------------------
  // 1. Opening Balances (Cards 1, 7, 8, 17)
  // -------------------------------------------------------------------------
  // Explicit OpeningBalance rows for this FY
  let openingInvoicedDues = 0;
  let openingBilllessDues = 0;
  let openingAdvanceReceipts = 0;

  const openingById = new Map<string, EngineOpeningBalance>();
  for (const ob of validOpenings) {
    openingById.set(ob.id, ob);
    if (ob.balanceType === "INVOICED_DUE") openingInvoicedDues += ob.amount;
    else if (ob.balanceType === "BILLLESS_DUE") openingBilllessDues += ob.amount;
    else if (ob.balanceType === "ADVANCE_RECEIPT") openingAdvanceReceipts += ob.amount;
  }

  // Also include unpaid balance of prior-FY invoices (invoiceDate < fyStart) at fyStart
  for (const inv of validInvoices) {
    if (inv.invoiceDate >= fyStart) continue;
    let priorNet = inv.totalAmount;
    for (const n of validNotes) {
      if (n.invoiceId === inv.id && n.noteDate < fyStart) {
        if (n.noteType === "DEBIT_NOTE") priorNet += n.totalAmount;
        else priorNet -= n.totalAmount;
      }
    }
    let priorSettled = 0;
    for (const r of validReceipts) {
      if (r.receiptDate >= fyStart) continue;
      for (const alloc of r.allocations) {
        if (alloc.invoiceId === inv.id) priorSettled += alloc.totalAllocated;
      }
    }
    for (const adj of validAdjustments) {
      if (adj.invoiceId === inv.id && adj.adjustmentDate < fyStart) {
        priorSettled += adj.adjustedAmount;
      }
    }
    const unpaidAtStart = Math.max(0, round2(priorNet - priorSettled));
    openingInvoicedDues += unpaidAtStart;
  }

  // Prior-FY unapplied advances at fyStart
  for (const r of validReceipts) {
    if (r.receiptType !== "ADVANCE_RECEIPT" || r.receiptDate >= fyStart) continue;
    const totalAdv = r.amountReceived + r.tdsAmount;
    let adjustedBefore = 0;
    for (const adj of validAdjustments) {
      if (adj.advanceReceiptId === r.id && adj.adjustmentDate < fyStart) {
        adjustedBefore += adj.adjustedAmount;
      }
    }
    openingAdvanceReceipts += Math.max(0, round2(totalAdv - adjustedBefore));
  }

  openingInvoicedDues = round2(openingInvoicedDues);
  openingBilllessDues = round2(openingBilllessDues);
  openingAdvanceReceipts = round2(openingAdvanceReceipts);
  const openingBalance = round2(openingInvoicedDues + openingBilllessDues);

  // -------------------------------------------------------------------------
  // 2. Current Year Billing, Debit Notes, Credit Notes, Direct Bills (Cards 2, 5, 10, 11)
  // -------------------------------------------------------------------------
  const fyInvoices = validInvoices.filter(
    (inv) =>
      inv.financialYear === filters.financialYear &&
      inDateRange(inv.invoiceDate, filterFrom, filterTo)
  );
  const fyDebitNotes = validNotes.filter(
    (n) =>
      n.noteType === "DEBIT_NOTE" &&
      n.financialYear === filters.financialYear &&
      inDateRange(n.noteDate, filterFrom, filterTo)
  );
  const fyCreditNotes = validNotes.filter(
    (n) =>
      n.noteType === "CREDIT_NOTE" &&
      n.financialYear === filters.financialYear &&
      inDateRange(n.noteDate, filterFrom, filterTo)
  );

  const invoicesTotal = round2(
    fyInvoices.reduce((s, i) => s + i.totalAmount, 0)
  );
  const directBills = round2(
    fyInvoices
      .filter((i) => i.isDirectBill || i.invoiceType === "DIRECT_BILL")
      .reduce((s, i) => s + i.totalAmount, 0)
  );
  const debitNotesTotal = round2(
    fyDebitNotes.reduce((s, n) => s + n.totalAmount, 0)
  );
  const creditNotesIssued = round2(
    fyCreditNotes.reduce((s, n) => s + n.totalAmount, 0)
  );

  const billingAndDebitNotes = round2(invoicesTotal + debitNotesTotal);
  const totalBillingForYear = billingAndDebitNotes;

  // -------------------------------------------------------------------------
  // 3. Collections, TDS, Discounts, Advances (Cards 3, 4, 9, 12, 13, 14, 15, 18, 19)
  // -------------------------------------------------------------------------
  const fyReceipts = validReceipts.filter(
    (r) =>
      r.financialYear === filters.financialYear &&
      inDateRange(r.receiptDate, filterFrom, filterTo)
  );

  let collectionAgainstBillless = 0;
  let collectionCurrentYearBills = 0;
  let collectionEarlierYearBills = 0;
  let directReceipts = 0;
  let tdsDeductedByClients = 0;
  let discountAllowed = 0;
  let advanceReceiptsTaken = 0;

  for (const r of fyReceipts) {
    tdsDeductedByClients += r.tdsAmount;

    if (r.receiptType === "ADVANCE_RECEIPT") {
      advanceReceiptsTaken += r.amountReceived + r.tdsAmount;
      continue;
    }

    discountAllowed += r.discountAllowed;
    const collectedFromReceipt = r.amountReceived + r.tdsAmount;

    if (r.receiptType === "DIRECT_RECEIPT") {
      directReceipts += collectedFromReceipt;
      continue;
    }

    if (r.receiptType === "BILLLESS_OPENING_RECEIPT") {
      collectionAgainstBillless += collectedFromReceipt;
      continue;
    }

    // INVOICE_RECEIPT: classify allocations into current-year, earlier-year, billless
    let allocatedCollectedSum = 0;
    for (const alloc of r.allocations) {
      const allocCollected = alloc.allocatedAmount + alloc.tdsAllocated;
      allocatedCollectedSum += allocCollected;

      if (alloc.openingBalanceId) {
        const ob = openingById.get(alloc.openingBalanceId);
        if (ob?.balanceType === "BILLLESS_DUE") {
          collectionAgainstBillless += allocCollected;
        } else {
          collectionEarlierYearBills += allocCollected;
        }
      } else if (alloc.invoiceId) {
        const inv = invoiceMap.get(alloc.invoiceId);
        if (inv && inv.financialYear === filters.financialYear) {
          collectionCurrentYearBills += allocCollected;
        } else {
          collectionEarlierYearBills += allocCollected;
        }
      } else if (alloc.debitNoteId) {
        const dn = validNotes.find((n) => n.id === alloc.debitNoteId);
        if (dn && dn.financialYear === filters.financialYear) {
          collectionCurrentYearBills += allocCollected;
        } else {
          collectionEarlierYearBills += allocCollected;
        }
      }
    }

    // Any unallocated remainder of an INVOICE_RECEIPT counts as direct/on-account receipt
    const remainder = round2(collectedFromReceipt - allocatedCollectedSum);
    if (remainder > 0.01) {
      directReceipts += remainder;
    }
  }

  collectionAgainstBillless = round2(collectionAgainstBillless);
  collectionCurrentYearBills = round2(collectionCurrentYearBills);
  collectionEarlierYearBills = round2(collectionEarlierYearBills);
  directReceipts = round2(directReceipts);
  tdsDeductedByClients = round2(tdsDeductedByClients);
  discountAllowed = round2(discountAllowed);
  advanceReceiptsTaken = round2(advanceReceiptsTaken);

  const totalCollectionForYear = round2(
    collectionAgainstBillless +
      collectionCurrentYearBills +
      collectionEarlierYearBills +
      directReceipts
  );

  const fyAdjustments = validAdjustments.filter(
    (a) =>
      a.financialYear === filters.financialYear &&
      inDateRange(a.adjustmentDate, filterFrom, filterTo)
  );
  const advanceReceiptsSettled = round2(
    fyAdjustments.reduce((s, a) => s + a.adjustedAmount, 0)
  );

  // -------------------------------------------------------------------------
  // 4. Outstanding & Reconciliation (Cards 6, 16, 20)
  // -------------------------------------------------------------------------
  const collectionAgainstBillsAndBillless = round2(
    collectionAgainstBillless +
      collectionCurrentYearBills +
      collectionEarlierYearBills
  );

  const outstandingBeforeAdvance = round2(
    openingBalance +
      totalBillingForYear -
      collectionAgainstBillsAndBillless -
      discountAllowed -
      creditNotesIssued -
      advanceReceiptsSettled
  );

  const netOutstandingBeforeAdvance = round2(
    outstandingBeforeAdvance - directReceipts
  );

  const unappliedAdvanceLiability = round2(
    openingAdvanceReceipts + advanceReceiptsTaken - advanceReceiptsSettled
  );

  const netOutstandingAfterAdvance = round2(
    netOutstandingBeforeAdvance - unappliedAdvanceLiability
  );

  const formulaExpectedNetBeforeAdvance = round2(
    openingBalance +
      totalBillingForYear -
      totalCollectionForYear -
      discountAllowed -
      creditNotesIssued -
      advanceReceiptsSettled
  );

  // -------------------------------------------------------------------------
  // 5. Ageing of Outstanding (Req 21) & Top 20 Outstanding Clients (Req 22)
  // -------------------------------------------------------------------------
  const ageingBuckets: Record<string, { count: number; amount: number }> = {
    "Not Yet Due": { count: 0, amount: 0 },
    "0-30 Days": { count: 0, amount: 0 },
    "31-60 Days": { count: 0, amount: 0 },
    "61-90 Days": { count: 0, amount: 0 },
    "90-180 Days": { count: 0, amount: 0 },
    "Above 180 Days": { count: 0, amount: 0 },
  };

  function classifyAgeing(dueDate: Date): string {
    const diffMs = asOfDate.getTime() - dueDate.getTime();
    const days = Math.floor(diffMs / 86400000);
    if (days <= 0) return "Not Yet Due";
    if (days <= 30) return "0-30 Days";
    if (days <= 60) return "31-60 Days";
    if (days <= 90) return "61-90 Days";
    if (days <= 180) return "90-180 Days";
    return "Above 180 Days";
  }

  const clientGroupTotals = new Map<
    string,
    { name: string; totalBilling: number; collection: number; outstanding: number }
  >();

  const ensureClientGroupEntry = (
    clientId: string,
    clientName: string,
    clientGroupId: string | null | undefined
  ) => {
    const { key, name } = resolveGroupKeyAndName(
      clientId,
      clientName,
      clientGroupId,
      groupMap,
      memberMap
    );
    if (!clientGroupTotals.has(key)) {
      clientGroupTotals.set(key, {
        name,
        totalBilling: 0,
        collection: 0,
        outstanding: 0,
      });
    }
    return clientGroupTotals.get(key)!;
  };

  // Compute open balance of every invoice up to filterTo
  for (const inv of validInvoices) {
    if (inv.invoiceDate > filterTo) continue;
    let debits = 0;
    let credits = 0;
    for (const n of validNotes) {
      if (n.invoiceId === inv.id && n.noteDate <= filterTo) {
        if (n.noteType === "DEBIT_NOTE") debits += n.totalAmount;
        else credits += n.totalAmount;
      }
    }
    let settled = 0;
    for (const r of validReceipts) {
      if (r.receiptDate > filterTo) continue;
      for (const a of r.allocations) {
        if (a.invoiceId === inv.id) settled += a.totalAllocated;
      }
    }
    for (const adj of validAdjustments) {
      if (adj.invoiceId === inv.id && adj.adjustmentDate <= filterTo) {
        settled += adj.adjustedAmount;
      }
    }
    const openAmt = round2(Math.max(0, inv.totalAmount + debits - credits - settled));
    if (openAmt > 0.01) {
      const bucket = classifyAgeing(inv.dueDate);
      ageingBuckets[bucket].count += 1;
      ageingBuckets[bucket].amount = round2(ageingBuckets[bucket].amount + openAmt);
    }

    const cg = ensureClientGroupEntry(inv.clientId, inv.clientName, inv.clientGroupId);
    if (inv.financialYear === filters.financialYear) {
      cg.totalBilling = round2(cg.totalBilling + inv.totalAmount + debits - credits);
    } else if (inv.invoiceDate < fyStart) {
      // prior-year unpaid opening
      cg.totalBilling = round2(cg.totalBilling + openAmt);
    }
    cg.outstanding = round2(cg.outstanding + openAmt);
  }

  // Add explicit opening balances to client group totals & ageing
  for (const ob of validOpenings) {
    if (ob.balanceType === "ADVANCE_RECEIPT") continue;
    let settledOb = 0;
    for (const r of validReceipts) {
      if (r.receiptDate > filterTo) continue;
      for (const a of r.allocations) {
        if (a.openingBalanceId === ob.id) settledOb += a.totalAllocated;
      }
    }
    const openOb = round2(Math.max(0, ob.amount - settledOb));
    if (openOb > 0.01) {
      const bucket = classifyAgeing(ob.asOfDate);
      ageingBuckets[bucket].count += 1;
      ageingBuckets[bucket].amount = round2(ageingBuckets[bucket].amount + openOb);
    }
    const cg = ensureClientGroupEntry(ob.clientId, ob.clientName, ob.clientGroupId);
    cg.totalBilling = round2(cg.totalBilling + ob.amount);
    cg.outstanding = round2(cg.outstanding + openOb);
  }

  // Add FY collections to client group totals (and subtract direct receipts from outstanding)
  for (const r of fyReceipts) {
    if (r.receiptType === "ADVANCE_RECEIPT") continue;
    const cg = ensureClientGroupEntry(r.clientId, r.clientName, r.clientGroupId);
    const collected = r.amountReceived + r.tdsAmount;
    cg.collection = round2(cg.collection + collected);
    if (r.receiptType === "DIRECT_RECEIPT") {
      cg.outstanding = round2(Math.max(0, cg.outstanding - collected));
    }
  }

  const ageing: AgeingBucketRow[] = Object.entries(ageingBuckets).map(
    ([bucket, data]) => ({
      bucket,
      count: data.count,
      amount: round2(data.amount),
    })
  );

  const topOutstandingClients: TopClientRow[] = Array.from(
    clientGroupTotals.entries()
  )
    .map(([key, val]) => ({
      clientGroupKey: key,
      clientGroupName: val.name,
      totalBilling: round2(val.totalBilling),
      collection: round2(val.collection),
      outstanding: round2(val.outstanding),
    }))
    .filter((r) => r.outstanding > 0.01)
    .sort((a, b) => b.outstanding - a.outstanding)
    .slice(0, 20);

  // -------------------------------------------------------------------------
  // 6. Firm-Wise Billing (Req 23) & Collection (Req 24)
  // -------------------------------------------------------------------------
  const billingByFirmMap = new Map<string, BillingByFirmRow>();
  const collectionByFirmMap = new Map<string, CollectionByFirmRow>();

  for (const ent of dataset.billingEntities) {
    if (filters.billingEntityId && ent.id !== filters.billingEntityId) continue;
    billingByFirmMap.set(ent.id, {
      billingEntityId: ent.id,
      firmName: ent.name,
      firmCode: ent.code,
      billsExclTax: 0,
      billsTax: 0,
      billsTotal: 0,
      debitNotesTotal: 0,
      creditNotesTotal: 0,
      netBilling: 0,
    });
    collectionByFirmMap.set(ent.id, {
      billingEntityId: ent.id,
      firmName: ent.name,
      firmCode: ent.code,
      cashCollection: 0,
      bankCollection: 0,
      tdsCollection: 0,
      totalCollection: 0,
      advanceCash: 0,
      advanceBank: 0,
    });
  }

  for (const inv of fyInvoices) {
    const row = billingByFirmMap.get(inv.billingEntityId);
    if (!row) continue;
    row.billsExclTax = round2(row.billsExclTax + inv.taxableAmount);
    row.billsTax = round2(row.billsTax + inv.taxAmount);
    row.billsTotal = round2(row.billsTotal + inv.totalAmount);
  }
  for (const dn of fyDebitNotes) {
    const row = billingByFirmMap.get(dn.billingEntityId);
    if (!row) continue;
    row.debitNotesTotal = round2(row.debitNotesTotal + dn.totalAmount);
  }
  for (const cn of fyCreditNotes) {
    const row = billingByFirmMap.get(cn.billingEntityId);
    if (!row) continue;
    row.creditNotesTotal = round2(row.creditNotesTotal + cn.totalAmount);
  }
  for (const row of billingByFirmMap.values()) {
    row.netBilling = round2(
      row.billsTotal + row.debitNotesTotal - row.creditNotesTotal
    );
  }

  for (const r of fyReceipts) {
    const row = collectionByFirmMap.get(r.billingEntityId);
    if (!row) continue;
    const isCash = r.paymentMode === "CASH";
    if (r.receiptType === "ADVANCE_RECEIPT") {
      if (isCash) row.advanceCash = round2(row.advanceCash + r.amountReceived);
      else row.advanceBank = round2(row.advanceBank + r.amountReceived);
      continue;
    }
    if (isCash) row.cashCollection = round2(row.cashCollection + r.amountReceived);
    else row.bankCollection = round2(row.bankCollection + r.amountReceived);
    row.tdsCollection = round2(row.tdsCollection + r.tdsAmount);
    row.totalCollection = round2(
      row.cashCollection + row.bankCollection + row.tdsCollection
    );
  }

  // -------------------------------------------------------------------------
  // 7. Segment-Wise Revenue This Year (Req 25)
  // -------------------------------------------------------------------------
  const segmentMap = new Map<string, SegmentRevenueRow>();
  const ensureSegment = (seg: string) => {
    const name = seg || "General";
    if (!segmentMap.has(name)) {
      segmentMap.set(name, {
        segment: name,
        billsExclTax: 0,
        debitNotesExclTax: 0,
        tax: 0,
        receipts: 0,
        receiptTax: 0,
        discounts: 0,
        creditNotes: 0,
        outstanding: 0,
      });
    }
    return segmentMap.get(name)!;
  };

  for (const inv of fyInvoices) {
    const seg = ensureSegment(inv.segment);
    seg.billsExclTax = round2(seg.billsExclTax + inv.taxableAmount);
    seg.tax = round2(seg.tax + inv.taxAmount);
    seg.discounts = round2(seg.discounts + inv.discountAmount);
  }
  for (const dn of fyDebitNotes) {
    const seg = ensureSegment(dn.segment);
    seg.debitNotesExclTax = round2(seg.debitNotesExclTax + dn.amountExclTax);
    seg.tax = round2(seg.tax + dn.taxAmount);
  }
  for (const cn of fyCreditNotes) {
    const seg = ensureSegment(cn.segment);
    seg.creditNotes = round2(seg.creditNotes + cn.totalAmount);
  }

  for (const r of fyReceipts) {
    if (r.receiptType === "ADVANCE_RECEIPT") continue;
    for (const alloc of r.allocations) {
      if (!alloc.invoiceId) continue;
      const inv = invoiceMap.get(alloc.invoiceId);
      if (!inv || inv.financialYear !== filters.financialYear) continue;
      const seg = ensureSegment(inv.segment);
      const collected = alloc.allocatedAmount + alloc.tdsAllocated;
      const taxRatio =
        inv.totalAmount > 0 ? inv.taxAmount / inv.totalAmount : 0;
      seg.receipts = round2(seg.receipts + collected);
      seg.receiptTax = round2(seg.receiptTax + collected * taxRatio);
      seg.discounts = round2(seg.discounts + alloc.discountAllocated);
    }
  }

  for (const seg of segmentMap.values()) {
    const totalBilled = round2(
      seg.billsExclTax + seg.debitNotesExclTax + seg.tax
    );
    seg.outstanding = round2(
      Math.max(0, totalBilled - seg.receipts - seg.creditNotes)
    );
  }

  // -------------------------------------------------------------------------
  // 8. Segment-Wise Revenue On Older Bills (Req 26 - On Demand)
  // -------------------------------------------------------------------------
  let segmentRevenueOlderBills: OlderBillsSegmentRow[] | null = null;
  if (filters.includeOlderBillsSegment) {
    const olderMap = new Map<string, OlderBillsSegmentRow>();
    const ensureOlderSeg = (segName: string) => {
      const name = segName || "General";
      if (!olderMap.has(name)) {
        olderMap.set(name, {
          segment: name,
          receipts: 0,
          receiptTax: 0,
          cashCollection: 0,
          bankCollection: 0,
          tdsCollection: 0,
          discounts: 0,
        });
      }
      return olderMap.get(name)!;
    };

    for (const r of fyReceipts) {
      if (r.receiptType === "ADVANCE_RECEIPT") continue;
      const isCash = r.paymentMode === "CASH";
      for (const alloc of r.allocations) {
        if (!alloc.invoiceId) continue;
        const inv = invoiceMap.get(alloc.invoiceId);
        if (!inv || inv.financialYear === filters.financialYear) continue;
        const row = ensureOlderSeg(inv.segment);
        const collected = alloc.allocatedAmount + alloc.tdsAllocated;
        const taxRatio =
          inv.totalAmount > 0 ? inv.taxAmount / inv.totalAmount : 0;
        row.receipts = round2(row.receipts + collected);
        row.receiptTax = round2(row.receiptTax + collected * taxRatio);
        if (isCash) {
          row.cashCollection = round2(row.cashCollection + alloc.allocatedAmount);
        } else {
          row.bankCollection = round2(row.bankCollection + alloc.allocatedAmount);
        }
        row.tdsCollection = round2(row.tdsCollection + alloc.tdsAllocated);
        row.discounts = round2(row.discounts + alloc.discountAllocated);
      }
    }
    segmentRevenueOlderBills = Array.from(olderMap.values()).sort(
      (a, b) => b.receipts - a.receipts
    );
  }

  // -------------------------------------------------------------------------
  // 9. Advance Receipts By Client Group (Req 27)
  // -------------------------------------------------------------------------
  const advGroupMap = new Map<string, AdvanceByClientGroupRow>();
  const ensureAdvGroup = (
    clientId: string,
    clientName: string,
    clientGroupId: string | null | undefined
  ) => {
    const { key, name } = resolveGroupKeyAndName(
      clientId,
      clientName,
      clientGroupId,
      groupMap,
      memberMap
    );
    if (!advGroupMap.has(key)) {
      advGroupMap.set(key, {
        clientGroupKey: key,
        clientGroupName: name,
        openingAdvance: 0,
        advancesReceived: 0,
        advancesSettled: 0,
        netUnappliedAdvance: 0,
      });
    }
    return advGroupMap.get(key)!;
  };

  for (const ob of validOpenings) {
    if (ob.balanceType !== "ADVANCE_RECEIPT") continue;
    const row = ensureAdvGroup(ob.clientId, ob.clientName, ob.clientGroupId);
    row.openingAdvance = round2(row.openingAdvance + ob.amount);
  }
  for (const r of validReceipts) {
    if (r.receiptType !== "ADVANCE_RECEIPT") continue;
    if (r.receiptDate < fyStart) {
      const totalAdv = r.amountReceived + r.tdsAmount;
      const adjBefore = validAdjustments
        .filter((a) => a.advanceReceiptId === r.id && a.adjustmentDate < fyStart)
        .reduce((s, a) => s + a.adjustedAmount, 0);
      const rem = Math.max(0, round2(totalAdv - adjBefore));
      if (rem > 0) {
        const row = ensureAdvGroup(r.clientId, r.clientName, r.clientGroupId);
        row.openingAdvance = round2(row.openingAdvance + rem);
      }
    } else if (
      r.financialYear === filters.financialYear &&
      inDateRange(r.receiptDate, filterFrom, filterTo)
    ) {
      const row = ensureAdvGroup(r.clientId, r.clientName, r.clientGroupId);
      row.advancesReceived = round2(
        row.advancesReceived + r.amountReceived + r.tdsAmount
      );
    }
  }
  for (const adj of fyAdjustments) {
    const inv = invoiceMap.get(adj.invoiceId);
    const row = ensureAdvGroup(
      adj.clientId,
      inv?.clientName || "Client",
      adj.clientGroupId
    );
    row.advancesSettled = round2(row.advancesSettled + adj.adjustedAmount);
  }
  for (const row of advGroupMap.values()) {
    row.netUnappliedAdvance = round2(
      row.openingAdvance + row.advancesReceived - row.advancesSettled
    );
  }

  return {
    financialYear: filters.financialYear,
    summary: {
      openingBalance,
      totalBillingForYear,
      totalCollectionForYear,
      discountAllowed,
      creditNotesIssued,
      outstandingBeforeAdvance,
      openingInvoicedDues,
      openingBilllessDues,
      collectionAgainstBillless,
      billingAndDebitNotes,
      directBills,
      collectionCurrentYearBills,
      collectionEarlierYearBills,
      directReceipts,
      tdsDeductedByClients,
      netOutstandingBeforeAdvance,
      openingAdvanceReceipts,
      advanceReceiptsTaken,
      advanceReceiptsSettled,
      netOutstandingAfterAdvance,
    },
    reconciliation: {
      formulaExpectedNetBeforeAdvance,
      actualNetBeforeAdvance: netOutstandingBeforeAdvance,
      isReconciled:
        Math.abs(formulaExpectedNetBeforeAdvance - netOutstandingBeforeAdvance) < 0.02,
      unappliedAdvanceLiability,
    },
    ageing,
    topOutstandingClients,
    billingByFirm: Array.from(billingByFirmMap.values()),
    collectionByFirm: Array.from(collectionByFirmMap.values()),
    segmentRevenueThisYear: Array.from(segmentMap.values()).sort(
      (a, b) => b.billsExclTax - a.billsExclTax
    ),
    segmentRevenueOlderBills,
    advancesByClientGroup: Array.from(advGroupMap.values()).sort(
      (a, b) => b.netUnappliedAdvance - a.netUnappliedAdvance
    ),
  };
}

/**
 * Generates drill-down transaction rows when the user clicks any of the 20 summary cards.
 */
export function getCardDrilldownRows(
  dataset: FinancialDataset,
  cardKey: FinancialCardKey,
  filters: FinancialFilters
): DrilldownTransactionRow[] {
  const { startDate: fyStart, endDate: fyEnd } = getFinancialYearBounds(
    filters.financialYear
  );
  const filterFrom = filters.dateFrom ? new Date(filters.dateFrom) : fyStart;
  const filterTo = filters.dateTo
    ? new Date(new Date(filters.dateTo).setHours(23, 59, 59, 999))
    : fyEnd;

  const entityMap = new Map(dataset.billingEntities.map((e) => [e.id, e]));
  const groupMap = new Map(dataset.clientGroups.map((g) => [g.id, g]));
  const memberMap = new Map(
    dataset.clientGroupMembers.map((m) => [m.clientId, m])
  );
  const invoiceMap = new Map(dataset.invoices.map((i) => [i.id, i]));

  const matchesScope = (item: {
    billingEntityId?: string;
    clientId: string;
    clientGroupId?: string | null;
  }) => {
    if (
      filters.billingEntityId &&
      item.billingEntityId &&
      item.billingEntityId !== filters.billingEntityId
    ) {
      return false;
    }
    if (filters.clientId && item.clientId !== filters.clientId) return false;
    if (filters.clientGroupId) {
      const member = memberMap.get(item.clientId);
      const effectiveGroup = item.clientGroupId || member?.clientGroupId || null;
      if (effectiveGroup !== filters.clientGroupId) return false;
    }
    return true;
  };

  const rows: DrilldownTransactionRow[] = [];
  const pushInvoice = (inv: EngineInvoice, typeLabel: string, amount = inv.totalAmount) => {
    const grp = resolveGroupKeyAndName(
      inv.clientId,
      inv.clientName,
      inv.clientGroupId,
      groupMap,
      memberMap
    );
    rows.push({
      id: inv.id,
      date: inv.invoiceDate.toISOString(),
      referenceNo: inv.invoiceNumber,
      type: typeLabel,
      clientName: inv.clientName,
      clientGroupName: grp.name,
      billingEntityName: entityMap.get(inv.billingEntityId)?.name || "-",
      segment: inv.segment,
      amount: round2(amount),
      taxAmount: inv.taxAmount,
      discountAmount: inv.discountAmount,
    });
  };

  const pushNote = (n: EngineDebitCreditNote) => {
    const grp = resolveGroupKeyAndName(
      n.clientId,
      n.clientName,
      n.clientGroupId,
      groupMap,
      memberMap
    );
    rows.push({
      id: n.id,
      date: n.noteDate.toISOString(),
      referenceNo: n.noteNumber,
      type: n.noteType === "DEBIT_NOTE" ? "Debit Note" : "Credit Note",
      clientName: n.clientName,
      clientGroupName: grp.name,
      billingEntityName: entityMap.get(n.billingEntityId)?.name || "-",
      segment: n.segment,
      amount: n.totalAmount,
      taxAmount: n.taxAmount,
      notes: n.reason,
    });
  };

  const pushReceipt = (r: EngineReceipt, typeLabel: string, amount?: number) => {
    const grp = resolveGroupKeyAndName(
      r.clientId,
      r.clientName,
      r.clientGroupId,
      groupMap,
      memberMap
    );
    rows.push({
      id: r.id,
      date: r.receiptDate.toISOString(),
      referenceNo: r.receiptNumber,
      type: typeLabel,
      clientName: r.clientName,
      clientGroupName: grp.name,
      billingEntityName: entityMap.get(r.billingEntityId)?.name || "-",
      segment: "-",
      amount: round2(amount ?? r.amountReceived + r.tdsAmount),
      tdsAmount: r.tdsAmount,
      discountAmount: r.discountAllowed,
      notes: r.referenceNo || undefined,
    });
  };

  const fyInvoices = dataset.invoices.filter(
    (i) =>
      i.status !== "CANCELLED" &&
      i.status !== "DRAFT" &&
      i.financialYear === filters.financialYear &&
      inDateRange(i.invoiceDate, filterFrom, filterTo) &&
      matchesScope(i)
  );
  const fyNotes = dataset.debitCreditNotes.filter(
    (n) =>
      n.financialYear === filters.financialYear &&
      inDateRange(n.noteDate, filterFrom, filterTo) &&
      matchesScope(n)
  );
  const fyReceipts = dataset.receipts.filter(
    (r) =>
      r.financialYear === filters.financialYear &&
      inDateRange(r.receiptDate, filterFrom, filterTo) &&
      matchesScope(r)
  );

  switch (cardKey) {
    case "openingBalance":
    case "openingInvoicedDues":
    case "openingBilllessDues": {
      for (const ob of dataset.openingBalances) {
        if (ob.financialYear !== filters.financialYear || !matchesScope(ob)) continue;
        if (ob.balanceType === "ADVANCE_RECEIPT") continue;
        if (cardKey === "openingInvoicedDues" && ob.balanceType !== "INVOICED_DUE")
          continue;
        if (cardKey === "openingBilllessDues" && ob.balanceType !== "BILLLESS_DUE")
          continue;
        const grp = resolveGroupKeyAndName(
          ob.clientId,
          ob.clientName,
          ob.clientGroupId,
          groupMap,
          memberMap
        );
        rows.push({
          id: ob.id,
          date: ob.asOfDate.toISOString(),
          referenceNo: ob.referenceNo || "OPENING",
          type:
            ob.balanceType === "INVOICED_DUE"
              ? "Opening Invoiced Due"
              : "Opening Billless Due",
          clientName: ob.clientName,
          clientGroupName: grp.name,
          billingEntityName: entityMap.get(ob.billingEntityId)?.name || "-",
          segment: "-",
          amount: ob.amount,
          notes: ob.notes || undefined,
        });
      }
      if (cardKey !== "openingBilllessDues") {
        for (const inv of dataset.invoices) {
          if (
            inv.status === "CANCELLED" ||
            inv.status === "DRAFT" ||
            inv.invoiceDate >= fyStart ||
            !matchesScope(inv)
          ) {
            continue;
          }
          pushInvoice(inv, "Prior Year Open Invoice");
        }
      }
      break;
    }
    case "totalBillingForYear":
    case "billingAndDebitNotes": {
      fyInvoices.forEach((i) =>
        pushInvoice(i, i.isDirectBill ? "Direct Bill" : "Tax Invoice")
      );
      fyNotes.filter((n) => n.noteType === "DEBIT_NOTE").forEach(pushNote);
      break;
    }
    case "directBills": {
      fyInvoices
        .filter((i) => i.isDirectBill || i.invoiceType === "DIRECT_BILL")
        .forEach((i) => pushInvoice(i, "Direct Bill"));
      break;
    }
    case "creditNotesIssued": {
      fyNotes.filter((n) => n.noteType === "CREDIT_NOTE").forEach(pushNote);
      break;
    }
    case "discountAllowed": {
      fyReceipts
        .filter((r) => r.receiptType !== "ADVANCE_RECEIPT" && r.discountAllowed > 0)
        .forEach((r) => pushReceipt(r, "Settlement Discount", r.discountAllowed));
      break;
    }
    case "totalCollectionForYear": {
      fyReceipts
        .filter((r) => r.receiptType !== "ADVANCE_RECEIPT")
        .forEach((r) => pushReceipt(r, r.receiptType));
      break;
    }
    case "collectionAgainstBillless": {
      fyReceipts
        .filter((r) => r.receiptType === "BILLLESS_OPENING_RECEIPT")
        .forEach((r) => pushReceipt(r, "Billless Opening Collection"));
      break;
    }
    case "directReceipts": {
      fyReceipts
        .filter((r) => r.receiptType === "DIRECT_RECEIPT")
        .forEach((r) => pushReceipt(r, "Direct Receipt"));
      break;
    }
    case "tdsDeductedByClients": {
      fyReceipts
        .filter((r) => r.tdsAmount > 0)
        .forEach((r) => pushReceipt(r, "TDS Deducted", r.tdsAmount));
      break;
    }
    case "collectionCurrentYearBills": {
      for (const r of fyReceipts) {
        if (r.receiptType !== "INVOICE_RECEIPT") continue;
        const currAmt = r.allocations
          .filter((a) => {
            if (!a.invoiceId) return false;
            const inv = invoiceMap.get(a.invoiceId);
            return inv?.financialYear === filters.financialYear;
          })
          .reduce((s, a) => s + a.allocatedAmount + a.tdsAllocated, 0);
        if (currAmt > 0) pushReceipt(r, "Current FY Bill Collection", currAmt);
      }
      break;
    }
    case "collectionEarlierYearBills": {
      for (const r of fyReceipts) {
        if (r.receiptType !== "INVOICE_RECEIPT") continue;
        const oldAmt = r.allocations
          .filter((a) => {
            if (a.openingBalanceId) return true;
            if (!a.invoiceId) return false;
            const inv = invoiceMap.get(a.invoiceId);
            return inv && inv.financialYear !== filters.financialYear;
          })
          .reduce((s, a) => s + a.allocatedAmount + a.tdsAllocated, 0);
        if (oldAmt > 0) pushReceipt(r, "Earlier FY Bill Collection", oldAmt);
      }
      break;
    }
    case "openingAdvanceReceipts": {
      dataset.openingBalances
        .filter(
          (ob) =>
            ob.financialYear === filters.financialYear &&
            ob.balanceType === "ADVANCE_RECEIPT" &&
            matchesScope(ob)
        )
        .forEach((ob) => {
          const grp = resolveGroupKeyAndName(
            ob.clientId,
            ob.clientName,
            ob.clientGroupId,
            groupMap,
            memberMap
          );
          rows.push({
            id: ob.id,
            date: ob.asOfDate.toISOString(),
            referenceNo: ob.referenceNo || "OPENING-ADV",
            type: "Opening Advance",
            clientName: ob.clientName,
            clientGroupName: grp.name,
            billingEntityName: entityMap.get(ob.billingEntityId)?.name || "-",
            segment: "-",
            amount: ob.amount,
          });
        });
      break;
    }
    case "advanceReceiptsTaken": {
      fyReceipts
        .filter((r) => r.receiptType === "ADVANCE_RECEIPT")
        .forEach((r) => pushReceipt(r, "Advance Receipt"));
      break;
    }
    case "advanceReceiptsSettled": {
      dataset.advanceAdjustments
        .filter(
          (a) =>
            a.financialYear === filters.financialYear &&
            inDateRange(a.adjustmentDate, filterFrom, filterTo)
        )
        .forEach((a) => {
          const inv = invoiceMap.get(a.invoiceId);
          if (!inv || !matchesScope(inv)) return;
          const grp = resolveGroupKeyAndName(
            inv.clientId,
            inv.clientName,
            inv.clientGroupId,
            groupMap,
            memberMap
          );
          rows.push({
            id: a.id,
            date: a.adjustmentDate.toISOString(),
            referenceNo: inv.invoiceNumber,
            type: "Advance Settled",
            clientName: inv.clientName,
            clientGroupName: grp.name,
            billingEntityName: entityMap.get(inv.billingEntityId)?.name || "-",
            segment: inv.segment,
            amount: a.adjustedAmount,
            notes: a.notes || undefined,
          });
        });
      break;
    }
    case "outstandingBeforeAdvance":
    case "netOutstandingBeforeAdvance":
    case "netOutstandingAfterAdvance": {
      dataset.invoices
        .filter(
          (i) =>
            i.status !== "CANCELLED" &&
            i.status !== "DRAFT" &&
            i.status !== "PAID" &&
            matchesScope(i)
        )
        .forEach((i) => pushInvoice(i, "Open Invoice"));
      break;
    }
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

export async function loadFirmFinancialDataset(
  firmId: string
): Promise<FinancialDataset> {
  const [
    billingEntities,
    clientGroups,
    clientGroupMembers,
    openingBalances,
    invoices,
    debitCreditNotes,
    receipts,
    advanceAdjustments,
  ] = await Promise.all([
    prisma.billingEntity.findMany({
      where: { firmId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    }),
    prisma.clientGroup.findMany({
      where: { firmId },
      orderBy: { name: "asc" },
    }),
    prisma.clientGroupMember.findMany({
      where: { firmId },
    }),
    prisma.openingBalance.findMany({
      where: { firmId },
    }),
    prisma.invoice.findMany({
      where: { firmId },
    }),
    prisma.debitCreditNote.findMany({
      where: { firmId },
    }),
    prisma.receipt.findMany({
      where: { firmId },
      include: { allocations: true },
    }),
    prisma.advanceAdjustment.findMany({
      where: { firmId },
    }),
  ]);

  return {
    billingEntities: billingEntities.map((e) => ({
      id: e.id,
      name: e.name,
      code: e.code,
    })),
    clientGroups: clientGroups.map((g) => ({
      id: g.id,
      name: g.name,
      code: g.code,
    })),
    clientGroupMembers: clientGroupMembers.map((m) => ({
      clientId: m.clientId,
      clientName: m.clientName,
      clientGroupId: m.clientGroupId,
    })),
    openingBalances: openingBalances.map((o) => ({
      id: o.id,
      financialYear: o.financialYear,
      billingEntityId: o.billingEntityId,
      clientId: o.clientId,
      clientName: o.clientName,
      clientGroupId: o.clientGroupId,
      balanceType: o.balanceType,
      amount: toNumber(o.amount),
      asOfDate: o.asOfDate,
      referenceNo: o.referenceNo,
      notes: o.notes,
    })),
    invoices: invoices.map((i) => ({
      id: i.id,
      billingEntityId: i.billingEntityId,
      invoiceNumber: i.invoiceNumber,
      invoiceType: i.invoiceType,
      financialYear: i.financialYear,
      invoiceDate: i.invoiceDate,
      dueDate: i.dueDate,
      clientId: i.clientId,
      clientName: i.clientName,
      clientGroupId: i.clientGroupId,
      isDirectBill: i.isDirectBill,
      segment: i.segment,
      subtotal: toNumber(i.subtotal),
      discountAmount: toNumber(i.discountAmount),
      taxableAmount: toNumber(i.taxableAmount),
      taxAmount: toNumber(i.taxAmount),
      totalAmount: toNumber(i.totalAmount),
      status: i.status,
    })),
    debitCreditNotes: debitCreditNotes.map((n) => ({
      id: n.id,
      billingEntityId: n.billingEntityId,
      noteNumber: n.noteNumber,
      noteType: n.noteType,
      financialYear: n.financialYear,
      noteDate: n.noteDate,
      invoiceId: n.invoiceId,
      clientId: n.clientId,
      clientName: n.clientName,
      clientGroupId: n.clientGroupId,
      segment: n.segment,
      amountExclTax: toNumber(n.amountExclTax),
      taxAmount: toNumber(n.taxAmount),
      totalAmount: toNumber(n.totalAmount),
      reason: n.reason,
    })),
    receipts: receipts.map((r) => ({
      id: r.id,
      billingEntityId: r.billingEntityId,
      receiptNumber: r.receiptNumber,
      financialYear: r.financialYear,
      receiptDate: r.receiptDate,
      clientId: r.clientId,
      clientName: r.clientName,
      clientGroupId: r.clientGroupId,
      receiptType: r.receiptType,
      paymentMode: r.paymentMode,
      amountReceived: toNumber(r.amountReceived),
      tdsAmount: toNumber(r.tdsAmount),
      discountAllowed: toNumber(r.discountAllowed),
      totalSettlement: toNumber(r.totalSettlement),
      referenceNo: r.referenceNo,
      allocations: r.allocations.map((a) => ({
        id: a.id,
        receiptId: a.receiptId,
        invoiceId: a.invoiceId,
        debitNoteId: a.debitNoteId,
        openingBalanceId: a.openingBalanceId,
        allocatedAmount: toNumber(a.allocatedAmount),
        tdsAllocated: toNumber(a.tdsAllocated),
        discountAllocated: toNumber(a.discountAllocated),
        totalAllocated: toNumber(a.totalAllocated),
      })),
    })),
    advanceAdjustments: advanceAdjustments.map((a) => ({
      id: a.id,
      financialYear: a.financialYear,
      adjustmentDate: a.adjustmentDate,
      clientId: a.clientId,
      clientGroupId: a.clientGroupId,
      advanceReceiptId: a.advanceReceiptId,
      openingAdvanceId: a.openingAdvanceId,
      invoiceId: a.invoiceId,
      adjustedAmount: toNumber(a.adjustedAmount),
      notes: a.notes,
    })),
  };
}
