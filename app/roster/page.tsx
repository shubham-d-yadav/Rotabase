"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import {
  Button,
  Drawer,
  EmptyState,
  ErrorBanner,
  Legend,
  StatusChip,
} from "@/components/ui";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Play,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";

type ViewKind = "company" | "pod" | "brand" | "process" | "employee";
type EntryState =
  | "WORK"
  | "WEEKLY_OFF"
  | "HOLIDAY"
  | "LEAVE"
  | "COMP_OFF"
  | "UNAVAILABLE";

interface Allocation {
  brandProcessId: string;
  brandName: string;
  brandCode: string;
  processCode: string;
  shiftGroupId: string;
  shiftStart: string;
  shiftEnd: string;
  loadUnits: number;
}

interface RosterEntry {
  employeeId: string;
  date: string;
  state: EntryState;
  isLocked: boolean;
  source: "engine" | "manual";
  note?: string | null;
  allocations: Allocation[];
}

interface ViewPayload {
  kind: ViewKind;
  month: string;
  version: {
    id: string;
    versionNo: number;
    solverStatus: string;
    needsRevalidation: boolean;
  };
  dates: string[];
  pods: Array<{ id: string; name: string }>;
  employees: Array<{ id: string; code: string; name: string; podId: string }>;
  brands: Array<{ id: string; code: string; name: string }>;
  processes: Array<{ id: string; code: string; name: string }>;
  brandProcesses: Array<{
    id: string;
    brandId: string;
    brandCode: string;
    brandName: string;
    processCode: string;
  }>;
  entries: RosterEntry[];
  coverageResults: Array<{
    date: string;
    brandProcessId: string;
    required: number;
    actual: number;
    status: string;
  }>;
  conflicts: Array<{
    id: string;
    code: string;
    severity: string;
    date: string | null;
    employeeId: string | null;
    brandId: string | null;
    explanation: string;
  }>;
}

const STATE_GLYPH: Record<EntryState, { glyph: string; cls: string }> = {
  WORK: { glyph: "●", cls: "text-[#0F5C5A]" },
  WEEKLY_OFF: { glyph: "W", cls: "text-[#5B6070] bg-[#F6F4EF]" },
  HOLIDAY: { glyph: "H", cls: "text-[#3B5B8C] bg-[#3B5B8C]/10" },
  LEAVE: { glyph: "L", cls: "text-[#B7791F] bg-[#B7791F]/12" },
  COMP_OFF: { glyph: "C", cls: "text-[#3B5B8C] bg-[#3B5B8C]/10" },
  UNAVAILABLE: { glyph: "—", cls: "text-[#5B6070] bg-[#DDD8CC]/40" },
};

