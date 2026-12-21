import Link from "next/link";
import { Lock } from "lucide-react";
import { Role, PermissionAction } from "@/lib/db-types";
import { hasUserPermission, requirePageAuth } from "@/lib/auth-guards";
import { InvoicePrintClient } from "@/components/financial/InvoicePrintClient";

export default async function InvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);
  const canView = await hasUserPermission(
    user,
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  const { id } = await params;

  if (!canView) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-md space-y-3">
          <Lock className="w-8 h-8 text-amber-600 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Access Restricted</h1>
          <Link
            href="/invoices"
            className="inline-block px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white"
          >
            Back to Invoices
          </Link>
        </div>
      </div>
    );
  }

  return <InvoicePrintClient invoiceId={id} />;
}
