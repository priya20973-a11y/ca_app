import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  UserModel,
  CAApplicationModel,
  PermissionModel,
  ManagerStaffModel,
  UserPermissionModel,
} from "@/models";
import { logActivity } from "@/lib/activity-logger";

export interface CreateFirmUserInput {
  name: string;
  email: string;
  mobile: string;
  password: string;
  role: "MANAGER" | "STAFF";
  firmId: string;
  createdById: string;
  managerId?: string | null;
  managerIds?: string[];
  permissionIds?: string[];
  allowedPermissionIds?: Set<string>;
}

export async function createFirmUser(input: CreateFirmUserInput) {
  await connectDB();
  const email = input.email.toLowerCase().trim();
  const firmObjId = new mongoose.Types.ObjectId(input.firmId);
  const creatorObjId = new mongoose.Types.ObjectId(input.createdById);

  const [existingUser, existingApp] = await Promise.all([
    UserModel.findOne({ email }).select("_id").lean(),
    CAApplicationModel.findOne({ email }).select("_id").lean(),
  ]);

  if (existingUser || existingApp) {
    return {
      error: "An account or application with this email already exists.",
      status: 409 as const,
    };
  }

  const rawManagerIds = [
    ...(input.managerIds ?? []),
    ...(input.managerId ? [input.managerId] : []),
  ].filter(Boolean);
  const uniqueManagerIds = Array.from(new Set(rawManagerIds));

  let validManagerObjIds: mongoose.Types.ObjectId[] = [];
  if (input.role === Role.STAFF && uniqueManagerIds.length > 0) {
    if (!uniqueManagerIds.every((id) => mongoose.isValidObjectId(id))) {
      return {
        error: "One or more selected managers are invalid.",
        status: 400 as const,
      };
    }
    const objIds = uniqueManagerIds.map((id) => new mongoose.Types.ObjectId(id));
    const foundManagers = await UserModel.find({
      _id: { $in: objIds },
      firmId: firmObjId,
      role: Role.MANAGER,
    })
      .select("_id")
      .lean();
    if (foundManagers.length !== objIds.length) {
      return {
        error: "One or more selected managers do not exist in your firm.",
        status: 400 as const,
      };
    }
    validManagerObjIds = foundManagers.map((m) => m._id);
  }

  let validPermissionIds: mongoose.Types.ObjectId[] = [];
  if (input.permissionIds && input.permissionIds.length > 0) {
    const uniqueIds = Array.from(new Set(input.permissionIds)).filter((id) =>
      mongoose.isValidObjectId(id)
    );
    if (input.allowedPermissionIds) {
      const unauthorized = uniqueIds.filter((pid) => !input.allowedPermissionIds!.has(pid));
      if (unauthorized.length > 0) {
        return {
          error: "You can only assign permissions that you are authorized to grant.",
          status: 403 as const,
        };
      }
    }
    const foundPerms = await PermissionModel.find({
      _id: { $in: uniqueIds.map((id) => new mongoose.Types.ObjectId(id)) },
    })
      .select("_id")
      .lean();
    validPermissionIds = foundPerms.map((p) => p._id);
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const newUser = await UserModel.create({
    name: input.name,
    email,
    mobile: input.mobile,
    passwordHash,
    role: input.role,
    status: AccountStatus.ACTIVE,
    firmId: firmObjId,
    createdById: creatorObjId,
  });

  if (input.role === Role.STAFF && validManagerObjIds.length > 0) {
    await ManagerStaffModel.insertMany(
      validManagerObjIds.map((mgrId) => ({
        managerId: mgrId,
        staffId: newUser._id,
        firmId: firmObjId,
        assignedById: creatorObjId,
      })),
      { ordered: false }
    ).catch(() => {});
  }

  if (validPermissionIds.length > 0) {
    await UserPermissionModel.insertMany(
      validPermissionIds.map((permissionId) => ({
        userId: newUser._id,
        permissionId,
        firmId: firmObjId,
        grantedById: creatorObjId,
      })),
      { ordered: false }
    ).catch(() => {});
  }

  await logActivity({
    userId: input.createdById,
    firmId: input.firmId,
    action: input.role === Role.MANAGER ? "MANAGER_CREATED" : "STAFF_CREATED",
    entityType: "User",
    entityId: newUser._id.toString(),
    details: {
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      managerIds: validManagerObjIds.map((id) => id.toString()),
    },
  });

  return {
    user: {
      id: newUser._id.toString(),
      name: newUser.name,
      email: newUser.email,
      mobile: newUser.mobile,
      role: newUser.role,
      status: newUser.status,
      firmId: input.firmId,
      createdAt: newUser.createdAt,
    },
    status: 201 as const,
  };
}
