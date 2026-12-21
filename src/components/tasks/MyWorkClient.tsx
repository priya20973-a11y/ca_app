"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  SquareCheckBig,
  UserCheck,
} from "lucide-react";
import type { Role } from "@/lib/db-types";
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  type TaskPriorityType,
  type TaskStatusType,
} from "@/lib/task-constants";

interface TaskRow {
  id: string;
  taskCode: string;
  title: string;
  clientName: string;
  serviceName: string;
  assignedStaff: { id: string; name: string } | null;
  assignedManager: { id: string; name: string } | null;
  priority: TaskPriorityType;
  status: TaskStatusType;
  dueDate: string;
  completionPct: number;
}

interface Summary {
  dueToday: number;
  overdue: number;
  inProgress: number;
  completedThisWeek: number;
  myAssigned: number;
  upcomingDeadlines: number;
}

interface MetaOption {
  id: string;
  name: string;
}

export function MyWorkClient({ userRole }: { userRole: Role }) {
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [summary, setSummary] = useState<Summary>({
    dueToday: 0,
    overdue: 0,
    inProgress: 0,
    completedThisWeek: 0,
    myAssigned: 0,
    upcomingDeadlines: 0,
  });
  const [loading, setLoading] = useState(true);
  const [bucket, setBucket] = useState<string>("");
  const [clientId, setClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [status, setStatus] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [clients, setClients] = useState<MetaOption[]>([]);
  const [services, setServices] = useState<MetaOption[]>([]);
  const [staffList, setStaffList] = useState<MetaOption[]>([]);

  useEffect(() => {
    fetch("/api/task-meta")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setClients(d.clients ?? []);
        setServices(d.services ?? []);
        setStaffList(d.staff ?? []);
      })
      .catch(() => {});
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ includeSummary: "1", limit: "50" });
      if (bucket) params.set("bucket", bucket);
      if (clientId) params.set("clientId", clientId);
      if (serviceId) params.set("serviceId", serviceId);
      if (staffId) params.set("staffId", staffId);
      if (status) params.set("status", status);
      if (dueFrom) params.set("dueFrom", dueFrom);
      if (dueTo) params.set("dueTo", dueTo);

      const res = await fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [bucket, clientId, serviceId, staffId, status, dueFrom, dueTo]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const cards = [
    {
      key: "due_today",
      label: "Due Today",
      value: summary.dueToday,
      icon: CalendarClock,
      color: "text-amber-600 bg-amber-50 border-amber-200",
    },
    {
      key: "overdue",
      label: "Overdue",
      value: summary.overdue,
      icon: AlertTriangle,
      color: "text-rose-600 bg-rose-50 border-rose-200",
    },
    {
      key: "in_progress",
      label: "In Progress",
      value: summary.inProgress,
      icon: Clock,
      color: "text-blue-600 bg-blue-50 border-blue-200",
    },
    {
      key: "completed_week",
      label: "Completed This Week",
      value: summary.completedThisWeek,
      icon: CheckCircle2,
      color: "text-emerald-600 bg-emerald-50 border-emerald-200",
    },
    {
      key: "my_assigned",
      label: "My Assigned Tasks",
      value: summary.myAssigned,
      icon: UserCheck,
      color: "text-indigo-600 bg-indigo-50 border-indigo-200",
    },
    {
      key: "upcoming",
      label: "Upcoming Deadlines",
      value: summary.upcomingDeadlines,
      icon: SquareCheckBig,
      color: "text-violet-600 bg-violet-50 border-violet-200",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Work Dashboard</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track deadlines, active work, and task progress across your firm.
          </p>
        </div>
        <Link
          href="/tasks"
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          Open All Tasks
        </Link>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          const active = bucket === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setBucket(active ? "" : c.key)}
              className={`text-left p-4 rounded-xl border transition-all bg-white ${
                active
                  ? "ring-2 ring-indigo-600 border-indigo-600"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <span className={`p-1.5 rounded-lg border ${c.color}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{c.value}</p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 uppercase tracking-wider mb-3">
          <Filter className="w-3.5 h-3.5" />
          Filters
          {bucket && (
            <button
              type="button"
              onClick={() => setBucket("")}
              className="ml-auto text-indigo-600 hover:underline normal-case font-medium"
            >
              Clear bucket ({bucket.replace("_", " ")})
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="date"
            value={dueFrom}
            onChange={(e) => setDueFrom(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
            title="Due From"
          />
          <input
            type="date"
            value={dueTo}
            onChange={(e) => setDueTo(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
            title="Due To"
          />
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
          >
            <option value="">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {userRole !== "STAFF" && (
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
            >
              <option value="">All Staff</option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 text-slate-700"
          >
            <option value="">All Statuses</option>
            {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tasks Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No tasks match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Client / Service</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="font-semibold text-indigo-600 hover:underline block"
                      >
                        {t.taskCode}
                      </Link>
                      <Link href={`/tasks/${t.id}`} className="text-slate-800 font-medium hover:underline">
                        {t.title}
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">{t.clientName}</div>
                      <div className="text-xs text-slate-500">{t.serviceName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {t.assignedStaff?.name || "Unassigned"}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${
                          TASK_PRIORITY_STYLES[t.priority]
                        }`}
                      >
                        {TASK_PRIORITY_LABELS[t.priority]}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full border ${
                          TASK_STATUS_STYLES[t.status]
                        }`}
                      >
                        {TASK_STATUS_LABELS[t.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-600"
                            style={{ width: `${t.completionPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-600">{t.completionPct}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(t.dueDate).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
