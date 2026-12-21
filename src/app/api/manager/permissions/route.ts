import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ManagerStaffModel, UserModel, UserPermissionModel } from "@/models";
import {
  requireApiAuth,
  getUserEffectivePermissions,
  assertManagerCanAccessStaff,
} from "@/lib/auth-guards";
import { updatePermissionsSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function GET() {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(manager.firmId!);
  const managerObjId = new mongoose.Types.ObjectId(manager.id);

  const [authorizedPermissions, staffLinks] = await Promise.all([
    getUserEffectivePermissions(manager.id),
    ManagerStaffModel.find({ managerId: managerObjId, firmId: firmObjId })
      .populate("staffId", "name email status")
      .lean(),
  ]);

  const staffIds = staffLinks
    .map((l) => (l.staffId as unknown as { _id: mongoose.Types.ObjectId } | null)?._id)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));

  const staffPerms = staffIds.length
    ? await UserPermissionModel.find({
        userId: { $in: staffIds },
        firmId: firmObjId,
      }).lean()
    : [];

  return NextResponse.json({
    authorizedPermissions,
    staff: staffLinks
      .map((l) => {
        const s = l.staffId as unknown as {
          _id: mongoose.Types.ObjectId;
          name: string;
          email: string;
          status: string;
        } | null;
        if (!s) return null;
        const sId = s._id.toString();
        return {
          id: sId,
          name: s.name,
          email: s.email,
          status: s.status,
          permissionIds: staffPerms
            .filter((up) => up.userId.toString() === sId)
            .map((up) => up.permissionId.toString()),
        };
      })
      .filter(Boolean),
  });
}

export async function PUT(req: Request) {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const firmId = manager.firmId!;

  const body = await req.json();
  const parsed = updatePermissionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { targetUserId, permissionIds } = parsed.data;

  const canAccess = await assertManagerCanAccessStaff(manager.id, targetUserId, firmId);
  if (!canAccess) {
    return NextResponse.json(
      { error: "Forbidden. You can only assign permissions to your assigned staff." },
      { status: 403 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(firmId);

  const targetStaff = await UserModel.findOne({
    _id: new mongoose.Types.ObjectId(targetUserId),
    firmId: firmObjId,
    role: Role.STAFF,
  })
    .select("email")
    .lean();

  if (!targetStaff) {
    return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
  }

  const managerPerms = await getUserEffectivePermissions(manager.id);
  const allowedIds = new Set(managerPerms.map((p) => p.id));

  const uniqueRequestedIds = Array.from(new Set(permissionIds));
  const unauthorized = uniqueRequestedIds.filter((pid) => !allowedIds.has(pid));

  if (unauthorized.length > 0) {
    return NextResponse.json(
      {
        error:
          "Forbidden. Managers can only assign permissions that have been authorized by the CA Admin.",
      },
      { status: 403 }
    );
  }

  const validPerms = managerPerms.filter((p) => uniqueRequestedIds.includes(p.id));

  await UserPermissionModel.deleteMany({
    userId: targetStaff._id,
    firmId: firmObjId,
    permissionId: {
      $in: Array.from(allowedIds).map((id) => new mongoose.Types.ObjectId(id)),
    },
  });

  if (validPerms.length > 0) {
    await UserPermissionModel.insertMany(
      validPerms.map((p) => ({
        userId: targetStaff._id,
        permissionId: new mongoose.Types.ObjectId(p.id),
        firmId: firmObjId,
        grantedById: new mongoose.Types.ObjectId(manager.id),
      })),
      { ordered: false }
    ).catch(() => {});
  }

  await logActivity({
    userId: manager.id,
    firmId,
    action: "STAFF_PERMISSIONS_UPDATED",
    entityType: "User",
    entityId: targetStaff._id.toString(),
    details: {
      staffEmail: targetStaff.email,
      grantedCodes: validPerms.map((p) => p.code),
    },
  });

  return NextResponse.json({
    message: "Staff permissions updated.",
    permissionIds: validPerms.map((p) => p.id),
  });
}
