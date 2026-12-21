import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { StaffActivityClient } from "@/components/tasks/StaffActivityClient";

export default async function StaffActivityPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);

  return (
    <DashboardShell user={user}>
      <StaffActivityClient />
    </DashboardShell>
  );
}
