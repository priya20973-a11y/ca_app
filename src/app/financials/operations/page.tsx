import Link from "next/link";
import { Lock } from "lucide-react";
import { Role, PermissionAction } from "@/lib/db-types";
import { hasUserPermission, requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { FinancialOperationsClient } from "@/components/financial/FinancialOperationsClient";

export default async function FinancialOperationsPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);
  const [canView, canCreate, canApprove] = await Promise.all([
    hasUserPermission(user, "FINANCIAL_MANAGEMENT", PermissionAction.VIEW),
    hasUserPermission(user, "INVOICE_MANAGEMENT", PermissionAction.CREATE),
    hasUserPermission(user, "INVOICE_MANAGEMENT", PermissionAction.APPROVE),
  ]);

  return (
    <DashboardShell user={user}>
      {!canView ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center max-w-lg mx-auto mt-8 space-y-3">
          <Lock className="w-8 h-8 text-amber-600 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Access Restricted</h1>
          <Link
            href="/"
            className="inline-block px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : (
        <FinancialOperationsClient canCreate={canCreate} canApprove={canApprove} />
      )}
    </DashboardShell>
  );
}
