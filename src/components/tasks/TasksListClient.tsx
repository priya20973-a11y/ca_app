"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  Plus,
  Search,
  Settings2,
  Trash2,
  Edit3,
  X,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Clock,
} from "lucide-react";
import type { Role } from "@/lib/db-types";
import {
  TASK_DASHBOARD_FILTERS,
  TASK_PRIORITY_LABELS,
  TASK_PRIORITY_STYLES,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
  type TaskDashboardFilterKey,
  type TaskPriorityType,
  type TaskStatusType,
} from "@/lib/task-constants";

interface TaskItem {
  id: string;
  taskCode: string;
  title: string;
  description: string | null;
  clientId: string;
  clientName: string;
  serviceId: string;
  serviceName: string;
  assignedManagerId: string | null;
  assignedManagerIds?: string[];
  assignedManager: { id: string; name: string } | null;
  assignedManagers?: Array<{ id: string; name: string }>;
  assignedStaffId: string | null;
  assignedStaffIds?: string[];
  assignedStaff: { id: string; name: string } | null;
  assignedStaffMembers?: Array<{ id: string; name: string }>;
  priority: TaskPriorityType;
  status: TaskStatusType;
  startDate: string;
  dueDate: string;
  completionPct: number;
  hasPendingIssue?: boolean;
  isOnHold?: boolean;
  counts?: { milestones: number; comments: number; attachments: number };
}

interface MetaOption {
  id: string;
  name: string;
}

interface ServiceMilestoneItem {
  id: string;
  title: string;
  isCompleted: boolean;
  completedAt: string | null;
}

