"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Upload,
  Download,
  Trash2,
  Plus,
  Loader2,
  AlertCircle,
  X,
  FileText,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  CLIENT_TYPE_LABELS,
  BILLING_TYPE_LABELS,
  ASSIGNMENT_STATUS_LABELS,
} from "@/lib/ca-constants";
import type { ClientType, BillingType, AssignmentStatus } from "@/lib/db-types";

interface ClientProfile {
  id: string;
  clientId: string;
  name: string;
  contactPersonName?: string | null;
  clientType: ClientType;
  mobile: string;
  email: string | null;
  pan: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  status: string;
  assignedManagers: Array<{ id: string; name: string; email: string }>;
  assignedStaff: Array<{ id: string; name: string; email: string }>;
}

interface DocItem {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
}

interface ServiceHistoryItem {
  id: string;
  service: {
    id: string;
    serviceId: string;
    name: string;
    categoryName: string;
  } | null;
  fees: number;
  billingFrequency: BillingType;
  startDate: string;
  endDate: string | null;
  dueDate: string | null;
  status: AssignmentStatus;
  notes: string | null;
  assignedManager: { id: string; name: string } | null;
  assignedStaff: { id: string; name: string } | null;
}

interface ServiceMasterItem {
  id: string;
  serviceId: string;
  name: string;
  categoryName: string;
  defaultFees: number;
  billingType: BillingType;
  status: string;
}

interface TeamOption {
  id: string;
  name: string;
  email: string;
}

interface DraftAssignment {
  serviceId: string;
  serviceName: string;
  fees: string;
  billingFrequency: BillingType;
  startDate: string;
  endDate: string;
  dueDate: string;
  assignedManagerId: string;
  assignedStaffId: string;
  status: AssignmentStatus;
  notes: string;
}

interface ClientProfileProps {
  clientId: string;
  canEditClient: boolean;
  canAssignService: boolean;
  canEditAssignment: boolean;
  canDeleteAssignment: boolean;
}

