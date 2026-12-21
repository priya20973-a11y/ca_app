import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ServiceCategoryModel, ServiceModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { serviceCategorySchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_CATEGORY", "EDIT");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = serviceCategorySchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const category = await ServiceCategoryModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: firmObjId,
  });

  if (!category) {
    return NextResponse.json({ error: "Category not found in your firm." }, { status: 404 });
  }

  if (parsed.data.name !== undefined) category.name = parsed.data.name;
  if (parsed.data.description !== undefined)
    category.description = parsed.data.description || null;
  if (parsed.data.isActive !== undefined) category.isActive = parsed.data.isActive;
  await category.save();

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_CATEGORY_UPDATED",
    entityType: "ServiceCategory",
    entityId: category._id.toString(),
    details: { name: category.name, isActive: category.isActive },
  });

  return NextResponse.json({ message: "Service category updated." });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_CATEGORY", "DELETE");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const catObjId = new mongoose.Types.ObjectId(id);

  const inUse = await ServiceModel.countDocuments({
    firmId: firmObjId,
    categoryId: catObjId,
  });
  if (inUse > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete category because services are linked to it. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  const deleted = await ServiceCategoryModel.findOneAndDelete({
    _id: catObjId,
    firmId: firmObjId,
  }).lean();

  if (!deleted) {
    return NextResponse.json({ error: "Category not found in your firm." }, { status: 404 });
  }

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_CATEGORY_DELETED",
    entityType: "ServiceCategory",
    entityId: id,
    details: { name: deleted.name },
  });

  return NextResponse.json({ message: "Service category deleted." });
}
