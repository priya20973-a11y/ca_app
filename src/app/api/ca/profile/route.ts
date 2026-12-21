import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { Role } from "@/lib/db-types";
import { requireApiAuth } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { connectDB } from "@/lib/mongodb";
import { FirmModel } from "@/models";
import { logFinancialAudit } from "@/lib/financial-helpers";

const updateProfileSchema = z.object({
  firmName: z.string().trim().min(2, "Firm name is required").max(150),
  contactNumber: z.string().trim().max(25).optional().nullable(),
  email: z.string().trim().email("Invalid email").optional().nullable().or(z.literal("")),
  address: z.string().trim().max(400).optional().nullable(),
  gstin: z
    .string()
    .trim()
    .max(20)
    .toUpperCase()
    .optional()
    .nullable(),
  bankName: z.string().trim().max(120).optional().nullable(),
  bankAccountNo: z.string().trim().max(40).optional().nullable(),
  bankIfsc: z.string().trim().max(20).toUpperCase().optional().nullable(),
  bankBranch: z.string().trim().max(100).optional().nullable(),
  invoicePrefix: z.string().trim().max(15).toUpperCase().optional().nullable(),
  invoiceNextSeq: z.number().int().min(1).max(999999).optional(),
  invoiceSeqPadding: z.number().int().min(1, "Minimum 1 digit").max(10, "Maximum 10 digits").optional(),
});

async function getOrInitProfile(firmId: string, userId: string) {
  const existing = await prisma.cAProfile.findUnique({ where: { firmId } });
  if (existing) return existing;

  await connectDB();
  const firm = mongoose.isValidObjectId(firmId)
    ? await FirmModel.findById(firmId).lean()
    : null;

  return prisma.cAProfile.create({
    data: {
      firmId,
      firmName: firm?.name || "CA Firm",
      contactNumber: firm?.mobile || null,
      email: firm?.email || null,
      address: firm?.address || null,
      gstin: null,
      logoUrl: null,
      logoFileName: null,
      updatedById: userId,
    },
  });
}

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  try {
    const profile = await getOrInitProfile(user.firmId!, user.id);
    return NextResponse.json({ profile });
  } catch (err) {
    console.error("GET /api/ca/profile error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load CA profile from PostgreSQL.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const data = parsed.data;
  await getOrInitProfile(firmId, user.id);

  const profile = await prisma.cAProfile.update({
    where: { firmId },
    data: {
      firmName: data.firmName,
      contactNumber: data.contactNumber || null,
      email: data.email || null,
      address: data.address || null,
      gstin: data.gstin || null,
      bankName: data.bankName || null,
      bankAccountNo: data.bankAccountNo || null,
      bankIfsc: data.bankIfsc || null,
      bankBranch: data.bankBranch || null,
      ...(data.invoicePrefix !== undefined ? { invoicePrefix: data.invoicePrefix || null } : {}),
      ...(data.invoiceNextSeq !== undefined ? { invoiceNextSeq: data.invoiceNextSeq } : {}),
      ...(data.invoiceSeqPadding !== undefined ? { invoiceSeqPadding: data.invoiceSeqPadding } : {}),
      updatedById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "CA_PROFILE",
    entityId: profile.id,
    action: "UPDATE",
    summary: `Updated CA profile details for ${profile.firmName}`,
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ profile });
}
