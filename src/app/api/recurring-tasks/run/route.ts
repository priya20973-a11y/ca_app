import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus, AssignmentStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { ClientModel, ClientServiceModel, ServiceModel } from "@/models";
import {
  NotificationType,
  RecurringTaskRuleModel,
  TaskMilestoneModel,
  TaskModel,
  TaskStatus,
} from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import {
  computePeriodDates,
  createTaskNotification,
  generateNextTaskCode,
  getInitialMilestonesForService,
  logTaskActivity,
  pickAutoAssignedStaff,
} from "@/lib/task-helpers";

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiAuth([Role.CA_ADMIN, Role.MANAGER]);
  if (errorResponse) return errorResponse;

  let body: { ruleId?: string; referenceDate?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const firmId = user.firmId!;
  const refDate = body.referenceDate ? new Date(body.referenceDate) : new Date();
  if (Number.isNaN(refDate.getTime())) {
    return NextResponse.json({ error: "Invalid reference date." }, { status: 400 });
  }

  await connectDB();
  const rules = await RecurringTaskRuleModel.find({
    firmId,
    isActive: true,
    ...(body.ruleId && mongoose.isValidObjectId(body.ruleId) ? { _id: body.ruleId } : {}),
  }).lean();

  if (rules.length === 0) {
    return NextResponse.json({ generated: 0, skippedDuplicates: 0, tasks: [] });
  }

  const firmObjId = new mongoose.Types.ObjectId(firmId);
  let generated = 0;
  let skippedDuplicates = 0;
  const createdTasks: Array<{ id: string; taskCode: string; title: string; clientName: string }> =
    [];

  for (const rule of rules) {
    if (!mongoose.isValidObjectId(rule.serviceId)) continue;
    const serviceObjId = new mongoose.Types.ObjectId(rule.serviceId);
    const service = await ServiceModel.findOne({ _id: serviceObjId, firmId: firmObjId })
      .select("name")
      .lean();
    if (!service) continue;

    let targetClients: Array<{ id: string; name: string }> = [];
    if (rule.applyToAllClients) {
      const mappings = await ClientServiceModel.find({
        firmId: firmObjId,
        serviceId: serviceObjId,
        status: { $in: [AssignmentStatus.ACTIVE, AssignmentStatus.PENDING] },
      })
        .select("clientId")
        .lean();

      const mappedClientIds = mappings.map((m) => m.clientId);
      const clientQuery =
        mappedClientIds.length > 0
          ? { _id: { $in: mappedClientIds }, firmId: firmObjId, status: AccountStatus.ACTIVE }
          : { firmId: firmObjId, status: AccountStatus.ACTIVE };

      const clients = await ClientModel.find(clientQuery).select("name").lean();
      targetClients = clients.map((c) => ({ id: c._id.toString(), name: c.name }));
    } else if (rule.clientIds.length > 0) {
      const validIds = rule.clientIds
        .filter((id) => mongoose.isValidObjectId(id))
        .map((id) => new mongoose.Types.ObjectId(id));
      const clients = await ClientModel.find({
        _id: { $in: validIds },
        firmId: firmObjId,
        status: AccountStatus.ACTIVE,
      })
        .select("name")
        .lean();
      targetClients = clients.map((c) => ({ id: c._id.toString(), name: c.name }));
    }

    const { startDate, dueDate, periodKey } = computePeriodDates({
      frequency: rule.frequency,
      refDate,
      dayOfMonth: rule.dayOfMonth,
      dayOfWeek: rule.dayOfWeek,
      monthOfYear: rule.monthOfYear,
      leadDaysBeforeDue: rule.leadDaysBeforeDue,
    });

    const milestoneTemplates =
      rule.milestoneTitles.length > 0
        ? rule.milestoneTitles.map((title) => ({ title }))
        : await getInitialMilestonesForService(firmId, rule.serviceId, service.name);

    const ruleId = rule._id.toString();

    for (const client of targetClients) {
      const existing = await TaskModel.findOne({
        firmId,
        clientId: client.id,
        serviceId: rule.serviceId,
        periodKey,
      })
        .select("_id")
        .lean();

      if (existing) {
        skippedDuplicates += 1;
        continue;
      }

      let assignedManagerId = rule.assignedManagerId;
      let assignedStaffId = rule.assignedStaffId;

      if (!assignedStaffId && rule.autoAssignFromClient) {
        const auto = await pickAutoAssignedStaff({
          firmId,
          clientId: client.id,
          serviceId: rule.serviceId,
          preferredManagerId: assignedManagerId,
        });
        assignedStaffId = auto.staffId;
        if (!assignedManagerId) assignedManagerId = auto.managerId;
      }

      const taskCode = await generateNextTaskCode(firmId);
      const taskTitle = `${rule.name} (${periodKey})`;

      try {
        const task = await TaskModel.create({
          taskCode,
          firmId,
          title: taskTitle,
          description: rule.description,
          clientId: client.id,
          clientName: client.name,
          serviceId: rule.serviceId,
          serviceName: service.name,
          assignedManagerId,
          assignedStaffId,
          priority: rule.priority,
          status: TaskStatus.PENDING,
          startDate,
          dueDate,
          recurringRuleId: ruleId,
          periodKey,
          createdById: user.id,
        });

        const taskId = task._id.toString();
        if (milestoneTemplates.length > 0) {
          await TaskMilestoneModel.insertMany(
            milestoneTemplates.map((m, idx) => ({
              firmId,
              taskId,
              title: m.title,
              sortOrder: idx + 1,
            }))
          );
        }

        await logTaskActivity({
          firmId,
          taskId,
          userId: user.id,
          userName: user.name,
          action: "RECURRING_GENERATED",
          details: { ruleId, ruleName: rule.name, periodKey },
        });

        if (assignedStaffId) {
          await createTaskNotification({
            firmId,
            userId: assignedStaffId,
            taskId,
            type: NotificationType.TASK_ASSIGNED,
            title: `Recurring Task Assigned: ${taskCode}`,
            message: `"${taskTitle}" for ${client.name} is due on ${dueDate
              .toISOString()
              .slice(0, 10)}.`,
          });
        }

        generated += 1;
        createdTasks.push({
          id: taskId,
          taskCode: task.taskCode,
          title: task.title,
          clientName: task.clientName,
        });
      } catch {
        skippedDuplicates += 1;
      }
    }

    await RecurringTaskRuleModel.updateOne(
      { _id: rule._id },
      { $set: { lastRunAt: new Date() } }
    );
  }

  return NextResponse.json({
    generated,
    skippedDuplicates,
    tasks: createdTasks,
  });
}
