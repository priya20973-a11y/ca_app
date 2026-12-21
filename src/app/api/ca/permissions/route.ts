import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, PermissionAction } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { PermissionModel, UserModel, UserPermissionModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { updatePermissionsSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

async function ensureModulePermissions(moduleCode: string, label: string) {
  const actions: Array<{ action: PermissionAction; desc: string }> = [
    { action: PermissionAction.VIEW, desc: `VIEW access for ${label}` },
    { action: PermissionAction.CREATE, desc: `CREATE access for ${label}` },
    { action: PermissionAction.EDIT, desc: `EDIT access for ${label}` },
    { action: PermissionAction.DELETE, desc: `DELETE access for ${label}` },
    { action: PermissionAction.APPROVE, desc: `APPROVE access for ${label}` },
    { action: PermissionAction.EXPORT, desc: `EXPORT access for ${label}` },
  ];
  for (const item of actions) {
    const code = `${moduleCode}:${item.action}`;
    await PermissionModel.updateOne(
      { code },
      {
        $setOnInsert: {
          module: moduleCode,
          action: item.action,
          code,
          description: item.desc,
        },
      },
      { upsert: true }
    );
  }
}

export async function GET() {
  const { user: caAdmin, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();
  await ensureModulePermissions("TASK_MANAGEMENT", "Task Management");
  await ensureModulePermissions("DOCUMENT_MANAGEMENT", "Documents");
  await ensureModulePermissions("INVOICE_MANAGEMENT", "Invoice Management");
  await ensureModulePermissions("FINANCIAL_MANAGEMENT", "Financial Management");
  const firmObjId = new mongoose.Types.ObjectId(caAdmin.firmId!);

  const [permissions, members, userPerms] = await Promise.all([
    PermissionModel.find({}).sort({ module: 1, action: 1 }).lean(),
    UserModel.find({
      firmId: firmObjId,
      role: { $in: [Role.MANAGER, Role.STAFF] },
    })
      .sort({ role: 1, name: 1 })
      .select("-passwordHash")
      .lean(),
    UserPermissionModel.find({ firmId: firmObjId }).lean(),
  ]);

  return NextResponse.json({
    permissions: permissions.map((p) => ({
      id: p._id.toString(),
      module: p.module,
      action: p.action,
      code: p.code,
      description: p.description,
    })),
    members: members.map((m) => {
      const mId = m._id.toString();
      return {
        id: mId,
        name: m.name,
        email: m.email,
        role: m.role,
        status: m.status,
        permissionIds: userPerms
          .filter((up) => up.userId.toString() === mId)
          .map((up) => up.permissionId.toString()),
      };
    }),
  });
}

export async function PUT(req: Request) {
  const { user: caAdmin, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = updatePermissionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { targetUserId, permissionIds } = parsed.data;
  if (!mongoose.isValidObjectId(targetUserId)) {
    return NextResponse.json({ error: "Invalid target user ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(caAdmin.firmId!);

  const targetUser = await UserModel.findOne({
    _id: new mongoose.Types.ObjectId(targetUserId),
    firmId: firmObjId,
    role: { $in: [Role.MANAGER, Role.STAFF] },
  })
    .select("email role")
    .lean();

  if (!targetUser) {
    return NextResponse.json(
      { error: "Target team member not found in your firm." },
      { status: 404 }
    );
  }

  const uniquePermIds = Array.from(new Set(permissionIds)).filter((id) =>
    mongoose.isValidObjectId(id)
  );
  const validPerms = await PermissionModel.find({
    _id: { $in: uniquePermIds.map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .select("_id code")
    .lean();

  await UserPermissionModel.deleteMany({
    userId: targetUser._id,
    firmId: firmObjId,
  });

  if (validPerms.length > 0) {
    await UserPermissionModel.insertMany(
      validPerms.map((p) => ({
        userId: targetUser._id,
        permissionId: p._id,
        firmId: firmObjId,
        grantedById: new mongoose.Types.ObjectId(caAdmin.id),
      }))
    );
  }

  await logActivity({
    userId: caAdmin.id,
    firmId: caAdmin.firmId!,
    action: "PERMISSIONS_UPDATED",
    entityType: "User",
    entityId: targetUser._id.toString(),
    details: {
      targetEmail: targetUser.email,
      targetRole: targetUser.role,
      grantedCodes: validPerms.map((p) => p.code),
    },
  });

  return NextResponse.json({
    message: "Permissions updated successfully.",
    permissionIds: validPerms.map((p) => p._id.toString()),
  });
}
