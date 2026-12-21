import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { Role, AccountStatus } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { UserModel } from "@/models";
import {
  StaffActivityStatus,
  TaskModel,
  TaskStatus,
  TaskTimeLogModel,
} from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import { timeLogActionSchema } from "@/lib/task-validators";
import {
  canUserAccessTask,
  getManagedStaffIds,
  logTaskActivity,
} from "@/lib/task-helpers";

const IDLE_THRESHOLD_MS = 10 * 60 * 1000;

export async function GET() {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  await connectDB();
  const firmObjId = new mongoose.Types.ObjectId(firmId);

  const staffFilter: Record<string, unknown> = {
    firmId: firmObjId,
    role: Role.STAFF,
    status: AccountStatus.ACTIVE,
  };

  if (user.role === Role.STAFF) {
    staffFilter._id = new mongoose.Types.ObjectId(user.id);
  } else if (user.role === Role.MANAGER) {
    const managedIds = await getManagedStaffIds(firmId, user.id);
    staffFilter._id = {
      $in: managedIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  const staffUsers = await UserModel.find(staffFilter)
    .select("name email")
    .sort({ name: 1 })
    .lean();

  const staffIds = staffUsers.map((s) => s._id.toString());
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [activeLogs, todayLogs, recentHistory] = await Promise.all([
    TaskTimeLogModel.find({
      firmId,
      staffId: { $in: staffIds },
      status: { $in: [StaffActivityStatus.ACTIVE, StaffActivityStatus.PAUSED] },
    })
      .sort({ updatedAt: -1 })
      .lean(),
    TaskTimeLogModel.find({
      firmId,
      staffId: { $in: staffIds },
      startedAt: { $gte: startOfToday },
    })
      .select("staffId durationSeconds status startedAt")
      .lean(),
    TaskTimeLogModel.find({ firmId, staffId: { $in: staffIds } })
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean(),
  ]);

  const allTaskIds = Array.from(
    new Set([...activeLogs, ...recentHistory].map((l) => l.taskId).filter(mongoose.isValidObjectId))
  );
  const taskDocs =
    allTaskIds.length > 0
      ? await TaskModel.find({ _id: { $in: allTaskIds } })
          .select("taskCode title clientName status")
          .lean()
      : [];
  const taskMap = new Map(
    taskDocs.map((t) => [
      t._id.toString(),
      {
        id: t._id.toString(),
        taskCode: t.taskCode,
        title: t.title,
        clientName: t.clientName,
        status: t.status,
      },
    ])
  );

  const staffMap = new Map(staffUsers.map((s) => [s._id.toString(), { name: s.name, email: s.email }]));

  const staffStatus = staffUsers.map((s) => {
    const sid = s._id.toString();
    const currentLog = activeLogs.find((l) => l.staffId === sid) ?? null;

    let presence: "ACTIVE" | "IDLE" | "PAUSED" = "IDLE";
    let liveElapsed = currentLog?.durationSeconds ?? 0;

    if (currentLog) {
      if (currentLog.status === StaffActivityStatus.ACTIVE) {
        const sincePing = now.getTime() - new Date(currentLog.lastPingAt).getTime();
        presence = sincePing > IDLE_THRESHOLD_MS ? "IDLE" : "ACTIVE";
        const refStart = new Date(currentLog.pausedAt ?? currentLog.startedAt);
        liveElapsed += Math.max(0, Math.floor((now.getTime() - refStart.getTime()) / 1000));
      } else {
        presence = "PAUSED";
      }
    }

    const todaySeconds = todayLogs
      .filter((l) => l.staffId === sid)
      .reduce((sum, l) => sum + l.durationSeconds, 0);

    return {
      staffId: sid,
      name: s.name,
      email: s.email,
      presence,
      currentTask: currentLog ? taskMap.get(currentLog.taskId) ?? null : null,
      currentLogId: currentLog?._id.toString() ?? null,
      currentDurationSeconds: liveElapsed,
      todayDurationSeconds: todaySeconds,
    };
  });

  return NextResponse.json({
    staffActivity: staffStatus,
    recentLogs: recentHistory.map((l) => ({
      id: l._id.toString(),
      status: l.status,
      startedAt: l.startedAt,
      durationSeconds: l.durationSeconds,
      staff: staffMap.get(l.staffId) ?? { name: "Staff", email: "" },
      task: taskMap.get(l.taskId) ?? {
        id: l.taskId,
        taskCode: "TASK",
        title: "Task",
        clientName: "",
      },
    })),
  });
}

export async function POST(req: Request) {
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

  const parsed = timeLogActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed." },
      { status: 400 }
    );
  }

  const { taskId, action, notes } = parsed.data;
  const firmId = user.firmId!;

  if (!mongoose.isValidObjectId(taskId)) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  await connectDB();
  const task = await TaskModel.findById(taskId).lean();
  if (!task || !(await canUserAccessTask(user, task))) {
    return NextResponse.json({ error: "Task not found." }, { status: 404 });
  }

  const now = new Date();

  if (action === "START") {
    const otherActive = await TaskTimeLogModel.find({
      firmId,
      staffId: user.id,
      status: StaffActivityStatus.ACTIVE,
      taskId: { $ne: taskId },
    }).lean();

    for (const log of otherActive) {
      const refStart = new Date(log.pausedAt ?? log.startedAt);
      const added = Math.max(0, Math.floor((now.getTime() - refStart.getTime()) / 1000));
      await TaskTimeLogModel.updateOne(
        { _id: log._id },
        {
          $set: {
            status: StaffActivityStatus.PAUSED,
            pausedAt: now,
            durationSeconds: log.durationSeconds + added,
          },
        }
      );
    }

    const existingLog = await TaskTimeLogModel.findOne({
      firmId,
      taskId,
      staffId: user.id,
      status: { $in: [StaffActivityStatus.ACTIVE, StaffActivityStatus.PAUSED] },
    })
      .sort({ updatedAt: -1 })
      .lean();

    let log;
    if (existingLog) {
      log = await TaskTimeLogModel.findByIdAndUpdate(
        existingLog._id,
        {
          $set: {
            status: StaffActivityStatus.ACTIVE,
            pausedAt: now,
            lastPingAt: now,
          },
        },
        { new: true }
      ).lean();
    } else {
      log = await TaskTimeLogModel.create({
        firmId,
        taskId,
        staffId: user.id,
        status: StaffActivityStatus.ACTIVE,
        startedAt: now,
        pausedAt: now,
        lastPingAt: now,
        notes: notes ?? null,
      });
    }

    if (task.status === TaskStatus.PENDING || task.status === TaskStatus.REWORK) {
      await TaskModel.updateOne({ _id: taskId }, { $set: { status: TaskStatus.IN_PROGRESS } });
    }

    await logTaskActivity({
      firmId,
      taskId,
      userId: user.id,
      userName: user.name,
      action: "TIMER_STARTED",
    });

    return NextResponse.json({ timeLog: log });
  }

  const currentLog = await TaskTimeLogModel.findOne({
    firmId,
    taskId,
    staffId: user.id,
    status: { $in: [StaffActivityStatus.ACTIVE, StaffActivityStatus.PAUSED] },
  })
    .sort({ updatedAt: -1 })
    .lean();

  if (!currentLog) {
    return NextResponse.json({ error: "No active timer found for this task." }, { status: 404 });
  }

  if (action === "PING") {
    const updated = await TaskTimeLogModel.findByIdAndUpdate(
      currentLog._id,
      { $set: { lastPingAt: now } },
      { new: true }
    ).lean();
    return NextResponse.json({ timeLog: updated });
  }

  const refStart = new Date(currentLog.pausedAt ?? currentLog.startedAt);
  const added =
    currentLog.status === StaffActivityStatus.ACTIVE
      ? Math.max(0, Math.floor((now.getTime() - refStart.getTime()) / 1000))
      : 0;

  if (action === "PAUSE") {
    const updated = await TaskTimeLogModel.findByIdAndUpdate(
      currentLog._id,
      {
        $set: {
          status: StaffActivityStatus.PAUSED,
          pausedAt: now,
          durationSeconds: currentLog.durationSeconds + added,
          notes: notes ?? currentLog.notes,
        },
      },
      { new: true }
    ).lean();

    await logTaskActivity({
      firmId,
      taskId,
      userId: user.id,
      userName: user.name,
      action: "TIMER_PAUSED",
      details: { totalSeconds: updated?.durationSeconds },
    });

    return NextResponse.json({ timeLog: updated });
  }

  const updated = await TaskTimeLogModel.findByIdAndUpdate(
    currentLog._id,
    {
      $set: {
        status: StaffActivityStatus.COMPLETED,
        endedAt: now,
        durationSeconds: currentLog.durationSeconds + added,
        notes: notes ?? currentLog.notes,
      },
    },
    { new: true }
  ).lean();

  await logTaskActivity({
    firmId,
    taskId,
    userId: user.id,
    userName: user.name,
    action: "TIMER_COMPLETED",
    details: { totalSeconds: updated?.durationSeconds },
  });

  return NextResponse.json({ timeLog: updated });
}
