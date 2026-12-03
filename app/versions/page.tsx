"use client";

import { apiFetch } from "@/lib/api-fetch";

import { useMonthSelection } from "@/lib/use-months";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Button, EmptyState, ErrorBanner, StatusChip } from "@/components/ui";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileDown,
  GitCompare,
  UploadCloud,
} from "lucide-react";
import { downloadRosterPdf } from "@/lib/pdf-export";

interface VersionRow {
  id: string;
  versionNo: number;
  kind: string;
  createdBy: string;
  solverStatus: string;
  createdAt: string;
  summaryJson: Record<string, number>;
}

interface DiffItem {
  employeeCode: string;
  date: string;
  before: string;
  after: string;
}

interface AuditRow {
  id: string;
  entity: string;
  entityId: string;
  action: string;
  actor: string;
  at: string;
}

export default function VersionsPage() {
  const { month, setMonth, monthOptions } = useMonthSelection();
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [rosterStatus, setRosterStatus] = useState("draft");
  const [criticalCount, setCriticalCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [diffs, setDiffs] = useState<DiffItem[] | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const sessRes = await apiFetch("/api/auth/session");
      const sessJson = sessRes.ok ? await sessRes.json() : { user: null };
      const isManager = sessJson.user?.role === "manager";
      const [res, aRes] = await Promise.all([
        apiFetch(`/api/rosters?month=${month}`),
        isManager ? apiFetch("/api/audit") : Promise.resolve(null),
      ]);
      const j = await res.json();
      setRosterStatus(j.roster?.status ?? "draft");
      const vs: VersionRow[] = j.versions ?? [];
      setVersions(vs);
      if (vs.length >= 2) {
        setCompareA(vs[1].id);
        setCompareB(vs[0].id);
      }
      if (vs[0]) {
        const cRes = await apiFetch(`/api/versions/${vs[0].id}/conflicts?severity=CRITICAL`);
        if (cRes.ok) {
          const cJ = await cRes.json();
          setCriticalCount((cJ.conflicts ?? []).length);
        }
      }
      if (aRes && aRes.ok) {
        const aJ = await aRes.json();
        setAudit((aJ.audit ?? []).slice(0, 20));
      }
    } catch {
      setError("Failed to load version history");
    }
  }, [month]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function exportVersionPdf(v: VersionRow, scope: "monthly" | "weekly") {
    setBusy(true);
    setError(null);
    try {
      const [viewRes, holRes] = await Promise.all([
        apiFetch(`/api/versions/${v.id}/views/company`),
        apiFetch("/api/holidays"),
      ]);
      if (!viewRes.ok) throw new Error("Failed to load version data for PDF");
      const view = await viewRes.json();
      const holJson = holRes.ok ? await holRes.json() : { holidays: [] };
      const holDates = new Set<string>(
        (holJson.holidays ?? [])
          .filter((h: { scopeBrandId: string | null; date: string }) => !h.scopeBrandId && h.date.startsWith(month))
          .map((h: { date: string }) => h.date)
      );
      const filename = await downloadRosterPdf({
        scope,
        weekIndex: 0,
        month,
        versionNo: v.versionNo,
        rosterStatus,
        solverStatus: v.solverStatus,
        dates: view.dates ?? [],
        employees: view.employees ?? [],
        pods: view.pods ?? [],
        entries: view.entries ?? [],
        conflicts: view.conflicts ?? [],
        coverageResults: view.coverageResults ?? [],
        holidayDates: holDates,
      });
      setToast(`Downloaded ${filename}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setBusy(false);
    }
  }

  async function publish(vid: string) {
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch(`/api/versions/${vid}/publish`, { method: "POST" });
      const j = await res.json();
      if (!res.ok) {
        const critCount = j.details?.criticalCount ?? j.criticalCount ?? 0;
        const msg =
          res.status === 422 && critCount > 0
            ? `${j.error || "Publish refused"} (${critCount} critical conflicts)`
            : j.error || "Publish refused";
        throw new Error(msg);
      }
      setToast("Version published successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publish refused");
    } finally {
      setBusy(false);
    }
  }

  async function approve(vid: string) {
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      const res = await apiFetch(`/api/versions/${vid}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: "approved",
          note: "Approved in Versions view",
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Approval failed");
      }
      setToast("Approval recorded.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setBusy(false);
    }
  }

  async function runCompare() {
    if (!compareA || !compareB) return;
    setBusy(true);
    setError(null);
    try {
      const [resA, resB, empRes] = await Promise.all([
        apiFetch(`/api/versions/${compareA}`),
        apiFetch(`/api/versions/${compareB}`),
        apiFetch("/api/employees"),
      ]);
      const [jA, jB, jE] = await Promise.all([
        resA.json(),
        resB.json(),
        empRes.json(),
      ]);
      const empMap = new Map<string, string>(
        (jE.employees ?? []).map((e: { id: string; code: string }) => [
          e.id,
          e.code,
        ])
      );
      const mapA = new Map<string, string>();
      for (const e of jA.entries ?? []) {
        const alloc = (e.allocations ?? [])
          .map(
            (a: { brandCode: string; processCode: string }) =>
              `${a.brandCode}-${a.processCode}`
          )
          .sort()
          .join(",");
        mapA.set(
          `${e.employeeId}::${e.date}`,
          `${e.state}${alloc ? ` [${alloc}]` : ""}`
        );
      }
      const list: DiffItem[] = [];
      for (const e of jB.entries ?? []) {
        const alloc = (e.allocations ?? [])
          .map(
            (a: { brandCode: string; processCode: string }) =>
              `${a.brandCode}-${a.processCode}`
          )
          .sort()
          .join(",");
        const afterStr = `${e.state}${alloc ? ` [${alloc}]` : ""}`;
        const beforeStr = mapA.get(`${e.employeeId}::${e.date}`) ?? "NONE";
        if (beforeStr !== afterStr) {
          list.push({
            employeeCode: empMap.get(e.employeeId) ?? e.employeeId,
            date: e.date,
            before: beforeStr,
            after: afterStr,
          });
        }
      }
      setDiffs(list);
    } catch {
      setError("Failed to compare versions");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell
      title="Versions & Publishing"
      subtitle="Publish readiness gate, immutable version snapshots, before/after diff, and audit trail"
      actions={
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
      }
    >
      {toast && (
        <div className="mb-4 px-3 py-2 bg-white border border-[#2A7B4F] text-[#2A7B4F] rounded-[4px] text-[13px]">
          {toast}
        </div>
      )}

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {versions.length === 0 ? (
        <EmptyState
          title="No versions yet"
          description="Generate a roster on the Monthly Roster page to create v1."
        />
      ) : (
        <div className="space-y-6">
          {/* Publish Readiness Gate */}
          <div
            className={`surface-card p-4 flex flex-wrap items-center justify-between gap-3 ${
              criticalCount > 0
                ? "border-[#B83227]/50 bg-[#B83227]/5"
                : "border-[#2A7B4F]/50 bg-[#2A7B4F]/5"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {criticalCount > 0 ? (
                <AlertTriangle className="w-5 h-5 text-[#B83227]" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-[#2A7B4F]" />
              )}
              <div>
                <div className="font-semibold text-[14px] text-[#202522]">
                  {criticalCount > 0
                    ? `Publish Blocked: ${criticalCount} Critical Conflict(s) Open`
                    : "Publish Ready: Zero Critical Conflicts"}
                </div>
                <div className="text-[12px] text-[#5A635E]">
                  Publishing re-runs the independent validator inside an atomic transaction and blocks on any CRITICAL conflict.
                </div>
              </div>
            </div>
            {criticalCount > 0 && (
              <Link href="/conflicts">
                <Button variant="secondary">Review Blocking Conflicts →</Button>
              </Link>
            )}
          </div>

          {/* Version History */}
          <div className="surface-card overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                  <th className="px-3 py-2">Version</th>
                  <th className="px-3 py-2">Kind</th>
                  <th className="px-3 py-2">Validator Status</th>
                  <th className="px-3 py-2">Created By</th>
                  <th className="px-3 py-2">Created At</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id} className="border-b border-[#E0E2DC]/70">
                    <td className="px-3 py-2.5 font-mono-data font-semibold">
                      v{v.versionNo}
                    </td>
                    <td className="px-3 py-2.5 font-mono-data uppercase text-[12px]">
                      {v.kind}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip
                        status={
                          v.kind === "published" && rosterStatus === "published"
                            ? "PUBLISHED"
                            : v.solverStatus
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 text-[#5A635E]">{v.createdBy}</td>
                    <td className="px-3 py-2.5 font-mono-data text-[12px]">
                      {new Date(v.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <a
                          href={`/api/versions/${v.id}/export?format=csv`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] border border-[#D4D8D1] rounded-[8px] hover:bg-[#F7F7F4]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          CSV
                        </a>
                        <Button
                          variant="secondary"
                          onClick={() => void exportVersionPdf(v, "monthly")}
                          loading={busy}
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          Monthly PDF
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => void exportVersionPdf(v, "weekly")}
                          loading={busy}
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          Weekly PDF
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => approve(v.id)}
                          loading={busy}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => publish(v.id)}
                          loading={busy}
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          Publish
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Compare Versions */}
          {versions.length >= 2 && (
            <div className="surface-card p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[14px] font-semibold">Compare Versions</span>
                <select
                  aria-label="Base version"
                  value={compareA}
                  onChange={(e) => setCompareA(e.target.value)}
                  className="px-2 py-1 text-[12px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.versionNo} ({v.kind})
                    </option>
                  ))}
                </select>
                <span className="text-[12px] text-[#5A635E]">→</span>
                <select
                  aria-label="Target version"
                  value={compareB}
                  onChange={(e) => setCompareB(e.target.value)}
                  className="px-2 py-1 text-[12px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.versionNo} ({v.kind})
                    </option>
                  ))}
                </select>
                <Button variant="secondary" onClick={runCompare} loading={busy}>
                  <GitCompare className="w-3.5 h-3.5" />
                  Compare
                </Button>
              </div>

              {diffs !== null && (
                <div className="text-[12px]">
                  <p className="font-medium mb-2">
                    {diffs.length} changed cell(s) between selected versions
                  </p>
                  {diffs.length > 0 && (
                    <div className="max-h-56 overflow-y-auto border border-[#E0E2DC] rounded-[4px]">
                      <table className="w-full border-collapse font-mono-data">
                        <thead>
                          <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                            <th className="px-2.5 py-1.5">Emp</th>
                            <th className="px-2.5 py-1.5">Date</th>
                            <th className="px-2.5 py-1.5">Before</th>
                            <th className="px-2.5 py-1.5">After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {diffs.map((d, idx) => (
                            <tr key={idx} className="border-b border-[#E0E2DC]/60">
                              <td className="px-2.5 py-1">{d.employeeCode}</td>
                              <td className="px-2.5 py-1">{d.date}</td>
                              <td className="px-2.5 py-1 text-[#5A635E]">{d.before}</td>
                              <td className="px-2.5 py-1 text-[#176B60]">{d.after}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Audit Trail */}
          {audit.length > 0 && (
            <div className="surface-card overflow-x-auto">
              <div className="px-4 py-2.5 border-b border-[#E0E2DC] font-semibold text-[14px]">
                Operations Audit Trail
              </div>
              <table className="w-full text-[12px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Entity</th>
                    <th className="px-3 py-2">Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((a) => (
                    <tr key={a.id} className="border-b border-[#E0E2DC]/60">
                      <td className="px-3 py-1.5 font-mono-data text-[#5A635E]">
                        {new Date(a.at).toLocaleString()}
                      </td>
                      <td className="px-3 py-1.5 font-mono-data font-medium">
                        {a.action}
                      </td>
                      <td className="px-3 py-1.5 font-mono-data">{a.entity}</td>
                      <td className="px-3 py-1.5 text-[#5A635E]">{a.actor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
