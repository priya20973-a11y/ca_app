import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { PermissionsClient } from "@/components/ca/PermissionsClient";

export default async function CaPermissionsPage() {
  const user = await requirePageAuth([Role.CA_ADMIN]);

  return (
    <DashboardShell user={user}>
      <PermissionsClient apiEndpoint="/api/ca/permissions" />
    </DashboardShell>
  );
}
