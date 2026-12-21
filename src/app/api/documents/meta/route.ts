import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { AccountStatus, PermissionAction, Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ServiceModel, UserModel } from "@/models";
import { TaskModel } from "@/models/task-models";
import { DocumentTypeModel } from "@/models/document-models";
import { hasUserPermission, requireApiPermission } from "@/lib/auth-guards";
import { buildTaskScopeFilter } from "@/lib/task-helpers";
import { ensureDefaultDocumentTypesForFirm } from "@/lib/document-helpers";

export async function GET() {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmId = user.firmId!;
  await ensureDefaultDocumentTypesForFirm(firmId);
  const firmObjId = new mongoose.Types.ObjectId(firmId);
  const taskScope = await buildTaskScopeFilter(user);

  const [clients, services, tasks, users, documentTypes, canCreate, canEdit, canDelete, canExport] =
    await Promise.all([
      ClientModel.find({ firmId: firmObjId, status: AccountStatus.ACTIVE })
        .select("clientId name")
        .sort({ name: 1 })
        .lean(),
      ServiceModel.find({ firmId: firmObjId, status: AccountStatus.ACTIVE })
        .select("serviceId name")
        .sort({ name: 1 })
        .lean(),
      TaskModel.find(taskScope)
        .select("taskCode title clientId serviceId")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      UserModel.find({
        firmId: firmObjId,
        role: { $in: [Role.CA_ADMIN, Role.MANAGER, Role.STAFF] },
        status: AccountStatus.ACTIVE,
      })
        .select("name email role")
        .sort({ name: 1 })
        .lean(),
      DocumentTypeModel.find({ firmId })
        .select("name")
        .sort({ name: 1 })
        .lean(),
      hasUserPermission(user, "DOCUMENT_MANAGEMENT", PermissionAction.CREATE),
      hasUserPermission(user, "DOCUMENT_MANAGEMENT", PermissionAction.EDIT),
      hasUserPermission(user, "DOCUMENT_MANAGEMENT", PermissionAction.DELETE),
      hasUserPermission(user, "DOCUMENT_MANAGEMENT", PermissionAction.EXPORT),
    ]);

  return NextResponse.json({
    clients: clients.map((c) => ({ id: c._id.toString(), clientId: c.clientId, name: c.name })),
    services: services.map((s) => ({ id: s._id.toString(), serviceId: s.serviceId, name: s.name })),
    tasks: tasks.map((t) => ({
      id: t._id.toString(),
      taskCode: t.taskCode,
      title: t.title,
      clientId: t.clientId,
      serviceId: t.serviceId,
    })),
    users: users.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      role: u.role,
    })),
    documentTypes: documentTypes.map((dt) => ({
      id: dt._id.toString(),
      name: dt.name,
    })),
    permissions: {
      canCreate,
      canEdit,
      canDelete,
      canExport,
      canAddDocumentType:
        (user.role === Role.CA_ADMIN || user.role === Role.MANAGER) && canCreate,
    },
  });
}
