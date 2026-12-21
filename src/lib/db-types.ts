export const Role = {
  SUPER_ADMIN: "SUPER_ADMIN",
  CA_ADMIN: "CA_ADMIN",
  MANAGER: "MANAGER",
  STAFF: "STAFF",
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const AccountStatus = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  SUSPENDED: "SUSPENDED",
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];

export const ApplicationStatus = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type ApplicationStatus =
  (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

export const PermissionAction = {
  VIEW: "VIEW",
  CREATE: "CREATE",
  EDIT: "EDIT",
  DELETE: "DELETE",
  APPROVE: "APPROVE",
  EXPORT: "EXPORT",
} as const;
export type PermissionAction =
  (typeof PermissionAction)[keyof typeof PermissionAction];

export const ClientType = {
  INDIVIDUAL: "INDIVIDUAL",
  PROPRIETORSHIP: "PROPRIETORSHIP",
  PARTNERSHIP: "PARTNERSHIP",
  LLP: "LLP",
  PRIVATE_LIMITED: "PRIVATE_LIMITED",
  PUBLIC_LIMITED: "PUBLIC_LIMITED",
  TRUST_SOCIETY: "TRUST_SOCIETY",
  HUF: "HUF",
} as const;
export type ClientType = (typeof ClientType)[keyof typeof ClientType];

export const BillingType = {
  FIXED: "FIXED",
  MONTHLY: "MONTHLY",
  QUARTERLY: "QUARTERLY",
  HALF_YEARLY: "HALF_YEARLY",
  YEARLY: "YEARLY",
  ONE_TIME: "ONE_TIME",
} as const;
export type BillingType = (typeof BillingType)[keyof typeof BillingType];

export const AssignmentStatus = {
  ACTIVE: "ACTIVE",
  PENDING: "PENDING",
  COMPLETED: "COMPLETED",
  ON_HOLD: "ON_HOLD",
} as const;
export type AssignmentStatus =
  (typeof AssignmentStatus)[keyof typeof AssignmentStatus];
