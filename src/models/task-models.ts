import mongoose, { Schema, Model } from "mongoose";

export const TaskPriority = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  URGENT: "URGENT",
} as const;
export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

export const TaskStatus = {
  NOT_STARTED: "NOT_STARTED",
  PENDING: "PENDING",
  IN_PROGRESS: "IN_PROGRESS",
  ON_HOLD: "ON_HOLD",
  PENDING_ISSUES: "PENDING_ISSUES",
  UNDER_REVIEW: "UNDER_REVIEW",
  REWORK: "REWORK",
  COMPLETED: "COMPLETED",
  OVERDUE: "OVERDUE",
} as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

export const RecurrenceFrequency = {
  DAILY: "DAILY",
  WEEKLY: "WEEKLY",
  MONTHLY: "MONTHLY",
  QUARTERLY: "QUARTERLY",
  YEARLY: "YEARLY",
} as const;
export type RecurrenceFrequency =
  (typeof RecurrenceFrequency)[keyof typeof RecurrenceFrequency];

export const NotificationType = {
  TASK_ASSIGNED: "TASK_ASSIGNED",
  REVIEW_SUBMITTED: "REVIEW_SUBMITTED",
  WORK_RETURNED: "WORK_RETURNED",
  WORK_APPROVED: "WORK_APPROVED",
  DEADLINE_REMINDER: "DEADLINE_REMINDER",
  OVERDUE_ALERT: "OVERDUE_ALERT",
  TASK_COMMENT: "TASK_COMMENT",
} as const;
export type NotificationType =
  (typeof NotificationType)[keyof typeof NotificationType];

export const StaffActivityStatus = {
  ACTIVE: "ACTIVE",
  PAUSED: "PAUSED",
  COMPLETED: "COMPLETED",
  IDLE: "IDLE",
} as const;
export type StaffActivityStatus =
  (typeof StaffActivityStatus)[keyof typeof StaffActivityStatus];

