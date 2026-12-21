import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel, ManagerStaffModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { updateTeamMemberSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: caAdmin, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(caAdmin.firmId!);

  const targetUser = await UserModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: firmObjId,
    role: { $in: [Role.MANAGER, Role.STAFF] },
  });

  if (!targetUser) {
    return NextResponse.json(
      { error: "Team member not found in your firm." },
      { status: 404 }
    );
  }

  const body = await req.json();
  const parsed = updateTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { name, mobile, status, managerId, managerIds } = parsed.data;
  const shouldUpdateManagers =
    targetUser.role === Role.STAFF &&
    (managerIds !== undefined || managerId !== undefined);

  let validManagerObjIds: mongoose.Types.ObjectId[] = [];
  if (shouldUpdateManagers) {
    const rawIds = [
      ...(managerIds ?? []),
      ...(managerId ? [managerId] : []),
    ].filter(Boolean);
    const uniqueIds = Array.from(new Set(rawIds));

    if (uniqueIds.length > 0) {
      if (!uniqueIds.every((mid) => mongoose.isValidObjectId(mid))) {
        return NextResponse.json(
          { error: "One or more selected managers are invalid." },
          { status: 400 }
        );
      }
      const objIds = uniqueIds.map((mid) => new mongoose.Types.ObjectId(mid));
      const foundManagers = await UserModel.find({
        _id: { $in: objIds },
        firmId: firmObjId,
        role: Role.MANAGER,
      })
        .select("_id")
        .lean();

      if (foundManagers.length !== objIds.length) {
        return NextResponse.json(
          { error: "One or more assigned managers not found in your firm." },
          { status: 400 }
        );
      }
      validManagerObjIds = foundManagers.map((m) => m._id);
    }
  }

  const previousStatus = targetUser.status;
  if (name !== undefined) targetUser.name = name;
  if (mobile !== undefined) targetUser.mobile = mobile;
  if (status !== undefined) targetUser.status = status;
  await targetUser.save();

  if (shouldUpdateManagers) {
    await ManagerStaffModel.deleteMany({
      staffId: targetUser._id,
      firmId: firmObjId,
    });
    if (validManagerObjIds.length > 0) {
      await ManagerStaffModel.insertMany(
        validManagerObjIds.map((mgrObjId) => ({
          managerId: mgrObjId,
          staffId: targetUser._id,
          firmId: firmObjId,
          assignedById: new mongoose.Types.ObjectId(caAdmin.id),
        })),
        { ordered: false }
      ).catch(() => {});
    }
  }

  await logActivity({
    userId: caAdmin.id,
    firmId: caAdmin.firmId!,
    action: status !== undefined ? "USER_STATUS_CHANGED" : "USER_UPDATED",
    entityType: "User",
    entityId: targetUser._id.toString(),
    details: {
      targetEmail: targetUser.email,
      previousStatus,
      newStatus: status ?? previousStatus,
      managerIds: shouldUpdateManagers
        ? validManagerObjIds.map((mid) => mid.toString())
        : undefined,
    },
  });

  return NextResponse.json({
    message: "Team member updated.",
    user: {
      id: targetUser._id.toString(),
      name: targetUser.name,
      email: targetUser.email,
      mobile: targetUser.mobile,
      role: targetUser.role,
      status: targetUser.status,
    },
  });
}
