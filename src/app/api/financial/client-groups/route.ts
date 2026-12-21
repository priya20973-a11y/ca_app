import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { ClientModel } from "@/models";
import { logFinancialAudit } from "@/lib/financial-helpers";

const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(24).toUpperCase(),
  description: z.string().trim().max(300).optional().nullable(),
  clientIds: z.array(z.string()).default([]),
});

export async function GET() {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const groups = await prisma.clientGroup.findMany({
    where: { firmId: user.firmId! },
    include: { members: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ clientGroups: groups });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const { name, code, description, clientIds } = parsed.data;

  const validClientIds = clientIds.filter((id) => mongoose.isValidObjectId(id));
  await connectDB();
  const clients = validClientIds.length
    ? await ClientModel.find({
        _id: { $in: validClientIds.map((id) => new mongoose.Types.ObjectId(id)) },
        firmId: new mongoose.Types.ObjectId(firmId),
      })
        .select("_id name")
        .lean()
    : [];

  const group = await prisma.$transaction(async (tx) => {
    const created = await tx.clientGroup.create({
      data: {
        firmId,
        name,
        code,
        description: description || null,
        createdById: user.id,
      },
    });

    for (const c of clients) {
      const cId = c._id.toString();
      await tx.clientGroupMember.upsert({
        where: { firmId_clientId: { firmId, clientId: cId } },
        update: { clientGroupId: created.id, clientName: c.name },
        create: {
          firmId,
          clientGroupId: created.id,
          clientId: cId,
          clientName: c.name,
        },
      });
    }

    return tx.clientGroup.findUnique({
      where: { id: created.id },
      include: { members: true },
    });
  });

  await logFinancialAudit({
    firmId,
    entityType: "CLIENT_GROUP",
    entityId: group!.id,
    action: "CREATE",
    summary: `Created client group ${name} (${code}) with ${clients.length} client(s)`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ clientGroup: group }, { status: 201 });
}
