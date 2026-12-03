"use client";

import { apiFetch } from "@/lib/api-fetch";

import { getDefaultDateInMonth, getDefaultMonth } from "@/lib/months";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AvailabilityCalendar } from "@/components/AvailabilityCalendar";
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

export default function AvailabilityPage() {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [role, setRole] = useState<"manager" | "viewer">("viewer");
  const [loading, setLoading] = useState(true);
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

  const [holDate, setHolDate] = useState(() => getDefaultDateInMonth(getDefaultMonth()));
  const [holName, setHolName] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, lRes, hRes, cRes, eRes, bRes] = await Promise.all([
        apiFetch("/api/auth/session"),
        apiFetch("/api/leaves"),
        apiFetch("/api/holidays"),
        apiFetch("/api/comp-offs"),
        apiFetch("/api/employees"),
        apiFetch("/api/brands"),
      ]);
      const [sJ, lJ, hJ, cJ, eJ, bJ] = await Promise.all([
        sRes.ok ? sRes.json() : { user: null },
        lRes.json(),
        hRes.json(),
        cRes.json(),
        eRes.json(),
        bRes.json(),
      ]);
      setRole(sJ.user?.role === "manager" ? "manager" : "viewer");
      setLeaves(lJ.leaves ?? []);
      setHolidays(hJ.holidays ?? []);
      setCompOffs(cJ.compOffs ?? []);
      setEmployees(eJ.employees ?? []);
      setBrands(bJ.brands ?? []);
    } catch {
      setError("Failed to load availability data");
    } finally {
      setLoading(false);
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
      const res = await apiFetch("/api/leaves", {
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
      const res = await apiFetch("/api/holidays", {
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
  const filteredLeaves =
    statusFilter === "ALL"
      ? leaves
      : leaves.filter((l) => l.status === statusFilter);

  return (
    <AppShell
      title="Availability, Leaves & Holidays"
      subtitle="Monthly availability calendar, leave approvals with impact check, comp-offs, and holidays"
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
        <AvailabilityCalendar
          leaves={leaves}
          holidays={holidays}
          compOffs={compOffs}
          employees={employees}
          brands={brands}
          role={role}
          busy={busy}
          loading={loading}
          onApprove={(id) => void updateLeaveStatus(id, "approved")}
          onReject={(id) => void updateLeaveStatus(id, "rejected")}
        />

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
                    <td className="px-3 py-2 text-[#5A635E]">{l.reason ?? "-"}</td>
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
            <form onSubmit={addHoliday} className="flex flex-wrap gap-2 mb-3">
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
                      Redeem {c.redeemOn ?? "-"} ({c.status})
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
