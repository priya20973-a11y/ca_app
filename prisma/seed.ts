import "dotenv/config";
import { PrismaClient, Role, AccountStatus, PermissionAction } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

const GENERIC_MODULES: Array<{ module: string; label: string }> = [
  { module: "CORE_WORKSPACE", label: "Core Workspace" },
  { module: "TEAM_MANAGEMENT", label: "Team Management" },
  { module: "PERMISSION_MANAGEMENT", label: "Permission Management" },
  { module: "ACTIVITY_LOGS", label: "Activity Logs" },
  { module: "FIRM_SETTINGS", label: "Firm Settings" },
];

const ALL_ACTIONS: PermissionAction[] = [
  PermissionAction.VIEW,
  PermissionAction.CREATE,
  PermissionAction.EDIT,
  PermissionAction.DELETE,
  PermissionAction.APPROVE,
  PermissionAction.EXPORT,
];

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || "superadmin@bharatgodam.com").toLowerCase().trim();
  const password = process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026!";
  const name = process.env.SUPER_ADMIN_NAME || "Bharatgodam Solutions";

  const passwordHash = await bcrypt.hash(password, 12);

  const superAdmin = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      role: Role.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
      firmId: null,
    },
    create: {
      name,
      email,
      passwordHash,
      role: Role.SUPER_ADMIN,
      status: AccountStatus.ACTIVE,
      firmId: null,
    },
  });

  console.log(`Seeded Super Admin: ${superAdmin.email}`);

  const permissionRecords = [];
  for (const mod of GENERIC_MODULES) {
    for (const action of ALL_ACTIONS) {
      const code = `${mod.module}:${action}`;
      const perm = await prisma.permission.upsert({
        where: { code },
        update: {
          description: `${action} access for ${mod.label}`,
        },
        create: {
          module: mod.module,
          action,
          code,
          description: `${action} access for ${mod.label}`,
        },
      });
      permissionRecords.push(perm);
    }
  }

  console.log(`Seeded ${permissionRecords.length} generic permissions.`);

  // Seed platform-level default RolePermission templates (firmId = null)
  const defaultRoleCodes: Record<Role, string[]> = {
    SUPER_ADMIN: permissionRecords.map((p) => p.code),
    CA_ADMIN: permissionRecords.map((p) => p.code),
    MANAGER: [
      "CORE_WORKSPACE:VIEW",
      "CORE_WORKSPACE:CREATE",
      "CORE_WORKSPACE:EDIT",
      "TEAM_MANAGEMENT:VIEW",
      "TEAM_MANAGEMENT:CREATE",
      "TEAM_MANAGEMENT:EDIT",
      "PERMISSION_MANAGEMENT:VIEW",
      "ACTIVITY_LOGS:VIEW",
    ],
    STAFF: ["CORE_WORKSPACE:VIEW"],
  };

  for (const [roleKey, codes] of Object.entries(defaultRoleCodes)) {
    const role = roleKey as Role;
    for (const code of codes) {
      const perm = permissionRecords.find((p) => p.code === code);
      if (!perm) continue;

      const existing = await prisma.rolePermission.findFirst({
        where: { role, permissionId: perm.id, firmId: null },
      });

      if (!existing) {
        await prisma.rolePermission.create({
          data: {
            role,
            permissionId: perm.id,
            firmId: null,
          },
        });
      }
    }
  }

  console.log("Seeded default role permission templates.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
