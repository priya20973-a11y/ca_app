import mongoose, { Model } from "mongoose";
import { Role } from "@/lib/db-types";
import { ServiceCategoryModel, UserModel } from "@/models";
import { DEFAULT_SERVICE_CATEGORIES } from "@/lib/ca-constants";

export async function generateNextFirmCode<T extends Record<string, unknown>>(
  firmObjId: mongoose.Types.ObjectId,
  prefix: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>,
  fieldName: keyof T & string,
  padLength: number
): Promise<string> {
  const docs = await model
    .find({ firmId: firmObjId })
    .select(fieldName)
    .lean();

  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const doc of docs) {
    const val = String((doc as Record<string, unknown>)[fieldName] ?? "");
    const match = val.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  return `${prefix}-${String(maxNum + 1).padStart(padLength, "0")}`;
}

export async function ensureDefaultCategoriesForFirm(
  firmObjId: mongoose.Types.ObjectId,
  userId?: string
): Promise<void> {
  const count = await ServiceCategoryModel.countDocuments({ firmId: firmObjId });
  if (count > 0) return;

  const createdById =
    userId && mongoose.isValidObjectId(userId)
      ? new mongoose.Types.ObjectId(userId)
      : null;

  await ServiceCategoryModel.insertMany(
    DEFAULT_SERVICE_CATEGORIES.map((cat) => ({
      firmId: firmObjId,
      name: cat.name,
      description: cat.description,
      isActive: true,
      createdById,
    })),
    { ordered: false }
  ).catch(() => {});
}

export async function validateFirmRoleUsers(
  firmObjId: mongoose.Types.ObjectId,
  userIds: string[],
  role: Role
): Promise<mongoose.Types.ObjectId[] | null> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  if (!uniqueIds.every((id) => mongoose.isValidObjectId(id))) {
    return null;
  }

  const objIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  const found = await UserModel.find({
    _id: { $in: objIds },
    firmId: firmObjId,
    role,
  })
    .select("_id")
    .lean();

  if (found.length !== objIds.length) {
    return null;
  }

  return found.map((u) => u._id);
}
