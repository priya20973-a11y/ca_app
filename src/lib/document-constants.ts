export type DocumentStatusType = "WITH_US" | "RETURNED" | "PENDING" | "OVERDUE";
export type DeliveryMethodType =
  | "HAND_DELIVERY"
  | "COURIER"
  | "SPEED_POST"
  | "REGISTERED_POST"
  | "EMAIL_DIGITAL"
  | "OTHER";

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatusType, string> = {
  WITH_US: "With Us",
  RETURNED: "Returned",
  PENDING: "Pending",
  OVERDUE: "Overdue",
};

export const DOCUMENT_STATUS_STYLES: Record<DocumentStatusType, string> = {
  WITH_US: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RETURNED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  OVERDUE: "bg-rose-50 text-rose-700 border-rose-200",
};

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethodType, string> = {
  HAND_DELIVERY: "Hand Delivery",
  COURIER: "Courier",
  SPEED_POST: "Speed Post",
  REGISTERED_POST: "Registered Post",
  EMAIL_DIGITAL: "Email / Digital",
  OTHER: "Other",
};

export const DOCUMENT_TYPE_SUGGESTIONS = [
  "PAN Card",
  "Aadhaar Card",
  "Bank Statement",
  "GST Return / Certificate",
  "Income Tax Return (ITR)",
  "Balance Sheet & P&L",
  "Audit Report",
  "Incorporation / ROC Deed",
  "Agreement / Contract",
  "Original Cheque / Voucher",
  "Other",
];
