import { Role } from "@/lib/db-types";
import { requirePageAuth } from "@/lib/auth-guards";
import { DashboardShell } from "@/components/DashboardShell";
import { CaProfileClient } from "@/components/ca/CaProfileClient";

export default async function CaProfilePage() {
  const user = await requirePageAuth([Role.CA_ADMIN]);

  return (
    <DashboardShell user={user}>
      <CaProfileClient />
    </DashboardShell>
  );
}
