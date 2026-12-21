import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import {
  NotificationType,
  StaffActivityStatus,
  TaskModel,
  TaskStatus,
  TaskTimeLogModel,
} from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { taskReviewSchema } from "@/lib/task-validators";
import {
  canUserAccessTask,
  createTaskNotification,
  logTaskActivity,
} from "@/lib/task-helpers";

export async function POST(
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
  const task = await TaskModel.findById(id).lean();
  if (!task || !(await canUserAccessTask(user, task))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = taskReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const { action, notes } = parsed.data;
  const firmId = user.firmId!;

  if (action === "SUBMIT_FOR_REVIEW") {
    const updated = await TaskModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: TaskStatus.UNDER_REVIEW,
          reviewNotes: notes ?? task.reviewNotes,
        },
      },
      { new: true }
    ).lean();

    await logTaskActivity({
      firmId,
      taskId: id,
      userId: user.id,
      userName: user.name,
      action: "SUBMITTED_FOR_REVIEW",
      details: { notes },
    });

    let reviewerId = task.assignedManagerId;
    if (!reviewerId) {
      const caAdmin = await UserModel.findOne({
        firmId: new mongoose.Types.ObjectId(firmId),
        role: Role.CA_ADMIN,
      })
        .select("_id")
        .lean();
      reviewerId = caAdmin?._id.toString() ?? null;
    }

    if (reviewerId && reviewerId !== user.id) {
      await createTaskNotification({
        firmId,
        userId: reviewerId,
        taskId: id,
        type: NotificationType.REVIEW_SUBMITTED,
        title: `Review Requested: ${task.taskCode}`,
        message: `${user.name} submitted "${task.title}" (${task.clientName}) for review.`,
      });
    }

    return NextResponse.json({ task: updated });
  }

  if (user.role === Role.STAFF) {
    return NextResponse.json(
      { error: "Forbidden. Only managers or CA can approve or return work." },
      { status: 403 }
    );
  }

  if (action === "APPROVE") {
    const now = new Date();
    const updated = await TaskModel.findByIdAndUpdate(
      id,
      {
        $set: {
          status: TaskStatus.COMPLETED,
          isApproved: true,
          approvedById: user.id,
          approvedAt: now,
          completedAt: now,
          completionPct: 100,
          reviewNotes: notes ?? task.reviewNotes,
        },
      },
      { new: true }
    ).lean();

    await TaskTimeLogModel.updateMany(
      { taskId: id, status: { $in: [StaffActivityStatus.ACTIVE, StaffActivityStatus.PAUSED] } },
      { $set: { status: StaffActivityStatus.COMPLETED, endedAt: now } }
    );

    await logTaskActivity({
      firmId,
      taskId: id,
      userId: user.id,
      userName: user.name,
      action: "WORK_APPROVED",
      details: { notes },
    });

    if (task.assignedStaffId && task.assignedStaffId !== user.id) {
      await createTaskNotification({
        firmId,
        userId: task.assignedStaffId,
        taskId: id,
        type: NotificationType.WORK_APPROVED,
        title: `Work Approved: ${task.taskCode}`,
        message: `${user.name} approved "${task.title}" (${task.clientName}).`,
      });
    }

    return NextResponse.json({ task: updated });
  }

  const updated = await TaskModel.findByIdAndUpdate(
    id,
    {
      $set: {
        status: TaskStatus.REWORK,
        isApproved: false,
        reviewNotes: notes || "Returned for correction",
      },
    },
    { new: true }
  ).lean();

  await logTaskActivity({
    firmId,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "RETURNED_FOR_REWORK",
    details: { notes },
  });

  if (task.assignedStaffId && task.assignedStaffId !== user.id) {
    await createTaskNotification({
      firmId,
      userId: task.assignedStaffId,
      taskId: id,
      type: NotificationType.WORK_RETURNED,
      title: `Rework Requested: ${task.taskCode}`,
      message: `${user.name} returned "${task.title}" for correction${notes ? `: ${notes}` : "."}`,
    });
  }

  return NextResponse.json({ task: updated });
}
