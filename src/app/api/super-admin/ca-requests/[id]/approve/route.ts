import { NextResponse } from "next/server";
import crypto from "crypto";
import mongoose from "mongoose";
import { Role, ApplicationStatus, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  CAApplicationModel,
  FirmModel,
  UserModel,
  RolePermissionModel,
} from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";
import { logActivity } from "@/lib/activity-logger";

function generateFirmCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CA-${year}-${suffix}`;
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: superAdmin, errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
  }

  try {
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

    const existingUser = await UserModel.findOne({ email: application.email })
      .select("_id")
      .lean();
    if (existingUser) {
      return NextResponse.json(
        { error: "A user with this email already exists." },
        { status: 409 }
      );
    }

    let firmCode = generateFirmCode();
    while (await FirmModel.findOne({ firmId: firmCode }).select("_id").lean()) {
      firmCode = generateFirmCode();
    }

    const firm = await FirmModel.create({
      firmId: firmCode,
      name: application.firmName,
      ownerName: application.ownerName,
      email: application.email,
      mobile: application.mobile,
      address: application.firmAddress,
      status: AccountStatus.ACTIVE,
    });

    let caUser;
    try {
      caUser = await UserModel.create({
        name: application.ownerName,
        email: application.email,
        mobile: application.mobile,
        passwordHash: application.passwordHash,
        role: Role.CA_ADMIN,
        status: AccountStatus.ACTIVE,
        firmId: firm._id,
        createdById: new mongoose.Types.ObjectId(superAdmin.id),
      });
    } catch (err) {
      await FirmModel.findByIdAndDelete(firm._id).catch(() => {});
      throw err;
    }

    const defaultRolePerms = await RolePermissionModel.find({
      firmId: null,
      role: { $in: [Role.CA_ADMIN, Role.MANAGER, Role.STAFF] },
    }).lean();

    if (defaultRolePerms.length > 0) {
      await RolePermissionModel.insertMany(
        defaultRolePerms.map((rp) => ({
          role: rp.role,
          permissionId: rp.permissionId,
          firmId: firm._id,
        })),
        { ordered: false }
      ).catch(() => {});
    }

    application.status = ApplicationStatus.APPROVED;
    application.reviewedById = new mongoose.Types.ObjectId(superAdmin.id);
    application.reviewedAt = new Date();
    application.approvedFirmId = firm._id;
    await application.save();

    await logActivity({
      userId: superAdmin.id,
      firmId: firm._id.toString(),
      action: "CA_APPROVED",
      entityType: "CAApplication",
      entityId: application._id.toString(),
      details: { firmCode: firm.firmId, firmName: firm.name, caEmail: caUser.email },
    });

    return NextResponse.json({
      message: "CA firm approved and CA_ADMIN account created.",
      firm: {
        id: firm._id.toString(),
        firmId: firm.firmId,
        name: firm.name,
        ownerName: firm.ownerName,
        email: firm.email,
        status: firm.status,
      },
      caUser: {
        id: caUser._id.toString(),
        name: caUser.name,
        email: caUser.email,
        role: caUser.role,
        status: caUser.status,
        firmId: firm._id.toString(),
      },
    });
  } catch (err) {
    console.error("[POST /api/super-admin/ca-requests/[id]/approve]", err);
    return NextResponse.json({ error: "Failed to approve CA request." }, { status: 500 });
  }
}
