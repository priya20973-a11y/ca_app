"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  RefreshCw,
  X,
  Search,
  History,
  ArrowUpDown,
} from "lucide-react";
import {
  FINANCIAL_SUMMARY_CARD_META,
  FinancialCardKey,
  formatINR,
  getFinancialYearForDate,
  getRecentFinancialYears,
} from "@/lib/financial-constants";
import type {
  DrilldownTransactionRow,
  FinancialReportResult,
} from "@/lib/financial-engine";

interface MetaOption {
  id: string;
  name: string;
}

interface AuditLogRow {
  id: string;
  entityType: string;
  action: string;
  summary: string;
  performedByName: string;
  createdAt: string;
}

export function FinancialDashboardClient({ canExport }: { canExport: boolean }) {
  const fyOptions = useMemo(() => getRecentFinancialYears(5), []);
  const [financialYear, setFinancialYear] = useState(getFinancialYearForDate(new Date()));
  const [billingEntityId, setBillingEntityId] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientGroupId, setClientGroupId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [report, setReport] = useState<FinancialReportResult | null>(null);
  const [billingEntities, setBillingEntities] = useState<MetaOption[]>([]);
  const [clientGroups, setClientGroups] = useState<MetaOption[]>([]);
  const [clients, setClients] = useState<MetaOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Card Drilldown Modal
  const [drillCard, setDrillCard] = useState<{
    key: FinancialCardKey;
    label: string;
  } | null>(null);
  const [drillRows, setDrillRows] = useState<DrilldownTransactionRow[]>([]);
  const [drillSearch, setDrillSearch] = useState("");
  const [drillSortAsc, setDrillSortAsc] = useState(false);
  const [drillPage, setDrillPage] = useState(1);
  const [drillLoading, setDrillLoading] = useState(false);

  // Audit Log Drawer
  const [showAudit, setShowAudit] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);

  const buildQueryString = useCallback(
    (extra?: Record<string, string>) => {
      const qs = new URLSearchParams();
      qs.set("financialYear", financialYear);
      if (billingEntityId) qs.set("billingEntityId", billingEntityId);
      if (clientId) qs.set("clientId", clientId);
      if (clientGroupId) qs.set("clientGroupId", clientGroupId);
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);
      if (extra) {
        Object.entries(extra).forEach(([k, v]) => qs.set(k, v));
      }
      return qs.toString();
    },
    [financialYear, billingEntityId, clientId, clientGroupId, dateFrom, dateTo]
  );

  const loadReport = useCallback(
    async (includeOlder = false) => {
      if (includeOlder) setLoadingOlder(true);
      else setLoading(true);
      try {
        const qs = buildQueryString(
          includeOlder ? { includeOlderBillsSegment: "1" } : undefined
        );
        const res = await fetch(`/api/financial/dashboard?${qs}`);
        if (res.ok) {
          const data = await res.json();
          setReport(data.report);
          setBillingEntities(data.meta?.billingEntities || []);
          setClientGroups(data.meta?.clientGroups || []);
        }
      } finally {
        setLoading(false);
        setLoadingOlder(false);
      }
    },
    [buildQueryString]
  );

  useEffect(() => {
    fetch("/api/clients?limit=100")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.clients) setClients(d.clients);
      });
  }, []);

  useEffect(() => {
    loadReport(false);
  }, [loadReport]);

  async function openCardDrilldown(key: FinancialCardKey, label: string) {
    setDrillCard({ key, label });
    setDrillSearch("");
    setDrillPage(1);
    setDrillLoading(true);
    try {
      const qs = buildQueryString({ cardKey: key });
      const res = await fetch(`/api/financial/dashboard?${qs}`);
      if (res.ok) {
        const d = await res.json();
        setDrillRows(d.rows || []);
      }
    } finally {
      setDrillLoading(false);
    }
  }

  async function openAuditLogs() {
    setShowAudit(true);
    const res = await fetch("/api/financial/audit-logs?limit=50");
    if (res.ok) {
      const d = await res.json();
      setAuditLogs(d.logs || []);
    }
  }

  const filteredDrillRows = useMemo(() => {
    const q = drillSearch.trim().toLowerCase();
    const list = q
      ? drillRows.filter(
          (r) =>
            r.referenceNo.toLowerCase().includes(q) ||
            r.clientName.toLowerCase().includes(q) ||
            r.clientGroupName.toLowerCase().includes(q) ||
            r.type.toLowerCase().includes(q) ||
            r.segment.toLowerCase().includes(q)
        )
      : drillRows;
    return [...list].sort((a, b) =>
      drillSortAsc ? a.amount - b.amount : b.amount - a.amount
    );
  }, [drillRows, drillSearch, drillSortAsc]);

  const pageSize = 15;
  const drillTotalPages = Math.max(1, Math.ceil(filteredDrillRows.length / pageSize));
  const pagedDrillRows = filteredDrillRows.slice(
    (drillPage - 1) * pageSize,
    drillPage * pageSize
  );

  const cardGroupColor: Record<string, string> = {
    opening: "border-l-4 border-l-slate-500",
    billing: "border-l-4 border-l-indigo-600",
    collection: "border-l-4 border-l-emerald-600",
    adjustments: "border-l-4 border-l-amber-500",
    outstanding: "border-l-4 border-l-rose-600",
    advance: "border-l-4 border-l-purple-600",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Financial Dashboard & Reconciliation
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time financial reconciliation, ageing, firm-wise & segment-wise analytics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/invoices"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Invoice Management
          </Link>
          <Link
            href="/financials/statement"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Client Statement
          </Link>
          <Link
            href="/financials/operations"
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Operations & Registers
          </Link>
          <button
            onClick={openAuditLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <History className="w-4 h-4" />
            Audit Trail
          </button>
          {canExport && (
            <a
              href={`/api/financial/dashboard?${buildQueryString({ export: "csv" })}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              <Download className="w-4 h-4" />
              Export Excel/CSV
            </a>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <select
          value={financialYear}
          onChange={(e) => setFinancialYear(e.target.value)}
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
          onChange={(e) => setBillingEntityId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Billing Entities</option>
          {billingEntities.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={clientGroupId}
          onChange={(e) => setClientGroupId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Client Groups</option>
          {clientGroups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
      </div>

      {/* Reconciliation Status Banner */}
      {report && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${
            report.reconciliation.isReconciled
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {report.reconciliation.isReconciled ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            )}
            <span>
              {report.reconciliation.isReconciled
                ? "Books Reconciled: Opening + Billing - Collection - Discounts - Credit Notes - Settled Advances = Net Outstanding Before Advances"
                : "Reconciliation check flagged a difference."}
            </span>
          </div>
          <div className="text-xs font-semibold">
            Unapplied Advance Liability: {formatINR(report.reconciliation.unappliedAdvanceLiability)}
          </div>
        </div>
      )}

      {loading && !report && (
        <div className="text-sm text-slate-500 py-8 text-center">
          Calculating financial reconciliation...
        </div>
      )}

      {/* 20 Financial Summary Cards */}
      {report && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Financial Summary (Click any card for transaction report)
            </h2>
            <button
              onClick={() => loadReport(false)}
              className="inline-flex items-center gap-1 text-xs text-indigo-600 font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {FINANCIAL_SUMMARY_CARD_META.map((card) => {
              const value = report.summary[card.key];
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => openCardDrilldown(card.key, card.label)}
                  className={`text-left bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md hover:border-indigo-300 transition ${
                    cardGroupColor[card.group] || ""
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                    <span>#{card.number}</span>
                    <span className="uppercase">{card.group}</span>
                  </div>
                  <div className="text-xs font-medium text-slate-600 mt-1 line-clamp-2 min-h-[32px]">
                    {card.label}
                  </div>
                  <div className="text-lg font-bold text-slate-900 mt-1.5">
                    {formatINR(value)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 21. Ageing & 22. Top 20 Outstanding Clients */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              21. Ageing Of Outstanding
            </h3>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Bucket</th>
                  <th className="px-3 py-2 text-right">Open Items</th>
                  <th className="px-3 py-2 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.ageing.map((row) => (
                  <tr key={row.bucket}>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{row.bucket}</td>
                    <td className="px-3 py-2.5 text-right text-slate-600">{row.count}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {formatINR(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              22. Top 20 Outstanding Clients (By Client Group)
            </h3>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left">Client Group</th>
                    <th className="px-3 py-2 text-right">Billing</th>
                    <th className="px-3 py-2 text-right">Collection</th>
                    <th className="px-3 py-2 text-right">Outstanding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.topOutstandingClients.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                        No outstanding balances.
                      </td>
                    </tr>
                  ) : (
                    report.topOutstandingClients.map((c) => (
                      <tr key={c.clientGroupKey}>
                        <td className="px-3 py-2 font-medium text-slate-800">{c.clientGroupName}</td>
                        <td className="px-3 py-2 text-right">{formatINR(c.totalBilling)}</td>
                        <td className="px-3 py-2 text-right text-emerald-700">{formatINR(c.collection)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-rose-600">
                          {formatINR(c.outstanding)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 23. Billing By Firm & 24. Collection By Firm */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              23. Billing By Firm
            </h3>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Firm</th>
                  <th className="px-3 py-2 text-right">Bills</th>
                  <th className="px-3 py-2 text-right">Debit Notes</th>
                  <th className="px-3 py-2 text-right">Credit Notes</th>
                  <th className="px-3 py-2 text-right">Net Billing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.billingByFirm.map((f) => (
                  <tr key={f.billingEntityId}>
                    <td className="px-3 py-2.5 font-medium">{f.firmName}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(f.billsTotal)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(f.debitNotesTotal)}</td>
                    <td className="px-3 py-2.5 text-right text-amber-700">{formatINR(f.creditNotesTotal)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatINR(f.netBilling)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
            <h3 className="text-base font-bold text-slate-900 mb-3">
              24. Collection By Firm
            </h3>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2 text-left">Firm</th>
                  <th className="px-3 py-2 text-right">Cash</th>
                  <th className="px-3 py-2 text-right">Bank</th>
                  <th className="px-3 py-2 text-right">TDS</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.collectionByFirm.map((f) => (
                  <tr key={f.billingEntityId}>
                    <td className="px-3 py-2.5 font-medium">{f.firmName}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(f.cashCollection)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(f.bankCollection)}</td>
                    <td className="px-3 py-2.5 text-right text-indigo-700">{formatINR(f.tdsCollection)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                      {formatINR(f.totalCollection)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 25. Segment-Wise Revenue This Year */}
      {report && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            25. Segment-Wise Revenue This Year (FY {report.financialYear})
          </h3>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Segment</th>
                <th className="px-3 py-2 text-right">Bills Excl Tax</th>
                <th className="px-3 py-2 text-right">DN Excl Tax</th>
                <th className="px-3 py-2 text-right">Tax</th>
                <th className="px-3 py-2 text-right">Receipts</th>
                <th className="px-3 py-2 text-right">Receipt Tax</th>
                <th className="px-3 py-2 text-right">Discounts</th>
                <th className="px-3 py-2 text-right">Credit Notes</th>
                <th className="px-3 py-2 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.segmentRevenueThisYear.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-slate-400">
                    No segment billing recorded for this year.
                  </td>
                </tr>
              ) : (
                report.segmentRevenueThisYear.map((s) => (
                  <tr key={s.segment}>
                    <td className="px-3 py-2.5 font-medium">{s.segment}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.billsExclTax)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.debitNotesExclTax)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.tax)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700">{formatINR(s.receipts)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.receiptTax)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.discounts)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(s.creditNotes)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-rose-600">
                      {formatINR(s.outstanding)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 26. Segment-Wise Revenue On Older Bills (On Demand) */}
      {report && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-900">
              26. Segment-Wise Revenue On Older Bills
            </h3>
            <button
              onClick={() => loadReport(true)}
              disabled={loadingOlder}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
            >
              {loadingOlder
                ? "Loading..."
                : report.segmentRevenueOlderBills
                ? "Reload Older Bills Report"
                : "Load Older Bills Report"}
            </button>
          </div>
          {!report.segmentRevenueOlderBills ? (
            <p className="text-xs text-slate-500">
              Click &quot;Load Older Bills Report&quot; to compute segment-wise collections against previous financial years&apos; invoices.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2 text-left">Segment</th>
                    <th className="px-3 py-2 text-right">Receipts</th>
                    <th className="px-3 py-2 text-right">Receipt Tax</th>
                    <th className="px-3 py-2 text-right">Cash</th>
                    <th className="px-3 py-2 text-right">Bank</th>
                    <th className="px-3 py-2 text-right">TDS</th>
                    <th className="px-3 py-2 text-right">Discounts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.segmentRevenueOlderBills.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                        No collections against earlier financial years&apos; invoices.
                      </td>
                    </tr>
                  ) : (
                    report.segmentRevenueOlderBills.map((r) => (
                      <tr key={r.segment}>
                        <td className="px-3 py-2.5 font-medium">{r.segment}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">{formatINR(r.receipts)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.receiptTax)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.cashCollection)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.bankCollection)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.tdsCollection)}</td>
                        <td className="px-3 py-2.5 text-right">{formatINR(r.discounts)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 27. Advance Receipts By Client Group */}
      {report && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 overflow-x-auto">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            27. Advance Receipts By Client Group
          </h3>
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Client Group</th>
                <th className="px-3 py-2 text-right">Opening Advance</th>
                <th className="px-3 py-2 text-right">Advances Received</th>
                <th className="px-3 py-2 text-right">Advances Settled</th>
                <th className="px-3 py-2 text-right">Net Unapplied Advance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.advancesByClientGroup.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                    No advance receipts recorded.
                  </td>
                </tr>
              ) : (
                report.advancesByClientGroup.map((a) => (
                  <tr key={a.clientGroupKey}>
                    <td className="px-3 py-2.5 font-medium">{a.clientGroupName}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(a.openingAdvance)}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(a.advancesReceived)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-700">{formatINR(a.advancesSettled)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-purple-700">
                      {formatINR(a.netUnappliedAdvance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Card Drilldown Modal */}
      {drillCard && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{drillCard.label}</h2>
                <p className="text-xs text-slate-500">
                  FY {financialYear} • {filteredDrillRows.length} transaction(s)
                </p>
              </div>
              <div className="flex items-center gap-2">
                {canExport && (
                  <a
                    href={`/api/financial/dashboard?${buildQueryString({
                      cardKey: drillCard.key,
                      export: "csv",
                    })}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </a>
                )}
                <button onClick={() => setDrillCard(null)}>
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  placeholder="Search reference, client, segment..."
                  value={drillSearch}
                  onChange={(e) => {
                    setDrillSearch(e.target.value);
                    setDrillPage(1);
                  }}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <button
                onClick={() => setDrillSortAsc((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Sort Amount ({drillSortAsc ? "Low-High" : "High-Low"})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {drillLoading ? (
                <div className="text-sm text-slate-500 text-center py-8">Loading transactions...</div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Ref #</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Client / Group</th>
                      <th className="px-3 py-2 text-left">Firm</th>
                      <th className="px-3 py-2 text-left">Segment</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedDrillRows.map((r) => (
                      <tr key={`${r.id}-${r.type}`}>
                        <td className="px-3 py-2">{r.date.slice(0, 10)}</td>
                        <td className="px-3 py-2 font-medium">{r.referenceNo}</td>
                        <td className="px-3 py-2">{r.type}</td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{r.clientName}</div>
                          <div className="text-slate-400">{r.clientGroupName}</div>
                        </td>
                        <td className="px-3 py-2">{r.billingEntityName}</td>
                        <td className="px-3 py-2">{r.segment}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatINR(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {drillTotalPages > 1 && (
              <div className="px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
                <span>Page {drillPage} of {drillTotalPages}</span>
                <div className="flex gap-2">
                  <button
                    disabled={drillPage <= 1}
                    onClick={() => setDrillPage((p) => p - 1)}
                    className="px-3 py-1 border rounded disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <button
                    disabled={drillPage >= drillTotalPages}
                    onClick={() => setDrillPage((p) => p + 1)}
                    className="px-3 py-1 border rounded disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Audit Trail Modal */}
      {showAudit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold">Financial Audit Trail</h2>
              <button onClick={() => setShowAudit(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-2">
              {auditLogs.map((l) => (
                <div key={l.id} className="p-3 rounded-lg border border-slate-100 bg-slate-50 text-xs">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span>{l.entityType} • {l.action}</span>
                    <span className="text-slate-400">{new Date(l.createdAt).toLocaleString("en-IN")}</span>
                  </div>
                  <div className="text-slate-700 mt-1">{l.summary}</div>
                  <div className="text-slate-400 mt-0.5">By: {l.performedByName}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
