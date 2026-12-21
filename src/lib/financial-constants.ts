export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === "object" && value !== null && "toString" in value) {
    const parsed = parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function getFinancialYearForDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0-indexed: 3 = April
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endShort}`;
}

export function getFinancialYearBounds(financialYear: string): {
  startDate: Date;
  endDate: Date;
  startYear: number;
} {
  const match = financialYear.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    const fallback = getFinancialYearForDate(new Date());
    return getFinancialYearBounds(fallback);
  }
  const startYear = parseInt(match[1], 10);
  const startDate = new Date(startYear, 3, 1, 0, 0, 0, 0);
  const endDate = new Date(startYear + 1, 2, 31, 23, 59, 59, 999);
  return { startDate, endDate, startYear };
}

export function getRecentFinancialYears(count = 5): string[] {
  const current = getFinancialYearForDate(new Date());
  const startYear = parseInt(current.split("-")[0], 10);
  const years: string[] = [];
  for (let i = 0; i < count; i++) {
    const y = startYear - i;
    years.push(`${y}-${String((y + 1) % 100).padStart(2, "0")}`);
  }
  return years;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(round2(amount));
}

export interface LineItemTaxInput {
  quantity: number;
  rate: number;
  discountAmount: number;
  gstRate: number;
  isInterState: boolean;
}

export interface LineItemTaxResult {
  lineGross: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export function computeLineItemTax(input: LineItemTaxInput): LineItemTaxResult {
  const qty = Math.max(0, input.quantity);
  const rate = Math.max(0, input.rate);
  const lineGross = round2(qty * rate);
  const discountAmount = round2(Math.min(lineGross, Math.max(0, input.discountAmount)));
  const taxableAmount = round2(lineGross - discountAmount);
  const gstRate = Math.max(0, input.gstRate);

  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (input.isInterState) {
    igstAmount = round2((taxableAmount * gstRate) / 100);
  } else {
    const halfRate = gstRate / 2;
    cgstAmount = round2((taxableAmount * halfRate) / 100);
    sgstAmount = round2((taxableAmount * halfRate) / 100);
  }

  const taxAmount = round2(cgstAmount + sgstAmount + igstAmount);
  const totalAmount = round2(taxableAmount + taxAmount);

  return {
    lineGross,
    discountAmount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxAmount,
    totalAmount,
  };
}

export const PAYMENT_MODE_LABELS: Record<string, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer (NEFT/RTGS/IMPS)",
  CHEQUE: "Cheque",
  UPI: "UPI",
  CARD: "Card",
  OTHER: "Other",
};

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  PARTIALLY_PAID: "Partially Paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
};

export const FINANCIAL_SUMMARY_CARD_META = [
  { key: "openingBalance", number: 1, label: "Opening Balance", group: "opening" },
  { key: "totalBillingForYear", number: 2, label: "Total Billing For The Year", group: "billing" },
  { key: "totalCollectionForYear", number: 3, label: "Total Collection For The Year", group: "collection" },
  { key: "discountAllowed", number: 4, label: "Discount Allowed", group: "adjustments" },
  { key: "creditNotesIssued", number: 5, label: "Credit Notes Issued", group: "adjustments" },
  { key: "outstandingBeforeAdvance", number: 6, label: "Outstanding Before Advance Receipts", group: "outstanding" },
  { key: "openingInvoicedDues", number: 7, label: "Opening Fees Where The Bill Exists", group: "opening" },
  { key: "openingBilllessDues", number: 8, label: "Opening Fees Where No Bill Exists", group: "opening" },
  { key: "collectionAgainstBillless", number: 9, label: "Collection Against Those Billless Dues", group: "collection" },
  { key: "billingAndDebitNotes", number: 10, label: "Billing And Debit Notes During The Year", group: "billing" },
  { key: "directBills", number: 11, label: "Direct Bills", group: "billing" },
  { key: "collectionCurrentYearBills", number: 12, label: "Collection Against This Year's Bills", group: "collection" },
  { key: "collectionEarlierYearBills", number: 13, label: "Collection Against Earlier Years' Bills", group: "collection" },
  { key: "directReceipts", number: 14, label: "Direct Receipts", group: "collection" },
  { key: "tdsDeductedByClients", number: 15, label: "TDS Deducted By Clients", group: "collection" },
  { key: "netOutstandingBeforeAdvance", number: 16, label: "Net Outstanding Before Advance Receipts", group: "outstanding" },
  { key: "openingAdvanceReceipts", number: 17, label: "Opening Advance Receipts", group: "advance" },
  { key: "advanceReceiptsTaken", number: 18, label: "Advance Receipts Taken This Year", group: "advance" },
  { key: "advanceReceiptsSettled", number: 19, label: "Advance Receipts Settled", group: "advance" },
  { key: "netOutstandingAfterAdvance", number: 20, label: "Net Outstanding After Advance Receipts", group: "outstanding" },
] as const;

export type FinancialCardKey = (typeof FINANCIAL_SUMMARY_CARD_META)[number]["key"];
