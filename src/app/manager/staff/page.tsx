import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { ManagerStaffClient } from "@/components/manager/ManagerStaffClient";

export default async function ManagerStaffPage() {
  const user = await requirePageAuth([Role.MANAGER]);

  return (
    <DashboardShell user={user}>
      <ManagerStaffClient />
    </DashboardShell>
  );
}
