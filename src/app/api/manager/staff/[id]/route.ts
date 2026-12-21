import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import { requireApiAuth, assertManagerCanAccessStaff } from "@/lib/auth-guards";
import { updateTeamMemberSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const firmId = manager.firmId!;

  const canAccess = await assertManagerCanAccessStaff(manager.id, id, firmId);
  if (!canAccess) {
    return NextResponse.json(
      { error: "Forbidden. You can only manage staff assigned to you." },
      { status: 403 }
    );
  }

  await connectDB();

  const targetStaff = await UserModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: new mongoose.Types.ObjectId(firmId),
    role: Role.STAFF,
  });

  if (!targetStaff) {
    return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = updateTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { name, mobile, status } = parsed.data;
  if (status && status === AccountStatus.SUSPENDED) {
    return NextResponse.json(
      { error: "Managers can activate or deactivate staff; only CA Admin can suspend." },
      { status: 403 }
    );
  }

  const previousStatus = targetStaff.status;
  if (name !== undefined) targetStaff.name = name;
  if (mobile !== undefined) targetStaff.mobile = mobile;
  if (status !== undefined) targetStaff.status = status;
  await targetStaff.save();

  await logActivity({
    userId: manager.id,
    firmId,
    action: status !== undefined ? "STAFF_STATUS_CHANGED" : "STAFF_UPDATED",
    entityType: "User",
    entityId: targetStaff._id.toString(),
    details: {
      staffEmail: targetStaff.email,
      previousStatus,
      newStatus: status ?? previousStatus,
    },
  });

  return NextResponse.json({
    message: "Staff updated.",
    staff: {
      id: targetStaff._id.toString(),
      name: targetStaff.name,
      email: targetStaff.email,
      mobile: targetStaff.mobile,
      role: targetStaff.role,
      status: targetStaff.status,
    },
  });
}
