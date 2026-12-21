import assert from "node:assert/strict";
import {
  computeFinancialReportFromDataset,
  FinancialDataset,
  getCardDrilldownRows,
} from "../lib/financial-engine";

function runTests() {
  const dataset: FinancialDataset = {
    billingEntities: [
      { id: "ent-1", name: "Sharma & Co CA", code: "SCO" },
      { id: "ent-2", name: "Sharma Advisory LLP", code: "SALLP" },
    ],
    clientGroups: [
      { id: "grp-1", name: "Alpha Group", code: "ALPHA" },
      { id: "grp-2", name: "Beta Enterprises", code: "BETA" },
    ],
    clientGroupMembers: [
      { clientId: "cli-1", clientName: "Alpha Pvt Ltd", clientGroupId: "grp-1" },
      { clientId: "cli-2", clientName: "Alpha Foods", clientGroupId: "grp-1" },
      { clientId: "cli-3", clientName: "Beta Traders", clientGroupId: "grp-2" },
    ],
    openingBalances: [
      {
        id: "ob-1",
        financialYear: "2026-27",
        billingEntityId: "ent-1",
        clientId: "cli-1",
        clientName: "Alpha Pvt Ltd",
        clientGroupId: "grp-1",
        balanceType: "INVOICED_DUE",
        amount: 20000,
        asOfDate: new Date("2026-04-01"),
        referenceNo: "OB-INV-01",
        notes: null,
      },
      {
        id: "ob-2",
        financialYear: "2026-27",
        billingEntityId: "ent-1",
        clientId: "cli-2",
        clientName: "Alpha Foods",
        clientGroupId: "grp-1",
        balanceType: "BILLLESS_DUE",
        amount: 10000,
        asOfDate: new Date("2026-04-01"),
        referenceNo: "OB-BL-01",
        notes: null,
      },
      {
        id: "ob-3",
        financialYear: "2026-27",
        billingEntityId: "ent-1",
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        balanceType: "ADVANCE_RECEIPT",
        amount: 5000,
        asOfDate: new Date("2026-04-01"),
        referenceNo: "OB-ADV-01",
        notes: null,
      },
    ],
    invoices: [
      // Prior FY invoice with unpaid balance
      {
        id: "inv-old",
        billingEntityId: "ent-1",
        invoiceNumber: "SCO-2526-0099",
        invoiceType: "TAX_INVOICE",
        financialYear: "2025-26",
        invoiceDate: new Date("2026-02-10"),
        dueDate: new Date("2026-02-25"),
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        isDirectBill: false,
        segment: "Income Tax",
        subtotal: 10000,
        discountAmount: 0,
        taxableAmount: 10000,
        taxAmount: 1800,
        totalAmount: 11800,
        status: "ISSUED",
      },
      // Current FY Tax Invoice
      {
        id: "inv-1",
        billingEntityId: "ent-1",
        invoiceNumber: "SCO-2627-0001",
        invoiceType: "TAX_INVOICE",
        financialYear: "2026-27",
        invoiceDate: new Date("2026-05-10"),
        dueDate: new Date("2026-05-25"),
        clientId: "cli-1",
        clientName: "Alpha Pvt Ltd",
        clientGroupId: "grp-1",
        isDirectBill: false,
        segment: "GST",
        subtotal: 50000,
        discountAmount: 0,
        taxableAmount: 50000,
        taxAmount: 9000,
        totalAmount: 59000,
        status: "PARTIALLY_PAID",
      },
      // Current FY Direct Bill
      {
        id: "inv-2",
        billingEntityId: "ent-2",
        invoiceNumber: "SALLP-2627-0001",
        invoiceType: "DIRECT_BILL",
        financialYear: "2026-27",
        invoiceDate: new Date("2026-06-01"),
        dueDate: new Date("2026-12-31"),
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        isDirectBill: true,
        segment: "Audit",
        subtotal: 20000,
        discountAmount: 0,
        taxableAmount: 20000,
        taxAmount: 3600,
        totalAmount: 23600,
        status: "ISSUED",
      },
    ],
    debitCreditNotes: [
      {
        id: "dn-1",
        billingEntityId: "ent-1",
        noteNumber: "DN-2627-0001",
        noteType: "DEBIT_NOTE",
        financialYear: "2026-27",
        noteDate: new Date("2026-05-20"),
        invoiceId: "inv-1",
        clientId: "cli-1",
        clientName: "Alpha Pvt Ltd",
        clientGroupId: "grp-1",
        segment: "GST",
        amountExclTax: 5000,
        taxAmount: 900,
        totalAmount: 5900,
        reason: "Additional GST filing",
      },
      {
        id: "cn-1",
        billingEntityId: "ent-2",
        noteNumber: "CN-2627-0001",
        noteType: "CREDIT_NOTE",
        financialYear: "2026-27",
        noteDate: new Date("2026-06-05"),
        invoiceId: "inv-2",
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        segment: "Audit",
        amountExclTax: 2000,
        taxAmount: 360,
        totalAmount: 2360,
        reason: "Scope reduction",
      },
    ],
    receipts: [
      // Receipt against current-year invoice inv-1 with TDS + Discount
      {
        id: "rcp-1",
        billingEntityId: "ent-1",
        receiptNumber: "RCP-2627-0001",
        financialYear: "2026-27",
        receiptDate: new Date("2026-05-28"),
        clientId: "cli-1",
        clientName: "Alpha Pvt Ltd",
        clientGroupId: "grp-1",
        receiptType: "INVOICE_RECEIPT",
        paymentMode: "BANK_TRANSFER",
        amountReceived: 27000,
        tdsAmount: 3000,
        discountAllowed: 1000,
        totalSettlement: 31000,
        referenceNo: "UTR123",
        allocations: [
          {
            id: "al-1",
            receiptId: "rcp-1",
            invoiceId: "inv-1",
            debitNoteId: null,
            openingBalanceId: null,
            allocatedAmount: 27000,
            tdsAllocated: 3000,
            discountAllocated: 1000,
            totalAllocated: 31000,
          },
        ],
      },
      // Receipt against prior-year invoice inv-old
      {
        id: "rcp-2",
        billingEntityId: "ent-1",
        receiptNumber: "RCP-2627-0002",
        financialYear: "2026-27",
        receiptDate: new Date("2026-04-15"),
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        receiptType: "INVOICE_RECEIPT",
        paymentMode: "CASH",
        amountReceived: 11800,
        tdsAmount: 0,
        discountAllowed: 0,
        totalSettlement: 11800,
        referenceNo: null,
        allocations: [
          {
            id: "al-2",
            receiptId: "rcp-2",
            invoiceId: "inv-old",
            debitNoteId: null,
            openingBalanceId: null,
            allocatedAmount: 11800,
            tdsAllocated: 0,
            discountAllocated: 0,
            totalAllocated: 11800,
          },
        ],
      },
      // Receipt against billless opening due
      {
        id: "rcp-3",
        billingEntityId: "ent-1",
        receiptNumber: "RCP-2627-0003",
        financialYear: "2026-27",
        receiptDate: new Date("2026-04-20"),
        clientId: "cli-2",
        clientName: "Alpha Foods",
        clientGroupId: "grp-1",
        receiptType: "BILLLESS_OPENING_RECEIPT",
        paymentMode: "CASH",
        amountReceived: 4000,
        tdsAmount: 0,
        discountAllowed: 0,
        totalSettlement: 4000,
        referenceNo: null,
        allocations: [
          {
            id: "al-3",
            receiptId: "rcp-3",
            invoiceId: null,
            debitNoteId: null,
            openingBalanceId: "ob-2",
            allocatedAmount: 4000,
            tdsAllocated: 0,
            discountAllocated: 0,
            totalAllocated: 4000,
          },
        ],
      },
      // Direct receipt without invoice
      {
        id: "rcp-4",
        billingEntityId: "ent-2",
        receiptNumber: "RCP-2627-0004",
        financialYear: "2026-27",
        receiptDate: new Date("2026-06-10"),
        clientId: "cli-3",
        clientName: "Beta Traders",
        clientGroupId: "grp-2",
        receiptType: "DIRECT_RECEIPT",
        paymentMode: "UPI",
        amountReceived: 2000,
        tdsAmount: 0,
        discountAllowed: 0,
        totalSettlement: 2000,
        referenceNo: "UPI999",
        allocations: [],
      },
      // Advance receipt taken this year
      {
        id: "rcp-5",
        billingEntityId: "ent-1",
        receiptNumber: "RCP-2627-0005",
        financialYear: "2026-27",
        receiptDate: new Date("2026-06-15"),
        clientId: "cli-1",
        clientName: "Alpha Pvt Ltd",
        clientGroupId: "grp-1",
        receiptType: "ADVANCE_RECEIPT",
        paymentMode: "BANK_TRANSFER",
        amountReceived: 8000,
        tdsAmount: 0,
        discountAllowed: 0,
        totalSettlement: 8000,
        referenceNo: "ADV-UTR",
        allocations: [],
      },
    ],
    advanceAdjustments: [
      // Settle 3000 from opening advance ob-3 against inv-2
      {
        id: "adj-1",
        financialYear: "2026-27",
        adjustmentDate: new Date("2026-06-20"),
        clientId: "cli-3",
        clientGroupId: "grp-2",
        advanceReceiptId: null,
        openingAdvanceId: "ob-3",
        invoiceId: "inv-2",
        adjustedAmount: 3000,
        notes: "Adjusted against Direct Bill",
      },
    ],
  };

  const report = computeFinancialReportFromDataset(dataset, {
    financialYear: "2026-27",
    includeOlderBillsSegment: true,
  });

  // Verify all 20 summary cards
  assert.equal(report.summary.openingInvoicedDues, 31800); // 20000 + 11800 prior inv
  assert.equal(report.summary.openingBilllessDues, 10000);
  assert.equal(report.summary.openingBalance, 41800);
  assert.equal(report.summary.directBills, 23600);
  assert.equal(report.summary.billingAndDebitNotes, 88500); // 59000 + 23600 + 5900
  assert.equal(report.summary.totalBillingForYear, 88500);
  assert.equal(report.summary.collectionCurrentYearBills, 30000); // 27000 + 3000 TDS
  assert.equal(report.summary.collectionEarlierYearBills, 11800);
  assert.equal(report.summary.collectionAgainstBillless, 4000);
  assert.equal(report.summary.directReceipts, 2000);
  assert.equal(report.summary.totalCollectionForYear, 47800); // 30000+11800+4000+2000
  assert.equal(report.summary.tdsDeductedByClients, 3000);
  assert.equal(report.summary.discountAllowed, 1000);
  assert.equal(report.summary.creditNotesIssued, 2360);
  assert.equal(report.summary.openingAdvanceReceipts, 5000);
  assert.equal(report.summary.advanceReceiptsTaken, 8000);
  assert.equal(report.summary.advanceReceiptsSettled, 3000);
  assert.equal(report.reconciliation.unappliedAdvanceLiability, 10000); // 5000 + 8000 - 3000
  assert.equal(report.reconciliation.isReconciled, true);

  // Verify Net Outstanding Before & After Advance
  // Opening (41800) + Billing (88500) - Collection (47800) - Discount (1000) - CN (2360) - SettledAdv (3000) = 76140
  assert.equal(report.summary.netOutstandingBeforeAdvance, 76140);
  assert.equal(report.summary.netOutstandingAfterAdvance, 66140); // 76140 - 10000 unapplied adv

  // Verify Firm-wise & Older Bills Segment & Advances by Client Group
  assert.equal(report.billingByFirm.length, 2);
  assert.equal(report.collectionByFirm.length, 2);
  assert.equal(report.segmentRevenueOlderBills?.length, 1);
  assert.equal(report.segmentRevenueOlderBills?.[0].segment, "Income Tax");
  assert.equal(report.segmentRevenueOlderBills?.[0].receipts, 11800);
  assert.equal(report.advancesByClientGroup.length, 2);

  // Verify Drilldown
  const directBillRows = getCardDrilldownRows(dataset, "directBills", {
    financialYear: "2026-27",
  });
  assert.equal(directBillRows.length, 1);
  assert.equal(directBillRows[0].referenceNo, "SALLP-2627-0001");

  console.log("ALL FINANCIAL ENGINE & RECONCILIATION TESTS PASSED!");
}

runTests();