export interface IServiceMilestoneTemplate {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  serviceId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  isCompleted: boolean;
  completedAt: Date | null;
  completedById: string | null;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceMilestoneTemplateSchema = new Schema<IServiceMilestoneTemplate>(
  {
    firmId: { type: String, required: true, index: true },
    serviceId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    sortOrder: { type: Number, default: 0 },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    completedById: { type: String, default: null },
    createdById: { type: String, default: null },
  },
  { timestamps: true }
);
ServiceMilestoneTemplateSchema.index({ firmId: 1, serviceId: 1, sortOrder: 1 });

export interface IRecurringTaskRule {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  name: string;
  description: string | null;
  serviceId: string;
  frequency: RecurrenceFrequency;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
  leadDaysBeforeDue: number;
  priority: TaskPriority;
  applyToAllClients: boolean;
  clientIds: string[];
  assignedManagerId: string | null;
  assignedManagerIds?: string[];
  assignedStaffId: string | null;
  assignedStaffIds?: string[];
  autoAssignFromClient: boolean;
  milestoneTitles: string[];
  isActive: boolean;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

const RecurringTaskRuleSchema = new Schema<IRecurringTaskRule>(
  {
    firmId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    serviceId: { type: String, required: true, index: true },
    frequency: {
      type: String,
      enum: Object.values(RecurrenceFrequency),
      required: true,
    },
    dayOfMonth: { type: Number, default: null },
    dayOfWeek: { type: Number, default: null },
    monthOfYear: { type: Number, default: null },
    leadDaysBeforeDue: { type: Number, default: 7 },
    priority: {
      type: String,
      enum: Object.values(TaskPriority),
      default: TaskPriority.MEDIUM,
    },
    applyToAllClients: { type: Boolean, default: true },
    clientIds: [{ type: String }],
    assignedManagerId: { type: String, default: null },
    assignedStaffId: { type: String, default: null },
    autoAssignFromClient: { type: Boolean, default: true },
    milestoneTitles: [{ type: String }],
    isActive: { type: Boolean, default: true, index: true },
    lastRunAt: { type: Date, default: null },
    nextRunAt: { type: Date, default: null },
    createdById: { type: String, required: true },
  },
  { timestamps: true }
);
RecurringTaskRuleSchema.index({ firmId: 1, isActive: 1 });

export interface ITask {
  _id: mongoose.Types.ObjectId;
  taskCode: string;
  firmId: string;
  title: string;
  description: string | null;
  clientId: string;
  clientName: string;
  serviceId: string;
  serviceName: string;
  assignedManagerId: string | null;
  assignedManagerIds?: string[];
  assignedStaffId: string | null;
  assignedStaffIds?: string[];
  priority: TaskPriority;
  status: TaskStatus;
  startDate: Date;
  dueDate: Date;
  completedAt: Date | null;
  completionPct: number;
  isApproved: boolean;
  hasPendingIssue?: boolean;
  isOnHold?: boolean;
  approvedById: string | null;
  approvedAt: Date | null;
  reviewNotes: string | null;
  recurringRuleId: string | null;
  periodKey: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
  {
    taskCode: { type: String, required: true },
    firmId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    clientId: { type: String, required: true, index: true },
    clientName: { type: String, required: true },
    serviceId: { type: String, required: true, index: true },
    serviceName: { type: String, required: true },
    assignedManagerId: { type: String, default: null, index: true },
    assignedManagerIds: { type: [String], default: [], index: true },
    assignedStaffId: { type: String, default: null, index: true },
    assignedStaffIds: { type: [String], default: [], index: true },
    priority: {
      type: String,
      enum: Object.values(TaskPriority),
      default: TaskPriority.MEDIUM,
    },
    status: {
      type: String,
      enum: Object.values(TaskStatus),
      default: TaskStatus.PENDING,
      index: true,
    },
    startDate: { type: Date, required: true },
    dueDate: { type: Date, required: true, index: true },
    completedAt: { type: Date, default: null },
    completionPct: { type: Number, default: 0 },
    isApproved: { type: Boolean, default: false },
    hasPendingIssue: { type: Boolean, default: false },
    isOnHold: { type: Boolean, default: false },
    approvedById: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: null },
    recurringRuleId: { type: String, default: null, index: true },
    periodKey: { type: String, default: null },
    createdById: { type: String, required: true },
  },
  { timestamps: true }
);
TaskSchema.index({ firmId: 1, taskCode: 1 }, { unique: true });
TaskSchema.index(
  { firmId: 1, clientId: 1, serviceId: 1, periodKey: 1 },
  {
    unique: true,
    partialFilterExpression: { periodKey: { $type: "string" } },
  }
);
TaskSchema.index({ firmId: 1, status: 1 });
TaskSchema.index({ firmId: 1, assignedStaffId: 1, status: 1 });
TaskSchema.index({ firmId: 1, assignedManagerId: 1, status: 1 });

export interface ITaskMilestone {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  taskId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  isCompleted: boolean;
  completedAt: Date | null;
  completedById: string | null;
  isApproved: boolean;
  hasPendingIssue?: boolean;
  isOnHold?: boolean;
  approvedById: string | null;
  approvedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const TaskMilestoneSchema = new Schema<ITaskMilestone>(
  {
    firmId: { type: String, required: true, index: true },
    taskId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    sortOrder: { type: Number, default: 0 },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    completedById: { type: String, default: null },
    isApproved: { type: Boolean, default: false },
    hasPendingIssue: { type: Boolean, default: false },
    isOnHold: { type: Boolean, default: false },
    approvedById: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    notes: { type: String, default: null },
  },
  { timestamps: true }
);
TaskMilestoneSchema.index({ firmId: 1, taskId: 1, sortOrder: 1 });

export interface ITaskAttachment {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  taskId: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  filePath: string;
  uploadedById: string;
  createdAt: Date;
}

const TaskAttachmentSchema = new Schema<ITaskAttachment>(
  {
    firmId: { type: String, required: true, index: true },
    taskId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    filePath: { type: String, required: true },
    uploadedById: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
TaskAttachmentSchema.index({ firmId: 1, taskId: 1 });

export interface ITaskComment {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  taskId: string;
  userId: string;
  userName: string;
  userRole: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

const TaskCommentSchema = new Schema<ITaskComment>(
  {
    firmId: { type: String, required: true, index: true },
    taskId: { type: String, required: true, index: true },
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    content: { type: String, required: true },
  },
  { timestamps: true }
);
TaskCommentSchema.index({ firmId: 1, taskId: 1, createdAt: 1 });

export interface ITaskActivity {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  taskId: string;
  userId: string | null;
  userName: string | null;
  action: string;
  details: Record<string, unknown> | null;
  createdAt: Date;
}

const TaskActivitySchema = new Schema<ITaskActivity>(
  {
    firmId: { type: String, required: true, index: true },
    taskId: { type: String, required: true, index: true },
    userId: { type: String, default: null },
    userName: { type: String, default: null },
    action: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
TaskActivitySchema.index({ firmId: 1, taskId: 1, createdAt: -1 });

export interface ITaskTimeLog {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  taskId: string;
  staffId: string;
  status: StaffActivityStatus;
  startedAt: Date;
  pausedAt: Date | null;
  endedAt: Date | null;
  durationSeconds: number;
  lastPingAt: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const TaskTimeLogSchema = new Schema<ITaskTimeLog>(
  {
    firmId: { type: String, required: true, index: true },
    taskId: { type: String, required: true, index: true },
    staffId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: Object.values(StaffActivityStatus),
      default: StaffActivityStatus.ACTIVE,
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    pausedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, default: 0 },
    lastPingAt: { type: Date, default: Date.now },
    notes: { type: String, default: null },
  },
  { timestamps: true }
);
TaskTimeLogSchema.index({ firmId: 1, staffId: 1, status: 1 });

export interface INotification {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  userId: string;
  taskId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    firmId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    taskId: { type: String, default: null },
    type: {
      type: String,
      enum: Object.values(NotificationType),
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
NotificationSchema.index({ firmId: 1, userId: 1, isRead: 1, createdAt: -1 });

if (
  mongoose.models.ServiceMilestoneTemplate &&
  !mongoose.models.ServiceMilestoneTemplate.schema.path("isCompleted")
) {
  delete mongoose.models.ServiceMilestoneTemplate;
}

export const ServiceMilestoneTemplateModel: Model<IServiceMilestoneTemplate> =
  mongoose.models.ServiceMilestoneTemplate ||
  mongoose.model<IServiceMilestoneTemplate>(
    "ServiceMilestoneTemplate",
    ServiceMilestoneTemplateSchema
  );

export const RecurringTaskRuleModel: Model<IRecurringTaskRule> =
  mongoose.models.RecurringTaskRule ||
  mongoose.model<IRecurringTaskRule>("RecurringTaskRule", RecurringTaskRuleSchema);

export const TaskModel: Model<ITask> =
  mongoose.models.Task || mongoose.model<ITask>("Task", TaskSchema);

export const TaskMilestoneModel: Model<ITaskMilestone> =
  mongoose.models.TaskMilestone ||
  mongoose.model<ITaskMilestone>("TaskMilestone", TaskMilestoneSchema);

export const TaskAttachmentModel: Model<ITaskAttachment> =
  mongoose.models.TaskAttachment ||
  mongoose.model<ITaskAttachment>("TaskAttachment", TaskAttachmentSchema);

export const TaskCommentModel: Model<ITaskComment> =
  mongoose.models.TaskComment ||
  mongoose.model<ITaskComment>("TaskComment", TaskCommentSchema);

export const TaskActivityModel: Model<ITaskActivity> =
  mongoose.models.TaskActivity ||
  mongoose.model<ITaskActivity>("TaskActivity", TaskActivitySchema);

export const TaskTimeLogModel: Model<ITaskTimeLog> =
  mongoose.models.TaskTimeLog ||
  mongoose.model<ITaskTimeLog>("TaskTimeLog", TaskTimeLogSchema);

export const NotificationModel: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>("Notification", NotificationSchema);
