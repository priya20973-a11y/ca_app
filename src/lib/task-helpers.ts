import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import {
  ClientModel,
  ClientServiceModel,
  ManagerStaffModel,
  ServiceModel,
  UserModel,
} from "@/models";
import {
  NotificationModel,
  NotificationType,
  RecurrenceFrequency,
  ServiceMilestoneTemplateModel,
  TaskActivityModel,
  TaskMilestoneModel,
  TaskModel,
  TaskStatus,
} from "@/models/task-models";
import { Role, AccountStatus, AssignmentStatus } from "@/lib/db-types";
import type { VerifiedUser } from "@/lib/auth-guards";
import { TaskPriority } from "@/models/task-models";
import {
  DEFAULT_SERVICE_MILESTONE_PRESETS,
  LONG_DUE_THRESHOLD_DAYS,
} from "@/lib/task-constants";

export async function getManagedStaffIds(
  firmId: string,
  managerId: string
): Promise<string[]> {
  if (!mongoose.isValidObjectId(firmId) || !mongoose.isValidObjectId(managerId)) {
    return [];
  }
  await connectDB();
  const links = await ManagerStaffModel.find({
    firmId: new mongoose.Types.ObjectId(firmId),
    managerId: new mongoose.Types.ObjectId(managerId),
  })
    .select("staffId")
    .lean();
  return links.map((l) => l.staffId.toString());
}

export async function buildTaskScopeFilter(
  user: VerifiedUser
): Promise<Record<string, unknown>> {
  const firmId = user.firmId!;
  if (user.role === Role.CA_ADMIN) {
    return { firmId };
  }
  if (user.role === Role.MANAGER) {
    return {
      firmId,
      $or: [
        { assignedManagerId: user.id },
        { assignedManagerIds: user.id },
        { createdById: user.id, assignedStaffId: { $ne: null } },
        { createdById: user.id, assignedStaffIds: { $exists: true, $ne: [] } },
      ],
    };
  }
  return {
    firmId,
    $or: [{ assignedStaffId: user.id }, { assignedStaffIds: user.id }],
  };
}

export function buildTaskDashboardBucketFilter(
  bucket: string,
  now = new Date()
): Record<string, unknown> | null {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const next7DaysEnd = new Date(endOfToday.getTime() + 7 * 86400000);
  const longDueCutoff = new Date(
    startOfToday.getTime() - LONG_DUE_THRESHOLD_DAYS * 86400000
  );

  switch (bucket) {
    case "completed":
      return { status: TaskStatus.COMPLETED };
    case "pending":
      return { status: { $ne: TaskStatus.COMPLETED } };
    case "not_started":
      return {
        $or: [
          { status: TaskStatus.NOT_STARTED },
          { status: TaskStatus.PENDING, completionPct: 0 },
        ],
      };
    case "in_process":
      return {
        status: {
          $in: [TaskStatus.IN_PROGRESS, TaskStatus.UNDER_REVIEW, TaskStatus.REWORK],
        },
      };
    case "priority":
      return { priority: { $in: [TaskPriority.HIGH, TaskPriority.URGENT] } };
    case "long_due":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        dueDate: { $lt: longDueCutoff },
      };
    case "with_issues":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        $or: [
          { hasPendingIssue: true },
          { status: { $in: [TaskStatus.REWORK, TaskStatus.PENDING_ISSUES] } },
        ],
      };
    case "on_hold":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        $or: [{ isOnHold: true }, { status: TaskStatus.ON_HOLD }],
      };
    case "no_issues":
      return {
        hasPendingIssue: { $ne: true },
        status: { $nin: [TaskStatus.REWORK, TaskStatus.PENDING_ISSUES] },
      };
    case "due_today":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        dueDate: { $gte: startOfToday, $lte: endOfToday },
      };
    case "due_next_7_days":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        dueDate: { $gte: startOfToday, $lte: next7DaysEnd },
      };
    case "crossed_due_date":
      return {
        status: { $ne: TaskStatus.COMPLETED },
        dueDate: { $lt: startOfToday },
      };
    default:
      return null;
  }
}

