import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ManagerStaffModel, FirmModel } from "@/models";
import { requireApiAuth, getUserEffectivePermissions } from "@/lib/auth-guards";

export async function GET() {
  const { user: manager, errorResponse } = await requireApiAuth([Role.MANAGER]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(manager.firmId!);
  const managerObjId = new mongoose.Types.ObjectId(manager.id);

  const [assignedLinks, permissions, firm] = await Promise.all([
    ManagerStaffModel.find({ managerId: managerObjId, firmId: firmObjId })
      .populate("staffId", "name email status")
      .lean(),
    getUserEffectivePermissions(manager.id),
    FirmModel.findById(firmObjId).select("firmId name status").lean(),
  ]);

  const totalStaff = assignedLinks.length;
  const activeStaff = assignedLinks.filter((l) => {
    const s = l.staffId as unknown as { status: string } | null;
    return s?.status === AccountStatus.ACTIVE;
  }).length;

  return NextResponse.json({
    firm: firm
      ? { id: firm._id.toString(), firmId: firm.firmId, name: firm.name, status: firm.status }
      : null,
    stats: {
      totalStaff,
      activeStaff,
      authorizedPermissions: permissions.length,
    },
    permissions,
  });
}
