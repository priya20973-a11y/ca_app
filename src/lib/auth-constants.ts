import type { Role, AccountStatus, ApplicationStatus, PermissionAction } from "@/lib/db-types";

export const ROLE_DASHBOARDS: Record<Role, string> = {
  SUPER_ADMIN: "/super-admin/dashboard",
  CA_ADMIN: "/ca/dashboard",
  MANAGER: "/manager/dashboard",
  STAFF: "/staff/dashboard",
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  CA_ADMIN: "CA Admin",
  MANAGER: "Manager",
  STAFF: "Staff",
};

export const STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Deactivated",
  SUSPENDED: "Suspended",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const PERMISSION_ACTIONS: PermissionAction[] = [
  "VIEW",
  "CREATE",
  "EDIT",
  "DELETE",
  "APPROVE",
  "EXPORT",
];

export const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/register",
  "/pending-approval",
  "/super-admin/login",
];