export async function canUserAccessTask(
  user: VerifiedUser,
  task: {
    firmId: string;
    assignedManagerId: string | null;
    assignedManagerIds?: string[];
    assignedStaffId: string | null;
    assignedStaffIds?: string[];
    createdById?: string | null;
  }
): Promise<boolean> {
  if (task.firmId !== user.firmId) return false;
  if (user.role === Role.CA_ADMIN) return true;
  if (user.role === Role.STAFF) {
    return (
      task.assignedStaffId === user.id ||
      (task.assignedStaffIds ?? []).includes(user.id)
    );
  }
  if (user.role === Role.MANAGER) {
    const hasAssignedStaff =
      Boolean(task.assignedStaffId) || (task.assignedStaffIds?.length ?? 0) > 0;
    return (
      task.assignedManagerId === user.id ||
      (task.assignedManagerIds ?? []).includes(user.id) ||
      (task.createdById === user.id && hasAssignedStaff)
    );
  }
  return false;
}

export async function validateRoleBasedTaskAssignment(params: {
  user: VerifiedUser;
  requestedManagerId?: string | null;
  requestedManagerIds?: string[];
  requestedStaffId?: string | null;
  requestedStaffIds?: string[];
  autoAssign?: boolean;
  existingManagerId?: string | null;
  existingManagerIds?: string[];
  existingStaffId?: string | null;
  existingStaffIds?: string[];
  isUpdate?: boolean;
}): Promise<
  | { error: string; status: number }
  | {
      assignedManagerId: string | null;
      assignedManagerIds: string[];
      assignedStaffId: string | null;
      assignedStaffIds: string[];
    }
> {
  const { user, autoAssign, isUpdate = false } = params;
  const firmId = user.firmId!;
  const firmObjId = new mongoose.Types.ObjectId(firmId);

  const normalizeSingle = (val: string | null | undefined): string | null | undefined => {
    if (val === undefined) return undefined;
    if (val === null || val.trim() === "") return null;
    return val.trim();
  };

  const normalizeList = (
    list: string[] | undefined,
    single: string | null | undefined
  ): string[] | undefined => {
    if (list !== undefined) {
      return Array.from(new Set(list.map((v) => v.trim()).filter(Boolean)));
    }
    if (single !== undefined) {
      return single ? [single] : [];
    }
    return undefined;
  };

  const existingManagers = Array.from(
    new Set(
      [
        ...(params.existingManagerIds ?? []),
        ...(params.existingManagerId ? [params.existingManagerId] : []),
      ].filter(Boolean)
    )
  );
  const existingStaff = Array.from(
    new Set(
      [
        ...(params.existingStaffIds ?? []),
        ...(params.existingStaffId ? [params.existingStaffId] : []),
      ].filter(Boolean)
    )
  );

  const requestedManagerIds = normalizeList(
    params.requestedManagerIds,
    normalizeSingle(params.requestedManagerId)
  );
  const requestedStaffIds = normalizeList(
    params.requestedStaffIds,
    normalizeSingle(params.requestedStaffId)
  );

  const sameSet = (a: string[], b: string[]) =>
    a.length === b.length && a.every((item) => b.includes(item));

  await connectDB();

  if (user.role === Role.CA_ADMIN) {
    if (autoAssign) {
      return {
        error: "Forbidden. CA cannot auto-assign tasks directly to staff.",
        status: 403,
      };
    }

    if (requestedStaffIds !== undefined) {
      const isChangingStaff = isUpdate
        ? requestedStaffIds.length > 0 && !sameSet(requestedStaffIds, existingStaff)
        : requestedStaffIds.length > 0;
      if (isChangingStaff) {
        return {
          error:
            "Forbidden. CA can only assign tasks to managers and cannot directly assign tasks to staff.",
          status: 403,
        };
      }
    }

    if (requestedManagerIds && requestedManagerIds.length > 0) {
      if (!requestedManagerIds.every((id) => mongoose.isValidObjectId(id))) {
        return { error: "Invalid manager ID.", status: 400 };
      }
      const managers = await UserModel.find({
        _id: { $in: requestedManagerIds.map((id) => new mongoose.Types.ObjectId(id)) },
        firmId: firmObjId,
        role: Role.MANAGER,
        status: AccountStatus.ACTIVE,
      })
        .select("_id")
        .lean();
      if (managers.length !== requestedManagerIds.length) {
        return {
          error:
            "Forbidden. CA can only assign tasks to active managers under their CA account.",
          status: 403,
        };
      }
    }

    const finalManagers =
      requestedManagerIds !== undefined ? requestedManagerIds : existingManagers;
    const finalStaff = isUpdate
      ? requestedStaffIds !== undefined
        ? requestedStaffIds
        : existingStaff
      : [];

    return {
      assignedManagerIds: finalManagers,
      assignedManagerId: finalManagers[0] ?? null,
      assignedStaffIds: finalStaff,
      assignedStaffId: finalStaff[0] ?? null,
    };
  }

  if (user.role === Role.MANAGER) {
    if (requestedManagerIds !== undefined) {
      const isUnauthorizedManagerAssign = isUpdate
        ? !sameSet(requestedManagerIds, existingManagers)
        : requestedManagerIds.some((id) => id !== user.id);
      if (isUnauthorizedManagerAssign) {
        return {
          error: "Forbidden. Managers cannot assign tasks to another manager or CA.",
          status: 403,
        };
      }
    }

    if (requestedStaffIds && requestedStaffIds.length > 0) {
      if (!requestedStaffIds.every((id) => mongoose.isValidObjectId(id))) {
        return { error: "Invalid staff ID.", status: 400 };
      }
      const staff = await UserModel.find({
        _id: { $in: requestedStaffIds.map((id) => new mongoose.Types.ObjectId(id)) },
        firmId: firmObjId,
        role: Role.STAFF,
        status: AccountStatus.ACTIVE,
      })
        .select("_id")
        .lean();
      if (staff.length !== requestedStaffIds.length) {
        return {
          error:
            "Forbidden. Managers can only assign tasks to active staff members under their CA account.",
          status: 403,
        };
      }
    }

    const finalManagers = isUpdate ? existingManagers : [user.id];
    const finalStaff =
      requestedStaffIds !== undefined ? requestedStaffIds : existingStaff;

    return {
      assignedManagerIds: finalManagers,
      assignedManagerId: finalManagers[0] ?? null,
      assignedStaffIds: finalStaff,
      assignedStaffId: finalStaff[0] ?? null,
    };
  }

  return {
    error: "Forbidden. You do not have permission to assign tasks.",
    status: 403,
  };
}

