import { NextResponse } from "next/server";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import { PermissionAction } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { DocumentAttachmentModel } from "@/models/document-models";
import { requireApiPermission } from "@/lib/auth-guards";

export async function GET(
  _req: Request,
  context: { params: Promise<{ attachmentId: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { attachmentId } = await context.params;
  if (!mongoose.isValidObjectId(attachmentId)) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  await connectDB();
  const attachment = await DocumentAttachmentModel.findOne({
    _id: attachmentId,
    firmId: user.firmId!,
  }).lean();

  if (!attachment) {
    return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
  }

  try {
    const buffer = await fs.readFile(attachment.filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(attachment.fileName)}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found on storage." }, { status: 404 });
  }
}
