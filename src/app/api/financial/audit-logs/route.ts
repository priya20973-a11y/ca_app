import { NextResponse } from "next/server";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const entityType = searchParams.get("entityType") || undefined;
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));

  const logs = await prisma.financialAuditLog.findMany({
    where: {
      firmId: user.firmId!,
      ...(entityType ? { entityType } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({ logs });
}