export async function generateNextTaskCode(firmId: string): Promise<string> {
  await connectDB();
  const existing = await TaskModel.find({ firmId }).select("taskCode").lean();
  let maxNum = 0;
  for (const row of existing) {
    const match = row.taskCode.match(/^TSK-(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `TSK-${String(maxNum + 1).padStart(4, "0")}`;
}

export async function resolveFirmUsersMap(
  firmId: string,
  userIds: Array<string | null | undefined>
): Promise<Map<string, { id: string; name: string; email: string; role: string }>> {
  const validIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id && mongoose.isValidObjectId(id))))
  );
  const map = new Map<string, { id: string; name: string; email: string; role: string }>();
  if (validIds.length === 0) return map;

  await connectDB();
  const users = await UserModel.find({
    _id: { $in: validIds.map((id) => new mongoose.Types.ObjectId(id)) },
    firmId: new mongoose.Types.ObjectId(firmId),
  })
    .select("name email role")
    .lean();

  for (const u of users) {
    const id = u._id.toString();
    map.set(id, { id, name: u.name, email: u.email, role: u.role });
  }
  return map;
}

export async function validateClientAndServiceInFirm(
  firmId: string,
  clientId: string,
  serviceId: string
): Promise<{
  client: { id: string; name: string; assignedManagerIds: string[]; assignedStaffIds: string[] };
  service: { id: string; name: string };
} | null> {
  if (
    !mongoose.isValidObjectId(firmId) ||
    !mongoose.isValidObjectId(clientId) ||
    !mongoose.isValidObjectId(serviceId)
  ) {
    return null;
  }
  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const [client, service] = await Promise.all([
    ClientModel.findOne({ _id: new mongoose.Types.ObjectId(clientId), firmId: firmObjId })
      .select("name assignedManagerIds assignedStaffIds")
      .lean(),
    ServiceModel.findOne({ _id: new mongoose.Types.ObjectId(serviceId), firmId: firmObjId })
      .select("name")
      .lean(),
  ]);

  if (!client || !service) return null;
  return {
    client: {
      id: client._id.toString(),
      name: client.name,
      assignedManagerIds: (client.assignedManagerIds || []).map((id) => id.toString()),
      assignedStaffIds: (client.assignedStaffIds || []).map((id) => id.toString()),
    },
    service: {
      id: service._id.toString(),
      name: service.name,
    },
  };
}

