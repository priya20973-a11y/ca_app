import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { NotificationType, TaskCommentModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { taskCommentSchema } from "@/lib/task-validators";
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

  const parsed = taskCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const comment = await TaskCommentModel.create({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    content: parsed.data.content,
  });

  await logTaskActivity({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "COMMENT_ADDED",
    details: { commentId: comment._id.toString() },
  });

  const recipients = Array.from(
    new Set(
      [task.assignedStaffId, task.assignedManagerId].filter(
        (uid): uid is string => Boolean(uid && uid !== user.id)
      )
    )
  );
  for (const uid of recipients) {
    await createTaskNotification({
      firmId: user.firmId!,
      userId: uid,
      taskId: id,
      type: NotificationType.TASK_COMMENT,
      title: `New Comment on ${task.taskCode}`,
      message: `${user.name}: ${parsed.data.content.slice(0, 120)}`,
    });
  }

  return NextResponse.json(
    { comment: { id: comment._id.toString(), ...comment.toObject() } },
    { status: 201 }
  );
}