export function ClientProfileClient({
  clientId,
  canEditClient,
  canAssignService,
  canEditAssignment,
  canDeleteAssignment,
}: ClientProfileProps) {
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [documents, setDocuments] = useState<DocItem[]>([]);
  const [history, setHistory] = useState<ServiceHistoryItem[]>([]);
  const [servicesMaster, setServicesMaster] = useState<ServiceMasterItem[]>([]);
  const [managers, setManagers] = useState<TeamOption[]>([]);
  const [staffList, setStaffList] = useState<TeamOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Document upload
  const [docTitle, setDocTitle] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Assign Services modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [drafts, setDrafts] = useState<DraftAssignment[]>([]);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [assigning, setAssigning] = useState(false);

  // Confirm delete
  const [deleteDoc, setDeleteDoc] = useState<DocItem | null>(null);
  const [deleteAssign, setDeleteAssign] = useState<ServiceHistoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clients/${clientId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load client profile");
      setClient(data.client);
      setDocuments(data.documents);
      setHistory(data.serviceHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    Promise.all([
      fetch("/api/services?status=ACTIVE&limit=100").then((r) => r.json()),
      fetch("/api/firm-team").then((r) => r.json()),
    ])
      .then(([srvData, teamData]) => {
        if (srvData.services) setServicesMaster(srvData.services);
        if (teamData.managers) setManagers(teamData.managers);
        if (teamData.staff) setStaffList(teamData.staff);
      })
      .catch(() => {});
  }, []);

  async function handleUploadDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docFile) return;
    setUploading(true);
    setError(null);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("title", docTitle.trim() || docFile.name);
      fd.append("file", docFile);

      const res = await fetch(`/api/clients/${clientId}/documents`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setDocTitle("");
      setDocFile(null);
      setMessage("Document uploaded.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  function toggleServiceDraft(srv: ServiceMasterItem) {
    setDrafts((prev) => {
      const exists = prev.find((d) => d.serviceId === srv.id);
      if (exists) {
        return prev.filter((d) => d.serviceId !== srv.id);
      }
      const today = new Date().toISOString().slice(0, 10);
      return [
        ...prev,
        {
          serviceId: srv.id,
          serviceName: `${srv.serviceId} — ${srv.name}`,
          fees: String(srv.defaultFees),
          billingFrequency: srv.billingType,
          startDate: today,
          endDate: "",
          dueDate: "",
          assignedManagerId: client?.assignedManagers[0]?.id ?? "",
          assignedStaffId: client?.assignedStaff[0]?.id ?? "",
          status: "ACTIVE",
          notes: "",
        },
      ];
    });
  }

  function updateDraft(serviceId: string, patch: Partial<DraftAssignment>) {
    setDrafts((prev) =>
      prev.map((d) => (d.serviceId === serviceId ? { ...d, ...patch } : d))
    );
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (drafts.length === 0) return;
    setAssigning(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/client-services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          allowDuplicate,
          assignments: drafts.map((d) => ({
            serviceId: d.serviceId,
            fees: Number(d.fees),
            billingFrequency: d.billingFrequency,
            startDate: d.startDate,
            endDate: d.endDate || null,
            dueDate: d.dueDate || null,
            assignedManagerId: d.assignedManagerId || null,
            assignedStaffId: d.assignedStaffId || null,
            status: d.status,
            notes: d.notes || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Assignment failed");
      setShowAssignModal(false);
      setDrafts([]);
      setAllowDuplicate(false);
      setMessage(data.message);
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setAssigning(false);
    }
  }

  async function handleStatusChange(assignmentId: string, status: AssignmentStatus) {
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/client-services/${assignmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      setMessage("Service status updated.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function confirmDeleteDoc() {
    if (!deleteDoc) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/clients/${clientId}/documents/${deleteDoc.id}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setDeleteDoc(null);
      setMessage("Document deleted.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  async function confirmDeleteAssign() {
    if (!deleteAssign) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/client-services/${deleteAssign.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setDeleteAssign(null);
      setMessage("Service assignment removed.");
      await loadProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center text-slate-500 text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading client profile...
      </div>
    );
  }

  if (!client) {
    return (
      <div className="bg-white p-8 rounded-xl border border-slate-200 text-center">
        <p className="text-rose-600 text-sm">{error || "Client not found."}</p>
        <Link href="/clients" className="text-indigo-600 text-sm font-medium mt-3 inline-block">
          ← Back to Clients
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/clients"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Clients
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900">{client.name}</h1>
            <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
              {client.clientId}
            </span>
            <StatusBadge status={client.status} />
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {CLIENT_TYPE_LABELS[client.clientType] ?? client.clientType}
          </p>
        </div>

        {canAssignService && (
          <button
            type="button"
            onClick={() => setShowAssignModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Assign Service
          </button>
        )}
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

      {/* Profile Overview & Documents */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="bg-white p-6 rounded-xl border border-slate-200 space-y-3 text-sm">
          <h2 className="font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Client Details
          </h2>
          <p>
            <span className="text-slate-500">Contact Person:</span>{" "}
            <span className="text-slate-900">{client.contactPersonName || "—"}</span>
          </p>
          <p>
            <span className="text-slate-500">Mobile:</span>{" "}
            <span className="font-medium text-slate-900">{client.mobile}</span>
          </p>
          <p>
            <span className="text-slate-500">Email:</span>{" "}
            <span className="text-slate-900">{client.email || "—"}</span>
          </p>
          <p>
            <span className="text-slate-500">PAN:</span>{" "}
            <span className="font-mono text-slate-900">{client.pan || "—"}</span>
          </p>
          <p>
            <span className="text-slate-500">GSTIN:</span>{" "}
            <span className="font-mono text-slate-900">{client.gstin || "—"}</span>
          </p>
          <p>
            <span className="text-slate-500">Address:</span>{" "}
            <span className="text-slate-800">
              {[client.address, client.city, client.state, client.pincode]
                .filter(Boolean)
                .join(", ") || "—"}
            </span>
          </p>
          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
            <p>
              <span className="font-semibold">Managers:</span>{" "}
              {client.assignedManagers.map((m) => m.name).join(", ") || "None"}
            </p>
            <p>
              <span className="font-semibold">Staff:</span>{" "}
              {client.assignedStaff.map((s) => s.name).join(", ") || "None"}
            </p>
          </div>
        </div>

        {/* Documents */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-slate-200 space-y-4">
          <h2 className="font-semibold text-slate-900">Client Documents</h2>

          {canEditClient && (
            <form onSubmit={handleUploadDoc} className="flex flex-wrap gap-3 items-end">
              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. PAN Card / GST Certificate"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  File (max 10 MB)
                </label>
                <input
                  type="file"
                  required
                  onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700 file:font-semibold"
                />
              </div>
              <button
                type="submit"
                disabled={uploading || !docFile}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                Upload
              </button>
            </form>
          )}

          {documents.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No documents uploaded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {documents.map((d) => (
                <div
                  key={d.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{d.title}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {d.fileName} • {(d.fileSize / 1024).toFixed(1)} KB • by{" "}
                        {d.uploadedBy}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`/api/clients/${clientId}/documents/${d.id}`}
                      className="p-1.5 rounded text-indigo-600 hover:bg-indigo-50"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                    {canEditClient && (
                      <button
                        type="button"
                        onClick={() => setDeleteDoc(d)}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50"
                        title="Delete Document"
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

      {/* Service History */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-slate-900">
            Assigned Services & History ({history.length})
          </h2>
        </div>
        {history.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No services assigned to this client yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Service</th>
                  <th className="px-5 py-3">Fees & Billing</th>
                  <th className="px-5 py-3">Dates</th>
                  <th className="px-5 py-3">Assigned Team</th>
                  <th className="px-5 py-3">Status</th>
                  {canDeleteAssignment && <th className="px-5 py-3 text-right">Remove</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5">
                      <span className="font-mono text-xs text-indigo-600 font-semibold">
                        {item.service?.serviceId ?? "—"}
                      </span>
                      <p className="font-semibold text-slate-900">
                        {item.service?.name ?? "Deleted Service"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.service?.categoryName}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">
                        ₹{item.fees.toLocaleString("en-IN")}
                      </p>
                      <p className="text-xs text-slate-500">
                        {BILLING_TYPE_LABELS[item.billingFrequency]}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600 space-y-0.5">
                      <p>Start: {new Date(item.startDate).toLocaleDateString()}</p>
                      {item.endDate && (
                        <p>End: {new Date(item.endDate).toLocaleDateString()}</p>
                      )}
                      {item.dueDate && (
                        <p className="font-semibold text-amber-700">
                          Due: {new Date(item.dueDate).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <p>Mgr: {item.assignedManager?.name ?? "—"}</p>
                      <p>Staff: {item.assignedStaff?.name ?? "—"}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      {canEditAssignment ? (
                        <select
                          value={item.status}
                          onChange={(e) =>
                            handleStatusChange(
                              item.id,
                              e.target.value as AssignmentStatus
                            )
                          }
                          className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                        >
                          {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <StatusBadge status={item.status} />
                      )}
                    </td>
                    {canDeleteAssignment && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteAssign(item)}
                          className="p-1.5 rounded text-rose-600 hover:bg-rose-50"
                          title="Remove Assignment"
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
      </div>

      {/* Assign Multiple Services Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-white rounded-2xl shadow-xl border border-slate-200 p-6 my-8">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Assign Services to {client.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Select one or more services and customize fees, billing, dates, and team
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Select Services ({drafts.length} selected)
                </label>
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-2.5 grid sm:grid-cols-2 gap-2">
                  {servicesMaster.length === 0 ? (
                    <p className="text-xs text-slate-400 col-span-2">
                      No active services available. Create services first.
                    </p>
                  ) : (
                    servicesMaster.map((srv) => {
                      const selected = drafts.some((d) => d.serviceId === srv.id);
                      return (
                        <label
                          key={srv.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                            selected
                              ? "bg-indigo-50 border-indigo-300 text-indigo-900"
                              : "bg-white border-slate-200 text-slate-700"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleServiceDraft(srv)}
                            />
                            <span className="font-medium truncate">
                              {srv.serviceId} — {srv.name}
                            </span>
                          </div>
                          <span className="text-slate-500 shrink-0">
                            ₹{srv.defaultFees}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {drafts.length > 0 && (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {drafts.map((d) => (
                    <div
                      key={d.serviceId}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <p className="text-xs font-bold text-slate-900">{d.serviceName}</p>
                      <div className="grid sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Fees (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            value={d.fees}
                            onChange={(e) =>
                              updateDraft(d.serviceId, { fees: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Billing Frequency
                          </label>
                          <select
                            value={d.billingFrequency}
                            onChange={(e) =>
                              updateDraft(d.serviceId, {
                                billingFrequency: e.target.value as BillingType,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          >
                            {Object.entries(BILLING_TYPE_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Start Date *
                          </label>
                          <input
                            type="date"
                            required
                            value={d.startDate}
                            onChange={(e) =>
                              updateDraft(d.serviceId, { startDate: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Due Date
                          </label>
                          <input
                            type="date"
                            value={d.dueDate}
                            onChange={(e) =>
                              updateDraft(d.serviceId, { dueDate: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            End Date
                          </label>
                          <input
                            type="date"
                            value={d.endDate}
                            onChange={(e) =>
                              updateDraft(d.serviceId, { endDate: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Manager
                          </label>
                          <select
                            value={d.assignedManagerId}
                            onChange={(e) =>
                              updateDraft(d.serviceId, {
                                assignedManagerId: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="">None</option>
                            {managers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Staff
                          </label>
                          <select
                            value={d.assignedStaffId}
                            onChange={(e) =>
                              updateDraft(d.serviceId, {
                                assignedStaffId: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="">None</option>
                            {staffList.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Status
                          </label>
                          <select
                            value={d.status}
                            onChange={(e) =>
                              updateDraft(d.serviceId, {
                                status: e.target.value as AssignmentStatus,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          >
                            {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDuplicate}
                  onChange={(e) => setAllowDuplicate(e.target.checked)}
                />
                <span>
                  Allow duplicate active assignment if a selected service is already active
                  for this client
                </span>
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assigning || drafts.length === 0}
                  className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 inline-flex items-center gap-2"
                >
                  {assigning && <Loader2 className="w-4 h-4 animate-spin" />}
                  Assign {drafts.length} Service(s)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteDoc)}
        title="Delete Document"
        message={`Delete "${deleteDoc?.title}"?`}
        loading={deleting}
        onConfirm={confirmDeleteDoc}
        onCancel={() => setDeleteDoc(null)}
      />

      <ConfirmModal
        open={Boolean(deleteAssign)}
        title="Remove Service Assignment"
        message={`Remove "${deleteAssign?.service?.name}" from ${client.name}?`}
        loading={deleting}
        onConfirm={confirmDeleteAssign}
        onCancel={() => setDeleteAssign(null)}
      />
    </div>
  );
}
