import { z } from "zod";

export const TaskPriorityEnum = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);
export const TaskStatusEnum = z.enum([
  "NOT_STARTED",
  "PENDING",
  "IN_PROGRESS",
  "ON_HOLD",
  "PENDING_ISSUES",
  "UNDER_REVIEW",
  "REWORK",
  "COMPLETED",
  "OVERDUE",
]);
export const RecurrenceFrequencyEnum = z.enum([
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
]);

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(200),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  clientId: z.string().trim().min(1, "Client is required"),
  serviceId: z.string().trim().min(1, "Service is required"),
  assignedManagerId: z.string().trim().optional().nullable(),
  assignedManagerIds: z.array(z.string().trim()).optional(),
  assignedStaffId: z.string().trim().optional().nullable(),
  assignedStaffIds: z.array(z.string().trim()).optional(),
  autoAssign: z.boolean().optional().default(false),
  priority: TaskPriorityEnum.default("MEDIUM"),
  startDate: z.string().min(1, "Start date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  hasPendingIssue: z.boolean().optional().default(false),
  isOnHold: z.boolean().optional().default(false),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(150),
        description: z.string().trim().max(500).optional(),
      })
    )
    .optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  clientId: z.string().trim().min(1).optional(),
  serviceId: z.string().trim().min(1).optional(),
  assignedManagerId: z.string().trim().optional().nullable(),
  assignedManagerIds: z.array(z.string().trim()).optional(),
  assignedStaffId: z.string().trim().optional().nullable(),
  assignedStaffIds: z.array(z.string().trim()).optional(),
  priority: TaskPriorityEnum.optional(),
  status: TaskStatusEnum.optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  hasPendingIssue: z.boolean().optional(),
  isOnHold: z.boolean().optional(),
});

export const taskReviewSchema = z.object({
  action: z.enum(["SUBMIT_FOR_REVIEW", "APPROVE", "RETURN_FOR_REWORK"]),
  notes: z.string().trim().max(1000).optional(),
});

export const taskMilestoneUpdateSchema = z.object({
  milestoneId: z.string().trim().min(1),
  isCompleted: z.boolean().optional(),
  isApproved: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const addTaskMilestoneSchema = z.object({
  title: z.string().trim().min(1, "Milestone title is required").max(150),
  description: z.string().trim().max(500).optional(),
});

export const serviceMilestoneTemplatesSchema = z.object({
  serviceId: z.string().trim().min(1, "Service is required"),
  milestones: z.array(
    z.object({
      title: z.string().trim().min(1).max(150),
      description: z.string().trim().max(500).optional(),
    })
  ),
});

export const toggleServiceMilestoneSchema = z.object({
  milestoneId: z.string().trim().min(1, "Milestone ID is required"),
  isCompleted: z.boolean(),
});

export const taskCommentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(2000),
});

export const createRecurringRuleSchema = z.object({
  name: z.string().trim().min(2, "Rule name is required").max(150),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  serviceId: z.string().trim().min(1, "Service is required"),
  frequency: RecurrenceFrequencyEnum,
  dayOfMonth: z.number().int().min(1).max(31).optional().nullable(),
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  monthOfYear: z.number().int().min(1).max(12).optional().nullable(),
  leadDaysBeforeDue: z.number().int().min(0).max(90).default(7),
  priority: TaskPriorityEnum.default("MEDIUM"),
  applyToAllClients: z.boolean().default(true),
  clientIds: z.array(z.string().trim()).optional().default([]),
  assignedManagerId: z.string().trim().optional().nullable(),
  assignedManagerIds: z.array(z.string().trim()).optional(),
  assignedStaffId: z.string().trim().optional().nullable(),
  assignedStaffIds: z.array(z.string().trim()).optional(),
  autoAssignFromClient: z.boolean().default(true),
  milestoneTitles: z.array(z.string().trim().min(1).max(150)).optional().default([]),
  isActive: z.boolean().default(true),
});

export const updateRecurringRuleSchema = createRecurringRuleSchema.partial();

export const timeLogActionSchema = z.object({
  taskId: z.string().trim().min(1, "Task ID is required"),
  action: z.enum(["START", "PAUSE", "COMPLETE", "PING"]),
  notes: z.string().trim().max(500).optional(),
});
