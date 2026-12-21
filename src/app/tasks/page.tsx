import { Role, PermissionAction } from "@/lib/db-types";
import { hasUserPermission, requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { TasksListClient } from "@/components/tasks/TasksListClient";

export default async function TasksPage() {
  const user = await requirePageAuth([Role.CA_ADMIN, Role.MANAGER, Role.STAFF]);
  const canCreateTask =
    user.role === Role.CA_ADMIN ||
    (user.role === Role.MANAGER &&
      (await hasUserPermission(user, "TASK_MANAGEMENT", PermissionAction.CREATE)));

  return (
    <DashboardShell user={user}>
      <TasksListClient userRole={user.role} canCreateTask={canCreateTask} />
    </DashboardShell>
  );
}
