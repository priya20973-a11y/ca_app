import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { Role } from "@/lib/db-types";
import { requireApiAuth } from "@/lib/auth-guards";
import { prisma } from "@/lib/prisma";
import { logFinancialAudit } from "@/lib/financial-helpers";

const MAX_LOGO_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

function getLogoDir() {
  return path.join(process.cwd(), "uploads", "firm-logos");
}

async function deleteLogoFile(fileName: string | null | undefined) {
  if (!fileName) return;
  const safeName = path.basename(fileName);
  const fullPath = path.join(getLogoDir(), safeName);
  await fs.unlink(fullPath).catch(() => {});
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const formData = await req.formData();
  const file = formData.get("logo");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Logo image file is required." }, { status: 400 });
  }

  const ext = ALLOWED_MIME_EXT[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Unsupported image format. Please upload PNG, JPG, WEBP, or SVG." },
      { status: 400 }
    );
  }

  if (file.size > MAX_LOGO_SIZE) {
    return NextResponse.json(
      { error: "Logo file size must be 5 MB or less." },
      { status: 400 }
    );
  }

  const existing = await prisma.cAProfile.findUnique({ where: { firmId } });
  await deleteLogoFile(existing?.logoFileName);

  const logoDir = getLogoDir();
  await fs.mkdir(logoDir, { recursive: true });

  const fileName = `${firmId}-${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(logoDir, fileName);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(fullPath, buffer);

  const logoUrl = `/api/ca/profile/logo/${fileName}`;

  const profile = await prisma.cAProfile.upsert({
    where: { firmId },
    update: {
      logoUrl,
      logoFileName: fileName,
      updatedById: user.id,
    },
    create: {
      firmId,
      firmName: user.firmName || "CA Firm",
      logoUrl,
      logoFileName: fileName,
      updatedById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "CA_PROFILE",
    entityId: profile.id,
    action: existing?.logoUrl ? "REPLACE_LOGO" : "UPLOAD_LOGO",
    summary: existing?.logoUrl ? "Replaced firm logo" : "Uploaded firm logo",
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ profile });
}

export async function DELETE() {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const existing = await prisma.cAProfile.findUnique({ where: { firmId } });
  if (!existing) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  await deleteLogoFile(existing.logoFileName);

  const profile = await prisma.cAProfile.update({
    where: { firmId },
    data: {
      logoUrl: null,
      logoFileName: null,
      updatedById: user.id,
    },
  });

  await logFinancialAudit({
    firmId,
    entityType: "CA_PROFILE",
    entityId: profile.id,
    action: "REMOVE_LOGO",
    summary: "Removed firm logo",
    performedById: user.id,
    performedByName: user.name,
  });

  return NextResponse.json({ profile });
}
