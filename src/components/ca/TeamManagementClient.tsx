"use client";

import React, { useState, useEffect, useCallback } from "react";
import { UserPlus, Loader2, AlertCircle, Edit2 } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

interface TeamMember {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  role: string;
  status: string;
  createdAt: string;
  managedStaff?: Array<{ staff: { id: string; name: string } }>;
  assignedManagers?: Array<{ manager: { id: string; name: string } }>;
  userPermissions?: Array<{ permission: { id: string; code: string } }>;
}

interface ManagerOption {
  id: string;
  name: string;
  email: string;
}

export function TeamManagementClient({ mode }: { mode: "MANAGER" | "STAFF" }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    mobile: "",
    password: "",
    managerIds: [] as string[],
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    mobile: "",
    managerIds: [] as string[],
  });

  const endpoint = mode === "MANAGER" ? "/api/ca/managers" : "/api/ca/staff";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(endpoint);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load team members");
      setMembers(mode === "MANAGER" ? data.managers : data.staff);

      if (mode === "STAFF") {
        const mgrRes = await fetch("/api/ca/managers");
        const mgrData = await mgrRes.json();
        if (mgrRes.ok) {
          setManagers(mgrData.managers);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [endpoint, mode]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function toggleCreateManager(managerId: string) {
    setForm((prev) => {
      const exists = prev.managerIds.includes(managerId);
      return {
        ...prev,
        managerIds: exists
          ? prev.managerIds.filter((id) => id !== managerId)
          : [...prev.managerIds, managerId],
      };
    });
  }

  function toggleEditManager(managerId: string) {
    setEditForm((prev) => {
      const exists = prev.managerIds.includes(managerId);
      return {
        ...prev,
        managerIds: exists
          ? prev.managerIds.filter((id) => id !== managerId)
          : [...prev.managerIds, managerId],
      };
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          mobile: form.mobile,
          password: form.password,
          ...(mode === "STAFF" ? { managerIds: form.managerIds } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Creation failed");
      setMessage(data.message);
      setForm({ name: "", email: "", mobile: "", password: "", managerIds: [] });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Creation failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusToggle(id: string, status: "ACTIVE" | "INACTIVE" | "SUSPENDED") {
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/ca/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMessage(`Account status changed to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  function startEdit(m: TeamMember) {
    setEditingId(m.id);
    setEditForm({
      name: m.name,
      mobile: m.mobile ?? "",
      managerIds: m.assignedManagers?.map((am) => am.manager.id) ?? [],
    });
  }

  async function saveEdit(id: string) {
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/ca/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          mobile: editForm.mobile,
          ...(mode === "STAFF" ? { managerIds: editForm.managerIds } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setEditingId(null);
      setMessage("Account details updated.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {mode === "MANAGER" ? "Firm Managers" : "Firm Staff"}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {mode === "MANAGER"
            ? "Create and manage CA Firm Manager accounts"
            : "Create staff accounts and assign one or more Managers"}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {message}
        </div>
      )}

      {/* Create Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white p-6 rounded-xl border border-slate-200 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <UserPlus className="w-4 h-4 text-indigo-600" />
          <span>Create New {mode === "MANAGER" ? "Manager" : "Staff"}</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="email"
            required
            placeholder="Email Address"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="tel"
            required
            placeholder="Mobile Number"
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {mode === "STAFF" && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-2">
              Assign to Managers (Optional — select one or more)
            </label>
            {managers.length === 0 ? (
              <p className="text-xs text-slate-400">
                No managers created yet. Staff can be assigned later.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {managers.map((mgr) => {
                  const selected = form.managerIds.includes(mgr.id);
                  return (
                    <label
                      key={mgr.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        selected
                          ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleCreateManager(mgr.id)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>{mgr.name}</span>
                      <span className="text-slate-400">({mgr.email})</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 inline-flex items-center gap-2"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          Create {mode === "MANAGER" ? "Manager" : "Staff"} Account
        </button>
      </form>

      {/* Members Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading...
          </div>
        ) : members.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No {mode === "MANAGER" ? "managers" : "staff"} created yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3.5">Name & Email</th>
                  <th className="px-5 py-3.5">Mobile</th>
                  <th className="px-5 py-3.5">
                    {mode === "MANAGER" ? "Assigned Staff" : "Assigned Managers"}
                  </th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-4">
                      {editingId === m.id ? (
                        <input
                          type="text"
                          value={editForm.name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, name: e.target.value })
                          }
                          className="px-2.5 py-1 text-sm border border-slate-300 rounded"
                        />
                      ) : (
                        <>
                          <p className="font-semibold text-slate-900">{m.name}</p>
                          <p className="text-xs text-slate-500">{m.email}</p>
                        </>
                      )}
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      {editingId === m.id ? (
                        <input
                          type="text"
                          value={editForm.mobile}
                          onChange={(e) =>
                            setEditForm({ ...editForm, mobile: e.target.value })
                          }
                          className="px-2.5 py-1 text-sm border border-slate-300 rounded w-32"
                        />
                      ) : (
                        m.mobile || "—"
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {mode === "MANAGER" ? (
                        `${m.managedStaff?.length ?? 0} staff`
                      ) : editingId === m.id ? (
                        <div className="flex flex-wrap gap-1.5 max-w-xs">
                          {managers.length === 0 ? (
                            <span className="text-slate-400">No managers</span>
                          ) : (
                            managers.map((mgr) => {
                              const checked = editForm.managerIds.includes(mgr.id);
                              return (
                                <label
                                  key={mgr.id}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer ${
                                    checked
                                      ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                                      : "bg-white border-slate-200 text-slate-700"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleEditManager(mgr.id)}
                                    className="rounded border-slate-300 text-indigo-600"
                                  />
                                  {mgr.name}
                                </label>
                              );
                            })
                          )}
                        </div>
                      ) : m.assignedManagers && m.assignedManagers.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {m.assignedManagers.map((am) => (
                            <span
                              key={am.manager.id}
                              className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium"
                            >
                              {am.manager.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        "Unassigned"
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={m.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {editingId === m.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(m.id)}
                              className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 rounded bg-slate-200 text-slate-700 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(m)}
                              className="p-1.5 rounded text-slate-600 hover:bg-slate-100"
                              title="Edit"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {m.status !== "ACTIVE" ? (
                              <button
                                type="button"
                                onClick={() => handleStatusToggle(m.id, "ACTIVE")}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold"
                              >
                                Activate
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStatusToggle(m.id, "INACTIVE")}
                                className="px-2.5 py-1 rounded bg-slate-600 text-white text-xs font-semibold"
                              >
                                Deactivate
                              </button>
                            )}
                          </>
                        )}
                      </div>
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
