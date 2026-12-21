"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Loader2, Printer } from "lucide-react";
import type { Role } from "@/lib/db-types";
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  type TaskStatusType,
} from "@/lib/task-constants";

type ReportType =
  | "consolidated"
  | "client"
  | "employee"
  | "completed_pending"
  | "overdue"
  | "service";

interface ReportRow {
  id: string;
  taskCode: string;
  title: string;
  clientName: string;
  serviceName: string;
  staffName: string;
  managerName: string;
  priority: string;
  status: TaskStatusType;
  completionPct: number;
  startDate: string;
  dueDate: string;
  completedAt: string;
  hoursLogged: number;
}

interface ReportData {
  rows: ReportRow[];
  totals: {
    total: number;
    completed: number;
    overdue: number;
    inProgress: number;
    pending: number;
  };
  grouped: {
    byClient: Array<{ name: string; total: number; completed: number; overdue: number; pending: number }>;
    byEmployee: Array<{ name: string; total: number; completed: number; overdue: number; hours: number }>;
    byService: Array<{ name: string; total: number; completed: number; overdue: number }>;
  };
}

interface MetaOption {
  id: string;
  name: string;
}

export function TaskReportsClient({ userRole }: { userRole: Role }) {
  const [reportType, setReportType] = useState<ReportType>("consolidated");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [clientId, setClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [status, setStatus] = useState("");

  const [clients, setClients] = useState<MetaOption[]>([]);
  const [services, setServices] = useState<MetaOption[]>([]);
  const [staffList, setStaffList] = useState<MetaOption[]>([]);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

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

  const buildQuery = useCallback(
    (extra?: Record<string, string>) => {
      const p = new URLSearchParams({ type: reportType });
      if (dateFrom) p.set("dateFrom", dateFrom);
      if (dateTo) p.set("dateTo", dateTo);
      if (clientId) p.set("clientId", clientId);
      if (serviceId) p.set("serviceId", serviceId);
      if (staffId) p.set("staffId", staffId);
      if (status) p.set("status", status);
      if (extra) {
        Object.entries(extra).forEach(([k, v]) => p.set(k, v));
      }
      return p.toString();
    },
    [reportType, dateFrom, dateTo, clientId, serviceId, staffId, status]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/task-reports?${buildQuery()}`, { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const reportTabs: Array<{ key: ReportType; label: string }> = [
    { key: "consolidated", label: "Consolidated" },
    { key: "client", label: "Client-wise" },
    { key: "employee", label: "Employee-wise" },
    { key: "completed_pending", label: "Completed & Pending" },
    { key: "overdue", label: "Overdue" },
    { key: "service", label: "Service-wise" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Task Reports</h1>
          <p className="text-sm text-slate-500 mt-1">
            Client-wise, employee-wise, service-wise, overdue, and consolidated task analytics.
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href={`/api/task-reports?${buildQuery({ export: "csv" })}`}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Download className="w-4 h-4" /> Export Excel (CSV)
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            <Printer className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Report Type Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {reportTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setReportType(tab.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              reportType === tab.key
                ? "bg-indigo-600 text-white border-indigo-600"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 print:hidden">
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
          title="From Date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
          title="To Date"
        />
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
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
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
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
            className="px-3 py-2 text-xs rounded-lg border border-slate-300"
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
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
        >
          <option value="">All Statuses</option>
          {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {loading || !data ? (
        <div className="p-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Generating report...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Totals */}
          <div className="grid gap-4 sm:grid-cols-5">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">Total Tasks</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{data.totals.total}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">{data.totals.completed}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">In Progress</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{data.totals.inProgress}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">Pending</p>
              <p className="text-2xl font-bold text-slate-700 mt-1">{data.totals.pending}</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <p className="text-xs text-slate-500">Overdue</p>
              <p className="text-2xl font-bold text-rose-600 mt-1">{data.totals.overdue}</p>
            </div>
          </div>

          {/* Grouped Summary for Client / Employee / Service */}
          {reportType === "client" && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Client-wise Summary
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Total</th>
                    <th className="py-2.5 px-4">Completed</th>
                    <th className="py-2.5 px-4">Pending/Active</th>
                    <th className="py-2.5 px-4">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.grouped.byClient.map((c) => (
                    <tr key={c.name}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{c.name}</td>
                      <td className="py-2.5 px-4">{c.total}</td>
                      <td className="py-2.5 px-4 text-emerald-700">{c.completed}</td>
                      <td className="py-2.5 px-4">{c.pending}</td>
                      <td className="py-2.5 px-4 text-rose-600 font-semibold">{c.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {reportType === "employee" && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Employee-wise Summary
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">Staff Member</th>
                    <th className="py-2.5 px-4">Total</th>
                    <th className="py-2.5 px-4">Completed</th>
                    <th className="py-2.5 px-4">Overdue</th>
                    <th className="py-2.5 px-4">Hours Logged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.grouped.byEmployee.map((e) => (
                    <tr key={e.name}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{e.name}</td>
                      <td className="py-2.5 px-4">{e.total}</td>
                      <td className="py-2.5 px-4 text-emerald-700">{e.completed}</td>
                      <td className="py-2.5 px-4 text-rose-600 font-semibold">{e.overdue}</td>
                      <td className="py-2.5 px-4">{e.hours} hrs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {reportType === "service" && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
                Service-wise Summary
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Total</th>
                    <th className="py-2.5 px-4">Completed</th>
                    <th className="py-2.5 px-4">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.grouped.byService.map((s) => (
                    <tr key={s.name}>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{s.name}</td>
                      <td className="py-2.5 px-4">{s.total}</td>
                      <td className="py-2.5 px-4 text-emerald-700">{s.completed}</td>
                      <td className="py-2.5 px-4 text-rose-600 font-semibold">{s.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Detailed Rows */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Detailed Task List ({data.rows.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Title</th>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Service</th>
                    <th className="py-2.5 px-4">Staff</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Due Date</th>
                    <th className="py-2.5 px-4">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-4 font-mono text-indigo-600">
                        <Link href={`/tasks/${r.id}`} className="hover:underline">
                          {r.taskCode}
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{r.title}</td>
                      <td className="py-2.5 px-4 text-slate-700">{r.clientName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{r.serviceName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{r.staffName}</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full border font-medium ${
                            TASK_STATUS_STYLES[r.status]
                          }`}
                        >
                          {TASK_STATUS_LABELS[r.status]}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{r.dueDate}</td>
                      <td className="py-2.5 px-4">{r.hoursLogged}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
