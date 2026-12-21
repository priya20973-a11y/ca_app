import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { clientSchema } from "@/lib/validators";
import { generateNextFirmCode, validateFirmRoleUsers } from "@/lib/firm-helpers";
import { logActivity } from "@/lib/activity-logger";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "VIEW");
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get("search") || "").trim();
  const status = searchParams.get("status") || "";
  const clientType = searchParams.get("clientType") || "";
  const managerId = searchParams.get("managerId") || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));

  const query: Record<string, unknown> = { firmId: firmObjId };
  if (status) query.status = status;
  if (clientType) query.clientType = clientType;
  if (managerId && mongoose.isValidObjectId(managerId)) {
    query.assignedManagerIds = new mongoose.Types.ObjectId(managerId);
  }
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [
      { name: regex },
      { clientId: regex },
      { email: regex },
      { mobile: regex },
      { pan: regex },
      { gstin: regex },
    ];
  }

  const [total, docs] = await Promise.all([
    ClientModel.countDocuments(query),
    ClientModel.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("assignedManagerIds", "name email")
      .populate("assignedStaffIds", "name email")
      .lean(),
  ]);

  const clients = docs.map((c) => ({
    id: c._id.toString(),
    clientId: c.clientId,
    name: c.name,
    contactPersonName: c.contactPersonName ?? null,
    clientType: c.clientType,
    mobile: c.mobile,
    email: c.email,
    pan: c.pan,
    gstin: c.gstin,
    address: c.address,
    city: c.city,
    state: c.state,
    pincode: c.pincode,
    status: c.status,
    createdAt: c.createdAt,
    assignedManagers: (
      (c.assignedManagerIds as unknown as Array<{
        _id: { toString(): string };
        name: string;
        email: string;
      }>) || []
    ).map((m) => ({ id: m._id.toString(), name: m.name, email: m.email })),
    assignedStaff: (
      (c.assignedStaffIds as unknown as Array<{
        _id: { toString(): string };
        name: string;
        email: string;
      }>) || []
    ).map((s) => ({ id: s._id.toString(), name: s.name, email: s.email })),
  }));

  return NextResponse.json({
    clients,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "CREATE");
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = clientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const data = parsed.data;

  const [validManagers, validStaff] = await Promise.all([
    validateFirmRoleUsers(firmObjId, data.assignedManagerIds ?? [], Role.MANAGER),
    validateFirmRoleUsers(firmObjId, data.assignedStaffIds ?? [], Role.STAFF),
  ]);

  if (validManagers === null) {
    return NextResponse.json(
      { error: "One or more assigned managers do not belong to your firm." },
      { status: 400 }
    );
  }
  if (validStaff === null) {
    return NextResponse.json(
      { error: "One or more assigned staff do not belong to your firm." },
      { status: 400 }
    );
  }

  const clientId = await generateNextFirmCode(firmObjId, "CL", ClientModel, "clientId", 4);

  const client = await ClientModel.create({
    firmId: firmObjId,
    clientId,
    name: data.name,
    contactPersonName: data.contactPersonName || null,
    clientType: data.clientType,
    mobile: data.mobile,
    email: data.email || null,
    pan: data.pan || null,
    gstin: data.gstin || null,
    address: data.address || null,
    city: data.city || null,
    state: data.state || null,
    pincode: data.pincode || null,
    assignedManagerIds: validManagers,
    assignedStaffIds: validStaff,
    status: data.status || "ACTIVE",
    createdById: new mongoose.Types.ObjectId(user.id),
  });

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_CREATED",
    entityType: "Client",
    entityId: client._id.toString(),
    details: { clientId: client.clientId, name: client.name },
  });

  return NextResponse.json(
    {
      message: "Client created successfully.",
      client: {
        id: client._id.toString(),
        clientId: client.clientId,
        name: client.name,
        clientType: client.clientType,
        mobile: client.mobile,
        status: client.status,
      },
    },
    { status: 201 }
  );
}
