"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button, ErrorBanner, StatusChip } from "@/components/ui";
import { Check, Plus, X } from "lucide-react";

interface Leave {
  id: string;
  employeeId: string;
  dateFrom: string;
  dateTo: string;
  type: string;
  status: string;
  reason: string | null;
}

function getCalendarCells(month: string) {
  const [y, m] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return cells;
}

export default function AvailabilityPage() {
  const [month, setMonth] = useState("2026-12");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [holidays, setHolidays] = useState<
    Array<{ id: string; date: string; name: string; scopeBrandId: string | null }>
  >([]);
  const [compOffs, setCompOffs] = useState<
    Array<{
      id: string;
      employeeId: string;
      earnedOn: string;
      redeemOn: string | null;
      status: string;
    }>
  >([]);
  const [employees, setEmployees] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);
  const [brands, setBrands] = useState<
    Array<{ id: string; code: string; name: string }>
  >([]);
  const [impactSummary, setImpactSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [holDate, setHolDate] = useState("2026-12-31");
  const [holName, setHolName] = useState("");

  const load = useCallback(async () => {
    try {
      const [lRes, hRes, cRes, eRes, bRes] = await Promise.all([
        fetch("/api/leaves"),
        fetch("/api/holidays"),
        fetch("/api/comp-offs"),
        fetch("/api/employees"),
        fetch("/api/brands"),
      ]);
      const [lJ, hJ, cJ, eJ, bJ] = await Promise.all([
        lRes.json(),
        hRes.json(),
        cRes.json(),
        eRes.json(),
        bRes.json(),
      ]);
      setLeaves(lJ.leaves ?? []);
      setHolidays(hJ.holidays ?? []);
      setCompOffs(cJ.compOffs ?? []);
      setEmployees(eJ.employees ?? []);
      setBrands(bJ.brands ?? []);
    } catch {
      setError("Failed to load availability data");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function updateLeaveStatus(id: string, status: "approved" | "rejected") {
    setBusy(true);
    setImpactSummary(null);
    setError(null);
    try {
      const res = await fetch("/api/leaves", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      if (json.impactReport) {
        const gaps = json.impactReport.affected.filter(
          (a: { status: string }) => a.status !== "COVERED"
        );
        setImpactSummary(
          `Leave ${status}. Impact check: ${gaps.length} uncovered slot(s) (${gaps
            .map(
              (g: {
                brandCode: string;
                processCode: string;
                actualAfter: number;
                required: number;
              }) => `${g.brandCode}-${g.processCode} ${g.actualAfter}/${g.required}`
            )
            .join(", ")}).`
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: holDate, name: holName }),
      });
      if (!res.ok) throw new Error("Failed to add holiday");
      setHolName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add holiday");
    } finally {
      setBusy(false);
    }
  }

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const calCells = getCalendarCells(month);
  const filteredLeaves =
    statusFilter === "ALL"
      ? leaves
      : leaves.filter((l) => l.status === statusFilter);

  return (
    <AppShell
      title="Availability, Leaves & Holidays"
      subtitle="Monthly availability calendar, leave approvals with impact check, comp-offs, and holidays"
      actions={
        <select
          aria-label="Calendar month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="px-2.5 py-1.5 text-[13px] font-mono-data bg-white border border-[#D4D8D1] rounded-[4px]"
        >
          <option value="2026-12">2026-12</option>
          <option value="2027-01">2027-01</option>
        </select>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {impactSummary && (
        <div className="mb-4 p-3 bg-white border border-[#B7791F] text-[#202522] rounded-[4px] text-[13px]">
          <span className="font-semibold text-[#B7791F]">Impact Report: </span>
          {impactSummary}
        </div>
      )}

      <div className="space-y-6">
        {/* Monthly Availability Calendar */}
        <div className="surface-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-[15px] font-semibold">
              Monthly Time-Off &amp; Holiday Calendar ({month})
            </h2>
            <div className="flex flex-wrap gap-3 text-[11px] font-mono-data text-[#5A635E]">
              <span className="text-[#345982]">■ Holiday</span>
              <span className="text-[#2A7B4F]">■ Approved Leave</span>
              <span className="text-[#B7791F]">■ Pending Leave</span>
              <span className="text-[#176B60]">■ Comp-Off</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-[11px]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((wd) => (
              <div
                key={wd}
                className="font-mono-data font-semibold text-[#5A635E] px-1.5 py-1"
              >
                {wd}
              </div>
            ))}
            {calCells.map((dateStr, idx) => {
              if (!dateStr) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[72px] bg-[#F7F7F4]/50 rounded-[4px]"
                  />
                );
              }
              const dayHols = holidays.filter((h) => h.date === dateStr);
              const dayLeaves = leaves.filter(
                (l) => dateStr >= l.dateFrom && dateStr <= l.dateTo
              );
              const dayCos = compOffs.filter((c) => c.redeemOn === dateStr);
              return (
                <div
                  key={dateStr}
                  className="min-h-[72px] p-1.5 border border-[#E0E2DC] rounded-[4px] bg-white space-y-1"
                >
                  <div className="font-mono-data font-medium text-[#202522]">
                    {dateStr.slice(8)}
                  </div>
                  {dayHols.map((h) => (
                    <div
                      key={h.id}
                      className="px-1 py-0.5 rounded-[2px] bg-[#345982]/10 text-[#345982] font-mono-data truncate"
                      title={h.name}
                    >
                      H: {h.name}
                    </div>
                  ))}
                  {dayLeaves.map((l) => {
                    const emp = empMap.get(l.employeeId);
                    const cls =
                      l.status === "approved"
                        ? "bg-[#2A7B4F]/10 text-[#2A7B4F]"
                        : l.status === "requested"
                        ? "bg-[#B7791F]/12 text-[#B7791F]"
                        : "bg-[#E0E2DC] text-[#5A635E]";
                    return (
                      <div
                        key={l.id}
                        className={`px-1 py-0.5 rounded-[2px] font-mono-data truncate ${cls}`}
                      >
                        L: {emp?.code} ({l.status})
                      </div>
                    );
                  })}
                  {dayCos.map((c) => {
                    const emp = empMap.get(c.employeeId);
                    return (
                      <div
                        key={c.id}
                        className="px-1 py-0.5 rounded-[2px] bg-[#176B60]/10 text-[#176B60] font-mono-data truncate"
                      >
                        C: {emp?.code}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Leave Requests Table */}
        <div className="surface-card overflow-x-auto">
          <div className="px-4 py-3 border-b border-[#E0E2DC] flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[14px]">
              Leave Requests ({filteredLeaves.length})
            </span>
            <div className="flex gap-1.5">
              {["ALL", "requested", "approved", "rejected"].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2 py-1 text-[11px] font-mono-data rounded-[4px] uppercase cursor-pointer ${
                    statusFilter === st
                      ? "bg-[#176B60] text-white"
                      : "text-[#5A635E] hover:bg-[#F7F7F4]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                <th className="px-3 py-2">Employee</th>
                <th className="px-3 py-2">Dates</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeaves.map((l) => {
                const emp = empMap.get(l.employeeId);
                return (
                  <tr key={l.id} className="border-b border-[#E0E2DC]/70">
                    <td className="px-3 py-2">
                      <span className="font-mono-data font-medium mr-1.5">
                        {emp?.code}
                      </span>
                      {emp?.name}
                    </td>
                    <td className="px-3 py-2 font-mono-data">
                      {l.dateFrom}
                      {l.dateTo !== l.dateFrom ? ` → ${l.dateTo}` : ""}
                    </td>
                    <td className="px-3 py-2">
                      <StatusChip
                        status={
                          l.status === "approved"
                            ? "FEASIBLE"
                            : l.status === "requested"
                            ? "WARNING"
                            : "INFO"
                        }
                      />
                    </td>
                    <td className="px-3 py-2 text-[#5A635E]">{l.reason ?? "—"}</td>
                    <td className="px-3 py-2">
                      {l.status === "requested" && (
                        <div className="flex gap-1.5">
                          <Button
                            onClick={() => updateLeaveStatus(l.id, "approved")}
                            loading={busy}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </Button>
                          <Button
                            variant="destructive"
                            onClick={() => updateLeaveStatus(l.id, "rejected")}
                            loading={busy}
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Holidays & Comp-Offs */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="surface-card p-4">
            <h2 className="text-[14px] font-semibold mb-3">
              Public &amp; Brand Holidays
            </h2>
            <form onSubmit={addHoliday} className="flex gap-2 mb-3">
              <input
                type="date"
                required
                value={holDate}
                onChange={(e) => setHolDate(e.target.value)}
                className="px-2 py-1 text-[12px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
              />
              <input
                required
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                placeholder="Holiday name"
                className="flex-1 px-2 py-1 text-[12px] border border-[#D4D8D1] rounded-[4px]"
              />
              <Button type="submit" loading={busy}>
                <Plus className="w-3.5 h-3.5" />
                Add
              </Button>
            </form>
            <div className="space-y-1.5 text-[13px]">
              {holidays.map((h) => (
                <div
                  key={h.id}
                  className="flex justify-between py-1.5 border-b border-[#E0E2DC]/60"
                >
                  <span>
                    <span className="font-mono-data mr-2">{h.date}</span>
                    {h.name}
                  </span>
                  <span className="font-mono-data text-[11px] text-[#5A635E]">
                    {h.scopeBrandId
                      ? brandMap.get(h.scopeBrandId)?.code ?? "Brand"
                      : "ALL BRANDS"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card p-4">
            <h2 className="text-[14px] font-semibold mb-3">Comp-Off Ledger</h2>
            <div className="space-y-1.5 text-[13px]">
              {compOffs.map((c) => {
                const emp = empMap.get(c.employeeId);
                return (
                  <div
                    key={c.id}
                    className="flex justify-between py-1.5 border-b border-[#E0E2DC]/60"
                  >
                    <span>
                      <span className="font-mono-data font-medium mr-2">
                        {emp?.code}
                      </span>
                      {emp?.name}
                    </span>
                    <span className="font-mono-data text-[12px] text-[#176B60]">
                      Redeem {c.redeemOn ?? "—"} ({c.status})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
