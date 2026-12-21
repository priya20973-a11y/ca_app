import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { TeamManagementClient } from "@/components/ca/TeamManagementClient";

export default async function CaManagersPage() {
  const user = await requirePageAuth([Role.CA_ADMIN]);

  return (
    <DashboardShell user={user}>
      <TeamManagementClient mode="MANAGER" />
    </DashboardShell>
  );
}
