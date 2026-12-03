"use client";

import { apiFetch } from "@/lib/api-fetch";

import { getDefaultDateInMonth } from "@/lib/months";
import { useMonthSelection } from "@/lib/use-months";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Button, EmptyState, ErrorBanner, StatusChip } from "@/components/ui";
import { CheckCircle2, Play, Zap } from "lucide-react";

interface ImpactReport {
  trigger: string;
  affected: Array<{
    date: string;
    brandCode: string;
    brandName: string;
    processCode: string;
    required: number;
    actualBefore: number;
    actualAfter: number;
    status: string;
    reason: string;
  }>;
  candidatesByGap: Array<{
    date: string;
    brandCode: string;
    processCode: string;
    candidates: Array<{
      employeeCode: string;
      employeeName: string;
      role: string;
      loadUnits: number;
      currentDayLoad: number;
      remainingCapacity: number;
      shiftCompatible: boolean;
      feasible: boolean;
      reasons: string[];
    }>;
  }>;
  proposals: Array<{
    id: string;
    title: string;
    description: string;
    resultingCriticalCount: number;
    residualGaps: string[];
  }>;
}

function ImpactContent() {
  const searchParams = useSearchParams();
  const { month, setMonth, monthOptions } = useMonthSelection();
  const [rosterId, setRosterId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [employeeId, setEmployeeId] = useState(searchParams.get("employeeId") || "");
  const [dateFrom, setDateFrom] = useState(searchParams.get("dateFrom") || getDefaultDateInMonth(month));
  const [dateTo, setDateTo] = useState(searchParams.get("dateTo") || getDefaultDateInMonth(month));
  const [type, setType] = useState<"leave" | "unavailability">("leave");
  const [report, setReport] = useState<ImpactReport | null>(null);
  const [diffCount, setDiffCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const init = useCallback(async () => {
    try {
      const [rRes, eRes] = await Promise.all([
        apiFetch(`/api/rosters?month=${month}`),
        apiFetch("/api/employees"),
      ]);
      const rJson = await rRes.json();
      const eJson = await eRes.json();
      setRosterId(rJson.roster?.id ?? null);
      setVersionId(rJson.roster?.currentVersionId ?? null);
      const emps = eJson.employees ?? [];
      setEmployees(emps);
      if (!employeeId && emps.length > 0) {
        setEmployeeId(emps[0].id);
      }
    } catch {
      setError("Failed to initialize impact workspace");
    }
  }, [month, employeeId]);

  useEffect(() => {
    queueMicrotask(() => {
      void init();
    });
  }, [init]);

  async function runAnalysis(e: React.FormEvent) {
    e.preventDefault();
    if (!versionId) {
      setError("Generate a roster for this month first.");
      return;
    }
    setBusy(true);
    setError(null);
    setDiffCount(null);
    try {
      const res = await apiFetch("/api/impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionId,
          type,
          employeeId,
          dateFrom,
          dateTo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Impact analysis failed");
      setReport(json.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impact analysis failed");
    } finally {
      setBusy(false);
    }
  }

  async function applyIncremental() {
    if (!rosterId || !versionId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/rosters/${rosterId}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseVersionId: versionId,
          affectedEmployeeIds: employeeId ? [employeeId] : [],
          affectedDates: [dateFrom, dateTo],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Regeneration failed");
      setDiffCount(json.diff?.length ?? 0);
      setVersionId(json.versionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Regeneration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Change Impact & What-If"
      subtitle="Compare before/after coverage, inspect capacity & shift-checked backups, and regenerate only affected slots"
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {diffCount !== null && (
        <div className="mb-4 px-4 py-2.5 bg-white border border-[#2A7B4F] text-[#2A7B4F] rounded-[4px] text-[13px] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>
            Incremental regeneration applied! {diffCount} cell(s) updated; all locked and unaffected allocations preserved.
          </span>
        </div>
      )}

      <form
        onSubmit={runAnalysis}
        className="surface-card p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
      >
        <div>
          <label className="block text-[12px] font-medium mb-1">Month</label>
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[13px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[12px] font-medium mb-1">Change Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as "leave" | "unavailability")}
            className="w-full px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
          >
            <option value="leave">Approved Leave</option>
            <option value="unavailability">Unavailability</option>
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="block text-[12px] font-medium mb-1">Employee</label>
          <select
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.code} - {e.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[12px] font-medium mb-1">From Date</label>
          <input
            type="date"
            aria-label="From Date"
            value={dateFrom}
            onChange={(e) => {
              const v = e.target.value;
              setDateFrom(v);
              setDateTo((prev) => (prev < v || prev === dateFrom ? v : prev));
            }}
            className="w-full px-2.5 py-1.5 text-[13px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
          />
        </div>
        <div>
          <label className="block text-[12px] font-medium mb-1">To Date</label>
          <input
            type="date"
            aria-label="To Date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-2.5 py-1.5 text-[13px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
          />
        </div>
        <div>
          <Button type="submit" loading={busy} className="w-full">
            <Zap className="w-3.5 h-3.5" />
            Analyze
          </Button>
        </div>
      </form>

      {!report && (
        <EmptyState
          title="Run a Change Impact simulation"
          description="Select an employee and date range, then click Analyze to preview affected brand-processes and ranked backups."
        />
      )}

      {report && (
        <div className="space-y-6">
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[12px] text-[#5A635E]">Simulated Change</div>
              <div className="text-[15px] font-semibold">{report.trigger}</div>
              {report.proposals[0] && (
                <p className="text-[12px] text-[#5A635E] mt-0.5">
                  Preview: {report.proposals[0].title} -{" "}
                  {report.proposals[0].resultingCriticalCount} critical conflict(s) after proposal
                </p>
              )}
            </div>
            <Button onClick={applyIncremental} loading={busy}>
              <Play className="w-3.5 h-3.5" />
              Apply Incremental Regeneration
            </Button>
          </div>

          <div className="surface-card overflow-x-auto">
            <div className="px-4 py-2.5 border-b border-[#E0E2DC] font-semibold text-[14px]">
              Before / After Coverage Comparison ({report.affected.length} affected)
            </div>
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Brand</th>
                  <th className="px-3 py-2">Process</th>
                  <th className="px-3 py-2">Required</th>
                  <th className="px-3 py-2">Before → After</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {report.affected.map((a, i) => (
                  <tr key={i} className="border-b border-[#E0E2DC]/70">
                    <td className="px-3 py-2 font-mono-data">{a.date}</td>
                    <td className="px-3 py-2">
                      <span className="font-mono-data font-medium mr-1.5">
                        {a.brandCode}
                      </span>
                      {a.brandName}
                    </td>
                    <td className="px-3 py-2 font-mono-data">{a.processCode}</td>
                    <td className="px-3 py-2 font-mono-data">{a.required}</td>
                    <td className="px-3 py-2 font-mono-data">
                      {a.actualBefore} → {a.actualAfter}
                    </td>
                    <td className="px-3 py-2">
                      <StatusChip
                        status={a.status === "COVERED" ? "FEASIBLE" : "CRITICAL"}
                      />
                    </td>
                    <td className="px-3 py-2 text-[#5A635E]">{a.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {report.candidatesByGap.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold">
                Ranked Backup Candidates (Eligibility, Capacity &amp; Shift Checked)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.candidatesByGap.map((g, i) => (
                  <div key={i} className="surface-card p-4">
                    <div className="font-mono-data font-semibold text-[13px] mb-2">
                      {g.date} - {g.brandCode} {g.processCode}
                    </div>
                    {g.candidates.length === 0 ? (
                      <p className="text-[12px] text-[#B83227]">
                        No eligible backup assigned.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {g.candidates.map((c, j) => (
                          <div
                            key={j}
                            className={`p-2.5 border rounded-[4px] text-[12px] ${
                              c.feasible
                                ? "border-[#2A7B4F]/45 bg-[#2A7B4F]/5"
                                : "border-[#E0E2DC] bg-[#F7F7F4]"
                            }`}
                          >
                            <div className="flex justify-between items-center font-medium gap-2">
                              <span>
                                {c.employeeCode} {c.employeeName} ({c.role})
                              </span>
                              <div className="flex items-center gap-1.5 font-mono-data text-[11px]">
                                <span
                                  className={
                                    c.shiftCompatible
                                      ? "text-[#2A7B4F]"
                                      : "text-[#B83227]"
                                  }
                                >
                                  {c.shiftCompatible ? "Shift OK" : "Shift Overlap"}
                                </span>
                                <span>·</span>
                                <span
                                  className={
                                    c.feasible ? "text-[#2A7B4F]" : "text-[#B83227]"
                                  }
                                >
                                  {c.feasible ? "FEASIBLE" : "REJECTED"}
                                </span>
                              </div>
                            </div>
                            <ul className="mt-1 text-[#5A635E] space-y-0.5">
                              {c.reasons.map((r, k) => (
                                <li key={k}>• {r}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export default function ImpactPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px]">Loading…</div>}>
      <ImpactContent />
    </Suspense>
  );
}
