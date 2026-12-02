"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { LandingPage } from "@/components/LandingPage";
import { Button, EmptyState, ErrorBanner, StatusChip } from "@/components/ui";
import { AlertTriangle, ArrowRight, Play, RefreshCw } from "lucide-react";

interface OverviewData {
  month: string;
  roster: { id: string; month: string; status: string; currentVersionId: string | null };
  version: {
    id: string;
    versionNo: number;
    solverStatus: string;
    needsRevalidation: boolean;
    summaryJson: Record<string, number>;
  } | null;
  conflicts: Array<{
    id: string;
    code: string;
    severity: string;
    date: string | null;
    explanation: string;
    status: string;
  }>;
  coverageResults: Array<{
    date: string;
    brandProcessId: string;
    required: number;
    actual: number;
    status: string;
  }>;
  entries: Array<{
    employeeId: string;
    date: string;
    state: string;
    allocations: Array<{ loadUnits: number }>;
  }>;
  brandProcesses: Array<{
    id: string;
    brandCode: string;
    brandName: string;
    processCode: string;
  }>;
  leaves: Array<{
    id: string;
    employeeId: string;
    dateFrom: string;
    dateTo: string;
    status: string;
    reason: string | null;
  }>;
  employees: Array<{ id: string; code: string; name: string; podId: string; status: string }>;
  pods: Array<{ id: string; name: string; leadEmployeeId: string | null }>;
  audit: Array<{ id: string; entity: string; action: string; actor: string; at: string }>;
}