export default function RosterPage() {
  const [month, setMonth] = useState("2026-12");
  const [viewKind, setViewKind] = useState<ViewKind>("company");
  const [refId, setRefId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"code" | "name" | "workDays">("code");
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [eligibleAsgs, setEligibleAsgs] = useState<
    Array<{ employeeId: string; brandProcessId: string; role: string; loadUnits: number }>
  >([]);
  const [rosterId, setRosterId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [rosterStatus, setRosterStatus] = useState<string>("draft");
  const [data, setData] = useState<ViewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [covOpen, setCovOpen] = useState(true);

  // Cell drawer state
  const [selectedCell, setSelectedCell] = useState<{
    employeeId: string;
    date: string;
  } | null>(null);
  const [editState, setEditState] = useState<EntryState>("WORK");
  const [editNote, setEditNote] = useState("");
  const [editLock, setEditLock] = useState(true);
  const [previewResult, setPreviewResult] = useState<{
    newConflicts: Array<{ code: string; severity: string; explanation: string }>;
    resolvedConflicts: Array<{ code: string; explanation: string }>;
  } | null>(null);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rRes = await fetch(`/api/rosters?month=${month}`);
      if (!rRes.ok) throw new Error("Failed to load roster");
      const rJson = await rRes.json();
      setRosterId(rJson.roster.id);
      setRosterStatus(rJson.roster.status);

      const vid = rJson.roster.currentVersionId;
      setVersionId(vid);
      if (!vid) {
        setData(null);
        return;
      }

      const qs = refId ? `?ref=${encodeURIComponent(refId)}` : "";
      const [vRes, aRes] = await Promise.all([
        fetch(`/api/versions/${vid}/views/${viewKind}${qs}`),
        fetch("/api/assignments"),
      ]);
      if (!vRes.ok) throw new Error("Failed to load roster view");
      const vJson = (await vRes.json()) as ViewPayload;
      setData(vJson);
      if (aRes.ok) {
        const aJson = await aRes.json();
        setEligibleAsgs(aJson.assignments ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load roster");
    } finally {
      setLoading(false);
    }
  }, [month, viewKind, refId]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadRoster();
    });
  }, [loadRoster]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedCell(null);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  function handleCellKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIdx: number,
    colIdx: number,
    totalRows: number,
    totalCols: number
  ) {
    let nextRow = rowIdx;
    let nextCol = colIdx;
    if (e.key === "ArrowRight") nextCol = Math.min(totalCols - 1, colIdx + 1);
    else if (e.key === "ArrowLeft") nextCol = Math.max(0, colIdx - 1);
    else if (e.key === "ArrowDown") nextRow = Math.min(totalRows - 1, rowIdx + 1);
    else if (e.key === "ArrowUp") nextRow = Math.max(0, rowIdx - 1);
    else return;

    e.preventDefault();
    const target = document.querySelector<HTMLButtonElement>(
      `button[data-grid-row="${nextRow}"][data-grid-col="${nextCol}"]`
    );
    target?.focus();
  }

  async function handleGenerate() {
    if (!rosterId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rosters/${rosterId}/generate`, {
        method: "POST",
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Generate failed");
      }
      setToast("Roster generated and independently validated.");
      await loadRoster();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generate failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleValidate() {
    if (!versionId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/versions/${versionId}/validate`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Validation failed");
      setToast("Independent validation completed.");
      await loadRoster();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Validation failed");
    } finally {
      setBusy(false);
    }
  }

  async function handlePublish() {
    if (!versionId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/versions/${versionId}/publish`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          `${json.error || "Publish blocked"} (${json.criticalCount ?? 0} critical conflicts)`
        );
      }
      setToast("Roster published!");
      await loadRoster();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  }

  const entryMap = useMemo(() => {
    const m = new Map<string, RosterEntry>();
    if (data) {
      for (const e of data.entries) m.set(`${e.employeeId}::${e.date}`, e);
    }
    return m;
  }, [data]);

  const gapSet = useMemo(() => {
    const s = new Set<string>();
    if (data) {
      for (const c of data.conflicts) {
        if (c.severity === "CRITICAL" && c.date && c.employeeId) {
          s.add(`${c.employeeId}::${c.date}`);
        }
      }
    }
    return s;
  }, [data]);

  const filteredEmployees = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    let list = data.employees.filter((e) => {
      const matchesQ =
        !q || e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q);
      if (!matchesQ) return false;
      if (onlyConflicts) {
        return data.conflicts.some(
          (c) => c.severity === "CRITICAL" && c.employeeId === e.id
        );
      }
      return true;
    });
    if (sortBy === "name") {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "workDays") {
      const workCount = (empId: string) =>
        data.entries.filter((x) => x.employeeId === empId && x.state === "WORK").length;
      list = [...list].sort((a, b) => workCount(b.id) - workCount(a.id));
    } else {
      list = [...list].sort((a, b) => a.code.localeCompare(b.code));
    }
    return list;
  }, [data, search, onlyConflicts, sortBy]);

  function openCell(employeeId: string, date: string) {
    const ent = entryMap.get(`${employeeId}::${date}`);
    setSelectedCell({ employeeId, date });
    setEditState(ent?.state ?? "WORK");
    setEditNote(ent?.note ?? "");
    setEditLock(true);
    setPreviewResult(null);
  }

  async function runPreview() {
    if (!selectedCell || !versionId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/versions/${versionId}/edit-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          edits: [
            {
              employeeId: selectedCell.employeeId,
              date: selectedCell.date,
              state: editState,
              isLocked: editLock,
              note: editNote || null,
            },
          ],
        }),
      });
      if (res.ok) {
        setPreviewResult(await res.json());
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!selectedCell || !versionId || !data) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/versions/${versionId}/entries`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "If-Match": String(data.version.versionNo),
        },
        body: JSON.stringify({
          edits: [
            {
              employeeId: selectedCell.employeeId,
              date: selectedCell.date,
              state: editState,
              isLocked: editLock,
              note: editNote || null,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Edit failed");
      setSelectedCell(null);
      setToast(`Saved as v${json.versionNo}`);
      await loadRoster();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Edit failed");
    } finally {
      setBusy(false);
    }
  }

  const selectedEntry = selectedCell
    ? entryMap.get(`${selectedCell.employeeId}::${selectedCell.date}`)
    : null;
  const selectedEmployee = selectedCell
    ? data?.employees.find((e) => e.id === selectedCell.employeeId)
    : null;
  const selectedCellConflicts = selectedCell
    ? data?.conflicts.filter(
        (c) =>
          c.date === selectedCell.date &&
          c.employeeId === selectedCell.employeeId
      ) ?? []
    : [];

  return (
    <AppShell
      title="Monthly Roster"
      subtitle="Multi-stakeholder schedule grid with live coverage strip and edit validation"
      actions={
        <>
          <select
            aria-label="Month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-2.5 py-1.5 text-[13px] font-mono-data bg-white border border-[#DDD8CC] rounded-[4px]"
          >
            <option value="2026-12">2026-12</option>
            <option value="2027-01">2027-01</option>
          </select>
          {data && (
            <StatusChip
              status={
                rosterStatus === "published"
                  ? "PUBLISHED"
                  : data.version.solverStatus
              }
            />
          )}
          <Button onClick={handleGenerate} loading={busy}>
            <Play className="w-3.5 h-3.5" />
            Generate
          </Button>
          {versionId && (
            <>
              <Button variant="secondary" onClick={handleValidate} loading={busy}>
                <ShieldCheck className="w-3.5 h-3.5" />
                Validate
              </Button>
              <Button variant="secondary" onClick={handlePublish} loading={busy}>
                <UploadCloud className="w-3.5 h-3.5" />
                Publish
              </Button>
            </>
          )}
        </>
      }
    >
      {toast && (
        <div className="mb-3 px-3 py-2 bg-white border border-[#2F7D4F] text-[#2F7D4F] rounded-[4px] text-[13px] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mb-3">
          <ErrorBanner message={error} onRetry={loadRoster} />
        </div>
      )}

      {/* View Switcher & Filters */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DDD8CC] rounded-[4px] p-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Stakeholder views">
          {(["company", "pod", "brand", "process", "employee"] as ViewKind[]).map(
            (k) => (
              <button
                key={k}
                role="tab"
                aria-selected={viewKind === k}
                onClick={() => {
                  setViewKind(k);
                  setRefId("");
                }}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-[4px] capitalize cursor-pointer ${
                  viewKind === k
                    ? "bg-[#0F5C5A] text-white"
                    : "text-[#5B6070] hover:bg-[#F6F4EF]"
                }`}
              >
                {k}
              </button>
            )
          )}

          {data && viewKind === "pod" && (
            <select
              aria-label="Select pod"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="ml-2 px-2 py-1 text-[12px] border border-[#DDD8CC] rounded-[4px]"
            >
              <option value="">All Pods</option>
              {data.pods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {data && viewKind === "brand" && (
            <select
              aria-label="Select brand"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="ml-2 px-2 py-1 text-[12px] border border-[#DDD8CC] rounded-[4px]"
            >
              <option value="">All Brands</option>
              {data.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          )}

          {data && viewKind === "process" && (
            <select
              aria-label="Select process"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="ml-2 px-2 py-1 text-[12px] border border-[#DDD8CC] rounded-[4px]"
            >
              <option value="">All Processes</option>
              {data.processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          )}

          {data && viewKind === "employee" && (
            <select
              aria-label="Select employee"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              className="ml-2 px-2 py-1 text-[12px] border border-[#DDD8CC] rounded-[4px]"
            >
              <option value="">All Employees</option>
              {data.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.code} — {e.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[12px] text-[#5A635E] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyConflicts}
              onChange={(e) => setOnlyConflicts(e.target.checked)}
            />
            Conflicts only
          </label>
          <select
            aria-label="Sort employees"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "code" | "name" | "workDays")}
            className="px-2 py-1 text-[12px] border border-[#D4D8D1] rounded-[4px] bg-white"
          >
            <option value="code">Sort: Code</option>
            <option value="name">Sort: Name</option>
            <option value="workDays">Sort: Work Days</option>
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter employee code or name…"
            className="px-2.5 py-1 text-[12px] border border-[#D4D8D1] rounded-[4px] w-52"
          />
        </div>
      </div>

      <div className="mb-3">
        <Legend />
      </div>

      {!loading && !data && (
        <EmptyState
          title={`No roster generated for ${month}`}
          description="Click Generate to build the monthly schedule and run the independent validator."
          action={
            <Button onClick={handleGenerate} loading={busy}>
              Generate {month}
            </Button>
          }
        />
      )}

      {data && (
        <>
          {/* Desktop & Tablet ARIA Grid */}
          <div className="hidden md:block bg-white border border-[#E0E2DC] rounded-[4px] overflow-auto max-h-[60vh]">
            <table
              role="grid"
              aria-label={`Roster for ${data.month}`}
              className="w-full border-collapse text-[12px]"
            >
              <thead className="sticky top-0 z-20">
                <tr className="border-b border-[#E0E2DC] bg-[#F7F7F4]">
                  <th className="sticky left-0 z-30 bg-[#F7F7F4] px-3 py-2 text-left font-semibold min-w-[190px] border-r border-[#E0E2DC]">
                    Employee ({filteredEmployees.length})
                  </th>
                  {data.dates.map((d) => {
                    const dayNum = d.slice(8, 10);
                    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
                    const isSun = wd === 0;
                    return (
                      <th
                        key={d}
                        className={`px-1 py-1.5 text-center font-mono-data min-w-[30px] border-r border-[#DDD8CC]/60 ${
                          isSun ? "bg-[#3B5B8C]/10 text-[#3B5B8C]" : ""
                        }`}
                        title={d}
                      >
                        <div>{dayNum}</div>
                        <div className="text-[10px]">
                          {isSun ? "S" : ["S", "M", "T", "W", "T", "F", "S"][wd]}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((emp, rowIdx) => (
                  <tr
                    key={emp.id}
                    className="border-b border-[#DDD8CC]/70 hover:bg-[#F6F4EF]/40"
                  >
                    <td className="sticky left-0 z-10 bg-white px-3 py-1.5 border-r border-[#DDD8CC] whitespace-nowrap">
                      <span className="font-mono-data font-medium text-[#16181D] mr-1.5">
                        {emp.code}
                      </span>
                      <span className="text-[#5B6070]">{emp.name}</span>
                    </td>
                    {data.dates.map((d, colIdx) => {
                      const ent = entryMap.get(`${emp.id}::${d}`);
                      const isGap = gapSet.has(`${emp.id}::${d}`);
                      const st = ent?.state ?? "UNAVAILABLE";
                      const meta = STATE_GLYPH[st];
                      const allocSummary =
                        ent?.allocations
                          .map((a) => `${a.brandCode}-${a.processCode}`)
                          .join(", ") || st;

                      return (
                        <td
                          key={d}
                          className={`p-0 border-r border-[#DDD8CC]/50 text-center ${
                            isGap ? "hatch-gap" : ""
                          }`}
                        >
                          <button
                            type="button"
                            data-grid-row={rowIdx}
                            data-grid-col={colIdx}
                            onClick={() => openCell(emp.id, d)}
                            onKeyDown={(e) =>
                              handleCellKeyDown(
                                e,
                                rowIdx,
                                colIdx,
                                filteredEmployees.length,
                                data.dates.length
                              )
                            }
                            title={`${emp.code} ${d}: ${allocSummary}`}
                            aria-label={`${emp.code} on ${d}: ${allocSummary}${
                              isGap ? " (conflict)" : ""
                            }`}
                            className={`relative w-full h-[32px] min-w-[28px] flex items-center justify-center font-mono-data text-[12px] font-semibold cursor-pointer hover:ring-2 hover:ring-[#0F5C5A] ${
                              isGap ? "text-[#B3261E]" : meta.cls
                            }`}
                          >
                            {isGap ? "▲" : meta.glyph}
                            {ent?.isLocked && (
                              <span
                                aria-label="Locked"
                                className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-[#16181D]"
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Day-List (<768px) */}
          <div className="md:hidden space-y-3">
            {filteredEmployees.slice(0, 10).map((emp) => (
              <div
                key={emp.id}
                className="bg-white border border-[#DDD8CC] rounded-[4px] p-3"
              >
                <div className="font-medium text-[14px] mb-2">
                  <span className="font-mono-data mr-1.5">{emp.code}</span>
                  {emp.name}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {data.dates.map((d) => {
                    const ent = entryMap.get(`${emp.id}::${d}`);
                    const st = ent?.state ?? "UNAVAILABLE";
                    const meta = STATE_GLYPH[st];
                    return (
                      <button
                        key={d}
                        onClick={() => openCell(emp.id, d)}
                        className="px-1.5 py-1 border border-[#DDD8CC] rounded-[4px] text-[11px] font-mono-data flex items-center justify-between"
                      >
                        <span>{d.slice(8)}</span>
                        <span className={meta.cls}>{meta.glyph}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Collapsible Coverage Strip */}
          <div className="mt-4 bg-white border border-[#DDD8CC] rounded-[4px]">
            <button
              type="button"
              onClick={() => setCovOpen((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-[13px] font-semibold text-[#16181D] border-b border-[#DDD8CC] cursor-pointer"
            >
              <span>
                Daily Coverage Strip ({data.brandProcesses.length} Brand-Processes)
              </span>
              {covOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {covOpen && (
              <div
                tabIndex={0}
                aria-label="Daily coverage strip"
                className="overflow-x-auto max-h-64"
              >
                <table className="w-full border-collapse text-[11px] font-mono-data">
                  <tbody>
                    {data.brandProcesses.map((bp) => (
                      <tr
                        key={bp.id}
                        className="border-b border-[#DDD8CC]/60 hover:bg-[#F6F4EF]/40"
                      >
                        <td className="sticky left-0 bg-white px-3 py-1 border-r border-[#DDD8CC] min-w-[180px] whitespace-nowrap font-medium">
                          {bp.brandCode}-{bp.processCode}
                        </td>
                        {data.dates.map((d) => {
                          const cr = data.coverageResults.find(
                            (c) => c.brandProcessId === bp.id && c.date === d
                          );
                          const isGap = cr?.status === "GAP";
                          const isClosed = cr?.status === "CLOSED";
                          return (
                            <td
                              key={d}
                              className={`px-1 py-1 text-center min-w-[30px] border-r border-[#DDD8CC]/50 ${
                                isGap
                                  ? "hatch-gap text-[#B3261E] font-bold"
                                  : isClosed
                                  ? "text-[#5B6070]/50 bg-[#F6F4EF]"
                                  : "text-[#2F7D4F]"
                              }`}
                            >
                              {isClosed ? "—" : `${cr?.actual ?? 0}/${cr?.required ?? 0}`}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Cell Drawer */}
      <Drawer
        open={Boolean(selectedCell)}
        onClose={() => setSelectedCell(null)}
        title={
          selectedEmployee
            ? `${selectedEmployee.code} — ${selectedEmployee.name}`
            : "Cell Details"
        }
        subtitle={selectedCell?.date}
      >
        {selectedCell && (
          <div className="space-y-4">
            <div className="p-3 bg-[#F7F7F4] border border-[#E0E2DC] rounded-[4px]">
              <div className="flex items-center justify-between text-[12px] text-[#5A635E]">
                <span>Actual Allocations on {selectedCell.date}</span>
                <span className="font-mono-data font-medium text-[#202522]">
                  Load:{" "}
                  {(
                    selectedEntry?.allocations.reduce((s, a) => s + a.loadUnits, 0) ?? 0
                  ).toFixed(2)}{" "}
                  / 1.00
                </span>
              </div>
              {selectedEntry && selectedEntry.allocations.length > 0 ? (
                <ul className="mt-1.5 space-y-1 text-[13px]">
                  {selectedEntry.allocations.map((a, idx) => (
                    <li key={idx} className="flex justify-between font-mono-data">
                      <span>
                        {a.brandCode} ({a.brandName}) — {a.processCode}
                      </span>
                      <span>{a.loadUnits.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-[#5A635E] mt-1">
                  No brand-process allocations ({selectedEntry?.state}).
                </p>
              )}
            </div>

            <div className="p-3 bg-white border border-[#E0E2DC] rounded-[4px]">
              <div className="text-[12px] text-[#5A635E] mb-1.5">
                Eligible Assignments (Not Necessarily Scheduled Today)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {eligibleAsgs
                  .filter((a) => a.employeeId === selectedCell.employeeId)
                  .map((a, idx) => {
                    const bp = data?.brandProcesses.find((b) => b.id === a.brandProcessId);
                    if (!bp) return null;
                    return (
                      <span
                        key={idx}
                        className="px-2 py-0.5 text-[11px] font-mono-data border border-[#E0E2DC] rounded-[4px] bg-[#F7F7F4]"
                      >
                        {bp.brandCode}-{bp.processCode} ({a.role} {a.loadUnits.toFixed(1)})
                      </span>
                    );
                  })}
              </div>
            </div>

            {selectedCellConflicts.length > 0 && (
              <div className="p-3 border border-[#B3261E] rounded-[4px] bg-white space-y-1.5">
                <div className="text-[12px] font-semibold text-[#B3261E]">
                  Flagged Issues
                </div>
                {selectedCellConflicts.map((c) => (
                  <p key={c.id} className="text-[12px] text-[#16181D]">
                    <span className="font-mono-data font-medium">{c.code}:</span>{" "}
                    {c.explanation}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-[#DDD8CC]">
              <div>
                <label className="block text-[12px] font-medium mb-1">
                  Entry State
                </label>
                <select
                  value={editState}
                  onChange={(e) => setEditState(e.target.value as EntryState)}
                  className="w-full px-2.5 py-1.5 text-[13px] border border-[#DDD8CC] rounded-[4px]"
                >
                  <option value="WORK">WORK</option>
                  <option value="WEEKLY_OFF">WEEKLY_OFF</option>
                  <option value="HOLIDAY">HOLIDAY</option>
                  <option value="LEAVE">LEAVE</option>
                  <option value="COMP_OFF">COMP_OFF</option>
                  <option value="UNAVAILABLE">UNAVAILABLE</option>
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-medium mb-1">
                  Manager Note (required for forced closed-day work)
                </label>
                <input
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Optional reason for manual override"
                  className="w-full px-2.5 py-1.5 text-[13px] border border-[#DDD8CC] rounded-[4px]"
                />
              </div>

              <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editLock}
                  onChange={(e) => setEditLock(e.target.checked)}
                />
                <Lock className="w-3.5 h-3.5 text-[#5B6070]" />
                Lock cell during future incremental regenerations
              </label>

              <div className="flex gap-2">
                <Button variant="secondary" onClick={runPreview} loading={busy}>
                  Preview Impact
                </Button>
                <Button onClick={saveEdit} loading={busy}>
                  Save as New Version
                </Button>
              </div>

              {previewResult && (
                <div className="p-3 border border-[#DDD8CC] rounded-[4px] bg-[#F6F4EF] text-[12px] space-y-2">
                  <div className="font-semibold">
                    Edit Preview: {previewResult.newConflicts.length} new conflict(s),{" "}
                    {previewResult.resolvedConflicts.length} resolved
                  </div>
                  {previewResult.newConflicts.map((nc, i) => (
                    <div key={i} className="text-[#B3261E]">
                      • [{nc.code}] {nc.explanation}
                    </div>
                  ))}
                  {previewResult.resolvedConflicts.map((rc, i) => (
                    <div key={i} className="text-[#2F7D4F]">
                      ✓ Resolved: {rc.explanation}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </AppShell>
  );
}
