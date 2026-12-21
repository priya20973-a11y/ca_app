import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ServiceMilestoneTemplateModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import {
  serviceMilestoneTemplatesSchema,
  toggleServiceMilestoneSchema,
} from "@/lib/task-validators";

function computeProgress(items: Array<{ isCompleted?: boolean }>) {
  const total = items.length;
  const completed = items.filter((m) => Boolean(m.isCompleted)).length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percentage };
}

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const { searchParams } = new URL(req.url);
  const serviceId = searchParams.get("serviceId") || "";

  const templates = await ServiceMilestoneTemplateModel.find({
    firmId: user.firmId!,
    ...(serviceId ? { serviceId } : {}),
  })
    .sort({ serviceId: 1, sortOrder: 1 })
    .lean();

  const mapped = templates.map((t) => ({
    ...t,
    id: t._id.toString(),
    isCompleted: Boolean(t.isCompleted),
  }));

  return NextResponse.json({
    templates: mapped,
    progress: computeProgress(mapped),
  });
}

export async function PUT(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = serviceMilestoneTemplatesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const { serviceId, milestones } = parsed.data;
  const firmId = user.firmId!;

  await connectDB();

  // Preserve completion status for existing milestones with the same title
  const existing = await ServiceMilestoneTemplateModel.find({ firmId, serviceId }).lean();
  const existingByTitle = new Map(
    existing.map((e) => [
      e.title.trim().toLowerCase(),
      {
        isCompleted: Boolean(e.isCompleted),
        completedAt: e.completedAt ?? null,
        completedById: e.completedById ?? null,
      },
    ])
  );

  await ServiceMilestoneTemplateModel.deleteMany({ firmId, serviceId });
  if (milestones.length > 0) {
    await ServiceMilestoneTemplateModel.insertMany(
      milestones.map((m, idx) => {
        const prev = existingByTitle.get(m.title.trim().toLowerCase());
        return {
          firmId,
          serviceId,
          title: m.title,
          description: m.description ?? null,
          sortOrder: idx + 1,
          isCompleted: prev ? prev.isCompleted : false,
          completedAt: prev ? prev.completedAt : null,
          completedById: prev ? prev.completedById : null,
          createdById: user.id,
        };
      })
    );
  }

  const templates = await ServiceMilestoneTemplateModel.find({ firmId, serviceId })
    .sort({ sortOrder: 1 })
    .lean();

  const mapped = templates.map((t) => ({
    ...t,
    id: t._id.toString(),
    isCompleted: Boolean(t.isCompleted),
  }));

  return NextResponse.json({
    templates: mapped,
    progress: computeProgress(mapped),
  });
}

export async function PATCH(req: Request) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = toggleServiceMilestoneSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const { milestoneId, isCompleted } = parsed.data;
  if (!mongoose.isValidObjectId(milestoneId)) {
    return NextResponse.json({ error: "Invalid milestone ID." }, { status: 400 });
  }

  await connectDB();
  const firmId = user.firmId!;

  const updated = await ServiceMilestoneTemplateModel.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(milestoneId), firmId },
    {
      $set: {
        isCompleted,
        completedAt: isCompleted ? new Date() : null,
        completedById: isCompleted ? user.id : null,
      },
    },
    { new: true }
  ).lean();

  if (!updated) {
    return NextResponse.json({ error: "Service milestone not found." }, { status: 404 });
  }

  const allForService = await ServiceMilestoneTemplateModel.find({
    firmId,
    serviceId: updated.serviceId,
  })
    .sort({ sortOrder: 1 })
    .lean();

  const mapped = allForService.map((t) => ({
    ...t,
    id: t._id.toString(),
    isCompleted: Boolean(t.isCompleted),
  }));

  return NextResponse.json({
    milestone: {
      ...updated,
      id: updated._id.toString(),
      isCompleted: Boolean(updated.isCompleted),
    },
    templates: mapped,
    progress: computeProgress(mapped),
  });
}
