"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Printer,
  Search,
  Building2,
  Receipt,
  FileText,
  Wallet,
  Scale,
  Users,
  Download,
  X,
  Trash2,
} from "lucide-react";
import {
  formatINR,
  getFinancialYearForDate,
  getRecentFinancialYears,
  INVOICE_STATUS_LABELS,
  PAYMENT_MODE_LABELS,
} from "@/lib/financial-constants";

interface BillingEntity {
  id: string;
  name: string;
  code: string;
  isDefault: boolean;
}

interface ClientOption {
  id: string;
  clientId: string;
  name: string;
}

interface ServiceOption {
  id: string;
  name: string;
  defaultFees: number;
  categoryName?: string;
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  invoiceType: string;
  isDirectBill: boolean;
  financialYear: string;
  invoiceDate: string;
  dueDate: string;
  clientId: string;
  clientName: string;
  taskCode: string | null;
  segment: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: string;
  billingEntity: { id: string; name: string; code: string };
}

interface ReceiptRow {
  id: string;
  receiptNumber: string;
  receiptDate: string;
  clientName: string;
  receiptType: string;
  paymentMode: string;
  amountReceived: number;
  tdsAmount: number;
  discountAllowed: number;
  totalSettlement: number;
  referenceNo: string | null;
  billingEntity: { id: string; name: string };
}

interface NoteRow {
  id: string;
  noteNumber: string;
  noteType: "DEBIT_NOTE" | "CREDIT_NOTE";
  noteDate: string;
  clientName: string;
  segment: string;
  amountExclTax: number;
  taxAmount: number;
  totalAmount: number;
  reason: string;
  invoice: { invoiceNumber: string } | null;
  billingEntity: { name: string };
}

interface UnappliedAdvanceRow {
  sourceType: "RECEIPT" | "OPENING";
  id: string;
  referenceNo: string;
  date: string;
  clientId: string;
  clientName: string;
  billingEntityName: string;
  totalAmount: number;
  settledAmount: number;
  unappliedAmount: number;
}

interface OpeningBalanceRow {
  id: string;
  financialYear: string;
  balanceType: string;
  clientId: string;
  clientName: string;
  amount: string | number;
  asOfDate: string;
  referenceNo: string | null;
  billingEntity: { name: string };
}

interface ClientGroupRow {
  id: string;
  name: string;
  code: string;
  members: Array<{ clientId: string; clientName: string }>;
}

type ActiveTab =
  | "invoices"
  | "receipts"
  | "notes"
  | "advances"
  | "openings"
  | "entities"
  | "groups";

