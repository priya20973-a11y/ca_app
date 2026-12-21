import Link from "next/link";
import { Role, ApplicationStatus, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  CAApplicationModel,
  FirmModel,
  UserModel,
  ActivityLogModel,
} from "@/models";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ClipboardList, Building2, Users, UserCheck, ArrowRight } from "lucide-react";

export default async function SuperAdminDashboardPage() {
  const user = await requirePageAuth([Role.SUPER_ADMIN], "/super-admin/login");
  await connectDB();

  const [
    pendingRequests,
    activeFirms,
    suspendedFirms,
    totalManagers,
    totalStaff,
    recentLogsRaw,
  ] = await Promise.all([
    CAApplicationModel.countDocuments({ status: ApplicationStatus.PENDING }),
    FirmModel.countDocuments({ status: AccountStatus.ACTIVE }),
    FirmModel.countDocuments({ status: AccountStatus.SUSPENDED }),
    UserModel.countDocuments({ role: Role.MANAGER }),
    UserModel.countDocuments({ role: Role.STAFF }),
    ActivityLogModel.find({})
      .sort({ createdAt: -1 })
      .limit(12)
      .populate("userId", "name email role")
      .populate("firmId", "firmId name")
      .lean(),
  ]);

  const recentLogs = recentLogsRaw.map((log) => {
    const u = log.userId as unknown as {
      name: string;
      email: string;
      role: Role;
    } | null;
    const f = log.firmId as unknown as { firmId: string; name: string } | null;
    return {
      id: log._id.toString(),
      action: log.action,
      entityType: log.entityType,
      createdAt: log.createdAt,
      user: u,
      firm: f,
    };
  });

  return (
    <DashboardShell user={user}>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Super Admin Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Bharatgodam Solutions — Platform-wide CA onboarding & access control
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/super-admin/ca-requests"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            Review CA Requests ({pendingRequests})
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Pending CA Requests</span>
            <ClipboardList className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{pendingRequests}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Active CA Firms</span>
            <Building2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{activeFirms}</p>
          <p className="text-xs text-slate-500 mt-1">{suspendedFirms} suspended</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Platform Managers</span>
            <UserCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{totalManagers}</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Platform Staff</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{totalStaff}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">Recent Platform Activity</h2>
          <Link
            href="/super-admin/ca-accounts"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            View All CA Accounts & Users
          </Link>
        </div>
        <div className="divide-y divide-slate-100">
          {recentLogs.length === 0 ? (
            <p className="px-6 py-8 text-sm text-slate-500 text-center">
              No activity recorded yet.
            </p>
          ) : (
            recentLogs.map((log) => (
              <div
                key={log.id}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800 mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-700">
                    {log.user ? `${log.user.name} (${log.user.role})` : "Public / System"}
                  </span>
                  {log.firm && (
                    <span className="text-slate-500 ml-2 text-xs">
                      • {log.firm.name} ({log.firm.firmId})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  {log.entityType && <StatusBadge status={log.entityType} />}
                  <span>{new Date(log.createdAt).toLocaleString()}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
