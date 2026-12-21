import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, ApplicationStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { CAApplicationModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { rejectApplicationSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: superAdmin, errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
  }

  let reason: string | undefined;
  try {
    const body = await req.json();
    const parsed = rejectApplicationSchema.safeParse(body);
    if (parsed.success) {
      reason = parsed.data.reason;
    }
  } catch {
    // Optional body
  }

  await connectDB();

  const application = await CAApplicationModel.findById(id);
  if (!application) {
    return NextResponse.json(
      { error: "CA registration request not found." },
      { status: 404 }
    );
  }

  if (application.status !== ApplicationStatus.PENDING) {
    return NextResponse.json(
      { error: `Application has already been ${application.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  application.status = ApplicationStatus.REJECTED;
  application.rejectionReason = reason || "Rejected by Super Admin";
  application.reviewedById = new mongoose.Types.ObjectId(superAdmin.id);
  application.reviewedAt = new Date();
  await application.save();

  await logActivity({
    userId: superAdmin.id,
    action: "CA_REJECTED",
    entityType: "CAApplication",
    entityId: application._id.toString(),
    details: {
      firmName: application.firmName,
      email: application.email,
      reason: application.rejectionReason,
    },
  });

  return NextResponse.json({
    message: "CA registration request rejected.",
    application: {
      id: application._id.toString(),
      firmName: application.firmName,
      email: application.email,
      status: application.status,
      rejectionReason: application.rejectionReason,
      reviewedAt: application.reviewedAt,
    },
  });
}
