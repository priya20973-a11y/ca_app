"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Check,
  FileSpreadsheet,
  Layers,
  Receipt,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  formatINR,
  getFinancialYearForDate,
  getRecentFinancialYears,
} from "@/lib/financial-constants";

type OpsTab =
  | "estimates"
  | "expenses"
  | "autobill"
  | "batches"
  | "reminders"
  | "registers";

interface SimpleOpt {
  id: string;
  name: string;
}

export function FinancialOperationsClient({
  canCreate,
  canApprove,
}: {
  canCreate: boolean;
  canApprove: boolean;
}) {
  const fyOptions = useMemo(() => getRecentFinancialYears(5), []);
  const [tab, setTab] = useState<OpsTab>("estimates");
  const [financialYear, setFinancialYear] = useState(getFinancialYearForDate(new Date()));
  const [clients, setClients] = useState<SimpleOpt[]>([]);
  const [entities, setEntities] = useState<SimpleOpt[]>([]);
  const [groups, setGroups] = useState<SimpleOpt[]>([]);
  const [services, setServices] = useState<SimpleOpt[]>([]);
  const [banner, setBanner] = useState<string | null>(null);

  // Estimates
  const [estimates, setEstimates] = useState<Array<{
    id: string;
    estimateNumber: string;
    estimateDate: string;
    clientName: string;
    segment: string;
    totalAmount: number;
    status: string;
  }>>([]);
  const [estClientId, setEstClientId] = useState("");
  const [estEntityId, setEstEntityId] = useState("");
  const [estServiceName, setEstServiceName] = useState("");
  const [estRate, setEstRate] = useState(5000);

  // Expenses
  const [expenses, setExpenses] = useState<Array<{
    id: string;
    expenseDate: string;
    clientName: string;
    category: string;
    description: string;
    amount: number;
    isBillable: boolean;
    approvalStatus: string;
    billedStatus: string;
  }>>([]);
  const [expClientId, setExpClientId] = useState("");
  const [expCategory, setExpCategory] = useState("Govt Fees");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState(0);
  const [expBillable, setExpBillable] = useState(true);

  // Auto-Billing
  const [batches, setBatches] = useState<Array<{
    id: string;
    batchCode: string;
    financialYear: string;
    draftCount: number;
    approvedCount: number;
    status: string;
    createdAt: string;
  }>>([]);
  const [drafts, setDrafts] = useState<Array<{
    id: string;
    invoiceNumber: string;
    clientName: string;
    taskCode: string | null;
    taxableAmount: number;
    taxAmount: number;
    totalAmount: number;
    notes: string | null;
  }>>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [abEntityId, setAbEntityId] = useState("");
  const [abCategory, setAbCategory] = useState("");
  const [abTaskType, setAbTaskType] = useState("");
  const [abGroupId, setAbGroupId] = useState("");
  const [abPeriod, setAbPeriod] = useState("");
  const [abIncreasePct, setAbIncreasePct] = useState(0);

  // Reminders
  const [remChannel, setRemChannel] = useState<"WHATSAPP" | "SMS" | "EMAIL">("WHATSAPP");
  const [remInterval, setRemInterval] = useState(7);
  const [remMin, setRemMin] = useState(1000);
  const [remEnabled, setRemEnabled] = useState(true);
  const [remTemplate, setRemTemplate] = useState(
    "Dear {{client}}, your outstanding balance is ₹{{amount}}. Kindly arrange payment."
  );
  const [eligibleClients, setEligibleClients] = useState<Array<{
    clientId: string;
    name: string;
    outstanding: number;
    mobile: string;
  }>>([]);
  const [remLogs, setRemLogs] = useState<Array<{
    id: string;
    clientName: string;
    channel: string;
    outstandingAmount: number;
    sentAt: string;
  }>>([]);

  // Batch create
  const [batchType, setBatchType] = useState<
    "INVOICE" | "RECEIPT" | "DEBIT_NOTE" | "CREDIT_NOTE" | "ADVANCE_RECEIPT"
  >("INVOICE");
  const [batchEntityId, setBatchEntityId] = useState("");
  const [batchClientIds, setBatchClientIds] = useState<string[]>([]);
  const [batchAmount, setBatchAmount] = useState(5000);
  const [batchDesc, setBatchDesc] = useState("Monthly Retainer");
  const [batchSend, setBatchSend] = useState(false);

  // Registers & Unbilled Tasks
  const [regType, setRegType] = useState<
    | "bill_register"
    | "receipt_register"
    | "net_outstanding"
    | "note_register"
    | "narration_segment"
    | "unbilled_tasks"
  >("bill_register");
  const [regRows, setRegRows] = useState<Array<Record<string, unknown>>>([]);
  const [selectedFYs, setSelectedFYs] = useState<string[]>([financialYear]);
  const [selectedTaskTypes, setSelectedTaskTypes] = useState<string[]>([]);
  const [hiddenCols, setHiddenCols] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/clients?limit=100").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/financial/billing-entities").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/financial/client-groups").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/services?limit=100").then((r) => (r.ok ? r.json() : null)),
    ]).then(([c, e, g, s]) => {
      if (c?.clients) setClients(c.clients);
      if (e?.billingEntities) {
        setEntities(e.billingEntities);
        const def = e.billingEntities[0]?.id || "";
        setEstEntityId(def);
        setAbEntityId(def);
        setBatchEntityId(def);
      }
      if (g?.clientGroups) setGroups(g.clientGroups);
      if (s?.services) setServices(s.services);
    });
  }, []);

  const loadTabData = useCallback(async () => {
    if (tab === "estimates") {
      const r = await fetch(`/api/financial/estimates?financialYear=${financialYear}`);
      if (r.ok) setEstimates((await r.json()).estimates || []);
    } else if (tab === "expenses") {
      const r = await fetch(`/api/financial/expenses?financialYear=${financialYear}`);
      if (r.ok) setExpenses((await r.json()).expenses || []);
    } else if (tab === "autobill") {
      const r = await fetch("/api/financial/auto-billing");
      if (r.ok) {
        const d = await r.json();
        setBatches(d.batches || []);
        setDrafts(d.draftAutoInvoices || []);
      }
    } else if (tab === "reminders") {
      const r = await fetch("/api/financial/reminders");
      if (r.ok) {
        const d = await r.json();
        setEligibleClients(d.eligibleClients || []);
        setRemLogs(d.logs || []);
      }
    } else if (tab === "registers") {
      const qs = new URLSearchParams({
        reportType: regType,
        financialYear,
      });
      if (regType === "unbilled_tasks") {
        qs.set("financialYears", selectedFYs.slice(0, 5).join(","));
        if (selectedTaskTypes.length) {
          qs.set("taskTypes", selectedTaskTypes.slice(0, 10).join(","));
        }
      }
      const r = await fetch(`/api/financial/registers?${qs.toString()}`);
      if (r.ok) setRegRows((await r.json()).rows || []);
    }
  }, [tab, financialYear, regType, selectedFYs, selectedTaskTypes]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  async function createEstimate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/estimates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEntityId: estEntityId,
        clientId: estClientId,
        estimateDate: new Date().toISOString().slice(0, 10),
        items: [{ serviceName: estServiceName, quantity: 1, rate: Number(estRate), gstRate: 18 }],
      }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Estimate ${d.estimate.estimateNumber} created.` : d.error);
    if (res.ok) loadTabData();
  }

  async function convertEstimate(estimateId: string) {
    const res = await fetch("/api/financial/estimates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert", estimateId }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Converted to Invoice ${d.invoice.invoiceNumber}.` : d.error);
    if (res.ok) loadTabData();
  }

  async function createExpense(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: expClientId,
        expenseDate: new Date().toISOString().slice(0, 10),
        category: expCategory,
        description: expDesc,
        amount: Number(expAmount),
        isBillable: expBillable,
      }),
    });
    const d = await res.json();
    setBanner(res.ok ? "Expense recorded." : d.error);
    if (res.ok) loadTabData();
  }

  async function approveExpense(id: string, approvalStatus: "APPROVED" | "REJECTED") {
    const res = await fetch("/api/financial/expenses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, approvalStatus }),
    });
    if (res.ok) loadTabData();
  }

  async function generateAutoBills(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/auto-billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEntityId: abEntityId,
        financialYear,
        serviceCategory: abCategory || null,
        taskType: abTaskType || null,
        clientGroupId: abGroupId || null,
        billingPeriod: abPeriod || null,
        feeIncreasePct: Number(abIncreasePct),
      }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Generated ${d.drafts.length} draft(s) for review.` : d.error);
    if (res.ok) loadTabData();
  }

  async function approveDrafts() {
    if (selectedDraftIds.length === 0) return;
    const res = await fetch("/api/financial/auto-billing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve", invoiceIds: selectedDraftIds }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Approved & issued ${d.approvedCount} invoice(s).` : d.error);
    setSelectedDraftIds([]);
    if (res.ok) loadTabData();
  }

  async function runBatchCreate(e: React.FormEvent) {
    e.preventDefault();
    if (batchClientIds.length === 0) {
      setBanner("Select at least one client for batch creation.");
      return;
    }
    const res = await fetch("/api/financial/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "batch_create",
        transactionType: batchType,
        billingEntityId: batchEntityId,
        date: new Date().toISOString().slice(0, 10),
        sendAfterCreate: batchSend,
        entries: batchClientIds.map((cid) => ({
          clientId: cid,
          amount: Number(batchAmount),
          description: batchDesc,
        })),
      }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Batch created ${d.createdCount} ${batchType} record(s).` : d.error);
  }

  async function saveReminderConfig(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/financial/reminders", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isEnabled: remEnabled,
        channel: remChannel,
        intervalDays: Number(remInterval),
        minOutstandingAmount: Number(remMin),
        templateMessage: remTemplate,
      }),
    });
    setBanner(res.ok ? "Reminder configuration saved." : "Failed to save config.");
  }

  async function sendRemindersNow() {
    const res = await fetch("/api/financial/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: remChannel }),
    });
    const d = await res.json();
    setBanner(res.ok ? `Sent ${d.sentCount} reminder(s) via ${remChannel}.` : d.error);
    if (res.ok) loadTabData();
  }

  const regColumns = useMemo(() => {
    if (regRows.length === 0) return [];
    return Object.keys(regRows[0]).filter((k) => !hiddenCols.includes(k));
  }, [regRows, hiddenCols]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/financials" className="text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Financial Operations, Automation & Registers
            </h1>
            <p className="text-sm text-slate-500">
              Service Estimates, Client Expenses, Auto-Billing Review, Batches, Reminders & Registers.
            </p>
          </div>
        </div>
        <select
          value={financialYear}
          onChange={(e) => setFinancialYear(e.target.value)}
          className="px-3 py-2 text-sm border rounded-lg bg-white"
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>FY {fy}</option>
          ))}
        </select>
      </div>

      {banner && (
        <div className="px-4 py-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-sm flex justify-between">
          <span>{banner}</span>
          <button onClick={() => setBanner(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {(
          [
            { id: "estimates", label: "Service Estimates", icon: Sparkles },
            { id: "expenses", label: "Client Expenses", icon: Receipt },
            { id: "autobill", label: "Auto-Bill & Review", icon: Wand2 },
            { id: "batches", label: "Batch Create & Send", icon: Layers },
            { id: "reminders", label: "Outstanding Reminders", icon: Bell },
            { id: "registers", label: "Registers & Unbilled Tasks", icon: FileSpreadsheet },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-600 border border-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Estimates */}
      {tab === "estimates" && (
        <div className="space-y-4">
          {canCreate && (
            <form onSubmit={createEstimate} className="bg-white rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
              <select required value={estEntityId} onChange={(e) => setEstEntityId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <select required value={estClientId} onChange={(e) => setEstClientId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input required placeholder="Service / Scope" value={estServiceName} onChange={(e) => setEstServiceName(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
              <input type="number" required min="1" placeholder="Fee" value={estRate} onChange={(e) => setEstRate(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
                Create Estimate
              </button>
            </form>
          )}
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2 text-left">Estimate #</th>
                  <th className="px-4 py-2 text-left">Date</th>
                  <th className="px-4 py-2 text-left">Client</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  <th className="px-4 py-2 text-center">Status</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estimates.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 font-medium">{e.estimateNumber}</td>
                    <td className="px-4 py-2.5 text-xs">{e.estimateDate.slice(0, 10)}</td>
                    <td className="px-4 py-2.5">{e.clientName}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{formatINR(e.totalAmount)}</td>
                    <td className="px-4 py-2.5 text-center text-xs font-semibold">{e.status}</td>
                    <td className="px-4 py-2.5 text-right">
                      {e.status !== "CONVERTED" && canCreate && (
                        <button
                          onClick={() => convertEstimate(e.id)}
                          className="px-3 py-1 rounded bg-emerald-600 text-white text-xs font-semibold"
                        >
                          Convert to Invoice
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Expenses */}
      {tab === "expenses" && (
        <div className="space-y-4">
          {canCreate && (
            <form onSubmit={createExpense} className="bg-white rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-center">
              <select required value={expClientId} onChange={(e) => setExpClientId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Client</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input required placeholder="Category" value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
              <input required placeholder="Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
              <input type="number" required min="1" placeholder="Amount" value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={expBillable} onChange={(e) => setExpBillable(e.target.checked)} />
                Billable
              </label>
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
                Log Expense
              </button>
            </form>
          )}
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2 text-left">Date</th>
                  <th className="px-4 py-2 text-left">Client</th>
                  <th className="px-4 py-2 text-left">Category / Desc</th>
                  <th className="px-4 py-2 text-right">Amount</th>
                  <th className="px-4 py-2 text-center">Billed</th>
                  <th className="px-4 py-2 text-center">Approval</th>
                  <th className="px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-2 text-xs">{ex.expenseDate.slice(0, 10)}</td>
                    <td className="px-4 py-2">{ex.clientName}</td>
                    <td className="px-4 py-2 text-xs">{ex.category}: {ex.description}</td>
                    <td className="px-4 py-2 text-right font-semibold">{formatINR(ex.amount)}</td>
                    <td className="px-4 py-2 text-center text-xs">{ex.billedStatus}</td>
                    <td className="px-4 py-2 text-center text-xs font-semibold">{ex.approvalStatus}</td>
                    <td className="px-4 py-2 text-right space-x-1">
                      {ex.approvalStatus === "PENDING" && canApprove && (
                        <>
                          <button onClick={() => approveExpense(ex.id, "APPROVED")} className="px-2 py-1 rounded bg-emerald-600 text-white text-xs">Approve</button>
                          <button onClick={() => approveExpense(ex.id, "REJECTED")} className="px-2 py-1 rounded bg-rose-600 text-white text-xs">Reject</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Auto-Bill & Review */}
      {tab === "autobill" && (
        <div className="space-y-4">
          {canCreate && (
            <form onSubmit={generateAutoBills} className="bg-white rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
              <select value={abEntityId} onChange={(e) => setAbEntityId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              <input placeholder="Service Category (Optional)" value={abCategory} onChange={(e) => setAbCategory(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
              <select value={abTaskType} onChange={(e) => setAbTaskType(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                <option value="">All Task Types</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={abGroupId} onChange={(e) => setAbGroupId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
                <option value="">All Client Groups</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <input type="number" step="0.5" placeholder="Fee Increase %" value={abIncreasePct} onChange={(e) => setAbIncreasePct(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
                Generate Drafts
              </button>
            </form>
          )}

          <div className="bg-white rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Draft Auto-Generated Invoices Pending Review & Approval ({drafts.length})
              </h3>
              {canApprove && selectedDraftIds.length > 0 && (
                <button
                  onClick={approveDrafts}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve & Issue ({selectedDraftIds.length})
                </button>
              )}
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left">Select</th>
                  <th className="px-3 py-2 text-left">Draft #</th>
                  <th className="px-3 py-2 text-left">Client</th>
                  <th className="px-3 py-2 text-left">Task</th>
                  <th className="px-3 py-2 text-right">Taxable</th>
                  <th className="px-3 py-2 text-right">Tax</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drafts.map((d) => (
                  <tr key={d.id}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedDraftIds.includes(d.id)}
                        onChange={(e) =>
                          setSelectedDraftIds((prev) =>
                            e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2 font-medium">{d.invoiceNumber}</td>
                    <td className="px-3 py-2">{d.clientName}</td>
                    <td className="px-3 py-2">{d.taskCode || "-"}</td>
                    <td className="px-3 py-2 text-right">{formatINR(d.taxableAmount)}</td>
                    <td className="px-3 py-2 text-right">{formatINR(d.taxAmount)}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatINR(d.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-xl border p-4">
            <h3 className="text-sm font-bold mb-2">Auto Generated Bill Log</h3>
            {batches.map((b) => (
              <div key={b.id} className="flex justify-between text-xs py-1.5 border-b border-slate-100">
                <span className="font-medium">{b.batchCode} (FY {b.financialYear})</span>
                <span>Drafts: {b.draftCount} • Approved: {b.approvedCount} • {b.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Batch Create & Send */}
      {tab === "batches" && (
        <form onSubmit={runBatchCreate} className="bg-white rounded-xl border p-5 space-y-4">
          <h3 className="text-base font-bold">Batch Create Transactions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={batchType} onChange={(e) => setBatchType(e.target.value as never)} className="px-3 py-2 text-sm border rounded-lg">
              <option value="INVOICE">Batch Invoices</option>
              <option value="RECEIPT">Batch Direct Receipts</option>
              <option value="DEBIT_NOTE">Batch Debit Notes</option>
              <option value="CREDIT_NOTE">Batch Credit Notes</option>
              <option value="ADVANCE_RECEIPT">Batch Advance Receipts</option>
            </select>
            <select value={batchEntityId} onChange={(e) => setBatchEntityId(e.target.value)} className="px-3 py-2 text-sm border rounded-lg">
              {entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
            <input type="number" min="1" placeholder="Amount per client" value={batchAmount} onChange={(e) => setBatchAmount(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Narration / Reason" value={batchDesc} onChange={(e) => setBatchDesc(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="max-h-48 overflow-y-auto border rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {clients.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={batchClientIds.includes(c.id)}
                  onChange={(e) =>
                    setBatchClientIds((prev) =>
                      e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={batchSend} onChange={(e) => setBatchSend(e.target.checked)} />
              Automatically mark/send documents after creation
            </label>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">
              Create Batch ({batchClientIds.length} clients)
            </button>
          </div>
        </form>
      )}

      {/* Reminders */}
      {tab === "reminders" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={saveReminderConfig} className="bg-white rounded-xl border p-5 space-y-3">
            <h3 className="text-base font-bold">Automated Outstanding Reminder Settings</h3>
            <div className="grid grid-cols-3 gap-3">
              <select value={remChannel} onChange={(e) => setRemChannel(e.target.value as never)} className="px-3 py-2 text-sm border rounded-lg">
                <option value="WHATSAPP">WhatsApp</option>
                <option value="SMS">SMS</option>
                <option value="EMAIL">Email</option>
              </select>
              <input type="number" min="1" placeholder="Interval Days" value={remInterval} onChange={(e) => setRemInterval(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
              <input type="number" min="0" placeholder="Min Threshold ₹" value={remMin} onChange={(e) => setRemMin(Number(e.target.value))} className="px-3 py-2 text-sm border rounded-lg" />
            </div>
            <textarea rows={3} value={remTemplate} onChange={(e) => setRemTemplate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={remEnabled} onChange={(e) => setRemEnabled(e.target.checked)} />
                Enable automated schedule
              </label>
              <div className="flex gap-2">
                <button type="submit" className="px-3.5 py-2 rounded-lg border text-xs font-semibold">Save Settings</button>
                <button type="button" onClick={sendRemindersNow} className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                  Send Reminders Now ({eligibleClients.length})
                </button>
              </div>
            </div>
          </form>

          <div className="bg-white rounded-xl border p-5 space-y-2">
            <h3 className="text-base font-bold">Reminder History ({remLogs.length})</h3>
            <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
              {remLogs.map((l) => (
                <div key={l.id} className="p-2 rounded bg-slate-50 flex justify-between">
                  <span>{l.clientName} ({l.channel})</span>
                  <span>{formatINR(l.outstandingAmount)} • {l.sentAt.slice(0, 10)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Registers & Unbilled Tasks */}
      {tab === "registers" && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border p-4 flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["bill_register", "Bill Register & Costing"],
                  ["receipt_register", "Receipt Register"],
                  ["net_outstanding", "Net Outstanding Report"],
                  ["note_register", "Debit/Credit Note Register"],
                  ["narration_segment", "Narration Segment Revenue"],
                  ["unbilled_tasks", "Unbilled Tasks & Profitability"],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setRegType(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    regType === k ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {regType === "unbilled_tasks" && (
            <div className="bg-white rounded-xl border p-4 space-y-2 text-xs">
              <div className="font-semibold">Filter up to 5 Financial Years & 10 Task Types:</div>
              <div className="flex flex-wrap gap-3">
                {fyOptions.map((fy) => (
                  <label key={fy} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={selectedFYs.includes(fy)}
                      onChange={(e) =>
                        setSelectedFYs((prev) =>
                          e.target.checked
                            ? [...prev, fy].slice(0, 5)
                            : prev.filter((x) => x !== fy)
                        )
                      }
                    />
                    {fy}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                {services.slice(0, 10).map((s) => (
                  <label key={s.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={selectedTaskTypes.includes(s.id)}
                      onChange={(e) =>
                        setSelectedTaskTypes((prev) =>
                          e.target.checked
                            ? [...prev, s.id].slice(0, 10)
                            : prev.filter((x) => x !== s.id)
                        )
                      }
                    />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Configurable Columns */}
          {regRows.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="font-semibold text-slate-500">Columns:</span>
              {Object.keys(regRows[0]).map((col) => (
                <label key={col} className="flex items-center gap-1 bg-white px-2 py-0.5 rounded border">
                  <input
                    type="checkbox"
                    checked={!hiddenCols.includes(col)}
                    onChange={(e) =>
                      setHiddenCols((prev) =>
                        e.target.checked ? prev.filter((c) => c !== col) : [...prev, col]
                      )
                    }
                  />
                  {col}
                </label>
              ))}
            </div>
          )}

          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 uppercase text-slate-600">
                <tr>
                  {regColumns.map((col) => (
                    <th key={col} className="px-3 py-2 text-left">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {regRows.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-center text-slate-400">No records found.</td>
                  </tr>
                ) : (
                  regRows.map((row, idx) => (
                    <tr key={idx}>
                      {regColumns.map((col) => (
                        <td key={col} className="px-3 py-2">
                          {typeof row[col] === "number"
                            ? Number(row[col]).toLocaleString("en-IN")
                            : String(row[col] ?? "-")}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