export async function pickAutoAssignedStaff(params: {
  firmId: string;
  clientId: string;
  serviceId: string;
  preferredManagerId?: string | null;
}): Promise<{ staffId: string | null; managerId: string | null }> {
  const { firmId, clientId, serviceId, preferredManagerId } = params;
  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(firmId);

  const cs = await ClientServiceModel.findOne({
    firmId: firmObjId,
    clientId: new mongoose.Types.ObjectId(clientId),
    serviceId: new mongoose.Types.ObjectId(serviceId),
    status: { $in: [AssignmentStatus.ACTIVE, AssignmentStatus.PENDING] },
  })
    .select("assignedManagerId assignedStaffId")
    .lean();

  let managerId = preferredManagerId || cs?.assignedManagerId?.toString() || null;
  if (cs?.assignedStaffId) {
    return { staffId: cs.assignedStaffId.toString(), managerId };
  }

  const client = await ClientModel.findOne({
    _id: new mongoose.Types.ObjectId(clientId),
    firmId: firmObjId,
  })
    .select("assignedManagerIds assignedStaffIds")
    .lean();

  if (!managerId && client?.assignedManagerIds?.length) {
    managerId = client.assignedManagerIds[0].toString();
  }

  let candidateStaffIds: string[] = (client?.assignedStaffIds || []).map((id) =>
    id.toString()
  );

  if (candidateStaffIds.length === 0 && managerId) {
    candidateStaffIds = await getManagedStaffIds(firmId, managerId);
  }
  if (candidateStaffIds.length === 0) {
    const activeStaff = await UserModel.find({
      firmId: firmObjId,
      role: Role.STAFF,
      status: AccountStatus.ACTIVE,
    })
      .select("_id")
      .lean();
    candidateStaffIds = activeStaff.map((s) => s._id.toString());
  }

  if (candidateStaffIds.length === 0) {
    return { staffId: null, managerId };
  }

  const openCounts = await TaskModel.aggregate([
    {
      $match: {
        firmId,
        assignedStaffId: { $in: candidateStaffIds },
        status: { $ne: TaskStatus.COMPLETED },
      },
    },
    { $group: { _id: "$assignedStaffId", count: { $sum: 1 } } },
  ]);

  const countMap = new Map<string, number>();
  for (const row of openCounts) {
    if (row._id) countMap.set(String(row._id), row.count);
  }

  let bestStaffId = candidateStaffIds[0];
  let minLoad = countMap.get(bestStaffId) ?? 0;
  for (const sid of candidateStaffIds) {
    const load = countMap.get(sid) ?? 0;
    if (load < minLoad) {
      minLoad = load;
      bestStaffId = sid;
    }
  }

  return { staffId: bestStaffId, managerId };
}

export async function getInitialMilestonesForService(
  firmId: string,
  serviceId: string,
  serviceName: string
): Promise<Array<{ title: string; description?: string }>> {
  await connectDB();
  const templates = await ServiceMilestoneTemplateModel.find({ firmId, serviceId })
    .sort({ sortOrder: 1 })
    .lean();
  if (templates.length > 0) {
    return templates.map((t) => ({
      title: t.title,
      description: t.description ?? undefined,
    }));
  }

  const upper = serviceName.toUpperCase();
  const preset = DEFAULT_SERVICE_MILESTONE_PRESETS.find((p) =>
    upper.includes(p.keyword)
  );
  if (preset) {
    return preset.milestones.map((title) => ({ title }));
  }

  return [];
}

export async function recalculateTaskCompletion(taskId: string): Promise<number> {
  await connectDB();
  const milestones = await TaskMilestoneModel.find({ taskId })
    .select("isCompleted")
    .lean();
  if (milestones.length === 0) {
    return 0;
  }
  const done = milestones.filter((m) => m.isCompleted).length;
  const pct = Math.round((done / milestones.length) * 100);
  await TaskModel.updateOne({ _id: taskId }, { $set: { completionPct: pct } });
  return pct;
}

export async function logTaskActivity(params: {
  firmId: string;
  taskId: string;
  userId?: string | null;
  userName?: string | null;
  action: string;
  details?: Record<string, unknown>;
}) {
  await connectDB();
  await TaskActivityModel.create({
    firmId: params.firmId,
    taskId: params.taskId,
    userId: params.userId ?? null,
    userName: params.userName ?? null,
    action: params.action,
    details: params.details ?? null,
  });
}

