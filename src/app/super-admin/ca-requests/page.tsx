import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { CaRequestsClient } from "@/components/super-admin/CaRequestsClient";

export default async function SuperAdminCaRequestsPage() {
  const user = await requirePageAuth([Role.SUPER_ADMIN], "/super-admin/login");

  return (
    <DashboardShell user={user}>
      <CaRequestsClient />
    </DashboardShell>
  );
}
