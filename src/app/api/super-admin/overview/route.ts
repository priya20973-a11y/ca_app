import { NextResponse } from "next/server";
import { Role, ApplicationStatus, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  CAApplicationModel,
  FirmModel,
  UserModel,
  ActivityLogModel,
} from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET() {
  const { errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();

  const [
    pendingRequests,
    approvedRequests,
    rejectedRequests,
    activeFirms,
    suspendedFirms,
    inactiveFirms,
    totalManagers,
    totalStaff,
    recentLogsRaw,
  ] = await Promise.all([
    CAApplicationModel.countDocuments({ status: ApplicationStatus.PENDING }),
    CAApplicationModel.countDocuments({ status: ApplicationStatus.APPROVED }),
    CAApplicationModel.countDocuments({ status: ApplicationStatus.REJECTED }),
    FirmModel.countDocuments({ status: AccountStatus.ACTIVE }),
    FirmModel.countDocuments({ status: AccountStatus.SUSPENDED }),
    FirmModel.countDocuments({ status: AccountStatus.INACTIVE }),
    UserModel.countDocuments({ role: Role.MANAGER }),
    UserModel.countDocuments({ role: Role.STAFF }),
    ActivityLogModel.find({})
      .sort({ createdAt: -1 })
      .limit(15)
      .populate("userId", "name email role")
      .populate("firmId", "firmId name")
      .lean(),
  ]);

  const recentLogs = recentLogsRaw.map((log) => {
    const u = log.userId as unknown as {
      _id: { toString(): string };
      name: string;
      email: string;
      role: Role;
    } | null;
    const f = log.firmId as unknown as {
      _id: { toString(): string };
      firmId: string;
      name: string;
    } | null;
    return {
      id: log._id.toString(),
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      details: log.details,
      createdAt: log.createdAt,
      user: u ? { id: u._id.toString(), name: u.name, email: u.email, role: u.role } : null,
      firm: f ? { id: f._id.toString(), firmId: f.firmId, name: f.name } : null,
    };
  });

  return NextResponse.json({
    stats: {
      pendingRequests,
      approvedRequests,
      rejectedRequests,
      activeFirms,
      suspendedFirms,
      inactiveFirms,
      totalManagers,
      totalStaff,
    },
    recentLogs,
  });
}
