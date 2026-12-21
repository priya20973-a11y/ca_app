import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  NotificationType,
  TaskActivityModel,
  TaskAttachmentModel,
  TaskCommentModel,
  TaskMilestoneModel,
  TaskModel,
  TaskStatus,
  TaskTimeLogModel,
} from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { updateTaskSchema } from "@/lib/task-validators";
import {
  canUserAccessTask,
  createTaskNotification,
  logTaskActivity,
  resolveFirmUsersMap,
  validateClientAndServiceInFirm,
  validateRoleBasedTaskAssignment,
} from "@/lib/task-helpers";
import { logActivity } from "@/lib/activity-logger";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await connectDB();
  const task = await TaskModel.findById(id).lean();
  if (!task || !(await canUserAccessTask(user, task))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  const [milestones, attachments, comments, activities, timeLogs] = await Promise.all([
    TaskMilestoneModel.find({ taskId: id }).sort({ sortOrder: 1 }).lean(),
    TaskAttachmentModel.find({ taskId: id }).sort({ createdAt: -1 }).lean(),
    TaskCommentModel.find({ taskId: id }).sort({ createdAt: 1 }).lean(),
    TaskActivityModel.find({ taskId: id }).sort({ createdAt: -1 }).limit(50).lean(),
    TaskTimeLogModel.find({ taskId: id }).sort({ startedAt: -1 }).limit(20).lean(),
  ]);

  const existingMgrIds = Array.from(
    new Set(
      [
        ...(task.assignedManagerIds ?? []),
        ...(task.assignedManagerId ? [task.assignedManagerId] : []),
      ].filter(Boolean)
    )
  );
  const existingStfIds = Array.from(
    new Set(
      [
        ...(task.assignedStaffIds ?? []),
        ...(task.assignedStaffId ? [task.assignedStaffId] : []),
      ].filter(Boolean)
    )
  );

  const userIds: Array<string | null> = [
    ...existingMgrIds,
    ...existingStfIds,
    task.createdById,
    task.approvedById,
    ...attachments.map((a) => a.uploadedById),
    ...timeLogs.map((l) => l.staffId),
  ];
  const usersMap = await resolveFirmUsersMap(user.firmId!, userIds);
  const assignedManagers = existingMgrIds
    .map((mid) => usersMap.get(mid))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const assignedStaffMembers = existingStfIds
    .map((sid) => usersMap.get(sid))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  return NextResponse.json({
    task: {
      id: task._id.toString(),
      taskCode: task.taskCode,
      title: task.title,
      description: task.description,
      clientId: task.clientId,
      clientName: task.clientName,
      serviceId: task.serviceId,
      serviceName: task.serviceName,
      assignedManagerId: task.assignedManagerId,
      assignedManagerIds: existingMgrIds,
      assignedManager: assignedManagers[0] ?? null,
      assignedManagers,
      assignedStaffId: task.assignedStaffId,
      assignedStaffIds: existingStfIds,
      assignedStaff: assignedStaffMembers[0] ?? null,
      assignedStaffMembers,
      priority: task.priority,
      status: task.status,
      startDate: task.startDate,
      dueDate: task.dueDate,
      completedAt: task.completedAt,
      completionPct: task.completionPct,
      isApproved: task.isApproved,
      hasPendingIssue: Boolean(task.hasPendingIssue),
      isOnHold: Boolean(task.isOnHold),
      reviewNotes: task.reviewNotes,
      createdBy: usersMap.get(task.createdById) ?? null,
      approvedBy: task.approvedById ? usersMap.get(task.approvedById) ?? null : null,
      milestones: milestones.map((m) => ({ ...m, id: m._id.toString() })),
      attachments: attachments.map((a) => ({
        ...a,
        id: a._id.toString(),
        uploadedBy: usersMap.get(a.uploadedById) ?? null,
      })),
      comments: comments.map((c) => ({ ...c, id: c._id.toString() })),
      activities: activities.map((act) => ({ ...act, id: act._id.toString() })),
      timeLogs: timeLogs.map((l) => ({
        ...l,
        id: l._id.toString(),
        staff: usersMap.get(l.staffId) ?? null,
      })),
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await connectDB();
  const existing = await TaskModel.findById(id).lean();
  if (!existing || !(await canUserAccessTask(user, existing))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (user.role === Role.STAFF) {
    if (
      data.title !== undefined ||
      data.description !== undefined ||
      data.clientId !== undefined ||
      data.serviceId !== undefined ||
      data.assignedManagerId !== undefined ||
      data.assignedManagerIds !== undefined ||
      data.assignedStaffId !== undefined ||
      data.assignedStaffIds !== undefined ||
      data.priority !== undefined ||
      data.startDate !== undefined ||
      data.dueDate !== undefined
    ) {
      return NextResponse.json(
        { error: "Forbidden. Staff can only update task status on their assigned tasks." },
        { status: 403 }
      );
    }
  }

  const existingMgrIds = Array.from(
    new Set(
      [
        ...(existing.assignedManagerIds ?? []),
        ...(existing.assignedManagerId ? [existing.assignedManagerId] : []),
      ].filter(Boolean)
    )
  );
  const existingStfIds = Array.from(
    new Set(
      [
        ...(existing.assignedStaffIds ?? []),
        ...(existing.assignedStaffId ? [existing.assignedStaffId] : []),
      ].filter(Boolean)
    )
  );

  let nextAssignedManagerId = existing.assignedManagerId;
  let nextAssignedManagerIds = existingMgrIds;
  let nextAssignedStaffId = existing.assignedStaffId;
  let nextAssignedStaffIds = existingStfIds;

  if (
    user.role !== Role.STAFF &&
    (data.assignedManagerId !== undefined ||
      data.assignedManagerIds !== undefined ||
      data.assignedStaffId !== undefined ||
      data.assignedStaffIds !== undefined)
  ) {
    const assignment = await validateRoleBasedTaskAssignment({
      user,
      requestedManagerId: data.assignedManagerId,
      requestedManagerIds: data.assignedManagerIds,
      requestedStaffId: data.assignedStaffId,
      requestedStaffIds: data.assignedStaffIds,
      existingManagerId: existing.assignedManagerId,
      existingManagerIds: existingMgrIds,
      existingStaffId: existing.assignedStaffId,
      existingStaffIds: existingStfIds,
      isUpdate: true,
    });
    if ("error" in assignment) {
      return NextResponse.json({ error: assignment.error }, { status: assignment.status });
    }
    nextAssignedManagerId = assignment.assignedManagerId;
    nextAssignedManagerIds = assignment.assignedManagerIds;
    nextAssignedStaffId = assignment.assignedStaffId;
    nextAssignedStaffIds = assignment.assignedStaffIds;
  }

  let clientName = existing.clientName;
  let serviceName = existing.serviceName;
  if (data.clientId || data.serviceId) {
    const resolved = await validateClientAndServiceInFirm(
      user.firmId!,
      data.clientId ?? existing.clientId,
      data.serviceId ?? existing.serviceId
    );
    if (!resolved) {
      return NextResponse.json(
        { error: "Client or service not found in your firm." },
        { status: 404 }
      );
    }
    clientName = resolved.client.name;
    serviceName = resolved.service.name;
  }

  const nextStatus = data.status ?? existing.status;
  const completedAt =
    nextStatus === TaskStatus.COMPLETED
      ? existing.completedAt ?? new Date()
      : data.status
      ? null
      : existing.completedAt;

  const updated = await TaskModel.findByIdAndUpdate(
    id,
    {
      $set: {
        title: data.title ?? existing.title,
        description: data.description !== undefined ? data.description : existing.description,
        clientId: data.clientId ?? existing.clientId,
        clientName,
        serviceId: data.serviceId ?? existing.serviceId,
        serviceName,
        assignedManagerId: nextAssignedManagerId,
        assignedManagerIds: nextAssignedManagerIds,
        assignedStaffId: nextAssignedStaffId,
        assignedStaffIds: nextAssignedStaffIds,
        priority: data.priority ?? existing.priority,
        status: nextStatus,
        startDate: data.startDate ? new Date(data.startDate) : existing.startDate,
        dueDate: data.dueDate ? new Date(data.dueDate) : existing.dueDate,
        hasPendingIssue:
          data.hasPendingIssue !== undefined
            ? data.hasPendingIssue
            : data.status === TaskStatus.PENDING_ISSUES
            ? true
            : Boolean(existing.hasPendingIssue),
        isOnHold:
          data.isOnHold !== undefined
            ? data.isOnHold
            : data.status === TaskStatus.ON_HOLD
            ? true
            : data.status && data.status !== TaskStatus.ON_HOLD
            ? false
            : Boolean(existing.isOnHold),
        completedAt,
      },
    },
    { new: true }
  ).lean();

  await logTaskActivity({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "TASK_UPDATED",
    details: {
      previousStatus: existing.status,
      newStatus: updated?.status,
      reassignedTo:
        data.assignedStaffId !== undefined && data.assignedStaffId !== existing.assignedStaffId
          ? data.assignedStaffId
          : undefined,
    },
  });

  for (const mgrId of nextAssignedManagerIds) {
    if (!existingMgrIds.includes(mgrId) && mgrId !== user.id) {
      await createTaskNotification({
        firmId: user.firmId!,
        userId: mgrId,
        taskId: id,
        type: NotificationType.TASK_ASSIGNED,
        title: `Task Assigned: ${existing.taskCode}`,
        message: `You have been assigned "${updated?.title || existing.title}" for ${clientName}.`,
      });
    }
  }

  for (const stfId of nextAssignedStaffIds) {
    if (!existingStfIds.includes(stfId) && stfId !== user.id) {
      await createTaskNotification({
        firmId: user.firmId!,
        userId: stfId,
        taskId: id,
        type: NotificationType.TASK_ASSIGNED,
        title: `Task Assigned: ${existing.taskCode}`,
        message: `You have been assigned "${updated?.title || existing.title}" for ${clientName}.`,
      });
    }
  }

  return NextResponse.json({ task: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await connectDB();
  const existing = await TaskModel.findById(id).lean();
  if (!existing || !(await canUserAccessTask(user, existing))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await Promise.all([
    TaskModel.deleteOne({ _id: id }),
    TaskMilestoneModel.deleteMany({ taskId: id }),
    TaskCommentModel.deleteMany({ taskId: id }),
    TaskAttachmentModel.deleteMany({ taskId: id }),
    TaskActivityModel.deleteMany({ taskId: id }),
    TaskTimeLogModel.deleteMany({ taskId: id }),
  ]);

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "TASK_DELETED",
    entityType: "Task",
    entityId: id,
    details: { taskCode: existing.taskCode, title: existing.title },
  });

  return NextResponse.json({ success: true });
}
