import { NextResponse } from "next/server";
import { Role, ApplicationStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { CAApplicationModel } from "@/models";
import { requireApiAuth } from "@/lib/auth-guards";

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth([Role.SUPER_ADMIN]);
  if (errorResponse) return errorResponse;

  await connectDB();

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const validStatus =
    statusParam && Object.values(ApplicationStatus).includes(statusParam as ApplicationStatus)
      ? (statusParam as ApplicationStatus)
      : undefined;

  const docs = await CAApplicationModel.find(validStatus ? { status: validStatus } : {})
    .sort({ createdAt: -1 })
    .select("-passwordHash")
    .populate("approvedFirmId", "firmId name status")
    .populate("reviewedById", "name email")
    .lean();

  const requests = docs.map((doc) => {
    const firm = doc.approvedFirmId as unknown as {
      _id: { toString(): string };
      firmId: string;
      name: string;
      status: string;
    } | null;
    const reviewer = doc.reviewedById as unknown as {
      _id: { toString(): string };
      name: string;
      email: string;
    } | null;

    return {
      id: doc._id.toString(),
      firmName: doc.firmName,
      ownerName: doc.ownerName,
      email: doc.email,
      mobile: doc.mobile,
      firmAddress: doc.firmAddress,
      status: doc.status,
      rejectionReason: doc.rejectionReason,
      reviewedAt: doc.reviewedAt,
      createdAt: doc.createdAt,
      approvedFirm: firm
        ? { id: firm._id.toString(), firmId: firm.firmId, name: firm.name, status: firm.status }
        : null,
      reviewedBy: reviewer
        ? { id: reviewer._id.toString(), name: reviewer.name, email: reviewer.email }
        : null,
    };
  });

  return NextResponse.json({ requests });
}
