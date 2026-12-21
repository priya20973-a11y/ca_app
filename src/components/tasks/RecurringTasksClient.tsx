"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Play, Plus, Repeat, Trash2, X } from "lucide-react";
import {
  RECURRENCE_FREQUENCY_LABELS,
  TASK_PRIORITY_LABELS,
  type RecurrenceFrequencyType,
  type TaskPriorityType,
} from "@/lib/task-constants";

interface RuleRow {
  id: string;
  name: string;
  description: string | null;
  serviceId: string;
  serviceName: string;
  frequency: RecurrenceFrequencyType;
  dayOfMonth: number | null;
  leadDaysBeforeDue: number;
  priority: TaskPriorityType;
  applyToAllClients: boolean;
  assignedStaff: { id: string; name: string } | null;
  autoAssignFromClient: boolean;
  isActive: boolean;
  lastRunAt: string | null;
  generatedCount: number;
}

interface MetaOption {
  id: string;
  name: string;
}

export function RecurringTasksClient() {
  const [rules, setRules] = useState<RuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<string>("");

  const [services, setServices] = useState<MetaOption[]>([]);
  const [clients, setClients] = useState<MetaOption[]>([]);
  const [staffList, setStaffList] = useState<MetaOption[]>([]);

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [frequency, setFrequency] = useState<RecurrenceFrequencyType>("MONTHLY");
  const [dayOfMonth, setDayOfMonth] = useState<number>(20);
  const [leadDays, setLeadDays] = useState<number>(10);
  const [priority, setPriority] = useState<TaskPriorityType>("HIGH");
  const [applyAll, setApplyAll] = useState(true);
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [staffId, setStaffId] = useState("");
  const [milestonesText, setMilestonesText] = useState("");

  useEffect(() => {
    fetch("/api/task-meta")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setServices(d.services ?? []);
        setClients(d.clients ?? []);
        setStaffList(d.staff ?? []);
      })
      .catch(() => {});
  }, []);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/recurring-tasks", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const milestoneTitles = milestonesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/recurring-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          serviceId,
          frequency,
          dayOfMonth,
          leadDaysBeforeDue: leadDays,
          priority,
          applyToAllClients: applyAll,
          clientIds: applyAll ? [] : selectedClients,
          assignedStaffId: staffId || null,
          autoAssignFromClient: !staffId,
          milestoneTitles,
        }),
      });
      if (res.ok) {
        setShowModal(false);
        setName("");
        setMilestonesText("");
        await loadRules();
      }
    } finally {
      setSaving(false);
    }
  }

  async function runRulesNow(ruleId?: string) {
    setRunning(true);
    setRunResult("");
    try {
      const res = await fetch("/api/recurring-tasks/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ruleId ? { ruleId } : {}),
      });
      const data = await res.json();
      if (res.ok) {
        setRunResult(
          `Generated ${data.generated} new task(s). Skipped ${data.skippedDuplicates} duplicate(s) for the current period.`
        );
        await loadRules();
      } else {
        setRunResult(data.error || "Failed to run recurring rules.");
      }
    } finally {
      setRunning(false);
    }
  }

  async function toggleActive(rule: RuleRow) {
    await fetch(`/api/recurring-tasks/${rule.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    await loadRules();
  }

  async function deleteRule(id: string) {
    if (!confirm("Delete this recurring rule? Existing generated tasks will remain.")) return;
    await fetch(`/api/recurring-tasks/${id}`, { method: "DELETE" });
    await loadRules();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Recurring & Automatic Tasks</h1>
          <p className="text-sm text-slate-500 mt-1">
            Automate periodic compliance tasks (e.g. Monthly GSTR-3B, Quarterly TDS) with duplicate protection.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => runRulesNow()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Run All Rules Now
          </button>
          <button
            type="button"
            onClick={() => {
              setServiceId(services[0]?.id ?? "");
              setShowModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            New Recurring Rule
          </button>
        </div>
      </div>

      {runResult && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {runResult}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading rules...
          </div>
        ) : rules.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No recurring rules configured yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Rule Name</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Frequency</th>
                  <th className="py-3 px-4">Scope & Assignee</th>
                  <th className="py-3 px-4">Generated</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rules.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Repeat className="w-3.5 h-3.5 text-indigo-600" />
                        {r.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Due day: {r.dayOfMonth || "Auto"} • Lead: {r.leadDaysBeforeDue}d
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{r.serviceName}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">
                      {RECURRENCE_FREQUENCY_LABELS[r.frequency]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{r.applyToAllClients ? "All Applicable Clients" : "Selected Clients"}</div>
                      <div>Staff: {r.assignedStaff?.name || "Auto-assign"}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 font-semibold">
                      {r.generatedCount}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleActive(r)}
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          r.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {r.isActive ? "Active" : "Paused"}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={running || !r.isActive}
                        onClick={() => runRulesNow(r.id)}
                        className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 mr-2 disabled:opacity-50"
                      >
                        Run
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRule(r.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Create Recurring Rule</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rule Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Monthly GSTR-3B Return"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Service *
                  </label>
                  <select
                    required
                    value={serviceId}
                    onChange={(e) => setServiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RecurrenceFrequencyType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {Object.entries(RECURRENCE_FREQUENCY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Deadline Day (1-31)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Lead Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={leadDays}
                    onChange={(e) => setLeadDays(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriorityType)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                  >
                    {Object.entries(TASK_PRIORITY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Staff (leave blank to auto-assign per client)
                </label>
                <select
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                >
                  <option value="">Auto-assign from client / workload</option>
                  {staffList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={applyAll}
                    onChange={(e) => setApplyAll(e.target.checked)}
                  />
                  Apply to all active clients mapped to this service
                </label>
                {!applyAll && (
                  <select
                    multiple
                    value={selectedClients}
                    onChange={(e) =>
                      setSelectedClients(Array.from(e.target.selectedOptions, (o) => o.value))
                    }
                    className="mt-2 w-full px-3 py-2 text-xs rounded-lg border border-slate-300 h-28"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Milestones (one per line, optional)
                </label>
                <textarea
                  rows={3}
                  value={milestonesText}
                  onChange={(e) => setMilestonesText(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm rounded-lg bg-indigo-600 text-white font-semibold"
                >
                  {saving ? "Creating..." : "Create Rule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
