import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus, AssignmentStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  ClientModel,
  ServiceModel,
  ServiceCategoryModel,
  ClientServiceModel,
  UserModel,
} from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET(req: Request) {
  // Dashboard & Reports is strictly for CA_ADMIN
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId") || "";
  const categoryId = searchParams.get("categoryId") || "";
  const managerId = searchParams.get("managerId") || "";
  const status = searchParams.get("status") || "";

  const now = new Date();
  const next30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [
    totalClients,
    activeClients,
    totalServices,
    activeAssignments,
    pendingServices,
    upcomingDeadlinesCount,
    clientsList,
    categoriesList,
    managersList,
  ] = await Promise.all([
    ClientModel.countDocuments({ firmId: firmObjId }),
    ClientModel.countDocuments({ firmId: firmObjId, status: AccountStatus.ACTIVE }),
    ServiceModel.countDocuments({ firmId: firmObjId }),
    ClientServiceModel.countDocuments({
      firmId: firmObjId,
      status: AssignmentStatus.ACTIVE,
    }),
    ClientServiceModel.countDocuments({
      firmId: firmObjId,
      status: AssignmentStatus.PENDING,
    }),
    ClientServiceModel.countDocuments({
      firmId: firmObjId,
      status: { $in: [AssignmentStatus.ACTIVE, AssignmentStatus.PENDING] },
      dueDate: { $gte: now, $lte: next30Days },
    }),
    ClientModel.find({ firmId: firmObjId })
      .select("clientId name")
      .sort({ name: 1 })
      .lean(),
    ServiceCategoryModel.find({ firmId: firmObjId })
      .select("name")
      .sort({ name: 1 })
      .lean(),
    UserModel.find({ firmId: firmObjId, role: Role.MANAGER })
      .select("name email")
      .sort({ name: 1 })
      .lean(),
  ]);

  const assignmentQuery: Record<string, unknown> = { firmId: firmObjId };
  if (clientId && mongoose.isValidObjectId(clientId)) {
    assignmentQuery.clientId = new mongoose.Types.ObjectId(clientId);
  }
  if (managerId && mongoose.isValidObjectId(managerId)) {
    assignmentQuery.assignedManagerId = new mongoose.Types.ObjectId(managerId);
  }
  if (status) {
    assignmentQuery.status = status;
  }
  if (categoryId && mongoose.isValidObjectId(categoryId)) {
    const servicesInCat = await ServiceModel.find({
      firmId: firmObjId,
      categoryId: new mongoose.Types.ObjectId(categoryId),
    })
      .select("_id")
      .lean();
    assignmentQuery.serviceId = { $in: servicesInCat.map((s) => s._id) };
  }

  const assignmentDocs = await ClientServiceModel.find(assignmentQuery)
    .sort({ dueDate: 1, createdAt: -1 })
    .limit(50)
    .populate("clientId", "clientId name")
    .populate({
      path: "serviceId",
      select: "serviceId name categoryId",
      populate: { path: "categoryId", select: "name" },
    })
    .populate("assignedManagerId", "name")
    .populate("assignedStaffId", "name")
    .lean();

  const assignments = assignmentDocs.map((a) => {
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
    const mgr = a.assignedManagerId as unknown as { name: string } | null;
    const stf = a.assignedStaffId as unknown as { name: string } | null;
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
      dueDate: a.dueDate,
      status: a.status,
      managerName: mgr?.name ?? null,
      staffName: stf?.name ?? null,
    };
  });

  return NextResponse.json({
    kpis: {
      totalClients,
      activeClients,
      totalServices,
      activeAssignments,
      pendingServices,
      upcomingDeadlinesCount,
    },
    filters: {
      clients: clientsList.map((c) => ({
        id: c._id.toString(),
        clientId: c.clientId,
        name: c.name,
      })),
      categories: categoriesList.map((c) => ({
        id: c._id.toString(),
        name: c.name,
      })),
      managers: managersList.map((m) => ({
        id: m._id.toString(),
        name: m.name,
      })),
    },
    assignments,
  });
}
