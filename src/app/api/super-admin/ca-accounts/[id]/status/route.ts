import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { FirmModel, UserModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { updateStatusSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: superAdmin, errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid firm ID." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = updateStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status value." }, { status: 400 });
  }

  await connectDB();

  const firm = await FirmModel.findById(id);
  if (!firm) {
    return NextResponse.json({ error: "CA firm not found." }, { status: 404 });
  }

  const previousStatus = firm.status;
  const newStatus = parsed.data.status;

  firm.status = newStatus;
  await firm.save();

  await UserModel.updateMany(
    { firmId: firm._id, role: Role.CA_ADMIN },
    { $set: { status: newStatus } }
  );

  await logActivity({
    userId: superAdmin.id,
    firmId: firm._id.toString(),
    action: "FIRM_STATUS_CHANGED",
    entityType: "Firm",
    entityId: firm._id.toString(),
    details: {
      firmCode: firm.firmId,
      previousStatus,
      newStatus,
    },
  });

  return NextResponse.json({
    message: `CA firm status updated to ${newStatus}.`,
    firm: {
      id: firm._id.toString(),
      firmId: firm.firmId,
      name: firm.name,
      status: firm.status,
    },
  });
}
