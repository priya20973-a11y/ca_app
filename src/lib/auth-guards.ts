import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { Role, AccountStatus, PermissionAction } from "@/lib/db-types";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import {
  UserModel,
  FirmModel,
  PermissionModel,
  UserPermissionModel,
  ManagerStaffModel,
} from "@/models";
import { ROLE_DASHBOARDS } from "@/lib/auth-constants";

export interface VerifiedUser {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  role: Role;
  status: AccountStatus;
  firmId: string | null;
  firmCode: string | null;
  firmName: string | null;
}

export interface PermissionDTO {
  id: string;
  module: string;
  action: PermissionAction;
  code: string;
  description: string | null;
}

/**
 * Verifies the current session against MongoDB on every call.
 * Ensures suspended or deactivated users/firms are immediately blocked.
 */
export async function getVerifiedSession(): Promise<VerifiedUser | null> {
  const session = await auth();
  if (!session?.user?.id || !mongoose.isValidObjectId(session.user.id)) {
    return null;
  }

  await connectDB();
  const dbUser = await UserModel.findById(session.user.id).lean();
  if (!dbUser || dbUser.status !== AccountStatus.ACTIVE) {
    return null;
  }

  let firm = null;
  if (dbUser.role !== Role.SUPER_ADMIN) {
    if (!dbUser.firmId) return null;
    firm = await FirmModel.findById(dbUser.firmId).lean();
    if (!firm || firm.status !== AccountStatus.ACTIVE) {
      return null;
    }
  }

  return {
    id: dbUser._id.toString(),
    name: dbUser.name,
    email: dbUser.email,
    mobile: dbUser.mobile,
    role: dbUser.role,
    status: dbUser.status,
    firmId: dbUser.firmId ? dbUser.firmId.toString() : null,
    firmCode: firm?.firmId ?? null,
    firmName: firm?.name ?? null,
  };
}

export async function requirePageAuth(
  allowedRoles?: Role[],
  loginPath = "/login"
): Promise<VerifiedUser> {
  const user = await getVerifiedSession();
  if (!user) {
    redirect(loginPath);
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect(ROLE_DASHBOARDS[user.role]);
  }

  return user;
}

export async function requireApiAuth(allowedRoles?: Role[]): Promise<
  | { user: VerifiedUser; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  const user = await getVerifiedSession();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Unauthorized. Please sign in with an active account." },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Forbidden. You do not have permission for this resource." },
        { status: 403 }
      ),
    };
  }

  if (user.role !== Role.SUPER_ADMIN && !user.firmId) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "Forbidden. User is not associated with a CA firm." },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}

export async function getUserEffectivePermissions(
  userId: string
): Promise<PermissionDTO[]> {
  if (!mongoose.isValidObjectId(userId)) return [];
  await connectDB();

  const user = await UserModel.findById(userId).select("role firmId").lean();
  if (!user) return [];

  if (user.role === Role.CA_ADMIN || user.role === Role.SUPER_ADMIN) {
    const all = await PermissionModel.find({})
      .sort({ module: 1, action: 1 })
      .lean();
    return all.map((p) => ({
      id: p._id.toString(),
      module: p.module,
      action: p.action,
      code: p.code,
      description: p.description ?? null,
    }));
  }

  const userPerms = await UserPermissionModel.find({
    userId: user._id,
    ...(user.firmId ? { firmId: user.firmId } : {}),
  }).lean();

  if (userPerms.length === 0) return [];

  const permIds = userPerms.map((up) => up.permissionId);
  const perms = await PermissionModel.find({ _id: { $in: permIds } })
    .sort({ code: 1 })
    .lean();

  return perms.map((p) => ({
    id: p._id.toString(),
    module: p.module,
    action: p.action,
    code: p.code,
    description: p.description ?? null,
  }));
}

export async function hasUserPermission(
  user: VerifiedUser,
  module: string,
  action: PermissionAction
): Promise<boolean> {
  if (user.role === Role.SUPER_ADMIN || user.role === Role.CA_ADMIN) {
    return true;
  }

  await connectDB();
  const code = `${module}:${action}`;
  const perm = await PermissionModel.findOne({ code }).select("_id").lean();
  if (!perm) return false;

  const match = await UserPermissionModel.findOne({
    userId: new mongoose.Types.ObjectId(user.id),
    permissionId: perm._id,
    ...(user.firmId ? { firmId: new mongoose.Types.ObjectId(user.firmId) } : {}),
  })
    .select("_id")
    .lean();

  return Boolean(match);
}

/**
 * API Route guard that checks active firm user + specific module:action permission.
 * CA_ADMIN always has full authority in their firm; MANAGER and STAFF require explicit UserPermission.
 */
export async function requireApiPermission(
  module: string,
  action: PermissionAction
): Promise<
  | { user: VerifiedUser; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return { user: null, errorResponse };

  const allowed = await hasUserPermission(user, module, action);
  if (!allowed) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: `Forbidden. Missing ${module}:${action} permission.`,
        },
        { status: 403 }
      ),
    };
  }

  return { user, errorResponse: null };
}

export async function assertManagerCanAccessStaff(
  managerId: string,
  staffId: string,
  firmId: string
): Promise<boolean> {
  if (
    !mongoose.isValidObjectId(managerId) ||
    !mongoose.isValidObjectId(staffId) ||
    !mongoose.isValidObjectId(firmId)
  ) {
    return false;
  }

  await connectDB();
  const link = await ManagerStaffModel.findOne({
    managerId: new mongoose.Types.ObjectId(managerId),
    staffId: new mongoose.Types.ObjectId(staffId),
    firmId: new mongoose.Types.ObjectId(firmId),
  })
    .select("_id")
    .lean();

  return Boolean(link);
}
