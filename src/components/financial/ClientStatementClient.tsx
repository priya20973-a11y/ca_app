"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Printer } from "lucide-react";
import {
  formatINR,
  getFinancialYearForDate,
  getRecentFinancialYears,
} from "@/lib/financial-constants";

interface OptionItem {
  id: string;
  name: string;
}

interface StatementData {
  accountTitle: string;
  financialYear: string;
  closingBalance: number;
  ledger: Array<{
    id: string;
    date: string;
    refNo: string;
    type: string;
    clientName: string;
    billingEntity: string;
    particulars: string;
    debit: number;
    credit: number;
    runningBalance: number;
  }>;
  unpaidBills: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    clientName: string;
    billingEntity: string;
    segment: string;
    netBilled: number;
    paidAmount: number;
    outstandingAmount: number;
  }>;
  collectionBreakdown: {
    cash: number;
    cheque: number;
    bankTransfer: number;
    upiCardOther: number;
    tds: number;
    discountAllowed: number;
    totalCollection: number;
  };
  advances: Array<{
    id: string;
    referenceNo: string;
    date: string;
    clientName: string;
    totalAmount: number;
    settledAmount: number;
    unappliedAmount: number;
  }>;
  unbilledEstimates: Array<{
    id: string;
    estimateNumber: string;
    estimateDate: string;
    clientName: string;
    totalAmount: number;
    status: string;
  }>;
  expenses: Array<{
    id: string;
    expenseDate: string;
    category: string;
    description: string;
    amount: number;
    approvalStatus: string;
    billedStatus: string;
  }>;
  openTasks: Array<{
    id: string;
    taskCode: string;
    title: string;
    serviceName: string;
    status: string;
    dueDate: string;
    staffInCharge: string;
  }>;
  freeTasks: Array<{
    id: string;
    taskCode: string;
    title: string;
    serviceName: string;
    freeReason: string;
    staffInCharge: string;
  }>;
  analytics: {
    monthlyTrend: Array<{ month: string; billing: number; collection: number }>;
  };
}

