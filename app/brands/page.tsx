"use client";

import { apiFetch } from "@/lib/api-fetch";

import { useMonthSelection } from "@/lib/use-months";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button, ErrorBanner } from "@/components/ui";
import { Calendar, Plus, Trash2 } from "lucide-react";

interface BrandProcess {
  id: string;
  brandId: string;
  brandCode: string;
  brandName: string;
  processCode: string;
  processName: string;
  calendarMode: string;
  shiftStart: string;
  shiftEnd: string;
  shiftGroupId: string;
  defaultMinStaff: number;
}

interface Assignment {
  id: string;
  employeeId: string;
  brandProcessId: string;
  role: string;
  loadUnits: number;
}

export default function BrandsPage() {
  const [pods, setPods] = useState<Array<{ id: string; name: string }>>([]);
  const [brands, setBrands] = useState<Array<{ id: string; code: string; name: string; podId: string }>>([]);
  const [processes, setProcesses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [bps, setBps] = useState<BrandProcess[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [selectedBrandId, setSelectedBrandId] = useState<string>("");
  const [brandSearch, setBrandSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add brand form
  const [showAddBrand, setShowAddBrand] = useState(false);
  const [bCode, setBCode] = useState("");
  const [bName, setBName] = useState("");
  const [bPod, setBPod] = useState("");

  // Add brand-process for selected brand
  const [newBpProc, setNewBpProc] = useState("");
  const [newBpCal, setNewBpCal] = useState("ALL_365");

  // Add assignment
  const [asgBpId, setAsgBpId] = useState("");
  const [asgEmpId, setAsgEmpId] = useState("");
  const [asgRole, setAsgRole] = useState<"PRIMARY" | "SHARED" | "BACKUP">("BACKUP");
  const [asgLoad, setAsgLoad] = useState("0.5");

  // Inline demand preview
  const [previewBpId, setPreviewBpId] = useState<string | null>(null);
  const [previewDays, setPreviewDays] = useState<Array<{ date: string; isOpen: boolean; required: number }>>([]);

  const load = useCallback(async () => {
    try {
      const [pRes, brRes, prRes, bpRes, asRes, emRes] = await Promise.all([
        apiFetch("/api/pods"),
        apiFetch("/api/brands"),
        apiFetch("/api/processes"),
        apiFetch("/api/brand-processes"),
        apiFetch("/api/assignments"),
        apiFetch("/api/employees"),
      ]);
      const [pJ, brJ, prJ, bpJ, asJ, emJ] = await Promise.all([
        pRes.json(),
        brRes.json(),
        prRes.json(),
        bpRes.json(),
        asRes.json(),
        emRes.json(),
      ]);
      setPods(pJ.pods ?? []);
      const bList = brJ.brands ?? [];
      setBrands(bList);
      setProcesses(prJ.processes ?? []);
      const bpList = bpJ.brandProcesses ?? [];
      setBps(bpList);
      setAssignments(asJ.assignments ?? []);
      setEmployees(emJ.employees ?? []);

      if (!selectedBrandId && bList.length) setSelectedBrandId(bList[0].id);
      if (!bPod && pJ.pods?.length) setBPod(pJ.pods[0].id);
      if (!asgEmpId && emJ.employees?.length) setAsgEmpId(emJ.employees[0].id);
      if (!newBpProc && prJ.processes?.length) setNewBpProc(prJ.processes[0].id);
    } catch {
      setError("Failed to load brands & processes");
    }
  }, [selectedBrandId, bPod, asgEmpId, newBpProc]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function addBrand(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: bCode, name: bName, podId: bPod }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to add brand");
      setBCode("");
      setBName("");
      setShowAddBrand(false);
      setSelectedBrandId(j.brand.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add brand");
    } finally {
      setBusy(false);
    }
  }

  async function addBrandProcess(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBrandId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/brand-processes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: selectedBrandId,
          processId: newBpProc,
          calendarMode: newBpCal,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to add brand-process");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add brand-process");
    } finally {
      setBusy(false);
    }
  }

  async function addAssignment(e: React.FormEvent) {
    e.preventDefault();
    const targetBp = asgBpId || selectedBrandBps[0]?.id;
    if (!targetBp) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: asgEmpId,
          brandProcessId: targetBp,
          role: asgRole,
          loadUnits: Number(asgLoad),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to add assignment");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add assignment");
    } finally {
      setBusy(false);
    }
  }

  async function removeAssignment(id: string) {
    setBusy(true);
    try {
      await apiFetch(`/api/assignments?id=${id}`, { method: "DELETE" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  const { month } = useMonthSelection();

  async function togglePreview(bpId: string) {
    if (previewBpId === bpId) {
      setPreviewBpId(null);
      return;
    }
    setPreviewBpId(bpId);
    const res = await apiFetch(`/api/brand-processes/${bpId}/coverage?month=${month}`);
    if (res.ok) {
      const j = await res.json();
      setPreviewDays(j.preview ?? []);
    }
  }

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const podMap = new Map(pods.map((p) => [p.id, p.name]));
  const filteredBrands = brands.filter(
    (b) =>
      b.code.toLowerCase().includes(brandSearch.toLowerCase()) ||
      b.name.toLowerCase().includes(brandSearch.toLowerCase())
  );
  const selectedBrand = brands.find((b) => b.id === selectedBrandId);
  const selectedBrandBps = bps.filter((bp) => bp.brandId === selectedBrandId);

  return (
    <AppShell
      title="Brands & Processes"
      subtitle="Master-detail brand operating calendars, staffing requirements, and employee/backup assignments"
      actions={
        <Button onClick={() => setShowAddBrand((v) => !v)}>
          <Plus className="w-3.5 h-3.5" />
          New Brand
        </Button>
      }
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {showAddBrand && (
        <form
          onSubmit={addBrand}
          className="surface-card p-4 mb-4 flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-[12px] font-medium mb-1">Code</label>
            <input
              required
              value={bCode}
              onChange={(e) => setBCode(e.target.value)}
              placeholder="B21"
              className="px-2.5 py-1.5 text-[13px] font-mono-data border border-[#D4D8D1] rounded-[4px] w-24"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[12px] font-medium mb-1">Brand Name</label>
            <input
              required
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="Apex Luxury"
              className="w-full px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Pod</label>
            <select
              value={bPod}
              onChange={(e) => setBPod(e.target.value)}
              className="px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
            >
              {pods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" loading={busy}>
            Create Brand
          </Button>
        </form>
      )}

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Master Brand List */}
        <div className="lg:col-span-4 surface-card flex flex-col max-h-[75vh]">
          <div className="p-3 border-b border-[#E0E2DC]">
            <input
              type="search"
              value={brandSearch}
              onChange={(e) => setBrandSearch(e.target.value)}
              placeholder="Search brands…"
              className="w-full px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
            />
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#E0E2DC]">
            {filteredBrands.map((b) => {
              const bBps = bps.filter((bp) => bp.brandId === b.id);
              const active = b.id === selectedBrandId;
              return (
                <button
                  key={b.id}
                  onClick={() => {
                    setSelectedBrandId(b.id);
                    setAsgBpId("");
                    setPreviewBpId(null);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                    active ? "bg-[#176B60]/10" : "hover:bg-[#F7F7F4]"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-[13px] font-medium text-[#202522] truncate">
                      <span className="font-mono-data font-semibold mr-1.5">
                        {b.code}
                      </span>
                      {b.name}
                    </div>
                    <div className="text-[11px] text-[#5A635E]">
                      {podMap.get(b.podId) ?? ""}
                    </div>
                  </div>
                  <span className="font-mono-data text-[11px] text-[#5A635E] shrink-0">
                    {bBps.length} proc
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail Pane */}
        <div className="lg:col-span-8 space-y-4">
          {selectedBrand && (
            <>
              <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[16px] font-semibold">
                    <span className="font-mono-data mr-2">{selectedBrand.code}</span>
                    {selectedBrand.name}
                  </div>
                  <div className="text-[12px] text-[#5A635E]">
                    {podMap.get(selectedBrand.podId) ?? ""} ·{" "}
                    {selectedBrandBps.length} configured process(es)
                  </div>
                </div>

                <form onSubmit={addBrandProcess} className="flex items-center gap-2">
                  <select
                    aria-label="Process to attach"
                    value={newBpProc}
                    onChange={(e) => setNewBpProc(e.target.value)}
                    className="px-2 py-1 text-[12px] border border-[#D4D8D1] rounded-[4px]"
                  >
                    {processes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Calendar mode"
                    value={newBpCal}
                    onChange={(e) => setNewBpCal(e.target.value)}
                    className="px-2 py-1 text-[12px] border border-[#D4D8D1] rounded-[4px]"
                  >
                    <option value="ALL_365">365 Days</option>
                    <option value="DAILY_EXCEPT_HOLIDAYS">Daily Except Holidays</option>
                    <option value="EXCEPT_SUNDAYS_AND_HOLIDAYS">
                      Sundays &amp; Holidays Off
                    </option>
                  </select>
                  <Button type="submit" variant="secondary" loading={busy}>
                    <Plus className="w-3.5 h-3.5" />
                    Add Process
                  </Button>
                </form>
              </div>

              {/* Assign Employee / Backup to this Brand */}
              {selectedBrandBps.length > 0 && (
                <form
                  onSubmit={addAssignment}
                  className="surface-card p-3.5 flex flex-wrap items-end gap-2.5"
                >
                  <div>
                    <label className="block text-[11px] font-medium mb-1">
                      Process
                    </label>
                    <select
                      value={asgBpId || selectedBrandBps[0]?.id}
                      onChange={(e) => setAsgBpId(e.target.value)}
                      className="px-2 py-1.5 text-[12px] border border-[#D4D8D1] rounded-[4px]"
                    >
                      {selectedBrandBps.map((bp) => (
                        <option key={bp.id} value={bp.id}>
                          {bp.processCode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <label className="block text-[11px] font-medium mb-1">
                      Employee
                    </label>
                    <select
                      value={asgEmpId}
                      onChange={(e) => setAsgEmpId(e.target.value)}
                      className="w-full px-2 py-1.5 text-[12px] border border-[#D4D8D1] rounded-[4px]"
                    >
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.code} {e.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Role</label>
                    <select
                      value={asgRole}
                      onChange={(e) =>
                        setAsgRole(
                          e.target.value as "PRIMARY" | "SHARED" | "BACKUP"
                        )
                      }
                      className="px-2 py-1.5 text-[12px] border border-[#D4D8D1] rounded-[4px]"
                    >
                      <option value="PRIMARY">PRIMARY</option>
                      <option value="SHARED">SHARED</option>
                      <option value="BACKUP">BACKUP</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium mb-1">Load</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="1.0"
                      value={asgLoad}
                      onChange={(e) => setAsgLoad(e.target.value)}
                      className="w-16 px-2 py-1.5 text-[12px] font-mono-data border border-[#D4D8D1] rounded-[4px]"
                    />
                  </div>
                  <Button type="submit" loading={busy}>
                    Assign
                  </Button>
                </form>
              )}

              {/* Process Cards */}
              <div className="space-y-3">
                {selectedBrandBps.map((bp) => {
                  const bpAsgs = assignments.filter(
                    (a) => a.brandProcessId === bp.id
                  );
                  return (
                    <div key={bp.id} className="surface-card p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-data font-semibold text-[14px] mr-2">
                            {bp.brandCode}-{bp.processCode}
                          </span>
                          <span className="text-[13px] text-[#5A635E]">
                            {bp.processName}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[12px] font-mono-data">
                          <span>{bp.calendarMode}</span>
                          <span>
                            {bp.shiftStart}–{bp.shiftEnd} ({bp.shiftGroupId})
                          </span>
                          <span>Min: {bp.defaultMinStaff}</span>
                          <Button
                            variant="secondary"
                            onClick={() => togglePreview(bp.id)}
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            {previewBpId === bp.id ? "Hide Demand" : "Demand Preview"}
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {bpAsgs.length === 0 ? (
                          <span className="text-[12px] text-[#B83227]">
                            No employees assigned
                          </span>
                        ) : (
                          bpAsgs.map((a) => {
                            const emp = empMap.get(a.employeeId);
                            return (
                              <span
                                key={a.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#E0E2DC] rounded-[4px] text-[12px] font-mono-data bg-[#F7F7F4]"
                              >
                                <span className="font-medium">{emp?.code}</span>
                                <span className="text-[#5A635E]">
                                  {a.role} · {a.loadUnits}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeAssignment(a.id)}
                                  aria-label="Remove assignment"
                                  className="text-[#5A635E] hover:text-[#B83227] cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </span>
                            );
                          })
                        )}
                      </div>

                      {previewBpId === bp.id && (
                        <div className="grid grid-cols-7 gap-1.5 pt-2 border-t border-[#E0E2DC] text-[11px] font-mono-data">
                          {previewDays.map((d) => (
                            <div
                              key={d.date}
                              className={`p-1.5 border rounded-[4px] ${
                                d.isOpen
                                  ? "border-[#2A7B4F]/40 bg-[#2A7B4F]/5"
                                  : "border-[#E0E2DC] bg-[#F7F7F4] text-[#5A635E]"
                              }`}
                            >
                              <div>{d.date.slice(5)}</div>
                              <div className="font-semibold">
                                {d.isOpen ? `Req ${d.required}` : "CLOSED"}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
