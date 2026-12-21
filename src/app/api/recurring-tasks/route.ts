import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ServiceModel } from "@/models";
import { RecurringTaskRuleModel, TaskModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { createRecurringRuleSchema } from "@/lib/task-validators";
import { resolveFirmUsersMap } from "@/lib/task-helpers";

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmId = user.firmId!;
  const rules = await RecurringTaskRuleModel.find({ firmId })
    .sort({ createdAt: -1 })
    .lean();

  const ruleIds = rules.map((r) => r._id.toString());
  const taskCounts = await TaskModel.aggregate([
    { $match: { firmId, recurringRuleId: { $in: ruleIds } } },
    { $group: { _id: "$recurringRuleId", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(taskCounts.map((c) => [String(c._id), c.count]));

  const serviceIds = Array.from(
    new Set(rules.map((r) => r.serviceId).filter((id) => mongoose.isValidObjectId(id)))
  );
  const services =
    serviceIds.length > 0
      ? await ServiceModel.find({
          _id: { $in: serviceIds.map((id) => new mongoose.Types.ObjectId(id)) },
          firmId: new mongoose.Types.ObjectId(firmId),
        })
          .select("name serviceId")
          .lean()
      : [];
  const serviceMap = new Map(services.map((s) => [s._id.toString(), s.name]));

  const usersMap = await resolveFirmUsersMap(
    firmId,
    rules.flatMap((r) => [r.assignedManagerId, r.assignedStaffId, r.createdById])
  );

  return NextResponse.json({
    rules: rules.map((r) => {
      const id = r._id.toString();
      return {
        ...r,
        id,
        serviceName: serviceMap.get(r.serviceId) ?? "Service",
        assignedManager: r.assignedManagerId ? usersMap.get(r.assignedManagerId) ?? null : null,
        assignedStaff: r.assignedStaffId ? usersMap.get(r.assignedStaffId) ?? null : null,
        generatedCount: countMap.get(id) ?? 0,
      };
    }),
  });
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createRecurringRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const firmId = user.firmId!;

  if (!mongoose.isValidObjectId(data.serviceId)) {
    return NextResponse.json({ error: "Invalid service ID." }, { status: 400 });
  }
  await connectDB();
  const service = await ServiceModel.findOne({
    _id: new mongoose.Types.ObjectId(data.serviceId),
    firmId: new mongoose.Types.ObjectId(firmId),
  })
    .select("_id")
    .lean();
  if (!service) {
    return NextResponse.json({ error: "Service not found in your firm." }, { status: 404 });
  }

  const rule = await RecurringTaskRuleModel.create({
    firmId,
    name: data.name,
    description: data.description || null,
    serviceId: data.serviceId,
    frequency: data.frequency,
    dayOfMonth: data.dayOfMonth ?? null,
    dayOfWeek: data.dayOfWeek ?? null,
    monthOfYear: data.monthOfYear ?? null,
    leadDaysBeforeDue: data.leadDaysBeforeDue,
    priority: data.priority,
    applyToAllClients: data.applyToAllClients,
    clientIds: data.clientIds ?? [],
    assignedManagerId:
      data.assignedManagerId ?? (user.role === Role.MANAGER ? user.id : null),
    assignedStaffId: data.assignedStaffId ?? null,
    autoAssignFromClient: data.autoAssignFromClient,
    milestoneTitles: data.milestoneTitles ?? [],
    isActive: data.isActive,
    createdById: user.id,
  });

  return NextResponse.json({ rule: { id: rule._id.toString(), ...rule.toObject() } }, { status: 201 });
}