export default function OverviewPage() {
  const [authState, setAuthState] = useState<"checking" | "guest" | "authed">(
    "checking"
  );
  const [month, setMonth] = useState("2026-12");
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sessRes = await fetch("/api/auth/session");
      const sessJson = sessRes.ok ? await sessRes.json() : { user: null };
      if (!sessJson.user) {
        setAuthState("guest");
        setLoading(false);
        return;
      }
      setAuthState("authed");
      const [rosterRes, bpRes, lrRes, empRes, podRes, auditRes] = await Promise.all([
        fetch(`/api/rosters?month=${month}`),
        fetch("/api/brand-processes"),
        fetch("/api/leaves"),
        fetch("/api/employees"),
        fetch("/api/pods"),
        sessJson.user.role === "manager" ? fetch("/api/audit") : Promise.resolve(null),
      ]);
      if (!rosterRes.ok) throw new Error("Failed to load roster overview");
      const rosterJson = await rosterRes.json();
      const bpJson = await bpRes.json();
      const lrJson = await lrRes.json();
      const empJson = await empRes.json();
      const podJson = await podRes.json();
      const auditJson = auditRes && auditRes.ok ? await auditRes.json() : { audit: [] };

      let version = null;
      let conflicts = [];
      let coverageResults = [];
      let entries = [];
      if (rosterJson.roster.currentVersionId) {
        const vRes = await fetch(`/api/versions/${rosterJson.roster.currentVersionId}`);
        if (vRes.ok) {
          const vJson = await vRes.json();
          version = vJson.version;
          conflicts = vJson.conflicts ?? [];
          coverageResults = vJson.coverageResults ?? [];
          entries = vJson.entries ?? [];
        }
      }

      setData({
        month,
        roster: rosterJson.roster,
        version,
        conflicts,
        coverageResults,
        entries,
        brandProcesses: bpJson.brandProcesses ?? [],
        leaves: lrJson.leaves ?? [],
        employees: empJson.employees ?? [],
        pods: podJson.pods ?? [],
        audit: (auditJson.audit ?? []).slice(0, 6),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load overview");
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function handleGenerate() {
    if (!data) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/rosters/${data.roster.id}/generate`, {
        method: "POST",
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Generation failed");
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  const criticals = data?.conflicts.filter((c) => c.severity === "CRITICAL") ?? [];
  const pendingLeaves = data?.leaves.filter((l) => l.status === "requested") ?? [];
  const empMap = new Map(data?.employees.map((e) => [e.id, e]) ?? []);

  // Coverage rate
  const reqSlots = data?.coverageResults.filter((c) => c.required > 0) ?? [];
  const coveredSlots = reqSlots.filter((c) => c.status !== "GAP");
  const coveragePct =
    reqSlots.length > 0 ? Math.round((coveredSlots.length / reqSlots.length) * 100) : 0;

  // Brand coverage health
  const brandStats = new Map<
    string,
    { brandCode: string; brandName: string; covered: number; total: number; gaps: number }
  >();
  if (data) {
    const bpMap = new Map(data.brandProcesses.map((b) => [b.id, b]));
    for (const cr of data.coverageResults) {
      const bp = bpMap.get(cr.brandProcessId);
      if (!bp) continue;
      if (!brandStats.has(bp.brandCode)) {
        brandStats.set(bp.brandCode, {
          brandCode: bp.brandCode,
          brandName: bp.brandName,
          covered: 0,
          total: 0,
          gaps: 0,
        });
      }
      const st = brandStats.get(bp.brandCode)!;
      if (cr.required > 0) {
        st.total++;
        if (cr.status === "GAP") st.gaps++;
        else st.covered++;
      }
    }
  }

  // Pod capacity summary
  const podSummaries = (data?.pods ?? []).map((pod) => {
    const podEmps = (data?.employees ?? []).filter(
      (e) => e.podId === pod.id && e.status === "active"
    );
    const podEmpIds = new Set(podEmps.map((e) => e.id));
    const podEntries = (data?.entries ?? []).filter((e) => podEmpIds.has(e.employeeId));
    const workEntries = podEntries.filter((e) => e.state === "WORK");
    const totalLoad = workEntries.reduce(
      (s, e) => s + e.allocations.reduce((a, al) => a + al.loadUnits, 0),
      0
    );
    const avgUtilization =
      workEntries.length > 0 ? Math.round((totalLoad / workEntries.length) * 100) : 0;
    const lead = pod.leadEmployeeId ? empMap.get(pod.leadEmployeeId) : null;
    return {
      id: pod.id,
      name: pod.name,
      leadName: lead ? `${lead.code} ${lead.name}` : "Unassigned",
      staffCount: podEmps.length,
      workDays: workEntries.length,
      avgUtilization,
    };
  });

  if (authState === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F4] text-[#5A635E] text-[13px]">
        Loading Rotabase…
      </div>
    );
  }

  if (authState === "guest") {
    return (
      <LandingPage
        onViewerSignedIn={() => {
          setAuthState("authed");
          void load();
        }}
      />
    );
  }

  return (
    <AppShell
      title="Operations Overview"
      subtitle={`Operational readiness, pod capacity, and coverage health for ${month}`}
      actions={
        <>
          <select
            aria-label="Select month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-2.5 py-1.5 text-[13px] font-mono-data bg-white border border-[#D4D8D1] rounded-[4px]"
          >
            <option value="2026-12">2026-12 (Dec 2026)</option>
            <option value="2027-01">2027-01 (Jan 2027)</option>
          </select>
          <Button variant="secondary" onClick={load} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
          <Button onClick={handleGenerate} loading={generating}>
            <Play className="w-3.5 h-3.5" />
            {data?.version ? "Regenerate Roster" : "Generate Roster"}
          </Button>
        </>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {!loading && !data?.version && (
        <EmptyState
          title={`No roster generated for ${month}`}
          description="Run the deterministic scheduling engine to resolve brand-process calendars, weekly offs, leaves, and coverage requirements."
          action={
            <Button onClick={handleGenerate} loading={generating}>
              <Play className="w-3.5 h-3.5" />
              Generate {month} Roster
            </Button>
          }
        />
      )}

      {data?.version && (
        <div className="space-y-6">
          {/* Dynamic KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="surface-card p-4">
              <div className="text-[12px] text-[#5A635E]">Roster Status</div>
              <div className="mt-2 flex items-center gap-2">
                <StatusChip
                  status={
                    data.roster.status === "published"
                      ? "PUBLISHED"
                      : data.version.solverStatus
                  }
                />
                <span className="font-mono-data text-[12px] text-[#5A635E]">
                  v{data.version.versionNo}
                </span>
              </div>
              <div className="text-[11px] text-[#5A635E] mt-2">
                {data.version.needsRevalidation
                  ? "Needs revalidation after config change"
                  : "Validated against persisted allocations"}
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="text-[12px] text-[#5A635E]">Required Slot Coverage</div>
              <div className="mt-1 text-[28px] font-medium font-mono-data text-[#202522]">
                {coveragePct}%
              </div>
              <div className="text-[12px] font-mono-data text-[#5A635E] mt-1">
                {coveredSlots.length} / {reqSlots.length} open slots met
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="text-[12px] text-[#5A635E]">Critical Conflicts</div>
              <div className="mt-1 text-[28px] font-medium font-mono-data text-[#B83227]">
                {criticals.length}
              </div>
              <Link
                href="/conflicts"
                className="text-[12px] text-[#176B60] inline-flex items-center gap-1 mt-1 hover:underline"
              >
                Triage in Conflict Center <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="surface-card p-4">
              <div className="text-[12px] text-[#5A635E]">Pending Leaves</div>
              <div className="mt-1 text-[28px] font-medium font-mono-data text-[#202522]">
                {pendingLeaves.length}
              </div>
              <Link
                href="/availability"
                className="text-[12px] text-[#176B60] inline-flex items-center gap-1 mt-1 hover:underline"
              >
                Review &amp; check impact <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>

          {/* Pod Capacity Summary */}
          <div className="surface-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[15px] font-semibold text-[#202522]">
                Pod Capacity Summary
              </h2>
              <Link href="/team" className="text-[12px] text-[#176B60] hover:underline">
                View Team &amp; Pods →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {podSummaries.map((pod) => (
                <div
                  key={pod.id}
                  className="p-3 border border-[#E0E2DC] rounded-[4px] bg-[#F7F7F4]/60"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[13px] text-[#202522]">
                      {pod.name}
                    </span>
                    <span className="font-mono-data text-[12px] text-[#176B60] font-medium">
                      {pod.staffCount} staff
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5A635E] mt-0.5 truncate">
                    Lead: {pod.leadName}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px] font-mono-data">
                    <span className="text-[#5A635E]">{pod.workDays} work-days</span>
                    <span className="font-medium text-[#202522]">
                      {pod.avgUtilization}% avg load
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Grid: Brand Coverage Health + Criticals / Leaves / Recent Audit */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 surface-card p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[15px] font-semibold text-[#202522]">
                  Brand Coverage Health ({brandStats.size} Brands)
                </h2>
                <Link
                  href="/roster"
                  className="text-[12px] text-[#176B60] hover:underline inline-flex items-center gap-1"
                >
                  Open Monthly Roster <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Array.from(brandStats.values()).map((b) => (
                  <div
                    key={b.brandCode}
                    className={`flex items-center justify-between px-3 py-2 border rounded-[4px] text-[13px] ${
                      b.gaps > 0
                        ? "border-[#B83227]/60 hatch-gap"
                        : "border-[#E0E2DC] bg-[#F7F7F4]/40"
                    }`}
                  >
                    <div className="min-w-0 truncate pr-2">
                      <span className="font-mono-data font-medium text-[#202522] mr-2">
                        {b.brandCode}
                      </span>
                      <span className="text-[#202522]">{b.brandName}</span>
                    </div>
                    <span
                      className={`font-mono-data text-[12px] font-medium shrink-0 ${
                        b.gaps > 0 ? "text-[#B83227]" : "text-[#2A7B4F]"
                      }`}
                    >
                      {b.covered}/{b.total} {b.gaps > 0 ? `(${b.gaps} gap)` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              {/* Critical Conflicts Requiring Attention */}
              <div className="surface-card p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-[15px] font-semibold text-[#202522] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[#B83227]" />
                    Critical Conflicts
                  </h2>
                  <Link href="/conflicts" className="text-[12px] text-[#176B60] hover:underline">
                    View all
                  </Link>
                </div>
                {criticals.length === 0 ? (
                  <p className="text-[13px] text-[#2A7B4F]">
                    Zero critical conflicts. Ready to publish.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {criticals.slice(0, 4).map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 border border-[#B83227]/35 rounded-[4px] bg-[#B83227]/5 text-[12px]"
                      >
                        <div className="flex justify-between font-mono-data font-medium text-[#B83227]">
                          <span>{c.code}</span>
                          <span>{c.date ?? "—"}</span>
                        </div>
                        <p className="text-[#202522] mt-1 line-clamp-2">{c.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pending Leave Requests */}
              <div className="surface-card p-4">
                <h2 className="text-[15px] font-semibold text-[#202522] mb-2.5">
                  Pending Leave Requests
                </h2>
                {pendingLeaves.length === 0 ? (
                  <p className="text-[13px] text-[#5A635E]">No pending leave requests.</p>
                ) : (
                  <div className="space-y-2">
                    {pendingLeaves.map((lr) => {
                      const emp = empMap.get(lr.employeeId);
                      return (
                        <div
                          key={lr.id}
                          className="p-2.5 border border-[#E0E2DC] rounded-[4px] bg-[#F7F7F4]/50"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[13px]">
                              {emp?.code} {emp?.name}
                            </span>
                            <span className="font-mono-data text-[12px] text-[#B7791F]">
                              {lr.dateFrom}
                            </span>
                          </div>
                          {lr.reason && (
                            <p className="text-[12px] text-[#5A635E] mt-1">{lr.reason}</p>
                          )}
                          <div className="mt-1.5">
                            <Link
                              href={`/impact?employeeId=${lr.employeeId}&dateFrom=${lr.dateFrom}&dateTo=${lr.dateTo}`}
                              className="text-[12px] text-[#176B60] font-medium hover:underline"
                            >
                              Run Impact Analysis →
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recent Roster Changes */}
              {data.audit.length > 0 && (
                <div className="surface-card p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-[15px] font-semibold text-[#202522]">
                      Recent Changes
                    </h2>
                    <Link href="/versions" className="text-[12px] text-[#176B60] hover:underline">
                      Audit log
                    </Link>
                  </div>
                  <div className="space-y-1.5 text-[12px]">
                    {data.audit.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between py-1 border-b border-[#E0E2DC]/60 last:border-0"
                      >
                        <span className="font-mono-data text-[#202522]">
                          {a.action} <span className="text-[#5A635E]">({a.entity})</span>
                        </span>
                        <span className="font-mono-data text-[11px] text-[#5A635E]">
                          {new Date(a.at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
