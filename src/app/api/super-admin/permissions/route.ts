import { NextResponse } from "next/server";
import { Role, PermissionAction } from "@/lib/db-types";
import { z } from "zod";
import { connectDB } from "@/lib/mongodb";
import { PermissionModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { PERMISSION_ACTIONS } from "@/lib/auth-constants";
import { logActivity } from "@/lib/activity-logger";

const createModuleSchema = z.object({
  module: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_]/g, "_")),
  label: z.string().trim().min(2).max(80),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();

  const docs = await PermissionModel.find({})
    .sort({ module: 1, action: 1 })
    .lean();

  return NextResponse.json({
    permissions: docs.map((p) => ({
      id: p._id.toString(),
      module: p.module,
      action: p.action,
      code: p.code,
      description: p.description,
    })),
  });
}

export async function POST(req: Request) {
  const { user: superAdmin, errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createModuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid module definition" },
      { status: 400 }
    );
  }

  await connectDB();

  const { module: moduleName, label } = parsed.data;
  const records = [];

  for (const action of PERMISSION_ACTIONS) {
    const code = `${moduleName}:${action}`;
    const perm = await PermissionModel.findOneAndUpdate(
      { code },
      {
        $set: { description: `${action} access for ${label}` },
        $setOnInsert: {
          module: moduleName,
          action: action as PermissionAction,
          code,
        },
      },
      { upsert: true, new: true }
    ).lean();
    if (perm) {
      records.push({
        id: perm._id.toString(),
        module: perm.module,
        action: perm.action,
        code: perm.code,
        description: perm.description,
      });
    }
  }

  await logActivity({
    userId: superAdmin.id,
    action: "PERMISSION_MODULE_ADDED",
    entityType: "Permission",
    details: { module: moduleName, label },
  });

  return NextResponse.json({ permissions: records }, { status: 201 });
}
