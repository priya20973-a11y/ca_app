import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { FirmModel, ManagerStaffModel, ActivityLogModel } from "@/models";
import { requireApiAuth, getUserEffectivePermissions } from "@/lib/auth-guards";

export async function GET() {
  const { user: staff, errorResponse } = await requireApiAuth([Role.STAFF]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(staff.firmId!);
  const staffObjId = new mongoose.Types.ObjectId(staff.id);

  const [firm, managerLinks, permissions, recentLogs] = await Promise.all([
    FirmModel.findById(firmObjId).select("firmId name status").lean(),
    ManagerStaffModel.find({ staffId: staffObjId, firmId: firmObjId })
      .populate("managerId", "name email")
      .lean(),
    getUserEffectivePermissions(staff.id),
    ActivityLogModel.find({ userId: staffObjId, firmId: firmObjId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  return NextResponse.json({
    user: {
      id: staff.id,
      name: staff.name,
      email: staff.email,
      role: staff.role,
      status: staff.status,
    },
    firm: firm
      ? { id: firm._id.toString(), firmId: firm.firmId, name: firm.name, status: firm.status }
      : null,
    managers: managerLinks
      .map((m) => {
        const mgr = m.managerId as unknown as {
          _id: { toString(): string };
          name: string;
          email: string;
        } | null;
        return mgr ? { id: mgr._id.toString(), name: mgr.name, email: mgr.email } : null;
      })
      .filter(Boolean),
    permissions,
    recentLogs: recentLogs.map((l) => ({
      id: l._id.toString(),
      action: l.action,
      entityType: l.entityType,
      entityId: l.entityId,
      createdAt: l.createdAt,
    })),
  });
}
