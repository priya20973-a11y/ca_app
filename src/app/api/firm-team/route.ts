import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);

  const [managers, staff] = await Promise.all([
    UserModel.find({
      firmId: firmObjId,
      role: Role.MANAGER,
      status: AccountStatus.ACTIVE,
    })
      .select("name email")
      .sort({ name: 1 })
      .lean(),
    UserModel.find({
      firmId: firmObjId,
      role: Role.STAFF,
      status: AccountStatus.ACTIVE,
    })
      .select("name email")
      .sort({ name: 1 })
      .lean(),
  ]);

  return NextResponse.json({
    managers: managers.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      email: m.email,
    })),
    staff: staff.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      email: s.email,
    })),
  });
}
