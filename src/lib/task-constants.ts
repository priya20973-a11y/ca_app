export const TASK_STATUS_LABELS = {
  NOT_STARTED: "Not Started",
  PENDING: "Pending",
  IN_PROGRESS: "In Process",
  ON_HOLD: "On Hold",
  PENDING_ISSUES: "Pending Issues",
  UNDER_REVIEW: "Under Review",
  REWORK: "Rework",
  COMPLETED: "Completed",
  OVERDUE: "Overdue",
} as const;

export type TaskStatusType = keyof typeof TASK_STATUS_LABELS;

export const TASK_PRIORITY_LABELS = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
} as const;

export type TaskPriorityType = keyof typeof TASK_PRIORITY_LABELS;

export const RECURRENCE_FREQUENCY_LABELS = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  YEARLY: "Yearly",
} as const;

export type RecurrenceFrequencyType = keyof typeof RECURRENCE_FREQUENCY_LABELS;

export const TASK_STATUS_STYLES: Record<TaskStatusType, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-600 border-slate-200",
  PENDING: "bg-slate-100 text-slate-700 border-slate-200",
  IN_PROGRESS: "bg-blue-50 text-blue-700 border-blue-200",
  ON_HOLD: "bg-purple-50 text-purple-700 border-purple-200",
  PENDING_ISSUES: "bg-amber-50 text-amber-800 border-amber-300",
  UNDER_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  REWORK: "bg-orange-50 text-orange-700 border-orange-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  OVERDUE: "bg-rose-50 text-rose-700 border-rose-200",
};

export const TASK_PRIORITY_STYLES: Record<TaskPriorityType, string> = {
  LOW: "bg-slate-100 text-slate-600 border-slate-200",
  MEDIUM: "bg-sky-50 text-sky-700 border-sky-200",
  HIGH: "bg-amber-50 text-amber-700 border-amber-200",
  URGENT: "bg-rose-50 text-rose-700 border-rose-200",
};

export const LONG_DUE_THRESHOLD_DAYS = 14;

export const TASK_DASHBOARD_FILTERS = [
  { key: "completed", label: "Task Completed" },
  { key: "pending", label: "Task Pending" },
  { key: "not_started", label: "Not Started" },
  { key: "in_process", label: "In Process" },
  { key: "priority", label: "Priority Tasks" },
  { key: "long_due", label: "Long Due Tasks" },
  { key: "with_issues", label: "Tasks With Pending Issues" },
  { key: "on_hold", label: "Tasks Kept On Hold" },
  { key: "no_issues", label: "Tasks With No Issues" },
  { key: "due_today", label: "Tasks Due Today" },
  { key: "due_next_7_days", label: "Tasks Due In Next 7 Days" },
  { key: "crossed_due_date", label: "Tasks Crossed Due Date" },
] as const;

export type TaskDashboardFilterKey = (typeof TASK_DASHBOARD_FILTERS)[number]["key"];

export const DEFAULT_SERVICE_MILESTONE_PRESETS: Array<{
  keyword: string;
  milestones: string[];
}> = [
  {
    keyword: "ITR",
    milestones: [
      "Documents Received",
      "Computation Prepared",
      "Return Filed",
      "Acknowledgement Sent",
    ],
  },
  {
    keyword: "GSTR",
    milestones: [
      "Data & Invoices Collected",
      "Reconciliation Completed",
      "Challan / Return Prepared",
      "Return Filed & ARN Saved",
    ],
  },
  {
    keyword: "TDS",
    milestones: [
      "Challan & Deduction Data Verified",
      "FVU File Generated",
      "TDS Return Filed",
      "Form 16/16A Issued",
    ],
  },
  {
    keyword: "AUDIT",
    milestones: [
      "Trial Balance & Ledgers Received",
      "Vouching & Verification",
      "Draft Audit Report Reviewed",
      "Final Report Signed & Filed",
    ],
  },
];
