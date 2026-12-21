import { NextResponse } from "next/server";
import mongoose from "mongoose";
import fs from "node:fs/promises";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ClientDocumentModel, ClientServiceModel } from "@/models";
import { requireApiPermission } from "@/lib/auth-guards";
import { clientSchema } from "@/lib/validators";
import { validateFirmRoleUsers } from "@/lib/firm-helpers";
import { logActivity } from "@/lib/activity-logger";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "VIEW");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid client ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const clientObjId = new mongoose.Types.ObjectId(id);

  const client = await ClientModel.findOne({ _id: clientObjId, firmId: firmObjId })
    .populate("assignedManagerIds", "name email")
    .populate("assignedStaffIds", "name email")
    .lean();

  if (!client) {
    return NextResponse.json({ error: "Client not found in your firm." }, { status: 404 });
  }

  const [documents, serviceAssignments] = await Promise.all([
    ClientDocumentModel.find({ firmId: firmObjId, clientId: clientObjId })
      .sort({ createdAt: -1 })
      .populate("uploadedById", "name email")
      .lean(),
    ClientServiceModel.find({ firmId: firmObjId, clientId: clientObjId })
      .sort({ createdAt: -1 })
      .populate({
        path: "serviceId",
        select: "serviceId name defaultFees billingType categoryId",
        populate: { path: "categoryId", select: "name" },
      })
      .populate("assignedManagerId", "name email")
      .populate("assignedStaffId", "name email")
      .lean(),
  ]);

  return NextResponse.json({
    client: {
      id: client._id.toString(),
      clientId: client.clientId,
      name: client.name,
      contactPersonName: client.contactPersonName ?? null,
      clientType: client.clientType,
      mobile: client.mobile,
      email: client.email,
      pan: client.pan,
      gstin: client.gstin,
      address: client.address,
      city: client.city,
      state: client.state,
      pincode: client.pincode,
      status: client.status,
      createdAt: client.createdAt,
      assignedManagers: (
        (client.assignedManagerIds as unknown as Array<{
          _id: { toString(): string };
          name: string;
          email: string;
        }>) || []
      ).map((m) => ({ id: m._id.toString(), name: m.name, email: m.email })),
      assignedStaff: (
        (client.assignedStaffIds as unknown as Array<{
          _id: { toString(): string };
          name: string;
          email: string;
        }>) || []
      ).map((s) => ({ id: s._id.toString(), name: s.name, email: s.email })),
    },
    documents: documents.map((d) => {
      const uploader = d.uploadedById as unknown as { name: string; email: string } | null;
      return {
        id: d._id.toString(),
        title: d.title,
        fileName: d.fileName,
        mimeType: d.mimeType,
        fileSize: d.fileSize,
        uploadedBy: uploader ? uploader.name : "System",
        createdAt: d.createdAt,
      };
    }),
    serviceHistory: serviceAssignments.map((a) => {
      const srv = a.serviceId as unknown as {
        _id: { toString(): string };
        serviceId: string;
        name: string;
        categoryId: { _id: { toString(): string }; name: string } | null;
      } | null;
      const mgr = a.assignedManagerId as unknown as {
        _id: { toString(): string };
        name: string;
        email: string;
      } | null;
      const stf = a.assignedStaffId as unknown as {
        _id: { toString(): string };
        name: string;
        email: string;
      } | null;

      return {
        id: a._id.toString(),
        service: srv
          ? {
              id: srv._id.toString(),
              serviceId: srv.serviceId,
              name: srv.name,
              categoryName: srv.categoryId?.name ?? "Uncategorized",
            }
          : null,
        fees: a.fees,
        billingFrequency: a.billingFrequency,
        startDate: a.startDate,
        endDate: a.endDate,
        dueDate: a.dueDate,
        status: a.status,
        notes: a.notes,
        assignedManager: mgr ? { id: mgr._id.toString(), name: mgr.name } : null,
        assignedStaff: stf ? { id: stf._id.toString(), name: stf.name } : null,
        createdAt: a.createdAt,
      };
    }),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "EDIT");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid client ID." }, { status: 400 });
  }

  const body = await req.json();
  const parsed = clientSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const client = await ClientModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    firmId: firmObjId,
  });

  if (!client) {
    return NextResponse.json({ error: "Client not found in your firm." }, { status: 404 });
  }

  const data = parsed.data;
  if (data.assignedManagerIds !== undefined) {
    const validManagers = await validateFirmRoleUsers(
      firmObjId,
      data.assignedManagerIds,
      Role.MANAGER
    );
    if (validManagers === null) {
      return NextResponse.json(
        { error: "One or more assigned managers do not belong to your firm." },
        { status: 400 }
      );
    }
    client.assignedManagerIds = validManagers;
  }

  if (data.assignedStaffIds !== undefined) {
    const validStaff = await validateFirmRoleUsers(
      firmObjId,
      data.assignedStaffIds,
      Role.STAFF
    );
    if (validStaff === null) {
      return NextResponse.json(
        { error: "One or more assigned staff do not belong to your firm." },
        { status: 400 }
      );
    }
    client.assignedStaffIds = validStaff;
  }

  if (data.name !== undefined) client.name = data.name;
  if (data.contactPersonName !== undefined) {
    client.contactPersonName = data.contactPersonName || null;
  }
  if (data.clientType !== undefined) client.clientType = data.clientType;
  if (data.mobile !== undefined) client.mobile = data.mobile;
  if (data.email !== undefined) client.email = data.email || null;
  if (data.pan !== undefined) client.pan = data.pan || null;
  if (data.gstin !== undefined) client.gstin = data.gstin || null;
  if (data.address !== undefined) client.address = data.address || null;
  if (data.city !== undefined) client.city = data.city || null;
  if (data.state !== undefined) client.state = data.state || null;
  if (data.pincode !== undefined) client.pincode = data.pincode || null;
  if (data.status !== undefined) client.status = data.status;

  await client.save();

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_UPDATED",
    entityType: "Client",
    entityId: client._id.toString(),
    details: { clientId: client.clientId, name: client.name },
  });

  return NextResponse.json({ message: "Client updated successfully." });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiPermission("CLIENT_MANAGEMENT", "DELETE");
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Invalid client ID." }, { status: 400 });
  }

  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(user.firmId!);
  const clientObjId = new mongoose.Types.ObjectId(id);

  const client = await ClientModel.findOne({ _id: clientObjId, firmId: firmObjId });
  if (!client) {
    return NextResponse.json({ error: "Client not found in your firm." }, { status: 404 });
  }

  const docs = await ClientDocumentModel.find({
    firmId: firmObjId,
    clientId: clientObjId,
  }).lean();
  for (const d of docs) {
    await fs.unlink(d.filePath).catch(() => {});
  }

  await Promise.all([
    ClientDocumentModel.deleteMany({ firmId: firmObjId, clientId: clientObjId }),
    ClientServiceModel.deleteMany({ firmId: firmObjId, clientId: clientObjId }),
    ClientModel.deleteOne({ _id: clientObjId, firmId: firmObjId }),
  ]);

  await logActivity({
    userId: user.id,
    firmId: user.firmId!,
    action: "CLIENT_DELETED",
    entityType: "Client",
    entityId: clientObjId.toString(),
    details: { clientId: client.clientId, name: client.name },
  });

  return NextResponse.json({ message: "Client deleted successfully." });
}
