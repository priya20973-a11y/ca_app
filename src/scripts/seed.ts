import { config } from "dotenv";
config({ path: ".env.local" });
config();

import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { Role, AccountStatus, PermissionAction } from "../lib/db-types";
import { connectDB } from "../lib/mongodb";
import { UserModel, PermissionModel, RolePermissionModel } from "../models";

const GENERIC_MODULES: Array<{ module: string; label: string }> = [
  { module: "CORE_WORKSPACE", label: "Core Workspace" },
  { module: "TEAM_MANAGEMENT", label: "Team Management" },
  { module: "PERMISSION_MANAGEMENT", label: "Permission Management" },
  { module: "ACTIVITY_LOGS", label: "Activity Logs" },
  { module: "FIRM_SETTINGS", label: "Firm Settings" },
  { module: "CLIENT_MANAGEMENT", label: "Client Management" },
  { module: "SERVICE_CATEGORY", label: "Service Category Management" },
  { module: "SERVICE_MANAGEMENT", label: "Service Master Management" },
  { module: "CLIENT_SERVICE_MAPPING", label: "Client-Service Mapping" },
  { module: "TASK_MANAGEMENT", label: "Task Management" },
  { module: "INVOICE_MANAGEMENT", label: "Invoice Management" },
  { module: "FINANCIAL_MANAGEMENT", label: "Financial Management" },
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
  await connectDB();

  const email = (
    process.env.SUPER_ADMIN_EMAIL || "superadmin@bharatgodam.com"
  )
    .toLowerCase()
    .trim();
  const password = process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026!";
  const name = process.env.SUPER_ADMIN_NAME || "Bharatgodam Solutions";

  const passwordHash = await bcrypt.hash(password, 12);

  const superAdmin = await UserModel.findOneAndUpdate(
    { email },
    {
      $set: {
        name,
        passwordHash,
        role: Role.SUPER_ADMIN,
        status: AccountStatus.ACTIVE,
        firmId: null,
      },
    },
    { upsert: true, new: true }
  );

  console.log(`Seeded Super Admin: ${superAdmin.email}`);

  const permissionRecords = [];
  for (const mod of GENERIC_MODULES) {
    for (const action of ALL_ACTIONS) {
      const code = `${mod.module}:${action}`;
      const perm = await PermissionModel.findOneAndUpdate(
        { code },
        {
          $set: {
            module: mod.module,
            action,
            code,
            description: `${action} access for ${mod.label}`,
          },
        },
        { upsert: true, new: true }
      );
      permissionRecords.push(perm);
    }
  }

  console.log(`Seeded ${permissionRecords.length} generic permissions.`);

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

      const existing = await RolePermissionModel.findOne({
        role,
        permissionId: perm._id,
        firmId: null,
      }).lean();

      if (!existing) {
        await RolePermissionModel.create({
          role,
          permissionId: perm._id,
          firmId: null,
        });
      }
    }
  }

  console.log("Seeded default role permission templates in MongoDB.");
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
