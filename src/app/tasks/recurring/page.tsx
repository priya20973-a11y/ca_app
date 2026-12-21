import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { RecurringTasksClient } from "@/components/tasks/RecurringTasksClient";

export default async function RecurringTasksPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER]);

  return (
    <DashboardShell user={user}>
      <RecurringTasksClient />
    </DashboardShell>
  );
}
