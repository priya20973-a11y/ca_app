import { NextResponse } from "next/server";
import { z } from "zod";
import { PermissionAction, Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { DocumentTypeModel } from "@/models/document-models";
import {
  hasUserPermission,
  requireApiAuth,
  requireApiPermission,
} from "@/lib/auth-guards";
import { ensureDefaultDocumentTypesForFirm } from "@/lib/document-helpers";
import { logActivity } from "@/lib/activity-logger";

const createDocumentTypeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Document type name must be at least 2 characters.")
    .max(120, "Document type name cannot exceed 120 characters."),
});

export async function GET() {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  await connectDB();
  await ensureDefaultDocumentTypesForFirm(firmId);

  const types = await DocumentTypeModel.find({ firmId })
    .select("name")
    .sort({ name: 1 })
    .lean();

  return NextResponse.json({
    documentTypes: types.map((t) => ({ id: t._id.toString(), name: t.name })),
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const canCreate = await hasUserPermission(
    user,
    "DOCUMENT_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (!canCreate) {
    return NextResponse.json(
      { error: "Forbidden. You do not have permission to add document types." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createDocumentTypeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const firmId = user.firmId!;
  const name = parsed.data.name.trim();
  const normalizedName = name.toLowerCase();

  await connectDB();
  await ensureDefaultDocumentTypesForFirm(firmId);

  const existing = await DocumentTypeModel.findOne({ firmId, normalizedName })
    .select("_id")
    .lean();
  if (existing) {
    return NextResponse.json(
      { error: "This document type already exists." },
      { status: 409 }
    );
  }

  const created = await DocumentTypeModel.create({
    firmId,
    name,
    normalizedName,
    createdById: user.id,
  });

  await logActivity({
    userId: user.id,
    firmId,
    action: "DOCUMENT_TYPE_CREATED",
    entityType: "DocumentType",
    entityId: created._id.toString(),
    details: { name },
  });

  return NextResponse.json(
    { documentType: { id: created._id.toString(), name: created.name } },
    { status: 201 }
  );
}
