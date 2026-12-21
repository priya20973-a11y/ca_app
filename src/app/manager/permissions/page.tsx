import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { PermissionsClient } from "@/components/ca/PermissionsClient";

export default async function ManagerPermissionsPage() {
  const user = await requirePageAuth([Role.MANAGER]);

  return (
    <DashboardShell user={user}>
      <PermissionsClient apiEndpoint="/api/manager/permissions" />
    </DashboardShell>
  );
}
