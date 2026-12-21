import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { CaAccountsClient } from "@/components/super-admin/CaAccountsClient";

export default async function SuperAdminCaAccountsPage() {
  const user = await requirePageAuth([Role.SUPER_ADMIN], "/super-admin/login");

  return (
    <DashboardShell user={user}>
      <CaAccountsClient />
    </DashboardShell>
  );
}
