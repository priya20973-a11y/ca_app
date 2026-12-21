import { NextResponse } from "next/server";
import mongoose from "mongoose";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { TaskAttachmentModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { canUserAccessTask, logTaskActivity } from "@/lib/task-helpers";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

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

  const formData = await req.formData();
  const file = formData.get("file");
  const titleRaw = formData.get("title");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "A valid file is required." }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File size exceeds 10 MB limit." }, { status: 400 });
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const title =
    typeof titleRaw === "string" && titleRaw.trim()
      ? titleRaw.trim().slice(0, 120)
      : safeName;

  const uploadDir = path.join(process.cwd(), "uploads", "tasks", user.firmId!, id);
  await fs.mkdir(uploadDir, { recursive: true });

  const uniquePrefix = crypto.randomBytes(6).toString("hex");
  const storedPath = path.join(uploadDir, `${uniquePrefix}-${safeName}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(storedPath, buffer);

  const attachment = await TaskAttachmentModel.create({
    firmId: user.firmId!,
    taskId: id,
    title,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    fileSize: file.size,
    filePath: storedPath,
    uploadedById: user.id,
  });

  await logTaskActivity({
    firmId: user.firmId!,
    taskId: id,
    userId: user.id,
    userName: user.name,
    action: "ATTACHMENT_ADDED",
    details: { title, fileName: file.name },
  });

  return NextResponse.json(
    { attachment: { id: attachment._id.toString(), ...attachment.toObject() } },
    { status: 201 }
  );
}
