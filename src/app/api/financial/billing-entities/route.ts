import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { ensureDefaultBillingEntity, logFinancialAudit } from "@/lib/financial-helpers";

const createEntitySchema = z.object({
  name: z.string().trim().min(2).max(150),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  gstin: z.string().trim().max(20).optional().nullable(),
  pan: z.string().trim().max(15).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  pincode: z.string().trim().max(12).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  phone: z.string().trim().max(25).optional().nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankAccountNo: z.string().trim().max(40).optional().nullable(),
  bankIfsc: z.string().trim().max(20).optional().nullable(),
  bankBranch: z.string().trim().max(100).optional().nullable(),
  invoicePrefix: z.string().trim().min(1).max(10).default("INV"),
  debitNotePrefix: z.string().trim().min(1).max(10).default("DN"),
  creditNotePrefix: z.string().trim().min(1).max(10).default("CN"),
  receiptPrefix: z.string().trim().min(1).max(10).default("RCP"),
  isDefault: z.boolean().optional(),
});

export async function GET() {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  await ensureDefaultBillingEntity(firmId, user.id);

  const entities = await prisma.billingEntity.findMany({
    where: { firmId, isActive: true },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });

  return NextResponse.json({ billingEntities: entities });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "INVOICE_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = createEntitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;

  const existingCode = await prisma.billingEntity.findUnique({
    where: { firmId_code: { firmId, code: data.code } },
  });
  if (existingCode) {
    return NextResponse.json(
      { error: `Billing entity code ${data.code} already exists.` },
      { status: 409 }
    );
  }

  if (data.isDefault) {
    await prisma.billingEntity.updateMany({
      where: { firmId, isDefault: true },
      data: { isDefault: false },
    });
  }

  const entity = await prisma.billingEntity.create({
    data: {
      firmId,
      name: data.name,
      code: data.code,
      gstin: data.gstin || null,
      pan: data.pan || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      pincode: data.pincode || null,
      email: data.email || null,
      phone: data.phone || null,
      bankName: data.bankName || null,
      bankAccountNo: data.bankAccountNo || null,
      bankIfsc: data.bankIfsc || null,
      bankBranch: data.bankBranch || null,
      invoicePrefix: data.invoicePrefix,
      debitNotePrefix: data.debitNotePrefix,
      creditNotePrefix: data.creditNotePrefix,
      receiptPrefix: data.receiptPrefix,
      isDefault: Boolean(data.isDefault),
      isActive: true,
      createdById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "BILLING_ENTITY",
    entityId: entity.id,
    action: "CREATE",
    summary: `Created billing entity ${entity.name} (${entity.code})`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ billingEntity: entity }, { status: 201 });
}
