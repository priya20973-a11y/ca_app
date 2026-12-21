import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  DocumentAttachmentModel,
  DocumentMovementLogModel,
  DocumentRegisterType,
  DocumentStatus,
  InwardDocumentModel,
  OutwardDocumentModel,
} from "@/models/document-models";
import { requireApiPermission } from "@/lib/auth-guards";
import { getStartOfToday, saveDocumentUploadFile } from "@/lib/document-helpers";
import { logActivity } from "@/lib/activity-logger";

const patchInwardSchema = z.object({
  registerType: z.literal("INWARD").optional().default("INWARD"),
  status: z.enum(["WITH_US", "RETURNED", "PENDING", "OVERDUE"]).optional(),
  expectedReturnDate: z.string().optional().nullable(),
  actualReturnDate: z.string().optional().nullable(),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "INWARD";
  const firmId = user.firmId!;

  await connectDB();

  if (type === "OUTWARD") {
    const doc = await OutwardDocumentModel.findOne({ _id: id, firmId }).lean();
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const [attachments, movements] = await Promise.all([
      DocumentAttachmentModel.find({ outwardDocumentId: id, firmId })
        .sort({ createdAt: -1 })
        .lean(),
      DocumentMovementLogModel.find({ outwardDocumentId: id, firmId })
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    return NextResponse.json({
      registerType: "OUTWARD",
      document: {
        ...doc,
        id: doc._id.toString(),
        attachments: attachments.map((a) => ({ ...a, id: a._id.toString() })),
        movements: movements.map((m) => ({ ...m, id: m._id.toString() })),
      },
    });
  }

  const doc = await InwardDocumentModel.findOne({ _id: id, firmId }).lean();
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  const [attachments, movements] = await Promise.all([
    DocumentAttachmentModel.find({ inwardDocumentId: id, firmId })
      .sort({ createdAt: -1 })
      .lean(),
    DocumentMovementLogModel.find({ inwardDocumentId: id, firmId })
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  return NextResponse.json({
    registerType: "INWARD",
    document: {
      ...doc,
      id: doc._id.toString(),
      documentTypes:
        Array.isArray(doc.documentTypes) && doc.documentTypes.length > 0
          ? doc.documentTypes
          : doc.documentType
          ? [doc.documentType]
          : [],
      attachments: attachments.map((a) => ({ ...a, id: a._id.toString() })),
      movements: movements.map((m) => ({ ...m, id: m._id.toString() })),
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.EDIT
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const firmId = user.firmId!;
  const contentType = req.headers.get("content-type") || "";
  await connectDB();

  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData();
    const registerType = fd.get("registerType") === "OUTWARD" ? "OUTWARD" : "INWARD";
    const category = fd.get("category") === "ACKNOWLEDGEMENT" ? "ACKNOWLEDGEMENT" : "DOCUMENT";
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "A valid file is required." }, { status: 400 });
    }

    if (registerType === "OUTWARD") {
      const existing = await OutwardDocumentModel.findOne({ _id: id, firmId })
        .select("outwardNo")
        .lean();
      if (!existing) {
        return NextResponse.json({ error: "Document not found." }, { status: 404 });
      }
      const saved = await saveDocumentUploadFile({
        firmId,
        subDir: category === "ACKNOWLEDGEMENT" ? "acknowledgements" : "outward",
        file,
      });
      if ("error" in saved) {
        return NextResponse.json({ error: saved.error }, { status: saved.status });
      }

      const attachment = await DocumentAttachmentModel.create({
        firmId,
        outwardDocumentId: id,
        category,
        ...saved,
        uploadedById: user.id,
        uploadedByName: user.name,
      });
      await DocumentMovementLogModel.create({
        firmId,
        registerType: DocumentRegisterType.OUTWARD,
        outwardDocumentId: id,
        action:
          category === "ACKNOWLEDGEMENT"
            ? "ACKNOWLEDGEMENT_UPLOADED"
            : "ATTACHMENT_UPLOADED",
        description: `Uploaded ${category.toLowerCase()} "${saved.fileName}" to ${existing.outwardNo}.`,
        performedById: user.id,
        performedByName: user.name,
      });
      return NextResponse.json(
        { attachment: { id: attachment._id.toString(), ...attachment.toObject() } },
        { status: 201 }
      );
    }

    const existing = await InwardDocumentModel.findOne({ _id: id, firmId })
      .select("registerNo")
      .lean();
    if (!existing) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    const saved = await saveDocumentUploadFile({ firmId, subDir: "inward", file });
    if ("error" in saved) {
      return NextResponse.json({ error: saved.error }, { status: saved.status });
    }

    const attachment = await DocumentAttachmentModel.create({
      firmId,
      inwardDocumentId: id,
      category: "DOCUMENT",
      ...saved,
      uploadedById: user.id,
      uploadedByName: user.name,
    });
    await DocumentMovementLogModel.create({
      firmId,
      registerType: DocumentRegisterType.INWARD,
      inwardDocumentId: id,
      action: "ATTACHMENT_UPLOADED",
      description: `Uploaded attachment "${saved.fileName}" to ${existing.registerNo}.`,
      performedById: user.id,
      performedByName: user.name,
    });
    return NextResponse.json(
      { attachment: { id: attachment._id.toString(), ...attachment.toObject() } },
      { status: 201 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = patchInwardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const existing = await InwardDocumentModel.findOne({ _id: id, firmId }).lean();
  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  let nextStatus = (data.status as DocumentStatus | undefined) ?? existing.status;
  let nextActualReturn =
    data.actualReturnDate !== undefined
      ? data.actualReturnDate
        ? new Date(data.actualReturnDate)
        : null
      : existing.actualReturnDate;
  const nextExpectedReturn =
    data.expectedReturnDate !== undefined
      ? data.expectedReturnDate
        ? new Date(data.expectedReturnDate)
        : null
      : existing.expectedReturnDate;

  if (nextStatus === DocumentStatus.RETURNED && !nextActualReturn) {
    nextActualReturn = new Date();
  } else if (nextStatus !== DocumentStatus.RETURNED && data.status) {
    nextActualReturn = null;
    if (
      existing.isReturnable &&
      nextExpectedReturn &&
      nextExpectedReturn < getStartOfToday()
    ) {
      nextStatus = DocumentStatus.OVERDUE;
    }
  }

  const updated = await InwardDocumentModel.findOneAndUpdate(
    { _id: id, firmId },
    {
      $set: {
        status: nextStatus,
        expectedReturnDate: nextExpectedReturn,
        actualReturnDate: nextActualReturn,
        remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
      },
    },
    { new: true }
  ).lean();

  await DocumentMovementLogModel.create({
    firmId,
    registerType: DocumentRegisterType.INWARD,
    inwardDocumentId: id,
    action:
      nextStatus === DocumentStatus.RETURNED && existing.status !== DocumentStatus.RETURNED
        ? "MARKED_RETURNED"
        : "STATUS_UPDATED",
    description:
      nextStatus === DocumentStatus.RETURNED && existing.status !== DocumentStatus.RETURNED
        ? `Marked ${existing.registerNo} as Returned (Return Date: ${nextActualReturn
            ?.toISOString()
            .slice(0, 10)}).`
        : `Updated ${existing.registerNo} status from ${existing.status} to ${nextStatus}.`,
    performedById: user.id,
    performedByName: user.name,
  });

  await logActivity({
    userId: user.id,
    firmId,
    action: "INWARD_DOCUMENT_UPDATED",
    entityType: "InwardDocument",
    entityId: id,
    details: { registerNo: existing.registerNo, status: nextStatus },
  });

  return NextResponse.json({ document: updated });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.DELETE
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "INWARD";
  const firmId = user.firmId!;

  await connectDB();

  if (type === "OUTWARD") {
    const existing = await OutwardDocumentModel.findOne({ _id: id, firmId })
      .select("outwardNo")
      .lean();
    if (!existing) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    await Promise.all([
      OutwardDocumentModel.deleteOne({ _id: id, firmId }),
      DocumentAttachmentModel.deleteMany({ outwardDocumentId: id, firmId }),
      DocumentMovementLogModel.deleteMany({ outwardDocumentId: id, firmId }),
    ]);
    await logActivity({
      userId: user.id,
      firmId,
      action: "OUTWARD_DOCUMENT_DELETED",
      entityType: "OutwardDocument",
      entityId: id,
      details: { outwardNo: existing.outwardNo },
    });
    return NextResponse.json({ success: true });
  }

  const existing = await InwardDocumentModel.findOne({ _id: id, firmId })
    .select("registerNo")
    .lean();
  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }
  await Promise.all([
    InwardDocumentModel.deleteOne({ _id: id, firmId }),
    DocumentAttachmentModel.deleteMany({ inwardDocumentId: id, firmId }),
    DocumentMovementLogModel.deleteMany({ inwardDocumentId: id, firmId }),
  ]);
  await logActivity({
    userId: user.id,
    firmId,
    action: "INWARD_DOCUMENT_DELETED",
    entityType: "InwardDocument",
    entityId: id,
    details: { registerNo: existing.registerNo },
  });
  return NextResponse.json({ success: true });
}
