import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel, ManagerStaffModel, UserPermissionModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { createTeamMemberSchema } from "@/lib/validators";
import { createFirmUser } from "@/lib/user-management";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const [staffDocs, links, userPerms] = await Promise.all([
    UserModel.find({ firmId: firmObjId, role: Role.STAFF })
      .sort({ createdAt: -1 })
      .select("-passwordHash")
      .lean(),
    ManagerStaffModel.find({ firmId: firmObjId })
      .populate("managerId", "name email")
      .lean(),
    UserPermissionModel.find({ firmId: firmObjId })
      .populate("permissionId", "code module action")
      .lean(),
  ]);

  const staff = staffDocs.map((s) => {
    const sId = s._id.toString();
    const assignedManagers = links
      .filter((l) => l.staffId.toString() === sId)
      .map((l) => {
        const m = l.managerId as unknown as {
          _id: { toString(): string };
          name: string;
          email: string;
        };
        return { manager: { id: m._id.toString(), name: m.name, email: m.email } };
      });

    const perms = userPerms
      .filter((up) => up.userId.toString() === sId)
      .map((up) => {
        const p = up.permissionId as unknown as {
          _id: { toString(): string };
          code: string;
          module: string;
          action: string;
        };
        return {
          permission: { id: p._id.toString(), code: p.code, module: p.module, action: p.action },
        };
      });

    return {
      id: sId,
      name: s.name,
      email: s.email,
      mobile: s.mobile,
      role: s.role,
      status: s.status,
      createdAt: s.createdAt,
      assignedManagers,
      userPermissions: perms,
    };
  });

  return NextResponse.json({ staff });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const result = await createFirmUser({
    name: parsed.data.name,
    email: parsed.data.email,
    mobile: parsed.data.mobile,
    password: parsed.data.password,
    role: Role.STAFF,
    firmId: user.firmId!,
    createdById: user.id,
    managerId: parsed.data.managerId,
    managerIds: parsed.data.managerIds,
    permissionIds: parsed.data.permissionIds,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { message: "Staff account created.", staff: result.user },
    { status: 201 }
  );
}