export async function createTaskNotification(params: {
  firmId: string;
  userId: string;
  taskId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}) {
  await connectDB();
  await NotificationModel.create({
    firmId: params.firmId,
    userId: params.userId,
    taskId: params.taskId ?? null,
    type: params.type,
    title: params.title,
    message: params.message,
  });
}

export async function syncOverdueAndRemindersForFirm(firmId: string): Promise<void> {
  await connectDB();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const inTwoDays = new Date(startOfToday.getTime() + 2 * 24 * 60 * 60 * 1000);

  const overdueCandidates = await TaskModel.find({
    firmId,
    status: { $in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS, TaskStatus.REWORK] },
    dueDate: { $lt: startOfToday },
  })
    .select("taskCode title assignedStaffId assignedManagerId")
    .lean();

  if (overdueCandidates.length > 0) {
    await TaskModel.updateMany(
      { _id: { $in: overdueCandidates.map((t) => t._id) } },
      { $set: { status: TaskStatus.OVERDUE } }
    );

    for (const t of overdueCandidates) {
      const tid = t._id.toString();
      await logTaskActivity({
        firmId,
        taskId: tid,
        action: "MARKED_OVERDUE",
        details: { reason: "Due date passed" },
      });

      const recipients = Array.from(
        new Set([t.assignedStaffId, t.assignedManagerId].filter((x): x is string => Boolean(x)))
      );
      for (const uid of recipients) {
        const existingToday = await NotificationModel.findOne({
          firmId,
          userId: uid,
          taskId: tid,
          type: NotificationType.OVERDUE_ALERT,
          createdAt: { $gte: startOfToday },
        })
          .select("_id")
          .lean();
        if (!existingToday) {
          await createTaskNotification({
            firmId,
            userId: uid,
            taskId: tid,
            type: NotificationType.OVERDUE_ALERT,
            title: `Overdue Task: ${t.taskCode}`,
            message: `Task "${t.title}" is now overdue.`,
          });
        }
      }
    }
  }

  const upcoming = await TaskModel.find({
    firmId,
    status: { $in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS, TaskStatus.REWORK] },
    dueDate: { $gte: startOfToday, $lte: inTwoDays },
    assignedStaffId: { $ne: null },
  })
    .select("taskCode title dueDate assignedStaffId")
    .lean();

  for (const t of upcoming) {
    if (!t.assignedStaffId) continue;
    const tid = t._id.toString();
    const existingToday = await NotificationModel.findOne({
      firmId,
      userId: t.assignedStaffId,
      taskId: tid,
      type: NotificationType.DEADLINE_REMINDER,
      createdAt: { $gte: startOfToday },
    })
      .select("_id")
      .lean();
    if (!existingToday) {
      await createTaskNotification({
        firmId,
        userId: t.assignedStaffId,
        taskId: tid,
        type: NotificationType.DEADLINE_REMINDER,
        title: `Upcoming Deadline: ${t.taskCode}`,
        message: `Task "${t.title}" is due on ${t.dueDate.toISOString().slice(0, 10)}.`,
      });
    }
  }
}

export function computePeriodKey(
  frequency: RecurrenceFrequency,
  refDate: Date
): string {
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, "0");
  const d = String(refDate.getDate()).padStart(2, "0");

  switch (frequency) {
    case "DAILY":
      return `${y}-${m}-${d}`;
    case "WEEKLY": {
      const jan1 = new Date(y, 0, 1);
      const days = Math.floor((refDate.getTime() - jan1.getTime()) / 86400000);
      const week = String(Math.ceil((days + jan1.getDay() + 1) / 7)).padStart(2, "0");
      return `${y}-W${week}`;
    }
    case "MONTHLY":
      return `${y}-${m}`;
    case "QUARTERLY": {
      const q = Math.floor(refDate.getMonth() / 3) + 1;
      return `${y}-Q${q}`;
    }
    case "YEARLY":
      return `${y}`;
  }
}

