import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { NotificationModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { syncOverdueAndRemindersForFirm } from "@/lib/task-helpers";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmId = user.firmId!;
  await syncOverdueAndRemindersForFirm(firmId);

  const [notifications, unreadCount] = await Promise.all([
    NotificationModel.find({ firmId, userId: user.id })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    NotificationModel.countDocuments({ firmId, userId: user.id, isRead: false }),
  ]);

  const taskIds = Array.from(
    new Set(
      notifications
        .map((n) => n.taskId)
        .filter((id): id is string => Boolean(id && mongoose.isValidObjectId(id)))
    )
  );
  const tasks =
    taskIds.length > 0
      ? await TaskModel.find({ _id: { $in: taskIds } })
          .select("taskCode title")
          .lean()
      : [];
  const taskMap = new Map(
    tasks.map((t) => [t._id.toString(), { id: t._id.toString(), taskCode: t.taskCode, title: t.title }])
  );

  return NextResponse.json({
    notifications: notifications.map((n) => ({
      id: n._id.toString(),
      type: n.type,
      title: n.title,
      message: n.message,
      isRead: n.isRead,
      createdAt: n.createdAt,
      task: n.taskId ? taskMap.get(n.taskId) ?? null : null,
    })),
    unreadCount,
  });
}

export async function PATCH(req: Request) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  let body: { id?: string; markAll?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  await connectDB();
  const firmId = user.firmId!;
  const now = new Date();

  if (body.markAll) {
    await NotificationModel.updateMany(
      { firmId, userId: user.id, isRead: false },
      { $set: { isRead: true, readAt: now } }
    );
  } else if (body.id && mongoose.isValidObjectId(body.id)) {
    await NotificationModel.updateMany(
      { _id: body.id, firmId, userId: user.id },
      { $set: { isRead: true, readAt: now } }
    );
  }

  const unreadCount = await NotificationModel.countDocuments({
    firmId,
    userId: user.id,
    isRead: false,
  });

  return NextResponse.json({ unreadCount });
}
