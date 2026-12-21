import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { TaskReportsClient } from "@/components/tasks/TaskReportsClient";

export default async function TaskReportsPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);

  return (
    <DashboardShell user={user}>
      <TaskReportsClient userRole={user.role} />
    </DashboardShell>
  );
}
