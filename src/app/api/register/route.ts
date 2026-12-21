import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { ApplicationStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel, CAApplicationModel } from "@/models";
import { caRegistrationSchema } from "@/lib/validators";
import { logActivity } from "@/lib/activity-logger";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = caRegistrationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Validation failed",
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await connectDB();

    const { firmName, ownerName, email, mobile, password, firmAddress } = parsed.data;

    const [existingUser, existingApp] = await Promise.all([
      UserModel.findOne({ email }).select("_id").lean(),
      CAApplicationModel.findOne({ email }).select("_id status").lean(),
    ]);

    if (existingUser || existingApp) {
      return NextResponse.json(
        { error: "An account or registration request with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const application = await CAApplicationModel.create({
      firmName,
      ownerName,
      email,
      mobile,
      passwordHash,
      firmAddress,
      status: ApplicationStatus.PENDING,
    });

    await logActivity({
      action: "CA_REGISTERED",
      entityType: "CAApplication",
      entityId: application._id.toString(),
      details: { firmName, email },
    });

    return NextResponse.json(
      {
        message: "Registration submitted and pending Super Admin approval.",
        application: {
          id: application._id.toString(),
          firmName: application.firmName,
          ownerName: application.ownerName,
          email: application.email,
          mobile: application.mobile,
          firmAddress: application.firmAddress,
          status: application.status,
          createdAt: application.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/register]", err);
    return NextResponse.json(
      { error: "Failed to submit registration." },
      { status: 500 }
    );
  }
}
