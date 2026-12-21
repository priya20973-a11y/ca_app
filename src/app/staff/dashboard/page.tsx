import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ManagerStaffModel } from "@/models";
import { requirePageAuth, getUserEffectivePermissions } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { ShieldCheck, Lock, UserCheck } from "lucide-react";
import { formatPermissionAction, getModuleDisplayName } from "@/lib/ca-constants";

export default async function StaffDashboardPage() {
  const user = await requirePageAuth([Role.STAFF]);
  await connectDB();

  const [permissions, managerLinksRaw] = await Promise.all([
    getUserEffectivePermissions(user.id),
    ManagerStaffModel.find({
      staffId: new mongoose.Types.ObjectId(user.id),
      firmId: new mongoose.Types.ObjectId(user.firmId!),
    })
      .populate("managerId", "name email")
      .lean(),
  ]);

  const managerLinks = managerLinksRaw
    .map((l) => {
      const m = l.managerId as unknown as { name: string; email: string } | null;
      return m ? { id: l._id.toString(), manager: m } : null;
    })
    .filter((item): item is { id: string; manager: { name: string; email: string } } =>
      Boolean(item)
    );

  const grouped = permissions.reduce<Record<string, string[]>>((acc, p) => {
    if (!acc[p.module]) acc[p.module] = [];
    acc[p.module].push(p.action);
    return acc;
  }, {});

  return (
    <DashboardShell user={user}>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Staff Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">
          {user.firmName} ({user.firmCode}) — Your authorized access & workspace
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mb-8">
        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Account Status</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <StatusBadge status={user.status} />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Signed in as <span className="font-medium text-slate-800">{user.email}</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase">
            <span>Reporting Manager(s)</span>
            <UserCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-3 space-y-1">
            {managerLinks.length === 0 ? (
              <p className="text-sm text-slate-500">Directly under CA Admin</p>
            ) : (
              managerLinks.map((link) => (
                <p key={link.id} className="text-sm font-medium text-slate-900">
                  {link.manager.name}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({link.manager.email})
                  </span>
                </p>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-4 h-4 text-indigo-600" />
          <h2 className="font-semibold text-slate-900">
            Authorized Modules & Actions
          </h2>
        </div>

        {Object.keys(grouped).length === 0 ? (
          <p className="text-sm text-slate-500">
            No module permissions have been assigned to your account yet. Contact your CA
            Admin or Manager.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(grouped).map(([moduleName, actions]) => (
              <div
                key={moduleName}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/50"
              >
                <p className="text-sm font-semibold text-slate-800 mb-2.5">
                  {getModuleDisplayName(moduleName)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {actions.map((action) => (
                    <span
                      key={action}
                      className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                    >
                      {formatPermissionAction(action)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