export function computePeriodDates(params: {
  frequency: RecurrenceFrequency;
  refDate: Date;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
  monthOfYear?: number | null;
  leadDaysBeforeDue: number;
}): { startDate: Date; dueDate: Date; periodKey: string } {
  const { frequency, refDate, dayOfMonth, dayOfWeek, monthOfYear, leadDaysBeforeDue } = params;
  const y = refDate.getFullYear();
  const m = refDate.getMonth();

  let dueDate: Date;
  switch (frequency) {
    case "DAILY":
      dueDate = new Date(y, m, refDate.getDate(), 18, 0, 0);
      break;
    case "WEEKLY": {
      const targetDow = dayOfWeek ?? 5;
      const diff = (targetDow - refDate.getDay() + 7) % 7;
      dueDate = new Date(y, m, refDate.getDate() + diff, 18, 0, 0);
      break;
    }
    case "MONTHLY": {
      const dom = Math.min(dayOfMonth ?? 20, new Date(y, m + 1, 0).getDate());
      dueDate = new Date(y, m, dom, 18, 0, 0);
      break;
    }
    case "QUARTERLY": {
      const qEndMonth = Math.floor(m / 3) * 3 + 2;
      const dom = Math.min(dayOfMonth ?? 20, new Date(y, qEndMonth + 1, 0).getDate());
      dueDate = new Date(y, qEndMonth, dom, 18, 0, 0);
      break;
    }
    case "YEARLY": {
      const targetMonth = (monthOfYear ?? 7) - 1;
      const dom = Math.min(dayOfMonth ?? 31, new Date(y, targetMonth + 1, 0).getDate());
      dueDate = new Date(y, targetMonth, dom, 18, 0, 0);
      break;
    }
  }

  const startDate = new Date(dueDate.getTime() - leadDaysBeforeDue * 86400000);
  const periodKey = computePeriodKey(frequency, dueDate);
  return { startDate, dueDate, periodKey };
}

export interface ManagerPerformanceStaffSummary {
  id: string;
  name: string;
  email: string;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
}

export interface ManagerPerformanceTaskDetail {
  id: string;
  taskCode: string;
  title: string;
  clientName: string;
  serviceName: string;
  status: string;
  priority: string;
  dueDate: string;
  completionPct: number;
  assignedStaffNames: string[];
  milestones: Array<{
    id: string;
    title: string;
    isCompleted: boolean;
    isApproved: boolean;
  }>;
}

export interface ManagerPerformanceItem {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  status: string;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  notStartedTasks: number;
  inProcessTasks: number;
  overdueTasks: number;
  completionPct: number;
  staffSummary: ManagerPerformanceStaffSummary[];
  tasks: ManagerPerformanceTaskDetail[];
}

