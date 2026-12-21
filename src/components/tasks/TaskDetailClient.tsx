"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Download,
  History,
  Loader2,
  MessageSquare,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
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

interface Milestone {
  id: string;
  title: string;
  description: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  isApproved: boolean;
  approvedAt: string | null;
  notes: string | null;
}

interface Attachment {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
  uploadedBy: { name: string } | null;
}

interface Comment {
  id: string;
  userName: string;
  userRole: string;
  content: string;
  createdAt: string;
}

interface Activity {
  id: string;
  userName: string | null;
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

interface TaskDetail {
  id: string;
  taskCode: string;
  title: string;
  description: string | null;
  clientName: string;
  serviceName: string;
  assignedManager: { id: string; name: string } | null;
  assignedManagers?: Array<{ id: string; name: string }>;
  assignedStaff: { id: string; name: string } | null;
  assignedStaffMembers?: Array<{ id: string; name: string }>;
  priority: TaskPriorityType;
  status: TaskStatusType;
  startDate: string;
  dueDate: string;
  completionPct: number;
  isApproved: boolean;
  reviewNotes: string | null;
  milestones: Milestone[];
  attachments: Attachment[];
  comments: Comment[];
  activities: Activity[];
}

export function TaskDetailClient({
  taskId,
  userRole,
}: {
  taskId: string;
  userRole: Role;
}) {
  const canManage = userRole === "CA_ADMIN" || userRole === "MANAGER";
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [newMilestone, setNewMilestone] = useState("");
  const [commentText, setCommentText] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Task not found or access denied.");
        return;
      }
      const data = await res.json();
      setTask(data.task);
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleMilestone(m: Milestone) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/milestones`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestoneId: m.id, isCompleted: !m.isCompleted }),
      });
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  async function approveMilestone(m: Milestone) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/milestones`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestoneId: m.id, isApproved: !m.isApproved }),
      });
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/milestones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newMilestone.trim() }),
      });
      if (res.ok) {
        setNewMilestone("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(action: "SUBMIT_FOR_REVIEW" | "APPROVE" | "RETURN_FOR_REWORK") {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, notes: reviewNotes.trim() || undefined }),
      });
      if (res.ok) {
        setReviewNotes("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(nextStatus: TaskStatusType) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  }

  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: commentText.trim() }),
      });
      if (res.ok) {
        setCommentText("");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", file.name);
      const res = await fetch(`/api/tasks/${taskId}/attachments`, {
        method: "POST",
        body: fd,
      });
      if (res.ok) await load();
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function deleteAttachment(attachmentId: string) {
    const res = await fetch(`/api/tasks/${taskId}/attachments/${attachmentId}`, {
      method: "DELETE",
    });
    if (res.ok) await load();
  }

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center text-slate-500 gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading task workspace...
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="bg-white p-8 rounded-xl border border-slate-200 text-center">
        <p className="text-sm text-rose-600">{error || "Task not found."}</p>
        <Link href="/tasks" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
          Back to Tasks
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Tasks
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-semibold">
              {task.taskCode}
            </span>
            <h1 className="text-xl font-bold text-slate-900">{task.title}</h1>
            <select
              value={task.status}
              disabled={busy}
              onChange={(e) => handleStatusChange(e.target.value as TaskStatusType)}
              aria-label="Task Status"
              className={`px-2.5 py-0.5 text-xs font-medium rounded-full border cursor-pointer ${
                TASK_STATUS_STYLES[task.status]
              }`}
            >
              {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k} className="bg-white text-slate-800">
                  {label}
                </option>
              ))}
            </select>
            <span
              className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${
                TASK_PRIORITY_STYLES[task.priority]
              }`}
            >
              {TASK_PRIORITY_LABELS[task.priority]}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Client: <span className="font-medium text-slate-800">{task.clientName}</span> • Service:{" "}
            <span className="font-medium text-slate-800">{task.serviceName}</span> • Due:{" "}
            <span className="font-medium text-slate-800">
              {new Date(task.dueDate).toLocaleDateString()}
            </span>
          </p>
        </div>

        {/* Review Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {task.status !== "COMPLETED" && task.status !== "UNDER_REVIEW" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleReview("SUBMIT_FOR_REVIEW")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              <Send className="w-3.5 h-3.5" /> Submit for Review
            </button>
          )}
        </div>
      </div>

      {/* Summary & Review Bar */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-white p-5 rounded-xl border border-slate-200 lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Overall Milestone Completion</span>
            <span className="text-indigo-600">{task.completionPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all"
              style={{ width: `${task.completionPct}%` }}
            />
          </div>
          {task.description && (
            <p className="text-sm text-slate-700 pt-1 whitespace-pre-wrap">{task.description}</p>
          )}
          <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs text-slate-600 border-t border-slate-100">
            <div>
              Assigned Managers:{" "}
              <span className="font-semibold text-slate-900">
                {task.assignedManagers && task.assignedManagers.length > 0
                  ? task.assignedManagers.map((m) => m.name).join(", ")
                  : task.assignedManager?.name || "Unassigned"}
              </span>
            </div>
            <div>
              Assigned Staff:{" "}
              <span className="font-semibold text-slate-900">
                {task.assignedStaffMembers && task.assignedStaffMembers.length > 0
                  ? task.assignedStaffMembers.map((s) => s.name).join(", ")
                  : task.assignedStaff?.name || "Unassigned"}
              </span>
            </div>
          </div>
        </div>

        {/* Manager / CA Review Panel */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            Review & Approval
          </h2>
          {task.reviewNotes && (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <span className="font-semibold">Latest Note:</span> {task.reviewNotes}
            </div>
          )}
          {canManage && task.status !== "COMPLETED" && (
            <>
              <textarea
                rows={2}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Optional review / rework notes..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReview("APPROVE")}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReview("RETURN_FOR_REWORK")}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 text-xs font-semibold hover:bg-orange-100"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Rework
                </button>
              </div>
            </>
          )}
          {task.isApproved && (
            <p className="text-xs text-emerald-700 font-medium">
              Approved & Completed
            </p>
          )}
        </div>
      </div>

      {/* Milestones & Attachments */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Milestones */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Task Milestones</h2>
          {task.milestones.length === 0 ? (
            <p className="text-xs text-slate-500">No milestones configured for this task.</p>
          ) : (
            <div className="space-y-2">
              {task.milestones.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => toggleMilestone(m)}
                    className="flex items-center gap-2.5 text-left flex-1"
                  >
                    {m.isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span
                      className={`text-sm ${
                        m.isCompleted ? "line-through text-slate-500" : "text-slate-800 font-medium"
                      }`}
                    >
                      {m.title}
                    </span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => approveMilestone(m)}
                      className={`px-2 py-1 rounded text-[11px] font-medium border ${
                        m.isApproved
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {m.isApproved ? "Approved" : "Approve"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {canManage && (
            <form onSubmit={addMilestone} className="flex gap-2 pt-2">
              <input
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                placeholder="Add custom milestone..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          )}
        </div>

        {/* Attachments */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Paperclip className="w-4 h-4 text-indigo-600" />
              Documents & Attachments
            </h2>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer hover:bg-indigo-100">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? "Uploading..." : "Upload File"}
              <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
            </label>
          </div>
          {task.attachments.length === 0 ? (
            <p className="text-xs text-slate-500">No documents attached yet.</p>
          ) : (
            <div className="space-y-2">
              {task.attachments.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 truncate">{a.title}</p>
                    <p className="text-slate-400">
                      {(a.fileSize / 1024).toFixed(1)} KB • {a.uploadedBy?.name || "User"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={`/api/tasks/${task.id}/attachments/${a.id}`}
                      className="p-1.5 text-slate-600 hover:text-indigo-600"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => deleteAttachment(a.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-600"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Comments & Activity History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-indigo-600" />
            Comments
          </h2>
          <div className="space-y-3 max-h-72 overflow-y-auto">
            {task.comments.length === 0 ? (
              <p className="text-xs text-slate-500">No comments yet.</p>
            ) : (
              task.comments.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-900">
                      {c.userName} <span className="text-slate-400 font-normal">({c.userRole})</span>
                    </span>
                    <span className="text-slate-400">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">{c.content}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={addComment} className="flex gap-2">
            <input
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              Post
            </button>
          </form>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            Activity History
          </h2>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {task.activities.map((act) => (
              <div
                key={act.id}
                className="flex items-start justify-between gap-2 text-xs border-b border-slate-100 pb-2"
              >
                <div>
                  <span className="font-semibold text-slate-800">{act.action.replace(/_/g, " ")}</span>
                  {act.userName && <span className="text-slate-500"> by {act.userName}</span>}
                </div>
                <span className="text-slate-400 whitespace-nowrap">
                  {new Date(act.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
