import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { z } from "zod";
import { Role } from "@/lib/db-types";
import { requireApiAuth } from "@/lib/auth-guards";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import { logActivity } from "@/lib/activity-logger";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(100, "New password must be 100 characters or fewer"),
    confirmNewPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: "New password and confirmation do not match",
    path: ["confirmNewPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  });

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN]);
  if (errorResponse) return errorResponse;

  const body = await req.json();
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const { currentPassword, newPassword } = parsed.data;

  await connectDB();
  const dbUser = await UserModel.findById(user.id).select("passwordHash firmId").lean();
  if (!dbUser) {
    return NextResponse.json({ error: "User account not found." }, { status: 404 });
  }

  const isValid = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!isValid) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 }
    );
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  await UserModel.updateOne({ _id: dbUser._id }, { $set: { passwordHash: newHash } });

  await logActivity({
    userId: user.id,
    firmId: user.firmId,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: user.id,
  });

  return NextResponse.json({
    success: true,
    message: "Password updated successfully. Redirecting to sign in...",
  });
}
