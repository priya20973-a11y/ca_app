import Link from "next/link";
import { Lock } from "lucide-react";
import { Role, PermissionAction } from "@/lib/db-types";
import { hasUserPermission, requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { FinancialDashboardClient } from "@/components/financial/FinancialDashboardClient";

export default async function FinancialsPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);
  const [canView, canExport] = await Promise.all([
    hasUserPermission(user, "FINANCIAL_MANAGEMENT", PermissionAction.VIEW),
    hasUserPermission(user, "FINANCIAL_MANAGEMENT", PermissionAction.EXPORT),
  ]);

  return (
    <DashboardShell user={user}>
      {!canView ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center max-w-lg mx-auto mt-8 space-y-3">
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900">Access Restricted</h1>
          <p className="text-sm text-slate-500">
            You do not have permission to view Financial Management & Reports. Please contact your CA Admin.
          </p>
          <Link
            href="/"
            className="inline-block mt-2 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : (
        <FinancialDashboardClient canExport={canExport} />
      )}
    </DashboardShell>
  );
}
