import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AssignmentStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  ClientModel,
  ServiceModel,
  ClientServiceModel,
  UserModel,
} from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { assignClientServicesSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "CLIENT_SERVICE_MAPPING",
    "VIEW"
  );
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");

  const query: Record<string, unknown> = { firmId: firmObjId };
  if (clientId && mongoose.isValidObjectId(clientId)) {
    query.clientId = new mongoose.Types.ObjectId(clientId);
  }

  const docs = await ClientServiceModel.find(query)
    .sort({ createdAt: -1 })
    .populate("clientId", "clientId name")
    .populate({
      path: "serviceId",
      select: "serviceId name categoryId",
      populate: { path: "categoryId", select: "name" },
    })
    .populate("assignedManagerId", "name email")
    .populate("assignedStaffId", "name email")
    .lean();

  return NextResponse.json({
    assignments: docs.map((a) => {
      const cli = a.clientId as unknown as {
        _id: { toString(): string };
        clientId: string;
        name: string;
      } | null;
      const srv = a.serviceId as unknown as {
        _id: { toString(): string };
        serviceId: string;
        name: string;
        categoryId: { name: string } | null;
      } | null;
      const mgr = a.assignedManagerId as unknown as {
        _id: { toString(): string };
        name: string;
      } | null;
      const stf = a.assignedStaffId as unknown as {
        _id: { toString(): string };
        name: string;
      } | null;
      return {
        id: a._id.toString(),
        client: cli
          ? { id: cli._id.toString(), clientId: cli.clientId, name: cli.name }
          : null,
        service: srv
          ? {
              id: srv._id.toString(),
              serviceId: srv.serviceId,
              name: srv.name,
              categoryName: srv.categoryId?.name ?? "Uncategorized",
            }
          : null,
        fees: a.fees,
        billingFrequency: a.billingFrequency,
        startDate: a.startDate,
        endDate: a.endDate,
        dueDate: a.dueDate,
        status: a.status,
        notes: a.notes,
        assignedManager: mgr ? { id: mgr._id.toString(), name: mgr.name } : null,
        assignedStaff: stf ? { id: stf._id.toString(), name: stf.name } : null,
      };
    }),
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "CLIENT_SERVICE_MAPPING",
    "CREATE"
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = assignClientServicesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { clientId, allowDuplicate, assignments } = parsed.data;
  if (!mongoose.isValidObjectId(clientId)) {
    return NextResponse.json({ error: "Invalid client ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const clientObjId = new mongoose.Types.ObjectId(clientId);

  const client = await ClientModel.findOne({ _id: clientObjId, firmId: firmObjId })
    .select("clientId name")
    .lean();
  if (!client) {
    return NextResponse.json({ error: "Client not found in your firm." }, { status: 404 });
  }

  const serviceIds = assignments.map((a) => a.serviceId);
  if (!serviceIds.every((id) => mongoose.isValidObjectId(id))) {
    return NextResponse.json({ error: "One or more invalid service IDs." }, { status: 400 });
  }

  const serviceObjIds = Array.from(new Set(serviceIds)).map(
    (id) => new mongoose.Types.ObjectId(id)
  );
  const foundServices = await ServiceModel.find({
    _id: { $in: serviceObjIds },
    firmId: firmObjId,
  })
    .select("_id name serviceId")
    .lean();

  if (foundServices.length !== serviceObjIds.length) {
    return NextResponse.json(
      { error: "One or more selected services do not belong to your firm." },
      { status: 400 }
    );
  }

  // Validate assigned managers & staff belong to the firm
  const managerIds = assignments
    .map((a) => a.assignedManagerId)
    .filter((v): v is string => Boolean(v));
  const staffIds = assignments
    .map((a) => a.assignedStaffId)
    .filter((v): v is string => Boolean(v));

  if (managerIds.length > 0) {
    if (!managerIds.every((id) => mongoose.isValidObjectId(id))) {
      return NextResponse.json({ error: "Invalid manager ID." }, { status: 400 });
    }
    const uniqueMgrIds = Array.from(new Set(managerIds)).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const mgrCount = await UserModel.countDocuments({
      _id: { $in: uniqueMgrIds },
      firmId: firmObjId,
      role: Role.MANAGER,
    });
    if (mgrCount !== uniqueMgrIds.length) {
      return NextResponse.json(
        { error: "Selected manager does not belong to your firm." },
        { status: 400 }
      );
    }
  }

  if (staffIds.length > 0) {
    if (!staffIds.every((id) => mongoose.isValidObjectId(id))) {
      return NextResponse.json({ error: "Invalid staff ID." }, { status: 400 });
    }
    const uniqueStfIds = Array.from(new Set(staffIds)).map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const stfCount = await UserModel.countDocuments({
      _id: { $in: uniqueStfIds },
      firmId: firmObjId,
      role: Role.STAFF,
    });
    if (stfCount !== uniqueStfIds.length) {
      return NextResponse.json(
        { error: "Selected staff does not belong to your firm." },
        { status: 400 }
      );
    }
  }

  // Prevent duplicate active assignments for the same client & service unless explicitly allowed
  if (!allowDuplicate) {
    const activeServiceIdsToAssign = assignments
      .filter((a) => (a.status ?? AssignmentStatus.ACTIVE) === AssignmentStatus.ACTIVE)
      .map((a) => new mongoose.Types.ObjectId(a.serviceId));

    if (activeServiceIdsToAssign.length > 0) {
      const existingActive = await ClientServiceModel.findOne({
        firmId: firmObjId,
        clientId: clientObjId,
        serviceId: { $in: activeServiceIdsToAssign },
        status: AssignmentStatus.ACTIVE,
      })
        .populate("serviceId", "name serviceId")
        .lean();

      if (existingActive) {
        const srv = existingActive.serviceId as unknown as {
          name: string;
          serviceId: string;
        } | null;
        return NextResponse.json(
          {
            error: `Duplicate active assignment detected for service "${
              srv?.name ?? "selected service"
            }". Enable "Allow duplicate active assignment" if intentional.`,
          },
          { status: 409 }
        );
      }
    }
  }

  const created = await ClientServiceModel.insertMany(
    assignments.map((a) => ({
      firmId: firmObjId,
      clientId: clientObjId,
      serviceId: new mongoose.Types.ObjectId(a.serviceId),
      fees: a.fees,
      billingFrequency: a.billingFrequency,
      startDate: new Date(a.startDate),
      endDate: a.endDate ? new Date(a.endDate) : null,
      dueDate: a.dueDate ? new Date(a.dueDate) : null,
      assignedManagerId: a.assignedManagerId
        ? new mongoose.Types.ObjectId(a.assignedManagerId)
        : null,
      assignedStaffId: a.assignedStaffId
        ? new mongoose.Types.ObjectId(a.assignedStaffId)
        : null,
      status: a.status ?? AssignmentStatus.ACTIVE,
      notes: a.notes || null,
      createdById: new mongoose.Types.ObjectId(user.id),
    }))
  );

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_SERVICES_ASSIGNED",
    entityType: "Client",
    entityId: clientObjId.toString(),
    details: {
      clientId: client.clientId,
      count: created.length,
    },
  });

  return NextResponse.json(
    {
      message: `${created.length} service(s) assigned to ${client.name}.`,
      count: created.length,
    },
    { status: 201 }
  );
}
