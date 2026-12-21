"use client";

import React, { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Loader2, AlertCircle, Save } from "lucide-react";
import { formatPermissionAction, getModuleDisplayName } from "@/lib/ca-constants";

interface PermissionItem {
  id: string;
  module: string;
  action: string;
  code: string;
  description: string | null;
}

interface MemberPerm {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  permissionIds: string[];
}

export function PermissionsClient({ apiEndpoint }: { apiEndpoint: string }) {
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [members, setMembers] = useState<MemberPerm[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiEndpoint);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load permissions");

      const perms: PermissionItem[] = data.permissions ?? data.authorizedPermissions ?? [];
      const list: MemberPerm[] = data.members ?? data.staff ?? [];
      setPermissions(perms);
      setMembers(list);

      if (list.length > 0 && !selectedUserId) {
        setSelectedUserId(list[0].id);
        setCheckedIds(new Set(list[0].permissionIds));
      } else if (selectedUserId) {
        const current = list.find((m) => m.id === selectedUserId);
        if (current) setCheckedIds(new Set(current.permissionIds));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load permissions");
    } finally {
      setLoading(false);
    }
  }, [apiEndpoint, selectedUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handleSelectMember(id: string) {
    setSelectedUserId(id);
    setMessage(null);
    const member = members.find((m) => m.id === id);
    setCheckedIds(new Set(member?.permissionIds ?? []));
  }

  function togglePermission(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSave() {
    if (!selectedUserId) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(apiEndpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: selectedUserId,
          permissionIds: Array.from(checkedIds),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update permissions");
      setMessage(data.message || "Permissions saved.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save permissions");
    } finally {
      setSaving(false);
    }
  }

  const groupedByModule = permissions.reduce<Record<string, PermissionItem[]>>((acc, p) => {
    if (!acc[p.module]) acc[p.module] = [];
    acc[p.module].push(p);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Permission Assignment</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure granular View, Create, Edit, Delete, Approve, and Export permissions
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

      {loading ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading permissions...
        </div>
      ) : members.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
          No team members available to configure permissions for.
        </div>
      ) : permissions.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
          You have not been authorized any permissions by your CA Admin yet.
        </div>
      ) : (
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-sm">
              <label className="block text-xs font-semibold text-slate-600 uppercase mb-1.5">
                Select Team Member
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => handleSelectMember(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role || "STAFF"} — {m.email})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Permissions
            </button>
          </div>

          <div className="space-y-4">
            {Object.entries(groupedByModule).map(([moduleName, perms]) => (
              <div
                key={moduleName}
                className="border border-slate-200 rounded-lg p-4 bg-slate-50/50"
              >
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-sm font-semibold text-slate-800">
                    {getModuleDisplayName(moduleName)}
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {perms.map((perm) => {
                    const checked = checkedIds.has(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          checked
                            ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        {formatPermissionAction(perm.action)}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
