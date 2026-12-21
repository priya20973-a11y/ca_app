import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ServiceModel, ServiceCategoryModel, ClientServiceModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { serviceSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_MANAGEMENT", "EDIT");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid service ID." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = serviceSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const service = await ServiceModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: firmObjId,
  });

  if (!service) {
    return NextResponse.json({ error: "Service not found in your firm." }, { status: 404 });
  }

  const data = parsed.data;
  if (data.categoryId !== undefined) {
    if (!mongoose.isValidObjectId(data.categoryId)) {
      return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
    }
    const cat = await ServiceCategoryModel.findOne({
      _id: new mongoose.Types.ObjectId(data.categoryId),
      firmId: firmObjId,
    })
      .select("_id")
      .lean();
    if (!cat) {
      return NextResponse.json(
        { error: "Service category not found in your firm." },
        { status: 404 }
      );
    }
    service.categoryId = cat._id;
  }

  if (data.name !== undefined) service.name = data.name;
  if (data.description !== undefined) service.description = data.description || null;
  if (data.defaultFees !== undefined) service.defaultFees = data.defaultFees;
  if (data.billingType !== undefined) service.billingType = data.billingType;
  if (data.dueDateRule !== undefined) service.dueDateRule = data.dueDateRule || null;
  if (data.status !== undefined) service.status = data.status;

  await service.save();

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_UPDATED",
    entityType: "Service",
    entityId: service._id.toString(),
    details: { serviceId: service.serviceId, name: service.name, status: service.status },
  });

  return NextResponse.json({ message: "Service updated successfully." });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_MANAGEMENT", "DELETE");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid service ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const srvObjId = new mongoose.Types.ObjectId(id);

  const assignedCount = await ClientServiceModel.countDocuments({
    firmId: firmObjId,
    serviceId: srvObjId,
  });

  if (assignedCount > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete this service because it is already assigned to clients. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  const deleted = await ServiceModel.findOneAndDelete({
    _id: srvObjId,
    firmId: firmObjId,
  }).lean();

  if (!deleted) {
    return NextResponse.json({ error: "Service not found in your firm." }, { status: 404 });
  }

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_DELETED",
    entityType: "Service",
    entityId: id,
    details: { serviceId: deleted.serviceId, name: deleted.name },
  });

  return NextResponse.json({ message: "Service deleted successfully." });
}
