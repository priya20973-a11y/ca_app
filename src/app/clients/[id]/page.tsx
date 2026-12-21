import { Role } from "@/lib/db-types";
import { requirePageAuth, hasUserPermission } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { ClientProfileClient } from "@/components/clients/ClientProfileClient";
import { Lock } from "lucide-react";

export default async function ClientProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);
  const { id } = await params;

  const [canView, canEditClient, canAssignService, canEditAssignment, canDeleteAssignment] =
    await Promise.all([
      hasUserPermission(user, "CLIENT_MANAGEMENT", "VIEW"),
      hasUserPermission(user, "CLIENT_MANAGEMENT", "EDIT"),
      hasUserPermission(user, "CLIENT_SERVICE_MAPPING", "CREATE"),
      hasUserPermission(user, "CLIENT_SERVICE_MAPPING", "EDIT"),
      hasUserPermission(user, "CLIENT_SERVICE_MAPPING", "DELETE"),
    ]);

  return (
    <DashboardShell user={user}>
      {!canView ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center">
          <Lock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-500 mt-1">
            You do not have permission to view client profiles.
          </p>
        </div>
      ) : (
        <ClientProfileClient
          clientId={id}
          canEditClient={canEditClient}
          canAssignService={canAssignService}
          canEditAssignment={canEditAssignment}
          canDeleteAssignment={canDeleteAssignment}
        />
      )}
    </DashboardShell>
  );
}
