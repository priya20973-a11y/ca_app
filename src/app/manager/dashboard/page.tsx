import Link from "next/link";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ManagerStaffModel } from "@/models";
import { requirePageAuth, getUserEffectivePermissions } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { Users, ShieldCheck, ArrowRight } from "lucide-react";

export default async function ManagerDashboardPage() {
  const user = await requirePageAuth([Role.MANAGER]);
  await connectDB();

  const [assignedLinks, permissions] = await Promise.all([
    ManagerStaffModel.find({
      managerId: new mongoose.Types.ObjectId(user.id),
      firmId: new mongoose.Types.ObjectId(user.firmId!),
    })
      .populate("staffId", "name email status")
      .lean(),
    getUserEffectivePermissions(user.id),
  ]);

  const activeStaffCount = assignedLinks.filter((l) => {
    const s = l.staffId as unknown as { status: string } | null;
    return s?.status === AccountStatus.ACTIVE;
  }).length;

  return (
    <DashboardShell user={user}>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manager Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            {user.firmName} ({user.firmCode}) — Manage your assigned staff and authorized
            permissions
          </p>
        </div>
        <Link
          href="/manager/staff"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          Manage Assigned Staff
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mb-8">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Assigned Staff</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{assignedLinks.length}</p>
          <p className="text-xs text-slate-500 mt-1">{activeStaffCount} active</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Authorized Permissions (from CA Admin)</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-3xl font-bold text-slate-900">{permissions.length}</p>
          <Link
            href="/manager/permissions"
            className="inline-block mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Delegate to Staff →
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="font-semibold text-slate-900 mb-3">
          Your Authorized Permissions
        </h2>
        {permissions.length === 0 ? (
          <p className="text-sm text-slate-500">
            No permissions have been granted to you by the CA Admin yet.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {permissions.map((perm) => (
              <span
                key={perm.id}
                className="font-mono text-xs px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200"
              >
                {perm.code}
              </span>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
