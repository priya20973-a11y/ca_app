import { NextResponse } from "next/server";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { TaskAttachmentModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { canUserAccessTask } from "@/lib/task-helpers";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const { id, attachmentId } = await context.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(attachmentId)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await connectDB();
  const task = await TaskModel.findById(id).lean();
  if (!task || !(await canUserAccessTask(user, task))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  const attachment = await TaskAttachmentModel.findOne({
    _id: attachmentId,
    taskId: id,
    firmId: user.firmId!,
  }).lean();
  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  try {
    const fileBuffer = await fs.readFile(attachment.filePath);
    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": attachment.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${attachment.fileName.replace(/"/g, "")}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing on disk." }, { status: 404 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const { id, attachmentId } = await context.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(attachmentId)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  await connectDB();
  const task = await TaskModel.findById(id).lean();
  if (!task || !(await canUserAccessTask(user, task))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  const attachment = await TaskAttachmentModel.findOne({
    _id: attachmentId,
    taskId: id,
    firmId: user.firmId!,
  }).lean();
  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  await TaskAttachmentModel.deleteOne({ _id: attachment._id });
  await fs.unlink(attachment.filePath).catch(() => {});

  return NextResponse.json({ success: true });
}
