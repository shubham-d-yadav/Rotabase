"use client";

import { apiFetch } from "@/lib/api-fetch";

import { useMonthSelection } from "@/lib/use-months";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Button, EmptyState, ErrorBanner, StatusChip } from "@/components/ui";
import { Check, RefreshCw } from "lucide-react";

interface ConflictRow {
  id: string;
  code: string;
  severity: string;
  category: string;
  date: string | null;
  brandId: string | null;
  processId: string | null;
  employeeId: string | null;
  explanation: string;
  required: number | null;
  actual: number | null;
  status: string;
  acknowledgedNote: string | null;
}

export default function ConflictsPage() {
  const { month, setMonth, monthOptions } = useMonthSelection();
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [groupBy, setGroupBy] = useState<"none" | "brand" | "process" | "date">("none");
  const [conflicts, setConflicts] = useState<ConflictRow[]>([]);
  const [brands, setBrands] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [processes, setProcesses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rRes, bRes, pRes] = await Promise.all([
        apiFetch(`/api/rosters?month=${month}`),
        apiFetch("/api/brands"),
        apiFetch("/api/processes"),
      ]);
      const [rJson, bJson, pJson] = await Promise.all([
        rRes.json(),
        bRes.json(),
        pRes.json(),
      ]);
      setBrands(bJson.brands ?? []);
      setProcesses(pJson.processes ?? []);
      const vid = rJson.roster?.currentVersionId;
      setVersionId(vid ?? null);
      if (!vid) {
        setConflicts([]);
        return;
      }
      const cRes = await apiFetch(`/api/versions/${vid}/conflicts`);
      const cJson = await cRes.json();
      setConflicts(cJson.conflicts ?? []);
    } catch {
      setError("Failed to load conflicts");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function acknowledge(id: string) {
    const note = window.prompt(
      "Acknowledge note (does not bypass publish gate for CRITICAL):"
    );
    if (note === null) return;
    await apiFetch(`/api/conflicts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "acknowledged", acknowledgedNote: note }),
    });
    await load();
  }

  const brandMap = new Map(brands.map((b) => [b.id, `${b.code} ${b.name}`]));
  const procMap = new Map(processes.map((p) => [p.id, `${p.code} (${p.name})`]));

  const visible =
    severityFilter === "ALL"
      ? conflicts
      : conflicts.filter((c) => c.severity === severityFilter);

  const grouped = new Map<string, ConflictRow[]>();
  for (const c of visible) {
    let key = "All Conflicts";
    if (groupBy === "brand") {
      key = c.brandId ? brandMap.get(c.brandId) ?? "Unknown Brand" : "Employee / Rule";
    } else if (groupBy === "process") {
      key = c.processId ? procMap.get(c.processId) ?? "Unknown Process" : "General";
    } else if (groupBy === "date") {
      key = c.date ?? "Undated";
    }
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(c);
  }

  return (
    <AppShell
      title="Conflict Center"
      subtitle="Group and triage hard constraint violations, coverage gaps, and soft preference notes"
      actions={
        <>
          <select
            aria-label="Month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-2.5 py-1.5 text-[13px] font-mono-data bg-white border border-[#D4D8D1] rounded-[4px]"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <Button variant="secondary" onClick={load} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        </>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 surface-card p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {["ALL", "CRITICAL", "WARNING", "SOFT", "INFO"].map((sev) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(sev)}
              className={`px-2.5 py-1 text-[12px] font-mono-data rounded-[4px] cursor-pointer ${
                severityFilter === sev
                  ? "bg-[#176B60] text-white"
                  : "text-[#5A635E] hover:bg-[#F7F7F4]"
              }`}
            >
              {sev} (
              {sev === "ALL"
                ? conflicts.length
                : conflicts.filter((c) => c.severity === sev).length}
              )
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[12px]">
          <span className="text-[#5A635E]">Group by:</span>
          <select
            aria-label="Group conflicts by"
            value={groupBy}
            onChange={(e) =>
              setGroupBy(e.target.value as "none" | "brand" | "process" | "date")
            }
            className="px-2 py-1 border border-[#D4D8D1] rounded-[4px] bg-white"
          >
            <option value="none">None (Severity)</option>
            <option value="brand">Brand</option>
            <option value="process">Process</option>
            <option value="date">Date</option>
          </select>
        </div>
      </div>

      {!loading && !versionId && (
        <EmptyState
          title="No roster generated yet"
          description="Generate the monthly roster first to inspect coverage and constraint conflicts."
          action={
            <Link href="/roster">
              <Button>Go to Monthly Roster</Button>
            </Link>
          }
        />
      )}

      {versionId && visible.length === 0 && !loading && (
        <EmptyState
          title="No conflicts matching filter"
          description="All checks in this severity tier are clear."
        />
      )}

      {visible.length > 0 && (
        <div className="space-y-4">
          {Array.from(grouped.entries()).map(([groupTitle, rows]) => (
            <div key={groupTitle} className="surface-card overflow-x-auto">
              {groupBy !== "none" && (
                <div className="px-4 py-2 bg-[#F7F7F4] border-b border-[#E0E2DC] text-[13px] font-semibold flex justify-between">
                  <span>{groupTitle}</span>
                  <span className="font-mono-data text-[#5A635E]">
                    {rows.length} issue(s)
                  </span>
                </div>
              )}
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                    <th className="px-3 py-2 font-semibold">Severity</th>
                    <th className="px-3 py-2 font-semibold">Code</th>
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Impact</th>
                    <th className="px-3 py-2 font-semibold">Reason &amp; Resolution</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr
                      key={c.id}
                      className="border-b border-[#E0E2DC]/70 hover:bg-[#F7F7F4]/50"
                    >
                      <td className="px-3 py-2.5">
                        <StatusChip status={c.severity} />
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[12px] font-medium">
                        {c.code}
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[12px]">
                        {c.date ?? "-"}
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[12px]">
                        {c.required !== null && c.actual !== null
                          ? `${c.actual}/${c.required}`
                          : c.category}
                      </td>
                      <td className="px-3 py-2.5 max-w-xl">
                        <p>{c.explanation}</p>
                        {c.acknowledgedNote && (
                          <p className="text-[11px] text-[#5A635E] mt-0.5">
                            Note: {c.acknowledgedNote}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-[12px]">
                        {c.status}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {c.status === "open" && (
                            <Button
                              variant="secondary"
                              onClick={() => acknowledge(c.id)}
                            >
                              <Check className="w-3 h-3" />
                              Ack
                            </Button>
                          )}
                          <Link
                            href="/brands"
                            className="text-[12px] text-[#176B60] font-medium hover:underline"
                          >
                            Assign Backup
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
