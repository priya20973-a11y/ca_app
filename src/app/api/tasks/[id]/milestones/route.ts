import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { TaskMilestoneModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import {
  addTaskMilestoneSchema,
  taskMilestoneUpdateSchema,
} from "@/lib/task-validators";
import {
  canUserAccessTask,
  logTaskActivity,
  recalculateTaskCompletion,
} from "@/lib/task-helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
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

  const parsed = addTaskMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const last = await TaskMilestoneModel.findOne({ taskId: id })
    .sort({ sortOrder: -1 })
    .select("sortOrder")
    .lean();

  const milestone = await TaskMilestoneModel.create({
    firmId: user.firmId!,
    taskId: id,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    sortOrder: (last?.sortOrder ?? 0) + 1,
  });

  const completionPct = await recalculateTaskCompletion(id);

  await logTaskActivity({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "MILESTONE_ADDED",
    details: { milestoneTitle: milestone.title },
  });

  return NextResponse.json(
    { milestone: { id: milestone._id.toString(), ...milestone.toObject() }, completionPct },
    { status: 201 }
  );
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

  const parsed = taskMilestoneUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.isApproved !== undefined && user.role === Role.STAFF) {
    return NextResponse.json(
      { error: "Forbidden. Only managers or CA can approve milestones." },
      { status: 403 }
    );
  }

  if (!mongoose.isValidObjectId(data.milestoneId)) {
    return NextResponse.json({ error: "Milestone not found." }, { status: 404 });
  }

  const existing = await TaskMilestoneModel.findOne({
    _id: data.milestoneId,
    taskId: id,
    firmId: user.firmId!,
  }).lean();
  if (!existing) {
    return NextResponse.json({ error: "Milestone not found." }, { status: 404 });
  }

  const milestone = await TaskMilestoneModel.findByIdAndUpdate(
    existing._id,
    {
      $set: {
        isCompleted: data.isCompleted !== undefined ? data.isCompleted : existing.isCompleted,
        completedAt:
          data.isCompleted === true
            ? new Date()
            : data.isCompleted === false
            ? null
            : existing.completedAt,
        completedById:
          data.isCompleted === true
            ? user.id
            : data.isCompleted === false
            ? null
            : existing.completedById,
        isApproved: data.isApproved !== undefined ? data.isApproved : existing.isApproved,
        approvedAt:
          data.isApproved === true
            ? new Date()
            : data.isApproved === false
            ? null
            : existing.approvedAt,
        approvedById:
          data.isApproved === true
            ? user.id
            : data.isApproved === false
            ? null
            : existing.approvedById,
        notes: data.notes !== undefined ? data.notes : existing.notes,
      },
    },
    { new: true }
  ).lean();

  const completionPct = await recalculateTaskCompletion(id);

  await logTaskActivity({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "MILESTONE_UPDATED",
    details: {
      milestoneTitle: milestone?.title,
      isCompleted: milestone?.isCompleted,
      isApproved: milestone?.isApproved,
      completionPct,
    },
  });

  return NextResponse.json({ milestone, completionPct });
}
