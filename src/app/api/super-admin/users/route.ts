import { NextResponse } from "next/server";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();

  const { searchParams } = new URL(req.url);
  const roleParam = searchParams.get("role");
  const validRole =
    roleParam === Role.MANAGER || roleParam === Role.STAFF ? roleParam : undefined;

  const docs = await UserModel.find({
    role: validRole ? validRole : { $in: [Role.MANAGER, Role.STAFF] },
  })
    .sort({ createdAt: -1 })
    .select("-passwordHash")
    .populate("firmId", "firmId name status")
    .lean();

  const users = docs.map((u) => {
    const firm = u.firmId as unknown as {
      _id: { toString(): string };
      firmId: string;
      name: string;
      status: string;
    } | null;
    return {
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt,
      firm: firm
        ? { id: firm._id.toString(), firmId: firm.firmId, name: firm.name, status: firm.status }
        : null,
    };
  });

  return NextResponse.json({ users });
}
