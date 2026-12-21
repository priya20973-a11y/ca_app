import { NextResponse } from "next/server";
import mongoose from "mongoose";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ClientDocumentModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { logActivity } from "@/lib/activity-logger";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "EDIT");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid client ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const clientObjId = new mongoose.Types.ObjectId(id);

  const client = await ClientModel.findOne({ _id: clientObjId, firmId: firmObjId })
    .select("clientId name")
    .lean();
  if (!client) {
    return NextResponse.json({ error: "Client not found in your firm." }, { status: 404 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const titleRaw = formData.get("title");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "A valid file is required." }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: "File size exceeds 10 MB limit." },
      { status: 400 }
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const title =
    typeof titleRaw === "string" && titleRaw.trim()
      ? titleRaw.trim().slice(0, 120)
      : safeName;

  const uploadDir = path.join(
    process.cwd(),
    "uploads",
    "clients",
    user.firmId!,
    id
  );
  await fs.mkdir(uploadDir, { recursive: true });

  const uniquePrefix = crypto.randomBytes(6).toString("hex");
  const storedPath = path.join(uploadDir, `${uniquePrefix}-${safeName}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(storedPath, buffer);

  const doc = await ClientDocumentModel.create({
    firmId: firmObjId,
    clientId: clientObjId,
    title,
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    fileSize: file.size,
    filePath: storedPath,
    uploadedById: new mongoose.Types.ObjectId(user.id),
  });

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_DOCUMENT_UPLOADED",
    entityType: "ClientDocument",
    entityId: doc._id.toString(),
    details: { clientId: client.clientId, title, fileName: file.name },
  });

  return NextResponse.json(
    {
      message: "Document uploaded successfully.",
      document: {
        id: doc._id.toString(),
        title: doc.title,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        createdAt: doc.createdAt,
      },
    },
    { status: 201 }
  );
}