export function TasksListClient({
  userRole,
  canCreateTask = false,
}: {
  userRole: Role;
  canCreateTask?: boolean;
}) {
  const canManage = userRole === "CA_ADMIN" || userRole === "MANAGER";
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [activeBucket, setActiveBucket] = useState<TaskDashboardFilterKey | "">("");
  const [dashboardCounts, setDashboardCounts] = useState<
    Partial<Record<TaskDashboardFilterKey, number>>
  >({});
  const [clientId, setClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [clients, setClients] = useState<MetaOption[]>([]);
  const [services, setServices] = useState<MetaOption[]>([]);
  const [managers, setManagers] = useState<MetaOption[]>([]);
  const [staffList, setStaffList] = useState<MetaOption[]>([]);

  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Form fields
  const [fTitle, setFTitle] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fClientId, setFClientId] = useState("");
  const [fServiceId, setFServiceId] = useState("");
  const [fManagerIds, setFManagerIds] = useState<string[]>([]);
  const [fStaffIds, setFStaffIds] = useState<string[]>([]);
  const [showManagerDropdown, setShowManagerDropdown] = useState(false);
  const [showStaffDropdown, setShowStaffDropdown] = useState(false);
  const [fAutoAssign, setFAutoAssign] = useState(false);
  const [fPriority, setFPriority] = useState<TaskPriorityType>("MEDIUM");
  const [fStatus, setFStatus] = useState<TaskStatusType>("PENDING");
  const [fStartDate, setFStartDate] = useState("");
  const [fDueDate, setFDueDate] = useState("");
  const [fHasPendingIssue, setFHasPendingIssue] = useState(false);
  const [fIsOnHold, setFIsOnHold] = useState(false);
  const [fMilestonesText, setFMilestonesText] = useState("");

  // Service milestone template modal
  const [showTemplates, setShowTemplates] = useState(false);
  const [tplServiceId, setTplServiceId] = useState("");
  const [tplText, setTplText] = useState("");
  const [tplItems, setTplItems] = useState<ServiceMilestoneItem[]>([]);
  const [tplSaving, setTplSaving] = useState(false);
  const [tplError, setTplError] = useState("");

  useEffect(() => {
    fetch("/api/task-meta")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setClients(d.clients ?? []);
        setServices(d.services ?? []);
        setManagers(d.assignableManagers ?? []);
        setStaffList(d.assignableStaff ?? []);
      })
      .catch(() => {});
  }, []);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        includeDashboardCounts: "1",
      });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (activeBucket) params.set("bucket", activeBucket);
      if (clientId) params.set("clientId", clientId);
      if (serviceId) params.set("serviceId", serviceId);

      const res = await fetch(`/api/tasks?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks ?? []);
        if (data.dashboardCounts) setDashboardCounts(data.dashboardCounts);
        setTotalPages(data.pagination?.totalPages ?? 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, status, activeBucket, clientId, serviceId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  function openCreateModal() {
    setEditingTask(null);
    setFTitle("");
    setFDesc("");
    setFClientId(clients[0]?.id ?? "");
    setFServiceId(services[0]?.id ?? "");
    setFManagerIds([]);
    setFStaffIds([]);
    setShowManagerDropdown(false);
    setShowStaffDropdown(false);
    setFAutoAssign(userRole === "MANAGER");
    setFPriority("MEDIUM");
    setFStatus("PENDING");
    setFStartDate(new Date().toISOString().slice(0, 10));
    setFDueDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setFHasPendingIssue(false);
    setFIsOnHold(false);
    setFMilestonesText("");
    setFormError("");
    setShowModal(true);
  }

  function openEditModal(t: TaskItem) {
    setEditingTask(t);
    setFTitle(t.title);
    setFDesc(t.description ?? "");
    setFClientId(t.clientId);
    setFServiceId(t.serviceId);
    setFManagerIds(
      t.assignedManagerIds && t.assignedManagerIds.length > 0
        ? t.assignedManagerIds
        : t.assignedManagerId
        ? [t.assignedManagerId]
        : []
    );
    setFStaffIds(
      t.assignedStaffIds && t.assignedStaffIds.length > 0
        ? t.assignedStaffIds
        : t.assignedStaffId
        ? [t.assignedStaffId]
        : []
    );
    setShowManagerDropdown(false);
    setShowStaffDropdown(false);
    setFAutoAssign(false);
    setFPriority(t.priority);
    setFStatus(t.status);
    setFStartDate(t.startDate.slice(0, 10));
    setFDueDate(t.dueDate.slice(0, 10));
    setFHasPendingIssue(Boolean(t.hasPendingIssue));
    setFIsOnHold(Boolean(t.isOnHold));
    setFormError("");
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editingTask) {
        const updatePayload: Record<string, unknown> = {
          title: fTitle,
          description: fDesc,
          clientId: fClientId,
          serviceId: fServiceId,
          priority: fPriority,
          status: fStatus,
          startDate: fStartDate,
          dueDate: fDueDate,
          hasPendingIssue: fHasPendingIssue,
          isOnHold: fIsOnHold,
        };
        if (userRole === "CA_ADMIN") {
          updatePayload.assignedManagerIds = fManagerIds;
          updatePayload.assignedManagerId = fManagerIds[0] ?? null;
        } else if (userRole === "MANAGER") {
          updatePayload.assignedStaffIds = fStaffIds;
          updatePayload.assignedStaffId = fStaffIds[0] ?? null;
        }

        const res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatePayload),
        });
        const text = await res.text();
        let data: { error?: string } = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = {};
        }
        if (!res.ok) {
          setFormError(data.error || `Failed to update task (HTTP ${res.status}).`);
          return;
        }
      } else {
        const milestones = fMilestonesText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((title) => ({ title }));

        const createPayload: Record<string, unknown> = {
          title: fTitle,
          description: fDesc,
          clientId: fClientId,
          serviceId: fServiceId,
          priority: fPriority,
          startDate: fStartDate,
          dueDate: fDueDate,
          hasPendingIssue: fHasPendingIssue,
          isOnHold: fIsOnHold,
          milestones: milestones.length > 0 ? milestones : undefined,
        };
        if (userRole === "CA_ADMIN") {
          createPayload.assignedManagerIds = fManagerIds;
          createPayload.assignedManagerId = fManagerIds[0] ?? null;
          createPayload.assignedStaffIds = [];
          createPayload.assignedStaffId = null;
          createPayload.autoAssign = false;
        } else if (userRole === "MANAGER") {
          createPayload.assignedStaffIds = fAutoAssign ? [] : fStaffIds;
          createPayload.assignedStaffId = fAutoAssign ? null : fStaffIds[0] ?? null;
          createPayload.autoAssign = fAutoAssign;
        }

        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(createPayload),
        });
        const text = await res.text();
        let data: { error?: string } = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = {};
        }
        if (!res.ok) {
          setFormError(data.error || `Failed to create task (HTTP ${res.status}).`);
          return;
        }
      }
      setShowModal(false);
      await loadTasks();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(taskId: string, nextStatus: TaskStatusType) {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadTasks();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this task and all its milestones, comments, and history?")) return;
    const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadTasks();
    }
  }

  async function loadServiceTemplates(sid: string) {
    setTplServiceId(sid);
    setTplError("");
    if (!sid) {
      setTplText("");
      setTplItems([]);
      return;
    }
    try {
      const res = await fetch(`/api/service-milestones?serviceId=${sid}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const d = await res.json();
        const list: ServiceMilestoneItem[] = (d.templates ?? []).map(
          (t: { id: string; title: string; isCompleted?: boolean; completedAt?: string | null }) => ({
            id: t.id,
            title: t.title,
            isCompleted: Boolean(t.isCompleted),
            completedAt: t.completedAt ?? null,
          })
        );
        setTplItems(list);
        setTplText(list.map((t) => t.title).join("\n"));
        loadTasks();
      } else {
        setTplError("Failed to load milestones for this service.");
      }
    } catch {
      setTplError("Network error while loading milestones.");
    }
  }

  async function toggleServiceMilestone(item: ServiceMilestoneItem, nextCompleted: boolean) {
    setTplError("");
    const previousItems = tplItems;
    // Optimistically update React state so the item moves immediately
    setTplItems((prev) =>
      prev.map((m) =>
        m.id === item.id
          ? { ...m, isCompleted: nextCompleted, completedAt: nextCompleted ? new Date().toISOString() : null }
          : m
      )
    );

    try {
      const res = await fetch("/api/service-milestones", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          milestoneId: item.id,
          isCompleted: nextCompleted,
        }),
      });
      const text = await res.text();
      let d: { templates?: Array<{ id: string; title: string; isCompleted?: boolean; completedAt?: string | null }>; error?: string } = {};
      try {
        d = text ? JSON.parse(text) : {};
      } catch {
        d = {};
      }
      if (res.ok && Array.isArray(d.templates)) {
        setTplItems(
          d.templates.map((t) => ({
            id: t.id,
            title: t.title,
            isCompleted: Boolean(t.isCompleted),
            completedAt: t.completedAt ?? null,
          }))
        );
        loadTasks();
      } else if (!res.ok) {
        setTplItems(previousItems);
        setTplError(d.error || "Failed to update milestone status.");
      }
    } catch {
      setTplItems(previousItems);
      setTplError("Network error while saving milestone status.");
    }
  }

  async function saveServiceTemplates(e: React.FormEvent) {
    e.preventDefault();
    if (!tplServiceId) return;
    setTplSaving(true);
    try {
      const milestones = tplText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title) => ({ title }));
      const res = await fetch("/api/service-milestones", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId: tplServiceId, milestones }),
      });
      if (res.ok) {
        const d = await res.json();
        const list: ServiceMilestoneItem[] = (d.templates ?? []).map(
          (t: { id: string; title: string; isCompleted?: boolean; completedAt?: string | null }) => ({
            id: t.id,
            title: t.title,
            isCompleted: Boolean(t.isCompleted),
            completedAt: t.completedAt ?? null,
          })
        );
        setTplItems(list);
        setTplText(list.map((t) => t.title).join("\n"));
        loadTasks();
      }
    } finally {
      setTplSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {userRole === "STAFF" ? "My Assigned Tasks" : "Task Management"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage client deliverables, milestones, assignments, and review workflows.
          </p>
        </div>
        {mounted && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowTemplates(true);
                if (services[0]) loadServiceTemplates(services[0].id);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <Settings2 className="w-4 h-4" />
              Service Milestones
            </button>
            {canCreateTask && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <Plus className="w-4 h-4" />
                New Task
              </button>
            )}
          </div>
        )}
      </div>

      {/* 12 Task Dashboard Status Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
        {TASK_DASHBOARD_FILTERS.map((f) => {
          const isActive = activeBucket === f.key;
          const count = dashboardCounts[f.key] ?? 0;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setActiveBucket(isActive ? "" : f.key);
                setPage(1);
              }}
              className={`text-left p-3 rounded-xl border transition-colors ${
                isActive
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                  : "bg-white text-slate-800 border-slate-200 hover:border-indigo-300"
              }`}
            >
              <div
                className={`text-[11px] font-semibold leading-tight ${
                  isActive ? "text-indigo-100" : "text-slate-500"
                }`}
              >
                {f.label}
              </div>
              <div
                className={`text-xl font-bold mt-1 ${
                  isActive ? "text-white" : "text-slate-900"
                }`}
              >
                {count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search code, title, client..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300"
          />
        </div>
        <select
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value);
            setPage(1);
          }}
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
          onChange={(e) => {
            setServiceId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-slate-300"
        >
          <option value="">All Services</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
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

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No tasks found. {canManage ? "Create your first task to get started." : ""}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Code & Title</th>
                  <th className="py-3 px-4">Client & Service</th>
                  <th className="py-3 px-4">Manager / Staff</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Milestones</th>
                  <th className="py-3 px-4">Due Date</th>
                  {canManage && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {tasks.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="text-xs font-mono font-semibold text-indigo-600 hover:underline"
                      >
                        {t.taskCode}
                      </Link>
                      <Link
                        href={`/tasks/${t.id}`}
                        className="block font-medium text-slate-900 hover:text-indigo-600"
                      >
                        {t.title}
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{t.clientName}</div>
                      <div className="text-xs text-slate-500">{t.serviceName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>
                        Mgr:{" "}
                        {t.assignedManagers && t.assignedManagers.length > 0
                          ? t.assignedManagers.map((m) => m.name).join(", ")
                          : t.assignedManager?.name || "—"}
                      </div>
                      <div>
                        Staff:{" "}
                        {t.assignedStaffMembers && t.assignedStaffMembers.length > 0
                          ? t.assignedStaffMembers.map((s) => s.name).join(", ")
                          : t.assignedStaff?.name || "Unassigned"}
                      </div>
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
                      <select
                        value={t.status}
                        onChange={(e) =>
                          handleStatusChange(t.id, e.target.value as TaskStatusType)
                        }
                        aria-label={`Change status for ${t.taskCode}`}
                        className={`px-2 py-1 text-xs font-medium rounded-full border cursor-pointer ${
                          TASK_STATUS_STYLES[t.status]
                        }`}
                      >
                        {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k} className="bg-white text-slate-800">
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {t.completionPct}% ({t.counts?.milestones ?? 0})
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(t.dueDate).toLocaleDateString()}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(t)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded border border-slate-300 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Task Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingTask ? `Edit Task (${editingTask.taskCode})` : "Create New Task"}
              </h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Task Title *
                </label>
                <input
                  required
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  placeholder="e.g. Monthly GSTR-3B Filing - Dec 2026"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client *
                  </label>
                  <select
                    required
                    value={fClientId}
                    onChange={(e) => setFClientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">Select client</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service *
                  </label>
                  <select
                    required
                    value={fServiceId}
                    onChange={(e) => setFServiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">Select service</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {userRole === "CA_ADMIN" && (
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Managers
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowManagerDropdown((v) => !v)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white flex items-center justify-between gap-2 text-left"
                  >
                    <span className="flex flex-wrap gap-1 flex-1 min-w-0">
                      {fManagerIds.length === 0 ? (
                        <span className="text-slate-400">Unassigned (select managers)</span>
                      ) : (
                        fManagerIds.map((mid) => {
                          const mgr = managers.find((m) => m.id === mid);
                          return (
                            <span
                              key={mid}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium"
                            >
                              {mgr?.name || mid}
                            </span>
                          );
                        })
                      )}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                  {showManagerDropdown && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                      {managers.length === 0 ? (
                        <p className="text-xs text-slate-400 px-2.5 py-2">
                          No managers available
                        </p>
                      ) : (
                        managers.map((m) => {
                          const checked = fManagerIds.includes(m.id);
                          return (
                            <label
                              key={m.id}
                              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded hover:bg-slate-50 cursor-pointer text-sm text-slate-800"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setFManagerIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== m.id)
                                      : [...prev, m.id]
                                  )
                                }
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span>{m.name}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
              {userRole === "MANAGER" && (
                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Assigned Staff
                    </label>
                    {!editingTask && (
                      <label className="inline-flex items-center gap-1 text-xs text-indigo-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fAutoAssign}
                          onChange={(e) => {
                            setFAutoAssign(e.target.checked);
                            if (e.target.checked) setShowStaffDropdown(false);
                          }}
                        />
                        <Sparkles className="w-3 h-3" /> Auto-assign
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!editingTask && fAutoAssign}
                    onClick={() => setShowStaffDropdown((v) => !v)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 flex items-center justify-between gap-2 text-left"
                  >
                    <span className="flex flex-wrap gap-1 flex-1 min-w-0">
                      {!editingTask && fAutoAssign ? (
                        <span className="text-slate-500">
                          Auto-pick least loaded / mapped staff
                        </span>
                      ) : fStaffIds.length === 0 ? (
                        <span className="text-slate-400">Unassigned (select staff)</span>
                      ) : (
                        fStaffIds.map((sid) => {
                          const stf = staffList.find((s) => s.id === sid);
                          return (
                            <span
                              key={sid}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium"
                            >
                              {stf?.name || sid}
                            </span>
                          );
                        })
                      )}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                  {showStaffDropdown && (editingTask || !fAutoAssign) && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                      {staffList.length === 0 ? (
                        <p className="text-xs text-slate-400 px-2.5 py-2">
                          No staff members available
                        </p>
                      ) : (
                        staffList.map((s) => {
                          const checked = fStaffIds.includes(s.id);
                          return (
                            <label
                              key={s.id}
                              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded hover:bg-slate-50 cursor-pointer text-sm text-slate-800"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setFStaffIds((prev) =>
                                    checked
                                      ? prev.filter((id) => id !== s.id)
                                      : [...prev, s.id]
                                  )
                                }
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span>{s.name}</span>
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={fPriority}
                    onChange={(e) => setFPriority(e.target.value as TaskPriorityType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {Object.entries(TASK_PRIORITY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={fStartDate}
                    onChange={(e) => setFStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={fDueDate}
                    onChange={(e) => setFDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              {editingTask && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={fStatus}
                    onChange={(e) => setFStatus(e.target.value as TaskStatusType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fHasPendingIssue}
                    onChange={(e) => setFHasPendingIssue(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Has Pending Issue
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fIsOnHold}
                    onChange={(e) => setFIsOnHold(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Keep On Hold
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              {!editingTask && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Milestones (one per line, optional — defaults to Service Milestones)
                  </label>
                  <textarea
                    rows={3}
                    value={fMilestonesText}
                    onChange={(e) => setFMilestonesText(e.target.value)}
                    placeholder={"Documents Received\nComputation Prepared\nReturn Filed\nAcknowledgement Sent"}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : editingTask ? "Save Changes" : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Service Milestone Template Modal */}
      {showTemplates && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Service Milestones
              </h2>
              <button type="button" onClick={() => setShowTemplates(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              {tplError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {tplError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Service
                </label>
                <select
                  value={tplServiceId}
                  onChange={(e) => loadServiceTemplates(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Progress Indicator */}
              {(() => {
                const total = tplItems.length;
                const completedCount = tplItems.filter((m) => m.isCompleted).length;
                const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
                const pendingItems = tplItems.filter((m) => !m.isCompleted);
                const completedItems = tplItems.filter((m) => m.isCompleted);

                return (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-700">Milestone Progress</span>
                        <span className="text-indigo-600">
                          {completedCount}/{total} completed ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-600 transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {total === 0 ? (
                      <p className="text-xs text-slate-500">
                        No milestones saved for this service yet. Add them below to track progress.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {/* Pending Milestones */}
                        <div>
                          <h3 className="text-xs font-semibold text-amber-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Pending ({pendingItems.length})
                          </h3>
                          {pendingItems.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              All milestones completed!
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {pendingItems.map((m) => (
                                <label
                                  key={m.id}
                                  className="flex items-center gap-3 p-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={m.isCompleted}
                                    onChange={(e) => toggleServiceMilestone(m, e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                  />
                                  <span className="text-sm text-slate-800 flex-1">
                                    {m.title}
                                  </span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                                    Pending
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Completed Milestones */}
                        <div>
                          <h3 className="text-xs font-semibold text-emerald-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completed ({completedItems.length})
                          </h3>
                          {completedItems.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">
                              No completed milestones yet.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {completedItems.map((m) => (
                                <label
                                  key={m.id}
                                  className="flex items-center gap-3 p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={m.isCompleted}
                                    onChange={(e) => toggleServiceMilestone(m, e.target.checked)}
                                    className="w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                  />
                                  <span className="text-sm text-slate-500 line-through flex-1">
                                    {m.title}
                                  </span>
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 font-medium">
                                    Completed
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Preserve Template Editor */}
              {canManage ? (
                <form onSubmit={saveServiceTemplates} className="pt-4 border-t border-slate-200 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Edit Milestone Templates (one per line)
                    </label>
                    <textarea
                      rows={4}
                      value={tplText}
                      onChange={(e) => setTplText(e.target.value)}
                      placeholder={"Documents Received\nComputation Prepared\nReturn Filed\nAcknowledgement Sent"}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTemplates(false)}
                      className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={tplSaving}
                      className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                    >
                      {tplSaving ? "Saving..." : "Save Template"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex justify-end pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowTemplates(false)}
                    className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
