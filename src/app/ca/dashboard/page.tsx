import Link from "next/link";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { FirmModel, UserModel, ActivityLogModel } from "@/models";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ManagerPerformanceSection } from "@/components/ca/ManagerPerformanceSection";
import { getManagerPerformanceForFirm } from "@/lib/task-helpers";
import { UserCheck, Users, ShieldCheck, Activity } from "lucide-react";

export default async function CaDashboardPage() {
  const user = await requirePageAuth([Role.CA_ADMIN]);
  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const [
    firm,
    managerCount,
    activeManagers,
    staffCount,
    activeStaff,
    recentLogsRaw,
    managerPerformance,
  ] = await Promise.all([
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
      .limit(15)
      .populate("userId", "name email role")
      .lean(),
    getManagerPerformanceForFirm(user.firmId!),
  ]);

  const recentLogs = recentLogsRaw.map((log) => ({
    id: log._id.toString(),
    action: log.action,
    createdAt: log.createdAt,
    user: log.userId as unknown as { name: string; email: string; role: Role } | null,
  }));

  return (
    <DashboardShell user={user}>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">CA Firm Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            {firm?.name} • Firm ID:{" "}
            <span className="font-mono font-semibold text-indigo-600">
              {firm?.firmId}
            </span>
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/ca/managers"
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            Manage Managers
          </Link>
          <Link
            href="/ca/staff"
            className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-sm font-semibold hover:bg-slate-50"
          >
            Manage Staff
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Managers</span>
            <UserCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{managerCount}</p>
          <p className="text-xs text-slate-500 mt-1">{activeManagers} active</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Staff Members</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{staffCount}</p>
          <p className="text-xs text-slate-500 mt-1">{activeStaff} active</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Firm Status</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <StatusBadge status={firm?.status ?? "ACTIVE"} />
          </div>
          <Link
            href="/ca/permissions"
            className="inline-block mt-3 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Configure Role & User Permissions →
          </Link>
        </div>
      </div>

      <ManagerPerformanceSection managers={managerPerformance} />

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <Activity className="w-4 h-4 text-indigo-600" />
          <h2 className="font-semibold text-slate-900">
            Firm Team Activity Logs (Managers & Staff)
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {recentLogs.length === 0 ? (
            <p className="px-6 py-8 text-sm text-slate-500 text-center">
              No firm activity recorded yet.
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
                    {log.user ? `${log.user.name} (${log.user.role})` : "System"}
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
