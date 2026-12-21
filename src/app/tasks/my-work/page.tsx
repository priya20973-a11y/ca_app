import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { MyWorkClient } from "@/components/tasks/MyWorkClient";

export default async function MyWorkPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);

  return (
    <DashboardShell user={user}>
      <MyWorkClient userRole={user.role} />
    </DashboardShell>
  );
}
