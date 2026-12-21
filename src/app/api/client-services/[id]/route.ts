import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientServiceModel, UserModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { updateClientServiceSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "CLIENT_SERVICE_MAPPING",
    "EDIT"
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid assignment ID." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = updateClientServiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const assignment = await ClientServiceModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: firmObjId,
  });

  if (!assignment) {
    return NextResponse.json(
      { error: "Service assignment not found in your firm." },
      { status: 404 }
    );
  }

  const data = parsed.data;
  if (data.assignedManagerId !== undefined) {
    if (data.assignedManagerId) {
      if (!mongoose.isValidObjectId(data.assignedManagerId)) {
        return NextResponse.json({ error: "Invalid manager ID." }, { status: 400 });
      }
      const mgr = await UserModel.findOne({
        _id: new mongoose.Types.ObjectId(data.assignedManagerId),
        firmId: firmObjId,
        role: Role.MANAGER,
      })
        .select("_id")
        .lean();
      if (!mgr) {
        return NextResponse.json(
          { error: "Manager not found in your firm." },
          { status: 400 }
        );
      }
      assignment.assignedManagerId = mgr._id;
    } else {
      assignment.assignedManagerId = null;
    }
  }

  if (data.assignedStaffId !== undefined) {
    if (data.assignedStaffId) {
      if (!mongoose.isValidObjectId(data.assignedStaffId)) {
        return NextResponse.json({ error: "Invalid staff ID." }, { status: 400 });
      }
      const stf = await UserModel.findOne({
        _id: new mongoose.Types.ObjectId(data.assignedStaffId),
        firmId: firmObjId,
        role: Role.STAFF,
      })
        .select("_id")
        .lean();
      if (!stf) {
        return NextResponse.json(
          { error: "Staff not found in your firm." },
          { status: 400 }
        );
      }
      assignment.assignedStaffId = stf._id;
    } else {
      assignment.assignedStaffId = null;
    }
  }

  if (data.fees !== undefined) assignment.fees = data.fees;
  if (data.billingFrequency !== undefined)
    assignment.billingFrequency = data.billingFrequency;
  if (data.startDate !== undefined) assignment.startDate = new Date(data.startDate);
  if (data.endDate !== undefined)
    assignment.endDate = data.endDate ? new Date(data.endDate) : null;
  if (data.dueDate !== undefined)
    assignment.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  if (data.status !== undefined) assignment.status = data.status;
  if (data.notes !== undefined) assignment.notes = data.notes || null;

  await assignment.save();

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_SERVICE_UPDATED",
    entityType: "ClientService",
    entityId: assignment._id.toString(),
    details: { status: assignment.status, fees: assignment.fees },
  });

  return NextResponse.json({ message: "Service assignment updated." });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission(
    "CLIENT_SERVICE_MAPPING",
    "DELETE"
  );
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid assignment ID." }, { status: 400 });
  }

  await connectDB();
  const deleted = await ClientServiceModel.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(id),
    firmId: new mongoose.Types.ObjectId(user.firmId!),
  }).lean();

  if (!deleted) {
    return NextResponse.json(
      { error: "Service assignment not found in your firm." },
      { status: 404 }
    );
  }

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_SERVICE_DELETED",
    entityType: "ClientService",
    entityId: id,
  });

  return NextResponse.json({ message: "Service assignment removed." });
}
