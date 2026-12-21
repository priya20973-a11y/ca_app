"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Mail,
  Phone,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { ManagerPerformanceItem } from "@/lib/task-helpers";
import { StatusBadge } from "@/components/StatusBadge";
import {
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  type TaskPriorityType,
  type TaskStatusType,
} from "@/lib/task-constants";

export function ManagerPerformanceSection({
  managers,
}: {
  managers: ManagerPerformanceItem[];
}) {
  const [selectedManager, setSelectedManager] =
    useState<ManagerPerformanceItem | null>(null);

  return (
    <section className="mb-8 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-600" />
            Manager-wise Performance
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any manager card to inspect their assigned tasks, staff workload, and milestones.
          </p>
        </div>
      </div>

      {managers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No managers found under your firm yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {managers.map((mgr) => (
            <div
              key={mgr.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedManager(mgr)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedManager(mgr);
                }
              }}
              className="bg-white rounded-xl border border-slate-200 p-5 hover:border-indigo-300 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between space-y-4"
            >
              {/* Header & Profile */}
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900 truncate">
                      {mgr.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate mt-0.5">
                      <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{mgr.email}</span>
                    </div>
                    {mgr.mobile && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span>{mgr.mobile}</span>
                      </div>
                    )}
                  </div>
                  <StatusBadge status={mgr.status} />
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600">Task Completion</span>
                    <span className="text-indigo-600">{mgr.completionPct}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-300"
                      style={{ width: `${mgr.completionPct}%` }}
                    />
                  </div>
                </div>

                {/* Task Metrics */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="text-[11px] text-slate-500">Total</div>
                    <div className="text-sm font-bold text-slate-900">{mgr.totalTasks}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100">
                    <div className="text-[11px] text-emerald-700">Completed</div>
                    <div className="text-sm font-bold text-emerald-700">
                      {mgr.completedTasks}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-100">
                    <div className="text-[11px] text-amber-700">Pending</div>
                    <div className="text-sm font-bold text-amber-700">
                      {mgr.pendingTasks}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-600">Not Started</div>
                    <div className="text-sm font-bold text-slate-800">
                      {mgr.notStartedTasks}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-blue-50 border border-blue-100">
                    <div className="text-[11px] text-blue-700">In Process</div>
                    <div className="text-sm font-bold text-blue-700">
                      {mgr.inProcessTasks}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-rose-50 border border-rose-100">
                    <div className="text-[11px] text-rose-700">Overdue</div>
                    <div className="text-sm font-bold text-rose-700">
                      {mgr.overdueTasks}
                    </div>
                  </div>
                </div>
              </div>

              {/* Assigned Staff Summary */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-indigo-600" />
                    Assigned Staff ({mgr.staffSummary.length})
                  </span>
                  <span className="text-[11px] text-indigo-600 font-medium">
                    View Details →
                  </span>
                </div>
                {mgr.staffSummary.length === 0 ? (
                  <p className="text-xs text-slate-400">No staff assigned yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                    {mgr.staffSummary.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded-md border border-slate-100"
                      >
                        <span className="font-medium text-slate-800 truncate mr-2">
                          {st.name}
                        </span>
                        <span className="text-[11px] text-slate-600 whitespace-nowrap">
                          {st.completedTasks}/{st.totalTasks} done
                          {st.overdueTasks > 0 && (
                            <span className="text-rose-600 font-semibold ml-1.5">
                              • {st.overdueTasks} overdue
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manager Tasks & Milestones Detail Modal */}
      {selectedManager && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  {selectedManager.name} — Tasks & Milestones
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedManager.email} • {selectedManager.completedTasks}/
                  {selectedManager.totalTasks} tasks completed (
                  {selectedManager.completionPct}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedManager(null)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {selectedManager.tasks.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  No tasks assigned to or created by this manager yet.
                </p>
              ) : (
                selectedManager.tasks.map((t) => {
                  const statusLabel =
                    TASK_STATUS_LABELS[t.status as TaskStatusType] ?? t.status;
                  const statusStyle =
                    TASK_STATUS_STYLES[t.status as TaskStatusType] ??
                    "bg-slate-100 text-slate-700 border-slate-200";
                  const priorityLabel =
                    TASK_PRIORITY_LABELS[t.priority as TaskPriorityType] ?? t.priority;
                  const priorityStyle =
                    TASK_PRIORITY_STYLES[t.priority as TaskPriorityType] ??
                    "bg-slate-100 text-slate-700 border-slate-200";

                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-indigo-600">
                              {t.taskCode}
                            </span>
                            <Link
                              href={`/tasks/${t.id}`}
                              className="text-sm font-semibold text-slate-900 hover:text-indigo-600 inline-flex items-center gap-1"
                            >
                              {t.title}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {t.clientName} • {t.serviceName} • Due{" "}
                            {new Date(t.dueDate).toLocaleDateString()}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Assigned Staff:{" "}
                            <span className="font-medium text-slate-800">
                              {t.assignedStaffNames.length > 0
                                ? t.assignedStaffNames.join(", ")
                                : "Unassigned"}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium border ${priorityStyle}`}
                          >
                            {priorityLabel}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium border ${statusStyle}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-600"
                            style={{ width: `${t.completionPct}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700">
                          {t.completionPct}%
                        </span>
                      </div>

                      {t.milestones.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70">
                          <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
                            Milestones ({t.milestones.filter((m) => m.isCompleted).length}/
                            {t.milestones.length})
                          </div>
                          <div className="grid sm:grid-cols-2 gap-1.5">
                            {t.milestones.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center gap-2 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded border border-slate-200"
                              >
                                {m.isCompleted ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                )}
                                <span
                                  className={
                                    m.isCompleted ? "line-through text-slate-400" : ""
                                  }
                                >
                                  {m.title}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
