import { Role } from "@/lib/db-types";
import { requirePageAuth, hasUserPermission } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { ServicesMasterClient } from "@/components/services/ServicesMasterClient";
import { Lock } from "lucide-react";

export default async function ServicesPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);

  const [canView, canCreate, canEdit, canDelete] = await Promise.all([
    hasUserPermission(user, "SERVICE_MANAGEMENT", "VIEW"),
    hasUserPermission(user, "SERVICE_MANAGEMENT", "CREATE"),
    hasUserPermission(user, "SERVICE_MANAGEMENT", "EDIT"),
    hasUserPermission(user, "SERVICE_MANAGEMENT", "DELETE"),
  ]);

  return (
    <DashboardShell user={user}>
      {!canView ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center">
          <Lock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
          <p className="text-sm text-slate-500 mt-1">
            You do not have <span className="font-mono">SERVICE_MANAGEMENT:VIEW</span>{" "}
            permission.
          </p>
        </div>
      ) : (
        <ServicesMasterClient
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}
    </DashboardShell>
  );
}
