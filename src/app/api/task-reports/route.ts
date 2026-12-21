import { NextResponse } from "next/server";
import { Role } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import { TaskModel, TaskStatus, TaskTimeLogModel } from "@/models/task-models";
import { requireApiAuth } from "@/lib/auth-guards";
import {
  buildTaskScopeFilter,
  resolveFirmUsersMap,
  syncOverdueAndRemindersForFirm,
} from "@/lib/task-helpers";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiAuth([
    Role.CA_ADMIN,
    Role.MANAGER,
    Role.STAFF,
  ]);
  if (errorResponse) return errorResponse;

  await connectDB();
  const firmId = user.firmId!;
  await syncOverdueAndRemindersForFirm(firmId);

  const { searchParams } = new URL(req.url);
  const reportType = searchParams.get("type") || "consolidated";
  const dateFrom = searchParams.get("dateFrom") || "";
  const dateTo = searchParams.get("dateTo") || "";
  const clientId = searchParams.get("clientId") || "";
  const serviceId = searchParams.get("serviceId") || "";
  const staffId = searchParams.get("staffId") || "";
  const status = searchParams.get("status") || "";
  const exportFmt = searchParams.get("export") || "";

  const scopeFilter = await buildTaskScopeFilter(user);
  const andConditions: Array<Record<string, unknown>> = [scopeFilter];

  if (dateFrom || dateTo) {
    const dueFilter: Record<string, Date> = {};
    if (dateFrom) dueFilter.$gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      dueFilter.$lte = end;
    }
    andConditions.push({ dueDate: dueFilter });
  }

  if (clientId) andConditions.push({ clientId });
  if (serviceId) andConditions.push({ serviceId });
  if (staffId) andConditions.push({ assignedStaffId: staffId });
  if (status) andConditions.push({ status });

  if (reportType === "overdue") {
    andConditions.push({ status: TaskStatus.OVERDUE });
  } else if (reportType === "completed_pending") {
    andConditions.push({
      status: {
        $in: [
          TaskStatus.COMPLETED,
          TaskStatus.PENDING,
          TaskStatus.IN_PROGRESS,
          TaskStatus.REWORK,
        ],
      },
    });
  }

  const query = andConditions.length === 1 ? andConditions[0] : { $and: andConditions };
  const tasks = await TaskModel.find(query).sort({ dueDate: 1, createdAt: -1 }).lean();

  const taskIds = tasks.map((t) => t._id.toString());
  const timeAgg =
    taskIds.length > 0
      ? await TaskTimeLogModel.aggregate([
          { $match: { taskId: { $in: taskIds } } },
          { $group: { _id: "$taskId", totalSeconds: { $sum: "$durationSeconds" } } },
        ])
      : [];
  const timeMap = new Map(timeAgg.map((r) => [String(r._id), r.totalSeconds as number]));

  const usersMap = await resolveFirmUsersMap(
    firmId,
    tasks.flatMap((t) => [t.assignedStaffId, t.assignedManagerId])
  );

  const rows = tasks.map((t) => {
    const id = t._id.toString();
    const totalSeconds = timeMap.get(id) ?? 0;
    return {
      id,
      taskCode: t.taskCode,
      title: t.title,
      clientId: t.clientId,
      clientName: t.clientName,
      serviceId: t.serviceId,
      serviceName: t.serviceName,
      staffId: t.assignedStaffId,
      staffName: t.assignedStaffId
        ? usersMap.get(t.assignedStaffId)?.name ?? "Unassigned"
        : "Unassigned",
      managerName: t.assignedManagerId ? usersMap.get(t.assignedManagerId)?.name ?? "—" : "—",
      priority: t.priority,
      status: t.status,
      completionPct: t.completionPct,
      startDate: new Date(t.startDate).toISOString().slice(0, 10),
      dueDate: new Date(t.dueDate).toISOString().slice(0, 10),
      completedAt: t.completedAt ? new Date(t.completedAt).toISOString().slice(0, 10) : "—",
      hoursLogged: Number((totalSeconds / 3600).toFixed(2)),
    };
  });

  if (exportFmt === "csv") {
    const headers = [
      "Task Code",
      "Title",
      "Client",
      "Service",
      "Assigned Staff",
      "Assigned Manager",
      "Priority",
      "Status",
      "Completion %",
      "Start Date",
      "Due Date",
      "Completed Date",
      "Hours Logged",
    ];
    const csvLines = [
      headers.map(escapeCsv).join(","),
      ...rows.map((r) =>
        [
          r.taskCode,
          r.title,
          r.clientName,
          r.serviceName,
          r.staffName,
          r.managerName,
          r.priority,
          r.status,
          `${r.completionPct}%`,
          r.startDate,
          r.dueDate,
          r.completedAt,
          r.hoursLogged,
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    const csvContent = "\uFEFF" + csvLines.join("\r\n");
    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="task-report-${reportType}-${new Date()
          .toISOString()
          .slice(0, 10)}.csv"`,
      },
    });
  }

  const byClient = new Map<
    string,
    { name: string; total: number; completed: number; overdue: number; pending: number }
  >();
  const byEmployee = new Map<
    string,
    { name: string; total: number; completed: number; overdue: number; hours: number }
  >();
  const byService = new Map<
    string,
    { name: string; total: number; completed: number; overdue: number }
  >();

  for (const r of rows) {
    const c = byClient.get(r.clientId) ?? {
      name: r.clientName,
      total: 0,
      completed: 0,
      overdue: 0,
      pending: 0,
    };
    c.total += 1;
    if (r.status === "COMPLETED") c.completed += 1;
    else if (r.status === "OVERDUE") c.overdue += 1;
    else c.pending += 1;
    byClient.set(r.clientId, c);

    const empKey = r.staffId || "unassigned";
    const e = byEmployee.get(empKey) ?? {
      name: r.staffName,
      total: 0,
      completed: 0,
      overdue: 0,
      hours: 0,
    };
    e.total += 1;
    if (r.status === "COMPLETED") e.completed += 1;
    if (r.status === "OVERDUE") e.overdue += 1;
    e.hours = Number((e.hours + r.hoursLogged).toFixed(2));
    byEmployee.set(empKey, e);

    const s = byService.get(r.serviceId) ?? {
      name: r.serviceName,
      total: 0,
      completed: 0,
      overdue: 0,
    };
    s.total += 1;
    if (r.status === "COMPLETED") s.completed += 1;
    if (r.status === "OVERDUE") s.overdue += 1;
    byService.set(r.serviceId, s);
  }

  return NextResponse.json({
    rows,
    totals: {
      total: rows.length,
      completed: rows.filter((r) => r.status === "COMPLETED").length,
      overdue: rows.filter((r) => r.status === "OVERDUE").length,
      inProgress: rows.filter((r) => r.status === "IN_PROGRESS").length,
      pending: rows.filter((r) => r.status === "PENDING").length,
    },
    grouped: {
      byClient: Array.from(byClient.values()),
      byEmployee: Array.from(byEmployee.values()),
      byService: Array.from(byService.values()),
    },
  });
}
