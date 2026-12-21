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

  const [managers, links, userPerms] = await Promise.all([
    UserModel.find({ firmId: firmObjId, role: Role.MANAGER })
      .sort({ createdAt: -1 })
      .select("-passwordHash")
      .lean(),
    ManagerStaffModel.find({ firmId: firmObjId })
      .populate("staffId", "name email status")
      .lean(),
    UserPermissionModel.find({ firmId: firmObjId })
      .populate("permissionId", "code module action")
      .lean(),
  ]);

  const result = managers.map((mgr) => {
    const mgrId = mgr._id.toString();
    const managedStaff = links
      .filter((l) => l.managerId.toString() === mgrId)
      .map((l) => {
        const s = l.staffId as unknown as {
          _id: { toString(): string };
          name: string;
          email: string;
          status: string;
        };
        return {
          staff: { id: s._id.toString(), name: s.name, email: s.email, status: s.status },
        };
      });

    const perms = userPerms
      .filter((up) => up.userId.toString() === mgrId)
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
      id: mgrId,
      name: mgr.name,
      email: mgr.email,
      mobile: mgr.mobile,
      role: mgr.role,
      status: mgr.status,
      createdAt: mgr.createdAt,
      managedStaff,
      userPermissions: perms,
    };
  });

  return NextResponse.json({ managers: result });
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
    role: Role.MANAGER,
    firmId: user.firmId!,
    createdById: user.id,
    permissionIds: parsed.data.permissionIds,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    { message: "Manager account created.", manager: result.user },
    { status: 201 }
  );
}
