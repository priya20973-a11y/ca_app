"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Check, X, Loader2, AlertCircle } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

interface CARequest {
  id: string;
  firmName: string;
  ownerName: string;
  email: string;
  mobile: string;
  firmAddress: string;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
  approvedFirm: { firmId: string; name: string; status: string } | null;
}

export function CaRequestsClient() {
  const [requests, setRequests] = useState<CARequest[]>([]);
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter !== "ALL" ? `?status=${filter}` : "";
      const res = await fetch(`/api/super-admin/ca-requests${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load requests");
      setRequests(data.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function handleApprove(id: string) {
    setActionId(id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/ca-requests/${id}/approve`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve request");
      setMessage(`Approved! Created firm ${data.firm.firmId} and CA Admin account.`);
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setActionId(null);
    }
  }

  async function handleReject(id: string) {
    const reason = window.prompt("Optional rejection reason:", "Incomplete verification details");
    if (reason === null) return;

    setActionId(id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/super-admin/ca-requests/${id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reject request");
      setMessage("CA registration request rejected.");
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rejection failed");
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">CA Registration Requests</h1>
          <p className="text-sm text-slate-500 mt-1">
            Review, approve, or reject incoming CA firm applications
          </p>
        </div>

        <div className="flex gap-2">
          {["ALL", "PENDING", "APPROVED", "REJECTED"].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                filter === status
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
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

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No CA registration requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3.5">Firm & Owner</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">Address</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">{req.firmName}</p>
                      <p className="text-xs text-slate-500">Owner: {req.ownerName}</p>
                      {req.approvedFirm && (
                        <span className="inline-block mt-1 font-mono text-[11px] px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                          {req.approvedFirm.firmId}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-slate-800">{req.email}</p>
                      <p className="text-xs text-slate-500">{req.mobile}</p>
                    </td>
                    <td className="px-5 py-4 max-w-xs text-xs text-slate-600">
                      {req.firmAddress}
                      {req.rejectionReason && (
                        <p className="text-rose-600 mt-1">Reason: {req.rejectionReason}</p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={req.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      {req.status === "PENDING" ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={actionId === req.id}
                            onClick={() => handleApprove(req.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={actionId === req.id}
                            onClick={() => handleReject(req.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {new Date(req.createdAt).toLocaleDateString()}
                        </span>
                      )}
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
