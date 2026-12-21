import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { CaReportsClient } from "@/components/ca/CaReportsClient";

export default async function CaReportsPage() {
  const user = await requirePageAuth([Role.CA_ADMIN]);

  return (
    <DashboardShell user={user}>
      <CaReportsClient />
    </DashboardShell>
  );
}
