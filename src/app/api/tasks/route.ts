import { NextResponse } from "next/server";
import { Role, PermissionAction } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  NotificationType,
  ServiceMilestoneTemplateModel,
  TaskAttachmentModel,
  TaskCommentModel,
  TaskMilestoneModel,
  TaskModel,
  TaskStatus,
} from "@/models/task-models";
import { hasUserPermission, requireApiAuth } from "@/lib/auth-guards";
import { createTaskSchema } from "@/lib/task-validators";
import {
  buildTaskDashboardBucketFilter,
  buildTaskScopeFilter,
  createTaskNotification,
  generateNextTaskCode,
  getInitialMilestonesForService,
  logTaskActivity,
  pickAutoAssignedStaff,
  resolveFirmUsersMap,
  syncOverdueAndRemindersForFirm,
  validateClientAndServiceInFirm,
  validateRoleBasedTaskAssignment,
} from "@/lib/task-helpers";
import { TASK_DASHBOARD_FILTERS } from "@/lib/task-constants";
import { logActivity } from "@/lib/activity-logger";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmId = user.firmId!;
  await syncOverdueAndRemindersForFirm(firmId);

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const status = searchParams.get("status") || "";
  const priority = searchParams.get("priority") || "";
  const clientId = searchParams.get("clientId") || "";
  const serviceId = searchParams.get("serviceId") || "";
  const staffId = searchParams.get("staffId") || "";
  const managerId = searchParams.get("managerId") || "";
  const dueFrom = searchParams.get("dueFrom") || "";
  const dueTo = searchParams.get("dueTo") || "";
  const bucket = searchParams.get("bucket") || "";
  const includeSummary = searchParams.get("includeSummary") === "1";
  const includeDashboardCounts = searchParams.get("includeDashboardCounts") === "1";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));

  const scopeFilter = await buildTaskScopeFilter(user);
  const andConditions: Array<Record<string, unknown>> = [scopeFilter];

  if (status) andConditions.push({ status });
  if (priority) andConditions.push({ priority });
  if (clientId) andConditions.push({ clientId });
  if (serviceId) andConditions.push({ serviceId });
  if (staffId) {
    andConditions.push({
      $or: [{ assignedStaffId: staffId }, { assignedStaffIds: staffId }],
    });
  }
  if (managerId) {
    andConditions.push({
      $or: [{ assignedManagerId: managerId }, { assignedManagerIds: managerId }],
    });
  }

  if (dueFrom || dueTo) {
    const dueFilter: Record<string, Date> = {};
    if (dueFrom) dueFilter.$gte = new Date(dueFrom);
    if (dueTo) {
      const end = new Date(dueTo);
      end.setHours(23, 59, 59, 999);
      dueFilter.$lte = end;
    }
    andConditions.push({ dueDate: dueFilter });
  }

  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    andConditions.push({
      $or: [
        { title: regex },
        { taskCode: regex },
        { clientName: regex },
        { serviceName: regex },
      ],
    });
  }

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
  const next7Days = new Date(endOfToday.getTime() + 7 * 86400000);

  const dashboardBucketFilter = bucket
    ? buildTaskDashboardBucketFilter(bucket, now)
    : null;

  if (dashboardBucketFilter) {
    andConditions.push(dashboardBucketFilter);
  } else if (bucket === "overdue") {
    andConditions.push({ status: TaskStatus.OVERDUE });
  } else if (bucket === "in_progress") {
    andConditions.push({ status: TaskStatus.IN_PROGRESS });
  } else if (bucket === "completed_week") {
    andConditions.push({
      status: TaskStatus.COMPLETED,
      completedAt: { $gte: startOfWeek },
    });
  } else if (bucket === "upcoming") {
    andConditions.push({
      status: { $ne: TaskStatus.COMPLETED },
      dueDate: { $gt: endOfToday, $lte: next7Days },
    });
  } else if (bucket === "my_assigned") {
    andConditions.push({ assignedStaffId: user.id });
  }

  const query = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

  const [total, tasks] = await Promise.all([
    TaskModel.countDocuments(query),
    TaskModel.find(query)
      .sort({ dueDate: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  const taskIds = tasks.map((t) => t._id.toString());
  const serviceIds = Array.from(new Set(tasks.map((t) => t.serviceId).filter(Boolean)));
  const [milestoneCounts, commentCounts, attachmentCounts, svcMilestoneAgg] = await Promise.all([
    TaskMilestoneModel.aggregate([
      { $match: { taskId: { $in: taskIds } } },
      { $group: { _id: "$taskId", count: { $sum: 1 } } },
    ]),
    TaskCommentModel.aggregate([
      { $match: { taskId: { $in: taskIds } } },
      { $group: { _id: "$taskId", count: { $sum: 1 } } },
    ]),
    TaskAttachmentModel.aggregate([
      { $match: { taskId: { $in: taskIds } } },
      { $group: { _id: "$taskId", count: { $sum: 1 } } },
    ]),
    serviceIds.length > 0
      ? ServiceMilestoneTemplateModel.aggregate([
          { $match: { firmId, serviceId: { $in: serviceIds } } },
          {
            $group: {
              _id: "$serviceId",
              total: { $sum: 1 },
              completed: { $sum: { $cond: ["$isCompleted", 1, 0] } },
            },
          },
        ])
      : Promise.resolve([]),
  ]);

  const mMap = new Map(milestoneCounts.map((r) => [String(r._id), r.count]));
  const cMap = new Map(commentCounts.map((r) => [String(r._id), r.count]));
  const aMap = new Map(attachmentCounts.map((r) => [String(r._id), r.count]));
  const svcMilestoneMap = new Map(
    svcMilestoneAgg.map((r) => [
      String(r._id),
      { total: r.total as number, completed: r.completed as number },
    ])
  );

  const usersMap = await resolveFirmUsersMap(
    firmId,
    tasks.flatMap((t) => [
      t.assignedManagerId,
      ...(t.assignedManagerIds ?? []),
      t.assignedStaffId,
      ...(t.assignedStaffIds ?? []),
      t.createdById,
    ])
  );

  let summary = undefined;
  if (includeSummary) {
    const [dueToday, overdue, inProgress, completedThisWeek, myAssigned, upcomingDeadlines] =
      await Promise.all([
        TaskModel.countDocuments({
          $and: [
            scopeFilter,
            { status: { $ne: TaskStatus.COMPLETED }, dueDate: { $gte: startOfToday, $lte: endOfToday } },
          ],
        }),
        TaskModel.countDocuments({ $and: [scopeFilter, { status: TaskStatus.OVERDUE }] }),
        TaskModel.countDocuments({ $and: [scopeFilter, { status: TaskStatus.IN_PROGRESS }] }),
        TaskModel.countDocuments({
          $and: [scopeFilter, { status: TaskStatus.COMPLETED, completedAt: { $gte: startOfWeek } }],
        }),
        TaskModel.countDocuments({
          $and: [
            scopeFilter,
            { assignedStaffId: user.id, status: { $ne: TaskStatus.COMPLETED } },
          ],
        }),
        TaskModel.countDocuments({
          $and: [
            scopeFilter,
            { status: { $ne: TaskStatus.COMPLETED }, dueDate: { $gt: endOfToday, $lte: next7Days } },
          ],
        }),
      ]);

    summary = {
      dueToday,
      overdue,
      inProgress,
      completedThisWeek,
      myAssigned,
      upcomingDeadlines,
    };
  }

  let dashboardCounts: Record<string, number> | undefined = undefined;
  if (includeDashboardCounts) {
    const countEntries = await Promise.all(
      TASK_DASHBOARD_FILTERS.map(async (f) => {
        const fFilter = buildTaskDashboardBucketFilter(f.key, now);
        const count = fFilter
          ? await TaskModel.countDocuments({ $and: [scopeFilter, fFilter] })
          : 0;
        return [f.key, count] as const;
      })
    );
    dashboardCounts = Object.fromEntries(countEntries);
  }

  return NextResponse.json({
    tasks: tasks.map((t) => {
      const id = t._id.toString();
      const taskMCount = mMap.get(id) ?? 0;
      const svcM = svcMilestoneMap.get(t.serviceId);
      const effectiveMilestoneCount =
        taskMCount > 0 ? taskMCount : svcM?.total ?? 0;
      const effectiveCompletionPct =
        taskMCount > 0
          ? t.completionPct
          : svcM && svcM.total > 0
          ? Math.round((svcM.completed / svcM.total) * 100)
          : t.completionPct;

      const mgrIds = Array.from(
        new Set(
          [
            ...(t.assignedManagerIds ?? []),
            ...(t.assignedManagerId ? [t.assignedManagerId] : []),
          ].filter(Boolean)
        )
      );
      const stfIds = Array.from(
        new Set(
          [
            ...(t.assignedStaffIds ?? []),
            ...(t.assignedStaffId ? [t.assignedStaffId] : []),
          ].filter(Boolean)
        )
      );
      const assignedManagers = mgrIds
        .map((mid) => usersMap.get(mid))
        .filter((u): u is NonNullable<typeof u> => Boolean(u));
      const assignedStaffMembers = stfIds
        .map((sid) => usersMap.get(sid))
        .filter((u): u is NonNullable<typeof u> => Boolean(u));

      return {
        id,
        taskCode: t.taskCode,
        title: t.title,
        description: t.description,
        clientId: t.clientId,
        clientName: t.clientName,
        serviceId: t.serviceId,
        serviceName: t.serviceName,
        assignedManagerId: t.assignedManagerId,
        assignedManagerIds: mgrIds,
        assignedManager: assignedManagers[0] ?? null,
        assignedManagers,
        assignedStaffId: t.assignedStaffId,
        assignedStaffIds: stfIds,
        assignedStaff: assignedStaffMembers[0] ?? null,
        assignedStaffMembers,
        priority: t.priority,
        status: t.status,
        startDate: t.startDate,
        dueDate: t.dueDate,
        completedAt: t.completedAt,
        completionPct: effectiveCompletionPct,
        isApproved: t.isApproved,
        hasPendingIssue: Boolean(t.hasPendingIssue),
        isOnHold: Boolean(t.isOnHold),
        counts: {
          milestones: effectiveMilestoneCount,
          comments: cMap.get(id) ?? 0,
          attachments: aMap.get(id) ?? 0,
        },
        createdAt: t.createdAt,
      };
    }),
    summary,
    dashboardCounts,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  if (user.role === Role.MANAGER) {
    const canCreate = await hasUserPermission(
      user,
      "TASK_MANAGEMENT",
      PermissionAction.CREATE
    );
    if (!canCreate) {
      return NextResponse.json(
        { error: "Forbidden. You do not have permission to create new tasks." },
        { status: 403 }
      );
    }
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const firmId = user.firmId!;

  const resolved = await validateClientAndServiceInFirm(firmId, data.clientId, data.serviceId);
  if (!resolved) {
    return NextResponse.json(
      { error: "Client or service not found in your firm." },
      { status: 404 }
    );
  }

  const startDate = new Date(data.startDate);
  const dueDate = new Date(data.dueDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(dueDate.getTime())) {
    return NextResponse.json({ error: "Invalid start or due date." }, { status: 400 });
  }
  if (dueDate < startDate) {
    return NextResponse.json(
      { error: "Due date cannot be earlier than start date." },
      { status: 400 }
    );
  }

  const assignment = await validateRoleBasedTaskAssignment({
    user,
    requestedManagerId: data.assignedManagerId,
    requestedManagerIds: data.assignedManagerIds,
    requestedStaffId: data.assignedStaffId,
    requestedStaffIds: data.assignedStaffIds,
    autoAssign: data.autoAssign,
    isUpdate: false,
  });
  if ("error" in assignment) {
    return NextResponse.json({ error: assignment.error }, { status: assignment.status });
  }

  const assignedManagerId = assignment.assignedManagerId;
  const assignedManagerIds = assignment.assignedManagerIds;
  let assignedStaffId = assignment.assignedStaffId;
  let assignedStaffIds = assignment.assignedStaffIds;

  if (data.autoAssign && assignedStaffIds.length === 0) {
    const auto = await pickAutoAssignedStaff({
      firmId,
      clientId: data.clientId,
      serviceId: data.serviceId,
      preferredManagerId: assignedManagerId,
    });
    assignedStaffId = auto.staffId;
    assignedStaffIds = auto.staffId ? [auto.staffId] : [];
  }

  try {
    await connectDB();
    const taskCode = await generateNextTaskCode(firmId);
    const initialMilestones =
      data.milestones && data.milestones.length > 0
        ? data.milestones
        : await getInitialMilestonesForService(firmId, data.serviceId, resolved.service.name);

    const task = await TaskModel.create({
      taskCode,
      firmId,
      title: data.title,
      description: data.description || null,
      clientId: resolved.client.id,
      clientName: resolved.client.name,
      serviceId: resolved.service.id,
      serviceName: resolved.service.name,
      assignedManagerId,
      assignedManagerIds,
      assignedStaffId,
      assignedStaffIds,
      priority: data.priority,
      status: TaskStatus.PENDING,
      startDate,
      dueDate,
      hasPendingIssue: Boolean(data.hasPendingIssue),
      isOnHold: Boolean(data.isOnHold),
      createdById: user.id,
    });

    const taskId = task._id.toString();

    if (initialMilestones.length > 0) {
      await TaskMilestoneModel.insertMany(
        initialMilestones.map((m, idx) => ({
          firmId,
          taskId,
          title: m.title,
          description: m.description ?? null,
          sortOrder: idx + 1,
        }))
      );
    }

    await logTaskActivity({
      firmId,
      taskId,
      userId: user.id,
      userName: user.name,
      action: "TASK_CREATED",
      details: {
        taskCode,
        clientName: resolved.client.name,
        serviceName: resolved.service.name,
        assignedStaffId,
        autoAssigned: data.autoAssign,
      },
    });

    for (const mgrId of assignedManagerIds) {
      if (mgrId !== user.id) {
        await createTaskNotification({
          firmId,
          userId: mgrId,
          taskId,
          type: NotificationType.TASK_ASSIGNED,
          title: `New Task Assigned: ${taskCode}`,
          message: `You have been assigned "${task.title}" for ${resolved.client.name} (Due ${dueDate
            .toISOString()
            .slice(0, 10)}).`,
        });
      }
    }

    for (const stfId of assignedStaffIds) {
      if (stfId !== user.id) {
        await createTaskNotification({
          firmId,
          userId: stfId,
          taskId,
          type: NotificationType.TASK_ASSIGNED,
          title: `New Task Assigned: ${taskCode}`,
          message: `You have been assigned "${task.title}" for ${resolved.client.name} (Due ${dueDate
            .toISOString()
            .slice(0, 10)}).`,
        });
      }
    }

    await logActivity({
      userId: user.id,
      firmId,
      action: "TASK_CREATED",
      entityType: "Task",
      entityId: taskId,
      details: { taskCode, title: task.title },
    });

    return NextResponse.json({ task: { id: taskId, ...task.toObject() } }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/tasks] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create task." },
      { status: 500 }
    );
  }
}
