"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  History,
  Loader2,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DELIVERY_METHOD_LABELS,
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_STYLES,
  type DeliveryMethodType as DeliveryMethod,
  type DocumentStatusType as DocumentStatus,
} from "@/lib/document-constants";

interface AttachmentItem {
  id: string;
  category: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
}

interface InwardItem {
  id: string;
  registerNo: string;
  clientId: string;
  clientName: string;
  documentTitle: string;
  documentType: string;
  documentTypes?: string[];
  serviceId: string | null;
  serviceName: string | null;
  taskId: string | null;
  taskCode: string | null;
  receivedDate: string;
  receivedById: string;
  receivedByName: string;
  isReturnable: boolean;
  expectedReturnDate: string | null;
  actualReturnDate: string | null;
  status: DocumentStatus;
  remarks: string | null;
  attachments: AttachmentItem[];
  _count?: { outwardEntries: number; movements: number };
}

interface OutwardItem {
  id: string;
  outwardNo: string;
  inwardDocumentId: string | null;
  inwardDocument: { id: string; registerNo: string; documentTitle: string } | null;
  clientId: string;
  clientName: string;
  documentTitle: string;
  documentType: string;
  documentTypes?: string[];
  serviceId: string | null;
  serviceName: string | null;
  taskId: string | null;
  taskCode: string | null;
  deliveryDate: string;
  deliveryMethod: DeliveryMethod;
  deliveredById: string;
  deliveredByName: string;
  acknowledgementText: string | null;
  remarks: string | null;
  attachments: AttachmentItem[];
  _count?: { movements: number };
}

interface MovementItem {
  id: string;
  registerType: "INWARD" | "OUTWARD";
  action: string;
  description: string;
  performedByName: string | null;
  createdAt: string;
}

interface MetaClient {
  id: string;
  clientId: string;
  name: string;
}
interface MetaService {
  id: string;
  serviceId: string;
  name: string;
}
interface MetaTask {
  id: string;
  taskCode: string;
  title: string;
  clientId: string;
  serviceId: string;
}
interface MetaUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

