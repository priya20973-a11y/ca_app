import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ManagerStaffModel, UserPermissionModel } from "@/models";
import { requireApiAuth, getUserEffectivePermissions } from "@/lib/auth-guards";
import { createTeamMemberSchema } from "@/lib/validators";
import { createFirmUser } from "@/lib/user-management";

export async function GET() {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(manager.firmId!);
  const managerObjId = new mongoose.Types.ObjectId(manager.id);

  const links = await ManagerStaffModel.find({
    managerId: managerObjId,
    firmId: firmObjId,
  })
    .sort({ createdAt: -1 })
    .populate("staffId", "-passwordHash")
    .lean();

  const staffIds = links
    .map((l) => (l.staffId as unknown as { _id: mongoose.Types.ObjectId } | null)?._id)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));

  const perms = staffIds.length
    ? await UserPermissionModel.find({ userId: { $in: staffIds }, firmId: firmObjId })
        .populate("permissionId", "code module action")
        .lean()
    : [];

  const staff = links
    .map((l) => {
      const s = l.staffId as unknown as {
        _id: mongoose.Types.ObjectId;
        name: string;
        email: string;
        mobile: string | null;
        role: string;
        status: string;
        createdAt: Date;
      } | null;
      if (!s) return null;
      const sId = s._id.toString();
      return {
        id: sId,
        name: s.name,
        email: s.email,
        mobile: s.mobile,
        role: s.role,
        status: s.status,
        createdAt: s.createdAt,
        userPermissions: perms
          .filter((up) => up.userId.toString() === sId)
          .map((up) => {
            const p = up.permissionId as unknown as {
              _id: { toString(): string };
              code: string;
              module: string;
              action: string;
            };
            return {
              permission: {
                id: p._id.toString(),
                code: p.code,
                module: p.module,
                action: p.action,
              },
            };
          }),
      };
    })
    .filter(Boolean);

  return NextResponse.json({ staff });
}

export async function POST(req: Request) {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const managerPerms = await getUserEffectivePermissions(manager.id);
  const allowedPermissionIds = new Set(managerPerms.map((p) => p.id));

  const result = await createFirmUser({
    name: parsed.data.name,
    email: parsed.data.email,
    mobile: parsed.data.mobile,
    password: parsed.data.password,
    role: Role.STAFF,
    firmId: manager.firmId!,
    createdById: manager.id,
    managerId: manager.id,
    permissionIds: parsed.data.permissionIds,
    allowedPermissionIds,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { message: "Staff account created and assigned to you.", staff: result.user },
    { status: 201 }
  );
}
