import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ServiceModel, UserModel } from "@/models";
import { TaskModel } from "@/models/task-models";
import {
  DocumentMovementLogModel,
  DocumentRegisterType,
  DocumentStatus,
  DocumentTypeModel,
  InwardDocumentModel,
  OutwardDocumentModel,
} from "@/models/document-models";
import { DOCUMENT_TYPE_SUGGESTIONS } from "@/lib/document-constants";
import { AccountStatus } from "@/lib/db-types";

export const MAX_DOC_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function ensureDefaultDocumentTypesForFirm(firmId: string): Promise<void> {
  await connectDB();
  const count = await DocumentTypeModel.countDocuments({ firmId });
  if (count > 0) return;

  await DocumentTypeModel.insertMany(
    DOCUMENT_TYPE_SUGGESTIONS.map((name) => ({
      firmId,
      name,
      normalizedName: name.trim().toLowerCase(),
      createdById: null,
    })),
    { ordered: false }
  ).catch(() => {});
}

export function getStartOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Automatically marks unreturned returnable inward documents whose expectedReturnDate
 * has passed as OVERDUE and records movement logs.
 */
export async function syncOverdueInwardDocuments(firmId: string): Promise<void> {
  await connectDB();
  const startOfToday = getStartOfToday();

  const candidates = await InwardDocumentModel.find({
    firmId,
    isReturnable: true,
    actualReturnDate: null,
    expectedReturnDate: { $lt: startOfToday },
    status: { $in: [DocumentStatus.WITH_US, DocumentStatus.PENDING] },
  })
    .select("registerNo documentTitle expectedReturnDate")
    .lean();

  if (candidates.length === 0) return;

  await InwardDocumentModel.updateMany(
    { _id: { $in: candidates.map((c) => c._id) }, firmId },
    { $set: { status: DocumentStatus.OVERDUE } }
  );

  await DocumentMovementLogModel.insertMany(
    candidates.map((c) => ({
      firmId,
      registerType: DocumentRegisterType.INWARD,
      inwardDocumentId: c._id.toString(),
      action: "MARKED_OVERDUE",
      description: `Document ${c.registerNo} ("${c.documentTitle}") automatically marked Overdue (expected return ${c.expectedReturnDate
        ?.toISOString()
        .slice(0, 10)}).`,
    }))
  );
}

export async function generateNextDocumentCode(
  firmId: string,
  type: "INWARD" | "OUTWARD"
): Promise<string> {
  await connectDB();
  const prefix = type === "INWARD" ? "INW" : "OUT";
  const regex = new RegExp(`^${prefix}-(\\d+)$`);

  let maxNum = 0;
  if (type === "INWARD") {
    const rows = await InwardDocumentModel.find({ firmId }).select("registerNo").lean();
    for (const row of rows) {
      const match = row.registerNo.match(regex);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
  } else {
    const rows = await OutwardDocumentModel.find({ firmId }).select("outwardNo").lean();
    for (const row of rows) {
      const match = row.outwardNo.match(regex);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(4, "0")}`;
}

export async function resolveDocumentRelations(params: {
  firmId: string;
  clientId: string;
  serviceId?: string | null;
  taskId?: string | null;
  personUserId: string;
}): Promise<
  | { error: string; status: number }
  | {
      client: { id: string; name: string };
      service: { id: string; name: string } | null;
      task: { id: string; taskCode: string } | null;
      person: { id: string; name: string };
    }
> {
  const { firmId, clientId, serviceId, taskId, personUserId } = params;
  if (
    !mongoose.isValidObjectId(firmId) ||
    !mongoose.isValidObjectId(clientId) ||
    !mongoose.isValidObjectId(personUserId)
  ) {
    return { error: "Invalid client or user ID.", status: 400 };
  }

  if (serviceId && !mongoose.isValidObjectId(serviceId)) {
    return { error: "Invalid service ID.", status: 400 };
  }
  if (taskId && !mongoose.isValidObjectId(taskId)) {
    return { error: "Invalid task ID.", status: 400 };
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(firmId);

  const [client, person, service, task] = await Promise.all([
    ClientModel.findOne({ _id: new mongoose.Types.ObjectId(clientId), firmId: firmObjId })
      .select("name")
      .lean(),
    UserModel.findOne({
      _id: new mongoose.Types.ObjectId(personUserId),
      firmId: firmObjId,
      status: AccountStatus.ACTIVE,
    })
      .select("name")
      .lean(),
    serviceId
      ? ServiceModel.findOne({ _id: new mongoose.Types.ObjectId(serviceId), firmId: firmObjId })
          .select("name")
          .lean()
      : Promise.resolve(null),
    taskId
      ? TaskModel.findOne({ _id: taskId, firmId }).select("taskCode").lean()
      : Promise.resolve(null),
  ]);

  if (!client) {
    return { error: "Client not found in your firm.", status: 404 };
  }
  if (!person) {
    return { error: "Selected team member not found in your firm.", status: 404 };
  }
  if (serviceId && !service) {
    return { error: "Service not found in your firm.", status: 404 };
  }
  if (taskId && !task) {
    return { error: "Task not found in your firm.", status: 404 };
  }

  return {
    client: { id: client._id.toString(), name: client.name },
    person: { id: person._id.toString(), name: person.name },
    service: service ? { id: service._id.toString(), name: service.name } : null,
    task: task ? { id: task._id.toString(), taskCode: task.taskCode } : null,
  };
}

export async function saveDocumentUploadFile(params: {
  firmId: string;
  subDir: string;
  file: File;
}): Promise<
  | { error: string; status: number }
  | { fileName: string; mimeType: string; fileSize: number; filePath: string }
> {
  const { firmId, subDir, file } = params;
  if (file.size === 0) {
    return { error: "Uploaded file is empty.", status: 400 };
  }
  if (file.size > MAX_DOC_FILE_SIZE) {
    return { error: "File size exceeds 10 MB limit.", status: 400 };
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uploadDir = path.join(process.cwd(), "uploads", "documents", firmId, subDir);
  await fs.mkdir(uploadDir, { recursive: true });

  const uniquePrefix = crypto.randomBytes(6).toString("hex");
  const storedPath = path.join(uploadDir, `${uniquePrefix}-${safeName}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(storedPath, buffer);

  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    fileSize: file.size,
    filePath: storedPath,
  };
}