async function parseJsonSafe(res: Response) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export function DocumentsClient({ currentUserId }: { currentUserId: string }) {
  const [activeTab, setActiveTab] = useState<"inward" | "outward" | "returnable">("inward");
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState("");

  const [summary, setSummary] = useState({
    inwardCount: 0,
    outwardCount: 0,
    pendingReturnsCount: 0,
    overdueCount: 0,
  });
  const [inwardDocs, setInwardDocs] = useState<InwardItem[]>([]);
  const [outwardDocs, setOutwardDocs] = useState<OutwardItem[]>([]);
  const [returnableOpen, setReturnableOpen] = useState<
    Array<{
      id: string;
      registerNo: string;
      clientId: string;
      clientName: string;
      documentTitle: string;
      documentType: string;
      serviceId: string | null;
      taskId: string | null;
      status: DocumentStatus;
      expectedReturnDate: string | null;
    }>
  >([]);

  // Meta & permissions
  const [clients, setClients] = useState<MetaClient[]>([]);
  const [services, setServices] = useState<MetaService[]>([]);
  const [tasks, setTasks] = useState<MetaTask[]>([]);
  const [users, setUsers] = useState<MetaUser[]>([]);
  const [documentTypes, setDocumentTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [perms, setPerms] = useState({
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canAddDocumentType: false,
  });

  // Filters
  const [search, setSearch] = useState("");
  const [clientIdFilter, setClientIdFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Inward modal
  const [showInwardModal, setShowInwardModal] = useState(false);
  const [inClientId, setInClientId] = useState("");
  const [inTypes, setInTypes] = useState<string[]>([]);
  const [showInTypeDropdown, setShowInTypeDropdown] = useState(false);
  const [inServiceId, setInServiceId] = useState("");
  const [inTaskId, setInTaskId] = useState("");
  const [inDate, setInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [inReceivedById, setInReceivedById] = useState(currentUserId);
  const [inReturnable, setInReturnable] = useState(false);
  const [inExpectedReturn, setInExpectedReturn] = useState("");
  const [inStatus, setInStatus] = useState<"WITH_US" | "PENDING">("WITH_US");
  const [inRemarks, setInRemarks] = useState("");
  const [inFile, setInFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  // Outward modal
  const [showOutwardModal, setShowOutwardModal] = useState(false);
  const [outInwardId, setOutInwardId] = useState("");
  const [outClientId, setOutClientId] = useState("");
  const [outType, setOutType] = useState("");
  const [outServiceId, setOutServiceId] = useState("");
  const [outTaskId, setOutTaskId] = useState("");
  const [outDate, setOutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [outMethod, setOutMethod] = useState<DeliveryMethod>("HAND_DELIVERY");
  const [outDeliveredById, setOutDeliveredById] = useState(currentUserId);
  const [outAckText, setOutAckText] = useState("");
  const [outRemarks, setOutRemarks] = useState("");
  const [outDocFile, setOutDocFile] = useState<File | null>(null);
  const [outAckFile, setOutAckFile] = useState<File | null>(null);

  // Add New Document Type modal
  const [showDocTypeModal, setShowDocTypeModal] = useState(false);
  const [newDocTypeName, setNewDocTypeName] = useState("");
  const [savingDocType, setSavingDocType] = useState(false);
  const [docTypeError, setDocTypeError] = useState("");

  // History / Detail modal
  const [detailModal, setDetailModal] = useState<{
    registerType: "INWARD" | "OUTWARD";
    id: string;
    code: string;
    title: string;
    documentTypes?: string[];
    status?: DocumentStatus;
    clientName: string;
    attachments: AttachmentItem[];
    movements: MovementItem[];
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const reload = useCallback(() => setRefreshTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/documents/meta", { cache: "no-store" })
      .then((r) => (r.ok ? parseJsonSafe(r) : null))
      .then((d) => {
        if (!d || cancelled) return;
        setClients(d.clients ?? []);
        setServices(d.services ?? []);
        setTasks(d.tasks ?? []);
        setUsers(d.users ?? []);
        const types: Array<{ id: string; name: string }> = d.documentTypes ?? [];
        setDocumentTypes(types);
        if (types.length > 0) {
          setInTypes((prev) => (prev.length > 0 ? prev : [types[0].name]));
          setOutType((prev) => prev || types[0].name);
        }
        if (d.permissions) {
          setPerms({
            canCreate: Boolean(d.permissions.canCreate),
            canEdit: Boolean(d.permissions.canEdit),
            canDelete: Boolean(d.permissions.canDelete),
            canAddDocumentType: Boolean(d.permissions.canAddDocumentType),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (clientIdFilter) params.set("clientId", clientIdFilter);
    if (statusFilter) params.set("status", statusFilter);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);

    fetch(`/api/documents?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await parseJsonSafe(res);
        if (!res.ok) throw new Error(data.error || `Failed to load documents (HTTP ${res.status}).`);
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setSummary(
          data.summary ?? {
            inwardCount: 0,
            outwardCount: 0,
            pendingReturnsCount: 0,
            overdueCount: 0,
          }
        );
        setInwardDocs(data.inwardDocuments ?? []);
        setOutwardDocs(data.outwardDocuments ?? []);
        setReturnableOpen(data.returnableOpen ?? []);
        setError("");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load documents.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [search, clientIdFilter, statusFilter, dateFrom, dateTo, refreshTick]);

  function openInwardModal() {
    setModalError("");
    setInClientId(clients[0]?.id ?? "");
    setInTypes(documentTypes[0] ? [documentTypes[0].name] : []);
    setShowInTypeDropdown(false);
    setInServiceId("");
    setInTaskId("");
    setInDate(new Date().toISOString().slice(0, 10));
    setInReceivedById(currentUserId);
    setInReturnable(false);
    setInExpectedReturn("");
    setInStatus("WITH_US");
    setInRemarks("");
    setInFile(null);
    setShowInwardModal(true);
  }

  function openOutwardModal(prefillInward?: {
    id: string;
    clientId: string;
    documentTitle: string;
    documentType: string;
    serviceId: string | null;
    taskId: string | null;
  }) {
    setModalError("");
    if (prefillInward) {
      setOutInwardId(prefillInward.id);
      setOutClientId(prefillInward.clientId);
      setOutType(prefillInward.documentType);
      setOutServiceId(prefillInward.serviceId ?? "");
      setOutTaskId(prefillInward.taskId ?? "");
    } else {
      setOutInwardId("");
      setOutClientId(clients[0]?.id ?? "");
      setOutType(documentTypes[0]?.name ?? "");
      setOutServiceId("");
      setOutTaskId("");
    }
    setOutDate(new Date().toISOString().slice(0, 10));
    setOutMethod("HAND_DELIVERY");
    setOutDeliveredById(currentUserId);
    setOutAckText("");
    setOutRemarks("");
    setOutDocFile(null);
    setOutAckFile(null);
    setShowOutwardModal(true);
  }

  function handleSelectLinkedInward(inwardId: string) {
    setOutInwardId(inwardId);
    const match = returnableOpen.find((d) => d.id === inwardId);
    if (match) {
      setOutClientId(match.clientId);
      setOutType(match.documentType);
      setOutServiceId(match.serviceId ?? "");
      setOutTaskId(match.taskId ?? "");
    }
  }

  async function handleCreateInward(e: React.FormEvent) {
    e.preventDefault();
    if (inTypes.length === 0) {
      setModalError("Please select at least one document type.");
      return;
    }
    setSaving(true);
    setModalError("");
    try {
      const fd = new FormData();
      fd.append("registerType", "INWARD");
      fd.append("clientId", inClientId);
      fd.append("documentTypes", JSON.stringify(inTypes));
      fd.append("documentType", inTypes.join(", "));
      if (inServiceId) fd.append("serviceId", inServiceId);
      if (inTaskId) fd.append("taskId", inTaskId);
      fd.append("receivedDate", inDate);
      fd.append("receivedById", inReceivedById);
      fd.append("isReturnable", String(inReturnable));
      if (inReturnable && inExpectedReturn) fd.append("expectedReturnDate", inExpectedReturn);
      fd.append("status", inStatus);
      if (inRemarks) fd.append("remarks", inRemarks);
      if (inFile) fd.append("attachment", inFile);

      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setModalError(data.error || `Failed to record inward document (HTTP ${res.status}).`);
        return;
      }
      setShowInwardModal(false);
      setActiveTab("inward");
      reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateOutward(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setModalError("");
    try {
      const fd = new FormData();
      fd.append("registerType", "OUTWARD");
      if (outInwardId) fd.append("inwardDocumentId", outInwardId);
      fd.append("clientId", outClientId);
      fd.append("documentType", outType);
      if (outServiceId) fd.append("serviceId", outServiceId);
      if (outTaskId) fd.append("taskId", outTaskId);
      fd.append("deliveryDate", outDate);
      fd.append("deliveryMethod", outMethod);
      fd.append("deliveredById", outDeliveredById);
      if (outAckText) fd.append("acknowledgementText", outAckText);
      if (outRemarks) fd.append("remarks", outRemarks);
      if (outDocFile) fd.append("attachment", outDocFile);
      if (outAckFile) fd.append("acknowledgementFile", outAckFile);

      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setModalError(data.error || `Failed to record outward document (HTTP ${res.status}).`);
        return;
      }
      setShowOutwardModal(false);
      setActiveTab("outward");
      reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(
    docId: string,
    nextStatus: DocumentStatus,
    currentStatus?: DocumentStatus
  ) {
    if (currentStatus && nextStatus === currentStatus) return;
    setUpdatingStatusId(docId);
    setError("");
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registerType: "INWARD",
          status: nextStatus,
          ...(nextStatus === "RETURNED"
            ? { actualReturnDate: new Date().toISOString().slice(0, 10) }
            : {}),
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setError(data.error || `Failed to update status (HTTP ${res.status}).`);
        return;
      }
      reload();
      if (detailModal && detailModal.id === docId && detailModal.registerType === "INWARD") {
        await openHistoryModal(docId, "INWARD");
      }
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function markReturned(doc: InwardItem) {
    const res = await fetch(`/api/documents/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        registerType: "INWARD",
        status: "RETURNED",
        actualReturnDate: new Date().toISOString().slice(0, 10),
      }),
    });
    if (res.ok) reload();
    await handleStatusChange(doc.id, "RETURNED", doc.status);
  }

  async function handleCreateDocumentType(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newDocTypeName.trim();
    if (!trimmed) {
      setDocTypeError("Document type name is required.");
      return;
    }
    setSavingDocType(true);
    setDocTypeError("");
    try {
      const res = await fetch("/api/document-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        setDocTypeError(data.error || "Failed to add document type.");
        return;
      }
      const created = data.documentType as { id: string; name: string };
      setDocumentTypes((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setInTypes((prev) =>
        prev.includes(created.name) ? prev : [...prev, created.name]
      );
      setNewDocTypeName("");
      setShowDocTypeModal(false);
    } finally {
      setSavingDocType(false);
    }
  }

  async function handleDelete(id: string, type: "INWARD" | "OUTWARD") {
    if (!confirm("Are you sure you want to delete this document record?")) return;
    const res = await fetch(`/api/documents/${id}?type=${type}`, { method: "DELETE" });
    if (res.ok) reload();
  }

  async function openHistoryModal(id: string, type: "INWARD" | "OUTWARD") {
    setDetailLoading(true);
    setDetailModal({
      registerType: type,
      id,
      code: "",
      title: "",
      clientName: "",
      attachments: [],
      movements: [],
    });
    try {
      const res = await fetch(`/api/documents/${id}?type=${type}`, { cache: "no-store" });
      if (res.ok) {
        const data = await parseJsonSafe(res);
        const doc = data.document;
        if (!doc) return;
        setDetailModal({
          registerType: type,
          id: doc.id,
          code: type === "INWARD" ? doc.registerNo : doc.outwardNo,
          title: doc.documentTitle,
          documentTypes:
            Array.isArray(doc.documentTypes) && doc.documentTypes.length > 0
              ? doc.documentTypes
              : doc.documentType
              ? [doc.documentType]
              : [],
          status: type === "INWARD" ? (doc.status as DocumentStatus) : undefined,
          clientName: doc.clientName,
          attachments: doc.attachments ?? [],
          movements: doc.movements ?? [],
        });
      }
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleExtraUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    category: "DOCUMENT" | "ACKNOWLEDGEMENT"
  ) {
    const file = e.target.files?.[0];
    if (!file || !detailModal) return;
    setUploadingExtra(true);
    try {
      const fd = new FormData();
      fd.append("registerType", detailModal.registerType);
      fd.append("category", category);
      fd.append("file", file);
      const res = await fetch(`/api/documents/${detailModal.id}`, {
        method: "PATCH",
        body: fd,
      });
      if (res.ok) {
        await openHistoryModal(detailModal.id, detailModal.registerType);
        reload();
      }
    } finally {
      setUploadingExtra(false);
      e.target.value = "";
    }
  }

  const returnableList = inwardDocs.filter((d) => d.isReturnable);

  const inwardFilteredTasks = inClientId
    ? tasks.filter((t) => t.clientId === inClientId)
    : tasks;
  const outwardFilteredTasks = outClientId
    ? tasks.filter((t) => t.clientId === outClientId)
    : tasks;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Inward & Outward Document Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track client documents received, outward dispatches, returnable originals, and movement history.
          </p>
        </div>
        {perms.canCreate && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openInwardModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-4 h-4" />
              Inward Entry
            </button>
            <button
              type="button"
              onClick={() => openOutwardModal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
            >
              <ArrowUpRight className="w-4 h-4" />
              Outward Entry
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {error}
        </div>
      )}

      {/* Dashboard Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab("inward");
            setStatusFilter("");
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Inward Documents</span>
            <span className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.inwardCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("outward");
            setStatusFilter("");
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Outward Dispatches</span>
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.outwardCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("returnable");
            setStatusFilter("");
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-amber-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Pending Returns</span>
            <span className="p-2 rounded-lg bg-amber-50 text-amber-600">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.pendingReturnsCount}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("returnable");
            setStatusFilter("OVERDUE");
          }}
          className="text-left bg-white p-4 rounded-xl border border-slate-200 hover:border-rose-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase">Overdue Returns</span>
            <span className="p-2 rounded-lg bg-rose-50 text-rose-600">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold text-rose-600 mt-2">{summary.overdueCount}</p>
        </button>
      </div>

      {/* Filters & Register Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            {(
              [
                { key: "inward", label: `Inward Register (${inwardDocs.length})` },
                { key: "outward", label: `Outward Register (${outwardDocs.length})` },
                { key: "returnable", label: `Returnable Documents (${returnableList.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === tab.key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search document, code, client..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300"
            />
          </div>
          <select
            value={clientIdFilter}
            onChange={(e) => setClientIdFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            disabled={activeTab === "outward"}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 disabled:bg-slate-100"
          >
            <option value="">All Statuses</option>
            {Object.entries(DOCUMENT_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="From Date"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="To Date"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300"
          />
        </div>
      </div>

      {/* Register Tables */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading registers...
          </div>
        ) : activeTab === "outward" ? (
          outwardDocs.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              No outward document records found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Outward No.</th>
                    <th className="py-3 px-4">Document & Type</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Delivery Date & Method</th>
                    <th className="py-3 px-4">Delivered By</th>
                    <th className="py-3 px-4">Acknowledgement</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {outwardDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {doc.outwardNo}
                        {doc.inwardDocument && (
                          <div className="text-[11px] font-sans text-indigo-600 font-normal">
                            Ref: {doc.inwardDocument.registerNo}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{doc.documentTitle}</div>
                        <div className="text-xs text-slate-500">{doc.documentType}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{doc.clientName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <div>{new Date(doc.deliveryDate).toLocaleDateString()}</div>
                        <div className="text-slate-500">
                          {DELIVERY_METHOD_LABELS[doc.deliveryMethod]}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{doc.deliveredByName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {doc.acknowledgementText ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {doc.acknowledgementText}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {doc.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {doc.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={`/api/documents/files/${att.id}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 text-[11px]"
                              >
                                <Download className="w-3 h-3" />
                                {att.category === "ACKNOWLEDGEMENT" ? "Ack" : "File"}
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openHistoryModal(doc.id, "OUTWARD")}
                          className="p-1.5 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 mr-1"
                          title="Movement History & Files"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {perms.canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id, "OUTWARD")}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          (() => {
            const rows = activeTab === "returnable" ? returnableList : inwardDocs;
            if (rows.length === 0) {
              return (
                <div className="p-10 text-center text-slate-500 text-sm">
                  No inward document records found.
                </div>
              );
            }
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Inward No.</th>
                      <th className="py-3 px-4">Document & Type</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Service / Task</th>
                      <th className="py-3 px-4">Received</th>
                      <th className="py-3 px-4">Returnable</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rows.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {doc.registerNo}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{doc.documentTitle}</div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {(doc.documentTypes && doc.documentTypes.length > 0
                              ? doc.documentTypes
                              : [doc.documentType]
                            ).map((dt) => (
                              <span
                                key={dt}
                                className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium"
                              >
                                {dt}
                              </span>
                            ))}
                          </div>
                          {doc.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {doc.attachments.map((att) => (
                                <a
                                  key={att.id}
                                  href={`/api/documents/files/${att.id}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 text-[11px]"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  {att.fileName}
                                </a>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700">{doc.clientName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{doc.serviceName || "—"}</div>
                          {doc.taskCode && (
                            <div className="font-mono text-[11px] text-indigo-600">
                              {doc.taskCode}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          <div>{new Date(doc.receivedDate).toLocaleDateString()}</div>
                          <div className="text-slate-500">By {doc.receivedByName}</div>
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {doc.isReturnable ? (
                            <div>
                              <span className="font-semibold text-amber-700">Yes</span>
                              {doc.expectedReturnDate && (
                                <div className="text-slate-500">
                                  Due: {new Date(doc.expectedReturnDate).toLocaleDateString()}
                                </div>
                              )}
                              {doc.actualReturnDate && (
                                <div className="text-emerald-700">
                                  Returned: {new Date(doc.actualReturnDate).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">No</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                              DOCUMENT_STATUS_STYLES[doc.status]
                            }`}
                          >
                            {DOCUMENT_STATUS_LABELS[doc.status]}
                          </span>
                          {perms.canEdit ? (
                            <div className="inline-flex items-center gap-1.5">
                              <select
                                value={doc.status}
                                disabled={updatingStatusId === doc.id}
                                onChange={(e) =>
                                  handleStatusChange(
                                    doc.id,
                                    e.target.value as DocumentStatus,
                                    doc.status
                                  )
                                }
                                aria-label={`Change status for ${doc.registerNo}`}
                                className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 ${
                                  DOCUMENT_STATUS_STYLES[doc.status]
                                }`}
                              >
                                {Object.entries(DOCUMENT_STATUS_LABELS).map(([key, label]) => (
                                  <option key={key} value={key} className="bg-white text-slate-900">
                                    {label}
                                  </option>
                                ))}
                              </select>
                              {updatingStatusId === doc.id && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                              )}
                            </div>
                          ) : (
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                DOCUMENT_STATUS_STYLES[doc.status]
                              }`}
                            >
                              {DOCUMENT_STATUS_LABELS[doc.status]}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {doc.isReturnable && doc.status !== "RETURNED" && perms.canCreate && (
                            <button
                              type="button"
                              onClick={() => openOutwardModal(doc)}
                              className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium mr-1"
                              title="Send via Outward Register"
                            >
                              Return
                            </button>
                          )}
                          {doc.isReturnable && doc.status !== "RETURNED" && perms.canEdit && (
                            <button
                              type="button"
                              onClick={() => markReturned(doc)}
                              className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50 mr-1"
                              title="Mark Returned Now"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openHistoryModal(doc.id, "INWARD")}
                            className="p-1.5 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 mr-1"
                            title="Movement History & Files"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {perms.canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(doc.id, "INWARD")}
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        )}
      </div>

      {/* Create Inward Modal */}
      {showInwardModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Record Inward Document</h2>
              <button type="button" onClick={() => setShowInwardModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateInward} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {modalError}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client *
                  </label>
                  <select
                    required
                    value={inClientId}
                    onChange={(e) => {
                      setInClientId(e.target.value);
                      setInTaskId("");
                    }}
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
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Type *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInTypeDropdown((v) => !v)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white flex items-center justify-between gap-2 text-left"
                  >
                    <span className="flex flex-wrap gap-1 flex-1 min-w-0">
                      {inTypes.length === 0 ? (
                        <span className="text-slate-400">Select document types</span>
                      ) : (
                        inTypes.map((dt) => (
                          <span
                            key={dt}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium"
                          >
                            {dt}
                          </span>
                        ))
                      )}
                    </span>
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                  {showInTypeDropdown && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                      <div className="p-1.5 space-y-0.5">
                        {documentTypes.map((dt) => {
                          const checked = inTypes.includes(dt.name);
                          return (
                            <label
                              key={dt.id}
                              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded hover:bg-slate-50 cursor-pointer text-sm text-slate-800"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setInTypes((prev) =>
                                    checked
                                      ? prev.filter((item) => item !== dt.name)
                                      : [...prev, dt.name]
                                  )
                                }
                                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span>{dt.name}</span>
                            </label>
                          );
                        })}
                      </div>
                      {perms.canAddDocumentType && (
                        <div className="border-t border-slate-200 p-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setShowInTypeDropdown(false);
                              setNewDocTypeName("");
                              setDocTypeError("");
                              setShowDocTypeModal(true);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded text-xs font-semibold text-indigo-600 hover:bg-indigo-50 flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add New Document Type
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Related Service (Optional)
                  </label>
                  <select
                    value={inServiceId}
                    onChange={(e) => setInServiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">None</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Related Task (Optional)
                  </label>
                  <select
                    value={inTaskId}
                    onChange={(e) => setInTaskId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">None</option>
                    {inwardFilteredTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.taskCode} — {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Received Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={inDate}
                    onChange={(e) => setInDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Received By *
                  </label>
                  <select
                    required
                    value={inReceivedById}
                    onChange={(e) => setInReceivedById(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={inStatus}
                    onChange={(e) => setInStatus(e.target.value as "WITH_US" | "PENDING")}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="WITH_US">With Us</option>
                    <option value="PENDING">Pending</option>
                  </select>
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inReturnable}
                    onChange={(e) => setInReturnable(e.target.checked)}
                  />
                  Returnable Document (original retained by CA office to be returned to client)
                </label>
                {inReturnable && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expected Return Date
                    </label>
                    <input
                      type="date"
                      value={inExpectedReturn}
                      onChange={(e) => setInExpectedReturn(e.target.value)}
                      className="w-full sm:w-64 px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Attachment (Optional, max 10 MB)
                </label>
                <input
                  type="file"
                  onChange={(e) => setInFile(e.target.files?.[0] ?? null)}
                  className="text-xs text-slate-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={inRemarks}
                  onChange={(e) => setInRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInwardModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Inward Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Outward Modal */}
      {showOutwardModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Record Outward Dispatch</h2>
              <button type="button" onClick={() => setShowOutwardModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateOutward} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {modalError}
                </div>
              )}
              {returnableOpen.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Returnable Inward Document (Optional — auto-marks as Returned)
                  </label>
                  <select
                    value={outInwardId}
                    onChange={(e) => handleSelectLinkedInward(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">Standalone outward dispatch (not linked)</option>
                    {returnableOpen.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.registerNo} — {d.documentTitle} ({d.clientName})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client *
                  </label>
                  <select
                    required
                    value={outClientId}
                    onChange={(e) => {
                      setOutClientId(e.target.value);
                      setOutTaskId("");
                    }}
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
                    Document Type *
                  </label>
                  <select
                    required
                    value={outType}
                    onChange={(e) => setOutType(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">Select document type</option>
                    {outType && !documentTypes.some((dt) => dt.name === outType) && (
                      <option value={outType}>{outType}</option>
                    )}
                    {documentTypes.map((dt) => (
                      <option key={dt.id} value={dt.name}>
                        {dt.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Related Service (Optional)
                  </label>
                  <select
                    value={outServiceId}
                    onChange={(e) => setOutServiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">None</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Related Task (Optional)
                  </label>
                  <select
                    value={outTaskId}
                    onChange={(e) => setOutTaskId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    <option value="">None</option>
                    {outwardFilteredTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.taskCode} — {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Method *
                  </label>
                  <select
                    value={outMethod}
                    onChange={(e) => setOutMethod(e.target.value as DeliveryMethod)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {Object.entries(DELIVERY_METHOD_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivered By *
                  </label>
                  <select
                    required
                    value={outDeliveredById}
                    onChange={(e) => setOutDeliveredById(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Client Acknowledgement / Signature Name
                </label>
                <input
                  value={outAckText}
                  onChange={(e) => setOutAckText(e.target.value)}
                  placeholder="e.g. Received by Mr. Rahul Shah (Signed)"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Document Attachment (Optional)
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setOutDocFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Acknowledgement / Signature Scan (Optional)
                  </label>
                  <input
                    type="file"
                    onChange={(e) => setOutAckFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={outRemarks}
                  onChange={(e) => setOutRemarks(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOutwardModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Outward Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add New Document Type Modal */}
      {showDocTypeModal && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Add New Document Type
              </h2>
              <button type="button" onClick={() => setShowDocTypeModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateDocumentType} className="p-6 space-y-4">
              {docTypeError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {docTypeError}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Document Type Name *
                </label>
                <input
                  required
                  autoFocus
                  value={newDocTypeName}
                  onChange={(e) => setNewDocTypeName(e.target.value)}
                  placeholder="e.g. Partnership Deed"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDocTypeModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDocType}
                  className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingDocType ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Movement History & Attachments Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Movement History {detailModal.code ? `(${detailModal.code})` : ""}
                </h2>
                {detailModal.title && (
                  <p className="text-xs text-slate-500">
                    {detailModal.title} — {detailModal.clientName}
                  </p>
                )}
                {detailModal.documentTypes && detailModal.documentTypes.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {detailModal.documentTypes.map((dt) => (
                      <span
                        key={dt}
                        className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-medium"
                      >
                        {dt}
                      </span>
                    ))}
                  </div>
                )}
                {detailModal.registerType === "INWARD" && detailModal.status && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Status:</span>
                    {perms.canEdit ? (
                      <div className="inline-flex items-center gap-1.5">
                        <select
                          value={detailModal.status}
                          disabled={updatingStatusId === detailModal.id}
                          onChange={(e) =>
                            handleStatusChange(
                              detailModal.id,
                              e.target.value as DocumentStatus,
                              detailModal.status
                            )
                          }
                          aria-label="Change document status"
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 ${
                            DOCUMENT_STATUS_STYLES[detailModal.status]
                          }`}
                        >
                          {Object.entries(DOCUMENT_STATUS_LABELS).map(([key, label]) => (
                            <option key={key} value={key} className="bg-white text-slate-900">
                              {label}
                            </option>
                          ))}
                        </select>
                        {updatingStatusId === detailModal.id && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                        )}
                      </div>
                    ) : (
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          DOCUMENT_STATUS_STYLES[detailModal.status]
                        }`}
                      >
                        {DOCUMENT_STATUS_LABELS[detailModal.status]}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => setDetailModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              {detailLoading ? (
                <div className="py-8 flex items-center justify-center text-slate-500 text-sm gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading history...
                </div>
              ) : (
                <>
                  {/* Attachments */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-slate-700 uppercase">
                        Attachments ({detailModal.attachments.length})
                      </h3>
                      {perms.canEdit && (
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
                            <Upload className="w-3 h-3" />
                            {uploadingExtra ? "Uploading..." : "Add File"}
                            <input
                              type="file"
                              className="hidden"
                              disabled={uploadingExtra}
                              onChange={(e) => handleExtraUpload(e, "DOCUMENT")}
                            />
                          </label>
                          {detailModal.registerType === "OUTWARD" && (
                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-xs font-medium text-emerald-700 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              Add Ack
                              <input
                                type="file"
                                className="hidden"
                                disabled={uploadingExtra}
                                onChange={(e) => handleExtraUpload(e, "ACKNOWLEDGEMENT")}
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                    {detailModal.attachments.length === 0 ? (
                      <p className="text-xs text-slate-400">No attachments uploaded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detailModal.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={`/api/documents/files/${att.id}`}
                            className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs"
                          >
                            <span className="flex items-center gap-2 font-medium text-slate-800">
                              <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                              {att.fileName}
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-slate-600">
                                {att.category}
                              </span>
                            </span>
                            <Download className="w-3.5 h-3.5 text-slate-500" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Movement Timeline */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-700 uppercase">
                      Movement Timeline ({detailModal.movements.length})
                    </h3>
                    {detailModal.movements.length === 0 ? (
                      <p className="text-xs text-slate-400">No movement logs recorded.</p>
                    ) : (
                      <div className="space-y-2 border-l-2 border-slate-200 pl-3 ml-1">
                        {detailModal.movements.map((m) => (
                          <div key={m.id} className="text-xs space-y-0.5">
                            <div className="font-semibold text-slate-800">{m.description}</div>
                            <div className="text-slate-400">
                              {m.performedByName || "System"} •{" "}
                              {new Date(m.createdAt).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
