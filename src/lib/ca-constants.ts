import { ClientType, BillingType, AssignmentStatus } from "@/lib/db-types";

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  INDIVIDUAL: "Individual",
  PROPRIETORSHIP: "Proprietorship",
  PARTNERSHIP: "Partnership",
  LLP: "LLP",
  PRIVATE_LIMITED: "Private Limited",
  PUBLIC_LIMITED: "Public Limited",
  TRUST_SOCIETY: "Trust / Society",
  HUF: "HUF",
};

export const BILLING_TYPE_LABELS: Record<BillingType, string> = {
  FIXED: "Fixed",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  HALF_YEARLY: "Half-Yearly",
  YEARLY: "Yearly",
  ONE_TIME: "One-Time",
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  COMPLETED: "Completed",
  ON_HOLD: "On Hold",
};

export const DEFAULT_SERVICE_CATEGORIES: Array<{
  name: string;
  description: string;
}> = [
  { name: "GST", description: "Goods & Services Tax registrations and compliance" },
  { name: "Income Tax", description: "Income tax advisory and return services" },
  { name: "TDS", description: "Tax Deducted at Source compliance" },
  { name: "ROC Compliance", description: "Registrar of Companies & MCA filings" },
  { name: "Audit", description: "Statutory, internal, and tax audit services" },
  { name: "Accounting", description: "Bookkeeping and financial accounting" },
  { name: "Business Registration", description: "Entity incorporation and licensing" },
  { name: "Other", description: "Miscellaneous advisory and compliance services" },
];

export const MODULE_DISPLAY_NAMES: Record<string, string> = {
  CORE_WORKSPACE: "Dashboard",
  CLIENT_MANAGEMENT: "Clients",
  SERVICE_MANAGEMENT: "Services",
  SERVICE_CATEGORY: "Categories",
  TASK_MANAGEMENT: "Tasks",
  DOCUMENT_MANAGEMENT: "Documents",
  TEAM_MANAGEMENT: "Staff",
  PERMISSION_MANAGEMENT: "Permissions",
  ACTIVITY_LOGS: "Staff Activity",
  CLIENT_SERVICE_MAPPING: "Client Services",
  FIRM_SETTINGS: "Firm Settings",
  REPORTS: "Reports",
  REPORT_MANAGEMENT: "Reports",
  INVOICES: "Invoices",
  INVOICE_MANAGEMENT: "Invoices",
  FINANCIAL_MANAGEMENT: "Financial Management",
};

export function getModuleDisplayName(moduleCode: string): string {
  const mapped = MODULE_DISPLAY_NAMES[moduleCode];
  if (mapped) return mapped;
  return moduleCode
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function formatPermissionAction(action: string): string {
  if (!action) return action;
  return action.charAt(0).toUpperCase() + action.slice(1).toLowerCase();
}
