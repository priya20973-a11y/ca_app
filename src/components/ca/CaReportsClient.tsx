"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Briefcase,
  CheckCircle2,
  Layers,
  Clock,
  CalendarClock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { BILLING_TYPE_LABELS, ASSIGNMENT_STATUS_LABELS } from "@/lib/ca-constants";
import type { BillingType } from "@/lib/db-types";

interface ReportsResponse {
  kpis: {
    totalClients: number;
    activeClients: number;
    totalServices: number;
    activeAssignments: number;
    pendingServices: number;
    upcomingDeadlinesCount: number;
  };
  filters: {
    clients: Array<{ id: string; clientId: string; name: string }>;
    categories: Array<{ id: string; name: string }>;
    managers: Array<{ id: string; name: string }>;
  };
  assignments: Array<{
    id: string;
    client: { id: string; clientId: string; name: string } | null;
    service: {
      id: string;
      serviceId: string;
      name: string;
      categoryName: string;
    } | null;
    fees: number;
    billingFrequency: BillingType;
    dueDate: string | null;
    status: string;
    managerName: string | null;
    staffName: string | null;
  }>;
}

export function CaReportsClient() {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [clientId, setClientId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [managerId, setManagerId] = useState("");
  const [status, setStatus] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (clientId) params.set("clientId", clientId);
      if (categoryId) params.set("categoryId", categoryId);
      if (managerId) params.set("managerId", managerId);
      if (status) params.set("status", status);

      const res = await fetch(`/api/ca/reports?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load reports");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [clientId, categoryId, managerId, status]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          CA Firm Reports & Compliance Overview
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          CA-only summary of clients, services, active assignments, and upcoming deadlines
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
                <span>Total Clients</span>
                <Briefcase className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data.kpis.totalClients}
              </p>
              <p className="text-xs text-emerald-600 mt-1 font-medium">
                {data.kpis.activeClients} Active Clients
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
                <span>Total Services</span>
                <Layers className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data.kpis.totalServices}
              </p>
              <p className="text-xs text-slate-500 mt-1">Configured in Service Master</p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
                <span>Active Service Assignments</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data.kpis.activeAssignments}
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
                <span>Pending Services</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data.kpis.pendingServices}
              </p>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 sm:col-span-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 uppercase">
                <span>Upcoming Compliance Deadlines (Next 30 Days)</span>
                <CalendarClock className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {data.kpis.upcomingDeadlinesCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Active or pending client-service assignments with due dates in the next 30
                days
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 grid gap-3 sm:grid-cols-4">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Clients</option>
              {data.filters.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.clientId} — {c.name}
                </option>
              ))}
            </select>

            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Categories</option>
              {data.filters.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={managerId}
              onChange={(e) => setManagerId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Managers</option>
              {data.filters.managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Statuses</option>
              {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* Filtered Assignments & Deadlines Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="font-semibold text-slate-900">
            Client-Service Assignments & Deadlines
          </h2>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading report...
          </div>
        ) : !data || data.assignments.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No matching service assignments found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Service & Category</th>
                  <th className="px-5 py-3">Fees & Billing</th>
                  <th className="px-5 py-3">Assigned Team</th>
                  <th className="px-5 py-3">Due Date</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3.5">
                      {a.client ? (
                        <Link
                          href={`/clients/${a.client.id}`}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          {a.client.clientId} — {a.client.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">
                        {a.service?.name ?? "—"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.service?.categoryName}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-slate-900">
                        ₹{a.fees.toLocaleString("en-IN")}
                      </p>
                      <p className="text-slate-500">
                        {BILLING_TYPE_LABELS[a.billingFrequency]}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <p>Mgr: {a.managerName || "—"}</p>
                      <p>Staff: {a.staffName || "—"}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                      {a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={a.status} />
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
