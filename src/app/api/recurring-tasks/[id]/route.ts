import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { RecurringTaskRuleModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { updateRecurringRuleSchema } from "@/lib/task-validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Recurring rule not found." }, { status: 404 });
  }

  await connectDB();
  const existing = await RecurringTaskRuleModel.findOne({
    _id: id,
    firmId: user.firmId!,
  }).lean();
  if (!existing) {
    return NextResponse.json({ error: "Recurring rule not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateRecurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const rule = await RecurringTaskRuleModel.findByIdAndUpdate(
    id,
    {
      $set: {
        name: data.name ?? existing.name,
        description: data.description !== undefined ? data.description : existing.description,
        frequency: data.frequency ?? existing.frequency,
        dayOfMonth: data.dayOfMonth !== undefined ? data.dayOfMonth : existing.dayOfMonth,
        dayOfWeek: data.dayOfWeek !== undefined ? data.dayOfWeek : existing.dayOfWeek,
        monthOfYear: data.monthOfYear !== undefined ? data.monthOfYear : existing.monthOfYear,
        leadDaysBeforeDue: data.leadDaysBeforeDue ?? existing.leadDaysBeforeDue,
        priority: data.priority ?? existing.priority,
        applyToAllClients: data.applyToAllClients ?? existing.applyToAllClients,
        clientIds: data.clientIds ?? existing.clientIds,
        assignedManagerId:
          data.assignedManagerId !== undefined
            ? data.assignedManagerId
            : existing.assignedManagerId,
        assignedStaffId:
          data.assignedStaffId !== undefined
            ? data.assignedStaffId
            : existing.assignedStaffId,
        autoAssignFromClient: data.autoAssignFromClient ?? existing.autoAssignFromClient,
        milestoneTitles: data.milestoneTitles ?? existing.milestoneTitles,
        isActive: data.isActive ?? existing.isActive,
      },
    },
    { new: true }
  ).lean();

  return NextResponse.json({ rule });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Recurring rule not found." }, { status: 404 });
  }

  await connectDB();
  const existing = await RecurringTaskRuleModel.findOne({
    _id: id,
    firmId: user.firmId!,
  }).lean();
  if (!existing) {
    return NextResponse.json({ error: "Recurring rule not found." }, { status: 404 });
  }

  await RecurringTaskRuleModel.deleteOne({ _id: id });
  return NextResponse.json({ success: true });
}