export function InvoicesClient({
  canCreate,
}: {
  canCreate: boolean;
  canEdit: boolean;
}) {
  const fyOptions = useMemo(() => getRecentFinancialYears(5), []);
  const [tab, setTab] = useState<ActiveTab>("invoices");
  const [financialYear, setFinancialYear] = useState(getFinancialYearForDate(new Date()));
  const [billingEntityId, setBillingEntityId] = useState("");
  const [clientId, setClientId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [entities, setEntities] = useState<BillingEntity[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [advances, setAdvances] = useState<UnappliedAdvanceRow[]>([]);
  const [openings, setOpenings] = useState<OpeningBalanceRow[]>([]);
  const [groups, setGroups] = useState<ClientGroupRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Modals
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [showEntityModal, setShowEntityModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);

  // Create Invoice Form
  const [invEntityId, setInvEntityId] = useState("");
  const [invClientId, setInvClientId] = useState("");
  const [invDate, setInvDate] = useState(new Date().toISOString().slice(0, 10));
  const [invDueDate, setInvDueDate] = useState(
    new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  );
  const [invDirect, setInvDirect] = useState(false);
  const [invSegment, setInvSegment] = useState("General");
  const [invInterState, setInvInterState] = useState(false);
  const [invDiscount, setInvDiscount] = useState(0);
  const [invNotes, setInvNotes] = useState("");
  const [invItems, setInvItems] = useState([
    { serviceId: "", serviceName: "", sacCode: "998221", quantity: 1, rate: 0, discountAmount: 0, gstRate: 18 },
  ]);

  // Create Receipt Form
  const [rcpEntityId, setRcpEntityId] = useState("");
  const [rcpClientId, setRcpClientId] = useState("");
  const [rcpDate, setRcpDate] = useState(new Date().toISOString().slice(0, 10));
  const [rcpType, setRcpType] = useState<
    "INVOICE_RECEIPT" | "DIRECT_RECEIPT" | "BILLLESS_OPENING_RECEIPT" | "ADVANCE_RECEIPT"
  >("INVOICE_RECEIPT");
  const [rcpMode, setRcpMode] = useState("BANK_TRANSFER");
  const [rcpAmount, setRcpAmount] = useState(0);
  const [rcpTds, setRcpTds] = useState(0);
  const [rcpDiscount, setRcpDiscount] = useState(0);
  const [rcpInvoiceId, setRcpInvoiceId] = useState("");
  const [rcpOpeningId, setRcpOpeningId] = useState("");
  const [rcpRef, setRcpRef] = useState("");

  // Create Note Form
  const [noteEntityId, setNoteEntityId] = useState("");
  const [noteType, setNoteType] = useState<"DEBIT_NOTE" | "CREDIT_NOTE">("CREDIT_NOTE");
  const [noteDate, setNoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [noteClientId, setNoteClientId] = useState("");
  const [noteInvoiceId, setNoteInvoiceId] = useState("");
  const [noteAmount, setNoteAmount] = useState(0);
  const [noteGst, setNoteGst] = useState(18);
  const [noteReason, setNoteReason] = useState("");

  // Settle Advance Form
  const [adjDate, setAdjDate] = useState(new Date().toISOString().slice(0, 10));
  const [adjAdvanceKey, setAdjAdvanceKey] = useState("");
  const [adjInvoiceId, setAdjInvoiceId] = useState("");
  const [adjAmount, setAdjAmount] = useState(0);

  // Opening Balance Form
  const [obEntityId, setObEntityId] = useState("");
  const [obClientId, setObClientId] = useState("");
  const [obType, setObType] = useState<"INVOICED_DUE" | "BILLLESS_DUE" | "ADVANCE_RECEIPT">("INVOICED_DUE");
  const [obAmount, setObAmount] = useState(0);
  const [obDate, setObDate] = useState(new Date().toISOString().slice(0, 10));
  const [obRef, setObRef] = useState("");

  // Entity Form
  const [entName, setEntName] = useState("");
  const [entCode, setEntCode] = useState("");
  const [entGstin, setEntGstin] = useState("");
  const [entState, setEntState] = useState("");

  // Group Form
  const [grpName, setGrpName] = useState("");
  const [grpCode, setGrpCode] = useState("");
  const [grpClients, setGrpClients] = useState<string[]>([]);

  const loadMeta = useCallback(async () => {
    const [entRes, cliRes, svcRes] = await Promise.all([
      fetch("/api/financial/billing-entities"),
      fetch("/api/clients?limit=100"),
      fetch("/api/services?limit=100"),
    ]);
    if (entRes.ok) {
      const d = await entRes.json();
      setEntities(d.billingEntities || []);
      const defId = d.billingEntities?.[0]?.id || "";
      setInvEntityId((prev) => prev || defId);
      setRcpEntityId((prev) => prev || defId);
      setNoteEntityId((prev) => prev || defId);
      setObEntityId((prev) => prev || defId);
    }
    if (cliRes.ok) {
      const d = await cliRes.json();
      setClients(d.clients || []);
    }
    if (svcRes.ok) {
      const d = await svcRes.json();
      setServices(d.services || []);
    }
  }, []);

  const loadActiveData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (financialYear) qs.set("financialYear", financialYear);
      if (billingEntityId) qs.set("billingEntityId", billingEntityId);
      if (clientId) qs.set("clientId", clientId);
      if (statusFilter) qs.set("status", statusFilter);
      if (search) qs.set("search", search);
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);
      qs.set("page", String(page));

      const [invRes, rcpRes, noteRes, advRes, obRes, grpRes] = await Promise.all([
        fetch(`/api/invoices?${qs.toString()}`),
        fetch(`/api/financial/receipts?${qs.toString()}`),
        fetch(`/api/financial/notes?${qs.toString()}`),
        fetch(`/api/financial/advances${clientId ? `?clientId=${clientId}` : ""}`),
        fetch(`/api/financial/opening-balances?${qs.toString()}`),
        fetch("/api/financial/client-groups"),
      ]);

      if (invRes.ok) {
        const d = await invRes.json();
        setInvoices(d.invoices || []);
        setTotalPages(d.pagination?.totalPages || 1);
      }
      if (rcpRes.ok) setReceipts((await rcpRes.json()).receipts || []);
      if (noteRes.ok) setNotes((await noteRes.json()).notes || []);
      if (advRes.ok) setAdvances((await advRes.json()).unappliedAdvances || []);
      if (obRes.ok) setOpenings((await obRes.json()).openingBalances || []);
      if (grpRes.ok) setGroups((await grpRes.json()).clientGroups || []);
    } finally {
      setLoading(false);
    }
  }, [financialYear, billingEntityId, clientId, statusFilter, search, dateFrom, dateTo, page]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadActiveData();
  }, [loadActiveData]);

  async function handleCreateInvoice(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEntityId: invEntityId,
        clientId: invClientId,
        invoiceDate: invDate,
        dueDate: invDueDate,
        isDirectBill: invDirect,
        invoiceType: invDirect ? "DIRECT_BILL" : "TAX_INVOICE",
        segment: invSegment,
        isInterState: invInterState,
        invoiceDiscount: Number(invDiscount),
        notes: invNotes,
        items: invItems.map((it) => ({
          ...it,
          quantity: Number(it.quantity),
          rate: Number(it.rate),
          discountAmount: Number(it.discountAmount),
          gstRate: Number(it.gstRate),
        })),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to create invoice" });
      return;
    }
    setBanner({ type: "ok", text: `Invoice ${d.invoice.invoiceNumber} created.` });
    setShowInvoiceModal(false);
    loadActiveData();
  }

  async function handleCreateReceipt(e: React.FormEvent) {
    e.preventDefault();
    const allocations = [];
    if (rcpType === "INVOICE_RECEIPT" && rcpInvoiceId) {
      allocations.push({
        invoiceId: rcpInvoiceId,
        allocatedAmount: Number(rcpAmount),
        tdsAllocated: Number(rcpTds),
        discountAllocated: Number(rcpDiscount),
      });
    } else if (rcpType === "BILLLESS_OPENING_RECEIPT" && rcpOpeningId) {
      allocations.push({
        openingBalanceId: rcpOpeningId,
        allocatedAmount: Number(rcpAmount),
        tdsAllocated: Number(rcpTds),
        discountAllocated: Number(rcpDiscount),
      });
    }
    const res = await fetch("/api/financial/receipts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEntityId: rcpEntityId,
        clientId: rcpClientId,
        receiptDate: rcpDate,
        receiptType: rcpType,
        paymentMode: rcpMode,
        amountReceived: Number(rcpAmount),
        tdsAmount: Number(rcpTds),
        discountAllowed: Number(rcpDiscount),
        referenceNo: rcpRef,
        allocations,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to record receipt" });
      return;
    }
    setBanner({ type: "ok", text: `Receipt ${d.receipt.receiptNumber} recorded.` });
    setShowReceiptModal(false);
    loadActiveData();
  }

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEntityId: noteEntityId,
        noteType,
        noteDate,
        clientId: noteClientId,
        invoiceId: noteInvoiceId || null,
        amountExclTax: Number(noteAmount),
        gstRate: Number(noteGst),
        reason: noteReason,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to issue note" });
      return;
    }
    setBanner({ type: "ok", text: `Note ${d.note.noteNumber} issued.` });
    setShowNoteModal(false);
    loadActiveData();
  }

  async function handleAdjustAdvance(e: React.FormEvent) {
    e.preventDefault();
    const [sourceType, sourceId] = adjAdvanceKey.split(":");
    const res = await fetch("/api/financial/advances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        adjustmentDate: adjDate,
        advanceReceiptId: sourceType === "RECEIPT" ? sourceId : null,
        openingAdvanceId: sourceType === "OPENING" ? sourceId : null,
        invoiceId: adjInvoiceId,
        adjustedAmount: Number(adjAmount),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to adjust advance" });
      return;
    }
    setBanner({ type: "ok", text: "Advance adjusted against invoice." });
    setShowAdvanceModal(false);
    loadActiveData();
  }

  async function handleCreateOpening(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/opening-balances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        financialYear,
        billingEntityId: obEntityId,
        clientId: obClientId,
        balanceType: obType,
        amount: Number(obAmount),
        asOfDate: obDate,
        referenceNo: obRef,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to save opening balance" });
      return;
    }
    setBanner({ type: "ok", text: "Opening balance saved." });
    setShowOpeningModal(false);
    loadActiveData();
  }

  async function handleCreateEntity(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/billing-entities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: entName,
        code: entCode,
        gstin: entGstin || null,
        state: entState || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to create billing entity" });
      return;
    }
    setBanner({ type: "ok", text: `Billing entity ${d.billingEntity.name} added.` });
    setShowEntityModal(false);
    loadMeta();
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/client-groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: grpName,
        code: grpCode,
        clientIds: grpClients,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner({ type: "err", text: d.error || "Failed to create client group" });
      return;
    }
    setBanner({ type: "ok", text: `Client group ${d.clientGroup.name} created.` });
    setShowGroupModal(false);
    loadActiveData();
  }

  function exportInvoicesCsv() {
    const headers = [
      "Invoice No",
      "Date",
      "Due Date",
      "Client",
      "Billing Entity",
      "Segment",
      "Direct Bill",
      "Total",
      "Paid",
      "Outstanding",
      "Status",
    ];
    const rows = invoices.map((i) => [
      i.invoiceNumber,
      i.invoiceDate.slice(0, 10),
      i.dueDate.slice(0, 10),
      i.clientName,
      i.billingEntity.name,
      i.segment,
      i.isDirectBill ? "Yes" : "No",
      i.totalAmount,
      i.paidAmount,
      i.outstandingAmount,
      i.status,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoices-${financialYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoice & Billing Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create invoices, direct bills, debit/credit notes, receipts, TDS & advance adjustments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/financials"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Financial Dashboard
          </Link>
          <Link
            href="/financials/operations"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Estimates & Auto-Bill
          </Link>
          {canCreate && (
            <>
              <button
                onClick={() => setShowReceiptModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-600 text-emerald-700 bg-emerald-50 text-sm font-semibold hover:bg-emerald-100"
              >
                <Receipt className="w-4 h-4" />
                Record Receipt
              </button>
              <button
                onClick={() => setShowInvoiceModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                <Plus className="w-4 h-4" />
                New Invoice / Bill
              </button>
            </>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-lg text-sm flex items-center justify-between ${
            banner.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {(
          [
            { id: "invoices", label: "Invoices & Bills", icon: FileText },
            { id: "receipts", label: "Receipts & TDS", icon: Receipt },
            { id: "notes", label: "Debit & Credit Notes", icon: Scale },
            { id: "advances", label: "Advance Receipts", icon: Wallet },
            { id: "openings", label: "Opening Balances", icon: Scale },
            { id: "entities", label: "Billing Entities", icon: Building2 },
            { id: "groups", label: "Client Groups", icon: Users },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                active
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search invoice #, client, segment..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={financialYear}
          onChange={(e) => {
            setFinancialYear(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>
              FY {fy}
            </option>
          ))}
        </select>
        <select
          value={billingEntityId}
          onChange={(e) => {
            setBillingEntityId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Billing Entities</option>
          {entities.map((ent) => (
            <option key={ent.id} value={ent.id}>
              {ent.name}
            </option>
          ))}
        </select>
        <select
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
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
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          {Object.entries(INVOICE_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <div className="flex gap-2 lg:col-span-3">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
          />
          <button
            onClick={exportInvoicesCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel/CSV
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {loading && (
        <div className="text-sm text-slate-500 py-4">Loading financial records...</div>
      )}

      {tab === "invoices" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Invoice #</th>
                  <th className="px-4 py-3 text-left">Date / Due</th>
                  <th className="px-4 py-3 text-left">Client</th>
                  <th className="px-4 py-3 text-left">Firm / Segment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                      No invoices found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>{inv.invoiceNumber}</div>
                        {inv.isDirectBill && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold">
                            Direct Bill
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{new Date(inv.invoiceDate).toLocaleDateString("en-IN")}</div>
                        <div className="text-slate-400">
                          Due: {new Date(inv.dueDate).toLocaleDateString("en-IN")}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{inv.clientName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{inv.billingEntity.name}</div>
                        <div className="text-slate-400">{inv.segment}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatINR(inv.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {formatINR(inv.paidAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-600">
                        {formatINR(inv.outstandingAmount)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                          {INVOICE_STATUS_LABELS[inv.status] || inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/invoices/${inv.id}/print`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print/PDF
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1 rounded border border-slate-200 disabled:opacity-50"
                >
                  Prev
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded border border-slate-200 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "receipts" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Receipt #</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Client</th>
                <th className="px-4 py-3 text-left">Type / Mode</th>
                <th className="px-4 py-3 text-right">Received</th>
                <th className="px-4 py-3 text-right">TDS</th>
                <th className="px-4 py-3 text-right">Discount</th>
                <th className="px-4 py-3 text-right">Total Settled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.receiptNumber}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(r.receiptDate).toLocaleDateString("en-IN")}
                  </td>
                  <td className="px-4 py-3">{r.clientName}</td>
                  <td className="px-4 py-3 text-xs">
                    <div>{r.receiptType.replace(/_/g, " ")}</div>
                    <div className="text-slate-400">
                      {PAYMENT_MODE_LABELS[r.paymentMode] || r.paymentMode}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">{formatINR(r.amountReceived)}</td>
                  <td className="px-4 py-3 text-right text-indigo-700">{formatINR(r.tdsAmount)}</td>
                  <td className="px-4 py-3 text-right text-amber-700">{formatINR(r.discountAllowed)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatINR(r.totalSettlement)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-3">
          {canCreate && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowNoteModal(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                + Issue Debit / Credit Note
              </button>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Note #</th>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Client</th>
                  <th className="px-4 py-3 text-left">Reason</th>
                  <th className="px-4 py-3 text-right">Excl. Tax</th>
                  <th className="px-4 py-3 text-right">Tax</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {notes.map((n) => (
                  <tr key={n.id}>
                    <td className="px-4 py-3 font-medium">{n.noteNumber}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{n.noteType}</td>
                    <td className="px-4 py-3 text-xs">{new Date(n.noteDate).toLocaleDateString("en-IN")}</td>
                    <td className="px-4 py-3">{n.clientName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{n.reason}</td>
                    <td className="px-4 py-3 text-right">{formatINR(n.amountExclTax)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(n.taxAmount)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatINR(n.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "advances" && (
        <div className="space-y-3">
          {canCreate && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowAdvanceModal(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                + Settle Advance Against Invoice
              </button>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Ref #</th>
                  <th className="px-4 py-3 text-left">Client</th>
                  <th className="px-4 py-3 text-left">Billing Entity</th>
                  <th className="px-4 py-3 text-right">Total Advance</th>
                  <th className="px-4 py-3 text-right">Settled</th>
                  <th className="px-4 py-3 text-right">Unapplied Liability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advances.map((a) => (
                  <tr key={`${a.sourceType}-${a.id}`}>
                    <td className="px-4 py-3 font-medium">{a.referenceNo}</td>
                    <td className="px-4 py-3">{a.clientName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{a.billingEntityName}</td>
                    <td className="px-4 py-3 text-right">{formatINR(a.totalAmount)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatINR(a.settledAmount)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-700">
                      {formatINR(a.unappliedAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "openings" && (
        <div className="space-y-3">
          {canCreate && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowOpeningModal(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                + Add Opening Balance
              </button>
            </div>
          )}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">FY</th>
                  <th className="px-4 py-3 text-left">Type</th>
                  <th className="px-4 py-3 text-left">Client</th>
                  <th className="px-4 py-3 text-left">Billing Entity</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openings.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3">{o.financialYear}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{o.balanceType}</td>
                    <td className="px-4 py-3">{o.clientName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{o.billingEntity.name}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatINR(Number(o.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "entities" && (
        <div className="space-y-3">
          {canCreate && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowEntityModal(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                + Add Billing Entity
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {entities.map((e) => (
              <div key={e.id} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="font-semibold text-slate-900">{e.name}</div>
                <div className="text-xs text-slate-500 mt-1">Code: {e.code}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "groups" && (
        <div className="space-y-3">
          {canCreate && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowGroupModal(true)}
                className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                + Create Client Group
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {groups.map((g) => (
              <div key={g.id} className="bg-white rounded-xl border border-slate-200 p-4">
                <div className="font-semibold text-slate-900">{g.name}</div>
                <div className="text-xs text-slate-500">Code: {g.code} • {g.members.length} clients</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {showInvoiceModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Invoice / Direct Bill</h2>
              <button onClick={() => setShowInvoiceModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  required
                  value={invEntityId}
                  onChange={(e) => setInvEntityId(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg"
                >
                  <option value="">Select Billing Entity</option>
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
                <select
                  required
                  value={invClientId}
                  onChange={(e) => setInvClientId(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg"
                >
                  <option value="">Select Client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Segment (e.g. GST, Audit)"
                  value={invSegment}
                  onChange={(e) => setInvSegment(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg"
                />
                <input
                  type="date"
                  required
                  value={invDate}
                  onChange={(e) => setInvDate(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg"
                />
                <input
                  type="date"
                  required
                  value={invDueDate}
                  onChange={(e) => setInvDueDate(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg"
                />
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={invDirect} onChange={(e) => setInvDirect(e.target.checked)} />
                    Direct Bill
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="checkbox" checked={invInterState} onChange={(e) => setInvInterState(e.target.checked)} />
                    IGST
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-slate-500">Line Items</span>
                  <button
                    type="button"
                    onClick={() =>
                      setInvItems((prev) => [
                        ...prev,
                        { serviceId: "", serviceName: "", sacCode: "998221", quantity: 1, rate: 0, discountAmount: 0, gstRate: 18 },
                      ])
                    }
                    className="text-xs font-semibold text-indigo-600"
                  >
                    + Add Line Item
                  </button>
                </div>
                <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold uppercase text-slate-500 px-0.5">
                  <div className="col-span-3">Service</div>
                  <div className="col-span-3">Item Name</div>
                  <div className="col-span-1">Qty</div>
                  <div className="col-span-2">Rate (₹)</div>
                  <div className="col-span-2">GST %</div>
                  <div className="col-span-1 text-center">Del</div>
                </div>
                {invItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={it.serviceId}
                      onChange={(e) => {
                        const svc = services.find((s) => s.id === e.target.value);
                        setInvItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  serviceId: e.target.value,
                                  serviceName: svc?.name || row.serviceName,
                                  rate: svc?.defaultFees ?? row.rate,
                                }
                              : row
                          )
                        );
                      }}
                      className="col-span-3 px-2 py-1.5 text-xs border rounded"
                    >
                      <option value="">Custom Service</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <input
                      required
                      placeholder="Service Name"
                      value={it.serviceName}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, serviceName: e.target.value } : row))
                        )
                      }
                      className="col-span-3 px-2 py-1.5 text-xs border rounded"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={it.quantity}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) } : row))
                        )
                      }
                      className="col-span-1 px-2 py-1.5 text-xs border rounded"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Rate"
                      value={it.rate}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, rate: Number(e.target.value) } : row))
                        )
                      }
                      className="col-span-2 px-2 py-1.5 text-xs border rounded"
                    />
                    <input
                      type="number"
                      min="0"
                      max="28"
                      placeholder="GST%"
                      value={it.gstRate}
                      onChange={(e) =>
                        setInvItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, gstRate: Number(e.target.value) } : row))
                        )
                      }
                      className="col-span-2 px-2 py-1.5 text-xs border rounded"
                    />
                    {invItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setInvItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Invoice Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Invoice Discount (₹)"
                    value={invDiscount}
                    onChange={(e) => setInvDiscount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Notes
                  </label>
                  <input
                    type="text"
                    placeholder="Notes"
                    value={invNotes}
                    onChange={(e) => setInvNotes(e.target.value)}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInvoiceModal(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">
                  Create Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Receipt Modal */}
      {showReceiptModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Record Receipt / TDS / Advance</h2>
              <button onClick={() => setShowReceiptModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateReceipt} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Billing Entity *
                </label>
                <select required value={rcpEntityId} onChange={(e) => setRcpEntityId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Billing Entity</option>
                  {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Client *
                </label>
                <select required value={rcpClientId} onChange={(e) => setRcpClientId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Client</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Receipt Type
                  </label>
                  <select value={rcpType} onChange={(e) => setRcpType(e.target.value as never)} className="w-full px-3 py-2 text-sm border rounded-lg">
                    <option value="INVOICE_RECEIPT">Against Invoice</option>
                    <option value="DIRECT_RECEIPT">Direct Receipt (No Invoice)</option>
                    <option value="BILLLESS_OPENING_RECEIPT">Against Billless Opening</option>
                    <option value="ADVANCE_RECEIPT">Advance Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Payment Mode
                  </label>
                  <select value={rcpMode} onChange={(e) => setRcpMode(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                    {Object.entries(PAYMENT_MODE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>
              {rcpType === "INVOICE_RECEIPT" && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Open Invoice
                  </label>
                  <select value={rcpInvoiceId} onChange={(e) => setRcpInvoiceId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                    <option value="">Select Open Invoice</option>
                    {invoices.filter((i) => i.outstandingAmount > 0).map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.invoiceNumber} — {i.clientName} (Due {formatINR(i.outstandingAmount)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {rcpType === "BILLLESS_OPENING_RECEIPT" && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Billless Opening Due
                  </label>
                  <select value={rcpOpeningId} onChange={(e) => setRcpOpeningId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                    <option value="">Select Billless Opening Due</option>
                    {openings.filter((o) => o.balanceType === "BILLLESS_DUE").map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.clientName} — {formatINR(Number(o.amount))}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Amount Received (₹)
                  </label>
                  <input type="number" min="0" step="0.01" placeholder="Amount Received" value={rcpAmount} onChange={(e) => setRcpAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    TDS Deducted (₹)
                  </label>
                  <input type="number" min="0" step="0.01" placeholder="TDS Deducted" value={rcpTds} onChange={(e) => setRcpTds(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Discount Allowed (₹)
                  </label>
                  <input type="number" min="0" step="0.01" placeholder="Discount Allowed" value={rcpDiscount} onChange={(e) => setRcpDiscount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Receipt Date *
                  </label>
                  <input type="date" required value={rcpDate} onChange={(e) => setRcpDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    UTR / Cheque Ref
                  </label>
                  <input type="text" placeholder="UTR / Cheque Ref" value={rcpRef} onChange={(e) => setRcpRef(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowReceiptModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-emerald-600 text-white rounded-lg font-semibold">Save Receipt</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Debit/Credit Note Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Issue Debit / Credit Note</h2>
              <button onClick={() => setShowNoteModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateNote} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Billing Entity *
                </label>
                <select required value={noteEntityId} onChange={(e) => setNoteEntityId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Note Type *
                  </label>
                  <select value={noteType} onChange={(e) => setNoteType(e.target.value as never)} className="w-full px-3 py-2 text-sm border rounded-lg">
                    <option value="CREDIT_NOTE">Credit Note</option>
                    <option value="DEBIT_NOTE">Debit Note</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Note Date *
                  </label>
                  <input type="date" required value={noteDate} onChange={(e) => setNoteDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Client *
                </label>
                <select required value={noteClientId} onChange={(e) => setNoteClientId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Client</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Linked Invoice (Optional)
                </label>
                <select value={noteInvoiceId} onChange={(e) => setNoteInvoiceId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Optional: Link to Invoice</option>
                  {invoices.map((i) => <option key={i.id} value={i.id}>{i.invoiceNumber} — {i.clientName}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Amount Excl. Tax (₹) *
                  </label>
                  <input type="number" required min="1" step="0.01" placeholder="Amount Excl. Tax" value={noteAmount} onChange={(e) => setNoteAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    GST %
                  </label>
                  <input type="number" min="0" max="28" placeholder="GST %" value={noteGst} onChange={(e) => setNoteGst(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Reason *
                </label>
                <input type="text" required placeholder="Reason" value={noteReason} onChange={(e) => setNoteReason(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNoteModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">Issue Note</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle Advance Modal */}
      {showAdvanceModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Settle Advance Against Invoice</h2>
              <button onClick={() => setShowAdvanceModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAdjustAdvance} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Unapplied Advance *
                </label>
                <select required value={adjAdvanceKey} onChange={(e) => setAdjAdvanceKey(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Unapplied Advance</option>
                  {advances.filter((a) => a.unappliedAmount > 0).map((a) => (
                    <option key={`${a.sourceType}:${a.id}`} value={`${a.sourceType}:${a.id}`}>
                      {a.referenceNo} — {a.clientName} (Available {formatINR(a.unappliedAmount)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Target Open Invoice *
                </label>
                <select required value={adjInvoiceId} onChange={(e) => setAdjInvoiceId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Target Open Invoice</option>
                  {invoices.filter((i) => i.outstandingAmount > 0).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.invoiceNumber} — {i.clientName} (Due {formatINR(i.outstandingAmount)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Adjustment Date *
                  </label>
                  <input type="date" required value={adjDate} onChange={(e) => setAdjDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Amount to Adjust (₹) *
                  </label>
                  <input type="number" required min="1" step="0.01" placeholder="Amount to Adjust" value={adjAmount} onChange={(e) => setAdjAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdvanceModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">Settle Advance</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Opening Balance Modal */}
      {showOpeningModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Opening Balance (FY {financialYear})</h2>
              <button onClick={() => setShowOpeningModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateOpening} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Billing Entity *
                </label>
                <select required value={obEntityId} onChange={(e) => setObEntityId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Client *
                </label>
                <select required value={obClientId} onChange={(e) => setObClientId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="">Select Client</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Opening Balance Type *
                </label>
                <select value={obType} onChange={(e) => setObType(e.target.value as never)} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="INVOICED_DUE">Opening Fees Where Bill Exists</option>
                  <option value="BILLLESS_DUE">Opening Fees Where No Bill Exists</option>
                  <option value="ADVANCE_RECEIPT">Opening Advance Receipt</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    Amount (₹) *
                  </label>
                  <input type="number" required min="1" step="0.01" placeholder="Amount" value={obAmount} onChange={(e) => setObAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                    As-Of Date *
                  </label>
                  <input type="date" required value={obDate} onChange={(e) => setObDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Reference No (Optional)
                </label>
                <input type="text" placeholder="Reference No (Optional)" value={obRef} onChange={(e) => setObRef(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowOpeningModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">Save Opening Balance</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Billing Entity Modal */}
      {showEntityModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Add Billing Entity / Firm</h2>
              <button onClick={() => setShowEntityModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateEntity} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Firm / Entity Name *
                </label>
                <input required placeholder="Firm / Entity Name" value={entName} onChange={(e) => setEntName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Short Code *
                </label>
                <input required placeholder="Short Code (e.g. LLP, TAX)" value={entCode} onChange={(e) => setEntCode(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  GSTIN (Optional)
                </label>
                <input placeholder="GSTIN (Optional)" value={entGstin} onChange={(e) => setEntGstin(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  State (for CGST/SGST vs IGST)
                </label>
                <input placeholder="State (for CGST/SGST vs IGST)" value={entState} onChange={(e) => setEntState(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowEntityModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">Create Entity</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Client Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Create Client Group</h2>
              <button onClick={() => setShowGroupModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Group Name *
                </label>
                <input required placeholder="Group Name" value={grpName} onChange={(e) => setGrpName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Group Code *
                </label>
                <input required placeholder="Group Code" value={grpCode} onChange={(e) => setGrpCode(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Select Clients in Group
                </label>
                <div className="max-h-40 overflow-y-auto border rounded-lg p-2 space-y-1">
                  {clients.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={grpClients.includes(c.id)}
                        onChange={(e) =>
                          setGrpClients((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                          )
                        }
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowGroupModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg font-semibold">Save Group</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
