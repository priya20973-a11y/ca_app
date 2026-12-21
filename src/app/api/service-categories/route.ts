import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ServiceCategoryModel, ServiceModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { serviceCategorySchema } from "@/lib/validators";
import { ensureDefaultCategoriesForFirm } from "@/lib/firm-helpers";
import { logActivity } from "@/lib/activity-logger";

export async function GET() {
  const { user, errorResponse } = await requireApiPermission("SERVICE_CATEGORY", "VIEW");
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  await ensureDefaultCategoriesForFirm(firmObjId, user.id);

  const [categories, services] = await Promise.all([
    ServiceCategoryModel.find({ firmId: firmObjId }).sort({ name: 1 }).lean(),
    ServiceModel.find({ firmId: firmObjId }).select("categoryId").lean(),
  ]);

  const countMap = new Map<string, number>();
  for (const s of services) {
    const cid = s.categoryId.toString();
    countMap.set(cid, (countMap.get(cid) ?? 0) + 1);
  }

  return NextResponse.json({
    categories: categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      description: c.description,
      isActive: c.isActive,
      serviceCount: countMap.get(c._id.toString()) ?? 0,
      createdAt: c.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_CATEGORY", "CREATE");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = serviceCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const existing = await ServiceCategoryModel.findOne({
    firmId: firmObjId,
    name: new RegExp(`^${parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
  })
    .select("_id")
    .lean();

  if (existing) {
    return NextResponse.json(
      { error: "A service category with this name already exists." },
      { status: 409 }
    );
  }

  const category = await ServiceCategoryModel.create({
    firmId: firmObjId,
    name: parsed.data.name,
    description: parsed.data.description || null,
    isActive: parsed.data.isActive ?? true,
    createdById: new mongoose.Types.ObjectId(user.id),
  });

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_CATEGORY_CREATED",
    entityType: "ServiceCategory",
    entityId: category._id.toString(),
    details: { name: category.name },
  });

  return NextResponse.json(
    {
      message: "Service category created.",
      category: {
        id: category._id.toString(),
        name: category.name,
        description: category.description,
        isActive: category.isActive,
      },
    },
    { status: 201 }
  );
}