export function ClientStatementClient() {
  const fyOptions = useMemo(() => getRecentFinancialYears(5), []);
  const [financialYear, setFinancialYear] = useState(getFinancialYearForDate(new Date()));
  const [clientGroupId, setClientGroupId] = useState("");
  const [clientId, setClientId] = useState("");
  const [billingEntityId, setBillingEntityId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [groups, setGroups] = useState<OptionItem[]>([]);
  const [clients, setClients] = useState<OptionItem[]>([]);
  const [entities, setEntities] = useState<OptionItem[]>([]);
  const [data, setData] = useState<StatementData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/financial/client-groups").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/clients?limit=100").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/financial/billing-entities").then((r) => (r.ok ? r.json() : null)),
    ]).then(([g, c, e]) => {
      if (g?.clientGroups) setGroups(g.clientGroups);
      if (c?.clients) {
        setClients(c.clients);
        if (c.clients[0]) setClientId(c.clients[0].id);
      }
      if (e?.billingEntities) setEntities(e.billingEntities);
    });
  }, []);

  const loadStatement = useCallback(async () => {
    if (!clientGroupId && !clientId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ financialYear });
      if (clientGroupId) qs.set("clientGroupId", clientGroupId);
      else if (clientId) qs.set("clientId", clientId);
      if (billingEntityId) qs.set("billingEntityId", billingEntityId);
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);

      const res = await fetch(`/api/financial/statements?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [financialYear, clientGroupId, clientId, billingEntityId, dateFrom, dateTo]);

  useEffect(() => {
    loadStatement();
  }, [loadStatement]);

  function downloadCsv() {
    if (!data) return;
    const headers = ["Date", "Ref No", "Type", "Client", "Firm", "Particulars", "Debit", "Credit", "Balance"];
    const rows = data.ledger.map((l) => [
      l.date.slice(0, 10),
      l.refNo,
      l.type,
      l.clientName,
      l.billingEntity,
      l.particulars,
      l.debit,
      l.credit,
      l.runningBalance,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `statement-${data.accountTitle.replace(/\s+/g, "-")}-${financialYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxTrendVal = Math.max(
    1,
    ...(data?.analytics.monthlyTrend.flatMap((m) => [m.billing, m.collection]) || [1])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link href="/financials" className="text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Client / Group Account Statement
            </h1>
            <p className="text-sm text-slate-500">
              Consolidated running ledger, unpaid bills, collection mix, advances, expenses & open tasks.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={downloadCsv}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium"
          >
            <Download className="w-4 h-4" />
            Download Statement CSV
          </button>
          <button
            onClick={() => window.print()}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold"
          >
            <Printer className="w-4 h-4" />
            Print / Unpaid Bills PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 print:hidden">
        <select
          value={clientGroupId}
          onChange={(e) => {
            setClientGroupId(e.target.value);
            if (e.target.value) setClientId("");
          }}
          className="px-3 py-2 text-sm border rounded-lg bg-white"
        >
          <option value="">-- Select Client Group --</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
        <select
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value);
            if (e.target.value) setClientGroupId("");
          }}
          className="px-3 py-2 text-sm border rounded-lg bg-white"
        >
          <option value="">-- Or Single Client --</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={billingEntityId}
          onChange={(e) => setBillingEntityId(e.target.value)}
          className="px-3 py-2 text-sm border rounded-lg bg-white"
        >
          <option value="">All Billing Entities</option>
          {entities.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <select
          value={financialYear}
          onChange={(e) => setFinancialYear(e.target.value)}
          className="px-3 py-2 text-sm border rounded-lg bg-white"
        >
          {fyOptions.map((fy) => (
            <option key={fy} value={fy}>FY {fy}</option>
          ))}
        </select>
        <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
        <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-3 py-2 text-sm border rounded-lg" />
      </div>

      {loading && <div className="text-sm text-slate-500">Loading statement...</div>}

      {data && (
        <div className="space-y-6">
          {/* Header summary */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{data.accountTitle}</h2>
              <p className="text-xs text-slate-500">Statement of Account • FY {data.financialYear}</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Closing Balance</div>
              <div className="text-2xl font-bold text-rose-600">{formatINR(data.closingBalance)}</div>
            </div>
          </div>

          {/* Collection Breakdown & Analytics Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Collection Breakdown (FY {data.financialYear})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Cash</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(data.collectionBreakdown.cash)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Cheque</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(data.collectionBreakdown.cheque)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-slate-500">Bank Transfer</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(data.collectionBreakdown.bankTransfer)}</div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="text-slate-500">UPI / Card / Other</div>
                  <div className="font-bold text-slate-900 mt-1">{formatINR(data.collectionBreakdown.upiCardOther)}</div>
                </div>
                <div className="p-3 rounded-lg bg-indigo-50">
                  <div className="text-indigo-600">TDS Deducted</div>
                  <div className="font-bold text-indigo-900 mt-1">{formatINR(data.collectionBreakdown.tds)}</div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50">
                  <div className="text-emerald-700">Total Collection</div>
                  <div className="font-bold text-emerald-900 mt-1">{formatINR(data.collectionBreakdown.totalCollection)}</div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Account Analytics (Monthly Billing vs Collection)
              </h3>
              {data.analytics.monthlyTrend.length === 0 ? (
                <p className="text-xs text-slate-400">No monthly transactions in selected range.</p>
              ) : (
                <div className="space-y-2">
                  {data.analytics.monthlyTrend.map((m) => (
                    <div key={m.month} className="text-xs space-y-1">
                      <div className="flex justify-between text-slate-600">
                        <span className="font-medium">{m.month}</span>
                        <span>Bill {formatINR(m.billing)} • Coll {formatINR(m.collection)}</span>
                      </div>
                      <div className="flex gap-1 h-2">
                        <div
                          className="bg-indigo-500 rounded"
                          style={{ width: `${Math.round((m.billing / maxTrendVal) * 100)}%` }}
                        />
                        <div
                          className="bg-emerald-500 rounded"
                          style={{ width: `${Math.round((m.collection / maxTrendVal) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Running Account Statement */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              Running Account Statement
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Ref #</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-left">Client / Firm</th>
                  <th className="px-3 py-2 text-left">Particulars</th>
                  <th className="px-3 py-2 text-right">Debit</th>
                  <th className="px-3 py-2 text-right">Credit</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.ledger.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2">{l.date.slice(0, 10)}</td>
                    <td className="px-3 py-2 font-medium">{l.refNo}</td>
                    <td className="px-3 py-2">{l.type}</td>
                    <td className="px-3 py-2">{l.clientName} ({l.billingEntity})</td>
                    <td className="px-3 py-2 text-slate-600">{l.particulars}</td>
                    <td className="px-3 py-2 text-right">{l.debit > 0 ? formatINR(l.debit) : "-"}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{l.credit > 0 ? formatINR(l.credit) : "-"}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatINR(l.runningBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Detailed Invoice-Wise Unpaid Bills */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              Detailed Invoice-Wise Unpaid Bills ({data.unpaidBills.length})
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Invoice #</th>
                  <th className="px-3 py-2 text-left">Date / Due</th>
                  <th className="px-3 py-2 text-left">Client / Firm</th>
                  <th className="px-3 py-2 text-right">Billed</th>
                  <th className="px-3 py-2 text-right">Paid</th>
                  <th className="px-3 py-2 text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.unpaidBills.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-medium">{b.invoiceNumber}</td>
                    <td className="px-3 py-2">{b.invoiceDate.slice(0, 10)} / Due {b.dueDate.slice(0, 10)}</td>
                    <td className="px-3 py-2">{b.clientName} ({b.billingEntity})</td>
                    <td className="px-3 py-2 text-right">{formatINR(b.netBilled)}</td>
                    <td className="px-3 py-2 text-right text-emerald-700">{formatINR(b.paidAmount)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-rose-600">{formatINR(b.outstandingAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Advances, Unbilled Estimates, Expenses & Open/Free Tasks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-2">
                Open Tasks & Staff-In-Charge ({data.openTasks.length})
              </h3>
              <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                {data.openTasks.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-lg bg-slate-50 flex justify-between">
                    <div>
                      <div className="font-semibold">{t.taskCode} — {t.title}</div>
                      <div className="text-slate-500">{t.serviceName} • Staff: {t.staffInCharge}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white border text-[11px] h-fit">{t.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  Unbilled Estimates ({data.unbilledEstimates.length})
                </h3>
                {data.unbilledEstimates.map((e) => (
                  <div key={e.id} className="flex justify-between text-xs py-1 border-b border-slate-100">
                    <span>{e.estimateNumber} ({e.status})</span>
                    <span className="font-semibold">{formatINR(e.totalAmount)}</span>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  Client Expenses ({data.expenses.length})
                </h3>
                {data.expenses.map((ex) => (
                  <div key={ex.id} className="flex justify-between text-xs py-1 border-b border-slate-100">
                    <span>{ex.category}: {ex.description} ({ex.approvalStatus} / {ex.billedStatus})</span>
                    <span className="font-semibold">{formatINR(ex.amount)}</span>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-2">
                  Free-of-Charge Work ({data.freeTasks.length})
                </h3>
                {data.freeTasks.map((ft) => (
                  <div key={ft.id} className="text-xs py-1 border-b border-slate-100">
                    {ft.taskCode} — {ft.title} ({ft.freeReason})
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
