import path from "node:path";
import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { Role } from "@/lib/db-types";
import { requireApiAuth } from "@/lib/auth-guards";

const EXT_CONTENT_TYPE: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ fileName: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const { fileName } = await context.params;
  const safeName = path.basename(fileName);

  // Enforce tenant isolation: logo filename is prefixed with firmId
  if (!safeName.startsWith(`${user.firmId}-`)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const fullPath = path.join(process.cwd(), "uploads", "firm-logos", safeName);
  try {
    const buffer = await fs.readFile(fullPath);
    const ext = path.extname(safeName).toLowerCase();
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": EXT_CONTENT_TYPE[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Logo not found." }, { status: 404 });
  }
}
