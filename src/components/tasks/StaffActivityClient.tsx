"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Loader2, RefreshCw } from "lucide-react";

interface StaffPresence {
  staffId: string;
  name: string;
  email: string;
  presence: "ACTIVE" | "PAUSED" | "IDLE";
  currentTask: {
    id: string;
    taskCode: string;
    title: string;
    clientName: string;
    status: string;
  } | null;
  currentDurationSeconds: number;
  todayDurationSeconds: number;
}

interface TimeLogRow {
  id: string;
  status: string;
  startedAt: string;
  durationSeconds: number;
  staff: { name: string; email: string };
  task: { id: string; taskCode: string; title: string; clientName: string };
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

export function StaffActivityClient() {
  const [staffActivity, setStaffActivity] = useState<StaffPresence[]>([]);
  const [recentLogs, setRecentLogs] = useState<TimeLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/staff-activity", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setStaffActivity(data.staffActivity ?? []);
        setRecentLogs(data.recentLogs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff Activity Monitor</h1>
          <p className="text-sm text-slate-500 mt-1">
            Live view of active tasks, working duration, and idle/paused status.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="p-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading staff activity...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {staffActivity.map((s) => (
              <div key={s.staffId} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      s.presence === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : s.presence === "PAUSED"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {s.presence}
                  </span>
                </div>

                {s.currentTask ? (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <Link
                      href={`/tasks/${s.currentTask.id}`}
                      className="font-semibold text-indigo-600 hover:underline block"
                    >
                      {s.currentTask.taskCode} — {s.currentTask.title}
                    </Link>
                    <p className="text-slate-500">{s.currentTask.clientName}</p>
                    <p className="text-slate-700 font-medium flex items-center gap-1 pt-1">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      Session: {formatDuration(s.currentDurationSeconds)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No active task right now.</p>
                )}

                <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                  Logged Today:{" "}
                  <span className="font-semibold text-slate-800">
                    {formatDuration(s.todayDurationSeconds)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Recent Task Time Logs
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4">Staff</th>
                    <th className="py-2.5 px-4">Task</th>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Duration</th>
                    <th className="py-2.5 px-4">Started At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-4 font-medium text-slate-800">{l.staff.name}</td>
                      <td className="py-2.5 px-4">
                        <Link href={`/tasks/${l.task.id}`} className="text-indigo-600 hover:underline">
                          {l.task.taskCode} — {l.task.title}
                        </Link>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{l.task.clientName}</td>
                      <td className="py-2.5 px-4 font-medium">{l.status}</td>
                      <td className="py-2.5 px-4">{formatDuration(l.durationSeconds)}</td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {new Date(l.startedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
