import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ServiceModel, UserModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const staffQuery: Record<string, unknown> = {
    firmId: firmObjId,
    role: Role.STAFF,
    status: AccountStatus.ACTIVE,
  };

  const [clients, services, managers, staff] = await Promise.all([
    ClientModel.find({ firmId: firmObjId, status: AccountStatus.ACTIVE })
      .select("clientId name")
      .sort({ name: 1 })
      .lean(),
    ServiceModel.find({ firmId: firmObjId, status: AccountStatus.ACTIVE })
      .select("serviceId name")
      .sort({ name: 1 })
      .lean(),
    UserModel.find({ firmId: firmObjId, role: Role.MANAGER, status: AccountStatus.ACTIVE })
      .select("name email")
      .sort({ name: 1 })
      .lean(),
    user.role === Role.STAFF
      ? Promise.resolve([])
      : UserModel.find(staffQuery).select("name email").sort({ name: 1 }).lean(),
  ]);

  const mappedManagers = managers.map((m) => ({
    id: m._id.toString(),
    name: m.name,
    email: m.email,
  }));
  const mappedStaff = staff.map((s) => ({
    id: s._id.toString(),
    name: s.name,
    email: s.email,
  }));

  return NextResponse.json({
    clients: clients.map((c) => ({ id: c._id.toString(), clientId: c.clientId, name: c.name })),
    services: services.map((s) => ({ id: s._id.toString(), serviceId: s.serviceId, name: s.name })),
    managers: mappedManagers,
    staff: mappedStaff,
    assignableManagers: user.role === Role.CA_ADMIN ? mappedManagers : [],
    assignableStaff: user.role === Role.MANAGER ? mappedStaff : [],
  });
}
