import { NextResponse } from "next/server";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { FirmModel, UserModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET() {
  const { errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();

  const [firms, users] = await Promise.all([
    FirmModel.find({}).sort({ createdAt: -1 }).lean(),
    UserModel.find({ firmId: { $ne: null } })
      .select("-passwordHash")
      .lean(),
  ]);

  const accounts = firms.map((firm) => {
    const firmUsers = users.filter(
      (u) => u.firmId && u.firmId.toString() === firm._id.toString()
    );
    const caAdminDoc = firmUsers.find((u) => u.role === Role.CA_ADMIN) ?? null;
    const managerCount = firmUsers.filter((u) => u.role === Role.MANAGER).length;
    const staffCount = firmUsers.filter((u) => u.role === Role.STAFF).length;

    return {
      id: firm._id.toString(),
      firmId: firm.firmId,
      name: firm.name,
      ownerName: firm.ownerName,
      email: firm.email,
      mobile: firm.mobile,
      address: firm.address,
      status: firm.status,
      createdAt: firm.createdAt,
      caAdmin: caAdminDoc
        ? {
            id: caAdminDoc._id.toString(),
            name: caAdminDoc.name,
            email: caAdminDoc.email,
            mobile: caAdminDoc.mobile,
            role: caAdminDoc.role,
            status: caAdminDoc.status,
          }
        : null,
      managerCount,
      staffCount,
    };
  });

  return NextResponse.json({ accounts });
}
