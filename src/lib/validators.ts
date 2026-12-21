import { z } from "zod";
import {
  AccountStatus,
  ClientType,
  BillingType,
  AssignmentStatus,
} from "@/lib/db-types";

export const caRegistrationSchema = z
  .object({
    firmName: z.string().trim().min(2, "Firm name must be at least 2 characters").max(120),
    ownerName: z.string().trim().min(2, "Owner name must be at least 2 characters").max(100),
    email: z.string().trim().email("Valid email address is required").toLowerCase(),
    mobile: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid 10-15 digit mobile number"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100),
    confirmPassword: z.string(),
    firmAddress: z.string().trim().min(5, "Firm address is required").max(300),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const createTeamMemberSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  mobile: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid 10-15 digit mobile number"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  managerId: z.string().trim().optional().nullable(),
  managerIds: z.array(z.string().trim()).optional(),
  permissionIds: z.array(z.string()).optional(),
});

export const updateTeamMemberSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  mobile: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid 10-15 digit mobile number")
    .optional(),
  status: z.nativeEnum(AccountStatus).optional(),
  managerId: z.string().trim().optional().nullable(),
  managerIds: z.array(z.string().trim()).optional(),
});

export const updatePermissionsSchema = z.object({
  targetUserId: z.string().trim().min(1, "Target user is required"),
  permissionIds: z.array(z.string()),
});

export const updateStatusSchema = z.object({
  status: z.nativeEnum(AccountStatus),
});

export const rejectApplicationSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Client name is required").max(150),
  contactPersonName: z.string().trim().max(150).optional().or(z.literal("")),
  clientType: z.nativeEnum(ClientType),
  mobile: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid 10-15 digit mobile number"),
  email: z
    .string()
    .trim()
    .email("Valid email address is required")
    .toLowerCase()
    .optional()
    .or(z.literal("")),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN format (e.g. ABCDE1234F)")
    .optional()
    .or(z.literal("")),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
      "Invalid GSTIN format (15 characters)"
    )
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  city: z.string().trim().max(100).optional().or(z.literal("")),
  state: z.string().trim().max(100).optional().or(z.literal("")),
  pincode: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, "Pincode must be 6 digits")
    .optional()
    .or(z.literal("")),
  assignedManagerIds: z.array(z.string().trim()).optional(),
  assignedStaffIds: z.array(z.string().trim()).optional(),
  status: z.enum([AccountStatus.ACTIVE, AccountStatus.INACTIVE]).optional(),
});

export const serviceCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().max(250).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Service name is required").max(120),
  categoryId: z.string().trim().min(1, "Service category is required"),
  description: z.string().trim().max(400).optional().or(z.literal("")),
  defaultFees: z.coerce.number().min(0, "Default fees must be 0 or greater"),
  billingType: z.nativeEnum(BillingType),
  dueDateRule: z.string().trim().max(120).optional().or(z.literal("")),
  status: z.enum([AccountStatus.ACTIVE, AccountStatus.INACTIVE]).optional(),
});

export const assignClientServicesSchema = z.object({
  clientId: z.string().trim().min(1, "Client is required"),
  allowDuplicate: z.boolean().optional(),
  assignments: z
    .array(
      z.object({
        serviceId: z.string().trim().min(1, "Service is required"),
        fees: z.coerce.number().min(0, "Fees must be 0 or greater"),
        billingFrequency: z.nativeEnum(BillingType),
        startDate: z.string().min(1, "Start date is required"),
        endDate: z.string().optional().nullable().or(z.literal("")),
        dueDate: z.string().optional().nullable().or(z.literal("")),
        assignedManagerId: z.string().trim().optional().nullable().or(z.literal("")),
        assignedStaffId: z.string().trim().optional().nullable().or(z.literal("")),
        status: z.nativeEnum(AssignmentStatus).optional(),
        notes: z.string().trim().max(300).optional().or(z.literal("")),
      })
    )
    .min(1, "Select at least one service to assign"),
});

export const updateClientServiceSchema = z.object({
  fees: z.coerce.number().min(0).optional(),
  billingFrequency: z.nativeEnum(BillingType).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional().nullable().or(z.literal("")),
  dueDate: z.string().optional().nullable().or(z.literal("")),
  assignedManagerId: z.string().trim().optional().nullable().or(z.literal("")),
  assignedStaffId: z.string().trim().optional().nullable().or(z.literal("")),
  status: z.nativeEnum(AssignmentStatus).optional(),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});
