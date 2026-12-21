import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { FirmModel, UserModel, ActivityLogModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const [firm, managerCount, activeManagers, staffCount, activeStaff, recentLogsRaw] =
    await Promise.all([
      FirmModel.findById(firmObjId).lean(),
      UserModel.countDocuments({ firmId: firmObjId, role: Role.MANAGER }),
      UserModel.countDocuments({
        firmId: firmObjId,
        role: Role.MANAGER,
        status: AccountStatus.ACTIVE,
      }),
      UserModel.countDocuments({ firmId: firmObjId, role: Role.STAFF }),
      UserModel.countDocuments({
        firmId: firmObjId,
        role: Role.STAFF,
        status: AccountStatus.ACTIVE,
      }),
      ActivityLogModel.find({ firmId: firmObjId })
        .sort({ createdAt: -1 })
        .limit(25)
        .populate("userId", "name email role")
        .lean(),
    ]);

  return NextResponse.json({
    firm: firm
      ? {
          id: firm._id.toString(),
          firmId: firm.firmId,
          name: firm.name,
          ownerName: firm.ownerName,
          email: firm.email,
          mobile: firm.mobile,
          address: firm.address,
          status: firm.status,
          createdAt: firm.createdAt,
        }
      : null,
    stats: {
      managerCount,
      activeManagers,
      staffCount,
      activeStaff,
    },
    recentLogs: recentLogsRaw.map((log) => {
      const u = log.userId as unknown as {
        _id: { toString(): string };
        name: string;
        email: string;
        role: Role;
      } | null;
      return {
        id: log._id.toString(),
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        details: log.details,
        createdAt: log.createdAt,
        user: u ? { id: u._id.toString(), name: u.name, email: u.email, role: u.role } : null,
      };
    }),
  });
}
