"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

interface FirmAccount {
  id: string;
  firmId: string;
  name: string;
  ownerName: string;
  email: string;
  mobile: string;
  status: string;
  managerCount: number;
  staffCount: number;
  createdAt: string;
}

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  role: string;
  status: string;
  firm: { firmId: string; name: string; status: string } | null;
}

export function CaAccountsClient() {
  const [tab, setTab] = useState<"firms" | "users">("firms");
  const [accounts, setAccounts] = useState<FirmAccount[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, usrRes] = await Promise.all([
        fetch("/api/super-admin/ca-accounts"),
        fetch("/api/super-admin/users"),
      ]);
      const accData = await accRes.json();
      const usrData = await usrRes.json();
      if (!accRes.ok) throw new Error(accData.error || "Failed to load CA accounts");
      if (!usrRes.ok) throw new Error(usrData.error || "Failed to load platform users");
      setAccounts(accData.accounts);
      setUsers(usrData.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleStatusChange(firmId: string, status: "ACTIVE" | "INACTIVE" | "SUSPENDED") {
    setUpdatingId(firmId);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/ca-accounts/${firmId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update firm status");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            CA Accounts & Platform Users
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage CA firm statuses and inspect all managers and staff across the platform
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("firms")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
              tab === "firms"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            CA Firms ({accounts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
              tab === "users"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200"
            }`}
          >
            All Managers & Staff ({users.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading...
          </div>
        ) : tab === "firms" ? (
          accounts.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              No registered CA firms yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Firm ID & Name</th>
                    <th className="px-5 py-3.5">Owner & Email</th>
                    <th className="px-5 py-3.5">Team</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((firm) => (
                    <tr key={firm.id}>
                      <td className="px-5 py-4">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                          {firm.firmId}
                        </span>
                        <p className="font-semibold text-slate-900 mt-1">{firm.name}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-slate-800">{firm.ownerName}</p>
                        <p className="text-xs text-slate-500">{firm.email}</p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        <p>{firm.managerCount} Managers</p>
                        <p>{firm.staffCount} Staff</p>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={firm.status} />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex gap-1.5">
                          {firm.status !== "ACTIVE" && (
                            <button
                              type="button"
                              disabled={updatingId === firm.id}
                              onClick={() => handleStatusChange(firm.id, "ACTIVE")}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                            >
                              Activate
                            </button>
                          )}
                          {firm.status !== "INACTIVE" && (
                            <button
                              type="button"
                              disabled={updatingId === firm.id}
                              onClick={() => handleStatusChange(firm.id, "INACTIVE")}
                              className="px-2.5 py-1 rounded bg-slate-600 text-white text-xs font-semibold hover:bg-slate-700 disabled:opacity-60"
                            >
                              Deactivate
                            </button>
                          )}
                          {firm.status !== "SUSPENDED" && (
                            <button
                              type="button"
                              disabled={updatingId === firm.id}
                              onClick={() => handleStatusChange(firm.id, "SUSPENDED")}
                              className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60"
                            >
                              Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No managers or staff created across the platform yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">CA Firm</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {u.firm ? (
                        <div>
                          <p className="text-slate-800 text-xs font-medium">{u.firm.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {u.firm.firmId}
                          </p>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={u.status} />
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
