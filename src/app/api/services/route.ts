import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ServiceModel, ServiceCategoryModel, ClientServiceModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { serviceSchema } from "@/lib/validators";
import { generateNextFirmCode } from "@/lib/firm-helpers";
import { logActivity } from "@/lib/activity-logger";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_MANAGEMENT", "VIEW");
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const categoryId = searchParams.get("categoryId") || "";
  const status = searchParams.get("status") || "";
  const billingType = searchParams.get("billingType") || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));

  const query: Record<string, unknown> = { firmId: firmObjId };
  if (status) query.status = status;
  if (billingType) query.billingType = billingType;
  if (categoryId && mongoose.isValidObjectId(categoryId)) {
    query.categoryId = new mongoose.Types.ObjectId(categoryId);
  }
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [{ name: regex }, { serviceId: regex }, { description: regex }];
  }

  const [total, docs, assignments] = await Promise.all([
    ServiceModel.countDocuments(query),
    ServiceModel.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("categoryId", "name")
      .lean(),
    ClientServiceModel.find({ firmId: firmObjId }).select("serviceId").lean(),
  ]);

  const usageMap = new Map<string, number>();
  for (const a of assignments) {
    const sid = a.serviceId.toString();
    usageMap.set(sid, (usageMap.get(sid) ?? 0) + 1);
  }

  return NextResponse.json({
    services: docs.map((s) => {
      const cat = s.categoryId as unknown as {
        _id: { toString(): string };
        name: string;
      } | null;
      return {
        id: s._id.toString(),
        serviceId: s.serviceId,
        name: s.name,
        categoryId: cat ? cat._id.toString() : "",
        categoryName: cat ? cat.name : "Uncategorized",
        description: s.description,
        defaultFees: s.defaultFees,
        billingType: s.billingType,
        dueDateRule: s.dueDateRule,
        status: s.status,
        assignedCount: usageMap.get(s._id.toString()) ?? 0,
        createdAt: s.createdAt,
      };
    }),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission("SERVICE_MANAGEMENT", "CREATE");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = serviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!mongoose.isValidObjectId(data.categoryId)) {
    return NextResponse.json({ error: "Invalid service category." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const category = await ServiceCategoryModel.findOne({
    _id: new mongoose.Types.ObjectId(data.categoryId),
    firmId: firmObjId,
  })
    .select("_id")
    .lean();

  if (!category) {
    return NextResponse.json(
      { error: "Service category not found in your firm." },
      { status: 404 }
    );
  }

  const serviceId = await generateNextFirmCode(firmObjId, "SRV", ServiceModel, "serviceId", 3);

  const service = await ServiceModel.create({
    firmId: firmObjId,
    serviceId,
    name: data.name,
    categoryId: category._id,
    description: data.description || null,
    defaultFees: data.defaultFees,
    billingType: data.billingType,
    dueDateRule: data.dueDateRule || null,
    status: data.status || "ACTIVE",
    createdById: new mongoose.Types.ObjectId(user.id),
  });

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "SERVICE_CREATED",
    entityType: "Service",
    entityId: service._id.toString(),
    details: { serviceId: service.serviceId, name: service.name },
  });

  return NextResponse.json(
    {
      message: "Service created successfully.",
      service: {
        id: service._id.toString(),
        serviceId: service.serviceId,
        name: service.name,
        defaultFees: service.defaultFees,
        billingType: service.billingType,
        status: service.status,
      },
    },
    { status: 201 }
  );
}
