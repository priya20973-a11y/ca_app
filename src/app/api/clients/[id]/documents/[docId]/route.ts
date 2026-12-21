import { NextResponse } from "next/server";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import { connectDB } from "@/lib/mongodb";
import { ClientDocumentModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { logActivity } from "@/lib/activity-logger";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "VIEW");
  if (errorResponse) return errorResponse;

  const { id, docId } = await context.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(docId)) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  await connectDB();
  const doc = await ClientDocumentModel.findOne({
    _id: new mongoose.Types.ObjectId(docId),
    clientId: new mongoose.Types.ObjectId(id),
    firmId: new mongoose.Types.ObjectId(user.firmId!),
  }).lean();

  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  try {
    const fileBuffer = await fs.readFile(doc.filePath);
    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": doc.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${doc.fileName.replace(/"/g, "")}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found on disk." }, { status: 404 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "EDIT");
  if (errorResponse) return errorResponse;

  const { id, docId } = await context.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(docId)) {
    return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
  }

  await connectDB();
  const doc = await ClientDocumentModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(docId),
    clientId: new mongoose.Types.ObjectId(id),
    firmId: new mongoose.Types.ObjectId(user.firmId!),
  }).lean();

  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  await fs.unlink(doc.filePath).catch(() => {});

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_DOCUMENT_DELETED",
    entityType: "ClientDocument",
    entityId: docId,
    details: { fileName: doc.fileName },
  });

  return NextResponse.json({ message: "Document deleted." });
}