export async function getManagerPerformanceForFirm(
  firmId: string
): Promise<ManagerPerformanceItem[]> {
  if (!mongoose.isValidObjectId(firmId)) return [];
  await connectDB();
  await syncOverdueAndRemindersForFirm(firmId);

  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [managers, staffUsers, links, tasks, milestones] = await Promise.all([
    UserModel.find({ firmId: firmObjId, role: Role.MANAGER })
      .select("name email mobile status")
      .sort({ name: 1 })
      .lean(),
    UserModel.find({ firmId: firmObjId, role: Role.STAFF })
      .select("name email status")
      .sort({ name: 1 })
      .lean(),
    ManagerStaffModel.find({ firmId: firmObjId })
      .select("managerId staffId")
      .lean(),
    TaskModel.find({ firmId })
      .select(
        "taskCode title clientName serviceName status priority dueDate completionPct assignedManagerId assignedManagerIds assignedStaffId assignedStaffIds createdById"
      )
      .sort({ dueDate: 1, createdAt: -1 })
      .lean(),
    TaskMilestoneModel.find({ firmId })
      .select("taskId title isCompleted isApproved sortOrder")
      .sort({ sortOrder: 1 })
      .lean(),
  ]);

  const staffMap = new Map(
    staffUsers.map((s) => [
      s._id.toString(),
      { id: s._id.toString(), name: s.name, email: s.email },
    ])
  );

  const milestonesByTask = new Map<
    string,
    Array<{ id: string; title: string; isCompleted: boolean; isApproved: boolean }>
  >();
  for (const m of milestones) {
    const list = milestonesByTask.get(m.taskId) ?? [];
    list.push({
      id: m._id.toString(),
      title: m.title,
      isCompleted: Boolean(m.isCompleted),
      isApproved: Boolean(m.isApproved),
    });
    milestonesByTask.set(m.taskId, list);
  }

  const linkedStaffByManager = new Map<string, Set<string>>();
  for (const l of links) {
    const mid = l.managerId.toString();
    const sid = l.staffId.toString();
    const set = linkedStaffByManager.get(mid) ?? new Set<string>();
    set.add(sid);
    linkedStaffByManager.set(mid, set);
  }

  return managers.map((mgr) => {
    const mgrId = mgr._id.toString();

    // Deduplicated tasks assigned to this manager OR created/assigned by this manager to staff
    const mgrTasks = tasks.filter((t) => {
      const mgrIds = new Set([
        ...(t.assignedManagerIds ?? []),
        ...(t.assignedManagerId ? [t.assignedManagerId] : []),
      ]);
      return mgrIds.has(mgrId) || t.createdById === mgrId;
    });

    let completedTasks = 0;
    let pendingTasks = 0;
    let notStartedTasks = 0;
    let inProcessTasks = 0;
    let overdueTasks = 0;

    const involvedStaffIds = new Set<string>(linkedStaffByManager.get(mgrId) ?? []);
    const staffStats = new Map<
      string,
      { totalTasks: number; completedTasks: number; pendingTasks: number; overdueTasks: number }
    >();

    const taskDetails: ManagerPerformanceTaskDetail[] = mgrTasks.map((t) => {
      const tid = t._id.toString();
      const isCompleted = t.status === TaskStatus.COMPLETED;
      const isOverdue =
        !isCompleted &&
        (t.status === TaskStatus.OVERDUE || new Date(t.dueDate) < startOfToday);
      const isNotStarted =
        t.status === TaskStatus.NOT_STARTED ||
        (t.status === TaskStatus.PENDING && t.completionPct === 0);
      const isInProcess =
        t.status === TaskStatus.IN_PROGRESS ||
        t.status === TaskStatus.UNDER_REVIEW ||
        t.status === TaskStatus.REWORK;

      if (isCompleted) completedTasks += 1;
      else pendingTasks += 1;
      if (isNotStarted) notStartedTasks += 1;
      if (isInProcess) inProcessTasks += 1;
      if (isOverdue) overdueTasks += 1;

      const taskStaffIds = Array.from(
        new Set([
          ...(t.assignedStaffIds ?? []),
          ...(t.assignedStaffId ? [t.assignedStaffId] : []),
        ])
      ).filter(Boolean);

      for (const sid of taskStaffIds) {
        involvedStaffIds.add(sid);
        const cur = staffStats.get(sid) ?? {
          totalTasks: 0,
          completedTasks: 0,
          pendingTasks: 0,
          overdueTasks: 0,
        };
        cur.totalTasks += 1;
        if (isCompleted) cur.completedTasks += 1;
        else cur.pendingTasks += 1;
        if (isOverdue) cur.overdueTasks += 1;
        staffStats.set(sid, cur);
      }

      const assignedStaffNames = taskStaffIds
        .map((sid) => staffMap.get(sid)?.name)
        .filter((n): n is string => Boolean(n));

      return {
        id: tid,
        taskCode: t.taskCode,
        title: t.title,
        clientName: t.clientName,
        serviceName: t.serviceName,
        status: t.status,
        priority: t.priority,
        dueDate: new Date(t.dueDate).toISOString(),
        completionPct: t.completionPct ?? 0,
        assignedStaffNames,
        milestones: milestonesByTask.get(tid) ?? [],
      };
    });

    const staffSummary: ManagerPerformanceStaffSummary[] = Array.from(involvedStaffIds)
      .map((sid) => {
        const s = staffMap.get(sid);
        if (!s) return null;
        const st = staffStats.get(sid) ?? {
          totalTasks: 0,
          completedTasks: 0,
          pendingTasks: 0,
          overdueTasks: 0,
        };
        return {
          id: s.id,
          name: s.name,
          email: s.email,
          ...st,
        };
      })
      .filter((x): x is ManagerPerformanceStaffSummary => Boolean(x))
      .sort((a, b) => a.name.localeCompare(b.name));

    const totalTasks = mgrTasks.length;
    const completionPct =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      id: mgrId,
      name: mgr.name,
      email: mgr.email,
      mobile: mgr.mobile ?? null,
      status: mgr.status,
      totalTasks,
      completedTasks,
      pendingTasks,
      notStartedTasks,
      inProcessTasks,
      overdueTasks,
      completionPct,
      staffSummary,
      tasks: taskDetails,
    };
  });
}
