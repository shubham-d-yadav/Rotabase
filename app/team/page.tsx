"use client";

import { apiFetch } from "@/lib/api-fetch";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Button, ErrorBanner } from "@/components/ui";
import { Plus } from "lucide-react";

interface Pod {
  id: string;
  name: string;
  leadEmployeeId: string | null;
}

interface Employee {
  id: string;
  code: string;
  name: string;
  podId: string;
  status: string;
  weeklyOffPerWeek: number;
  maxConsecutiveDays: number;
  worksAsLead: boolean;
}

interface Assignment {
  employeeId: string;
  brandProcessId: string;
  role: string;
  loadUnits: number;
}

interface BrandProcess {
  id: string;
  brandCode: string;
  processCode: string;
}

interface Leave {
  employeeId: string;
  dateFrom: string;
  dateTo: string;
  status: string;
}

export default function TeamPage() {
  const [pods, setPods] = useState<Pod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [bps, setBps] = useState<BrandProcess[]>([]);
  const [leaves, setLeaves] = useState<Leave[]>([]);
  const [podFilter, setPodFilter] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [podId, setPodId] = useState("");

  const load = useCallback(async () => {
    try {
      const [pRes, eRes, aRes, bpRes, lRes] = await Promise.all([
        apiFetch("/api/pods"),
        apiFetch("/api/employees"),
        apiFetch("/api/assignments"),
        apiFetch("/api/brand-processes"),
        apiFetch("/api/leaves"),
      ]);
      const [pJson, eJson, aJson, bpJson, lJson] = await Promise.all([
        pRes.json(),
        eRes.json(),
        aRes.json(),
        bpRes.json(),
        lRes.json(),
      ]);
      setPods(pJson.pods ?? []);
      setEmployees(eJson.employees ?? []);
      setAssignments(aJson.assignments ?? []);
      setBps(bpJson.brandProcesses ?? []);
      setLeaves(lJson.leaves ?? []);
      if (!podId && pJson.pods?.length > 0) setPodId(pJson.pods[0].id);
    } catch {
      setError("Failed to load team data");
    }
  }, [podId]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function addEmployee(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, name, podId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add employee");
      setCode("");
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add employee");
    } finally {
      setBusy(false);
    }
  }

  const podMap = new Map(pods.map((p) => [p.id, p.name]));
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const bpMap = new Map(bps.map((b) => [b.id, `${b.brandCode}-${b.processCode}`]));

  const filtered = employees.filter((e) => {
    if (podFilter && e.podId !== podFilter) return false;
    const q = search.trim().toLowerCase();
    if (q && !e.name.toLowerCase().includes(q) && !e.code.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  return (
    <AppShell
      title="Team & Pods"
      subtitle="Pod grouping, employee capacity rules, brand-process eligibility, and leave status"
    >
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {pods.map((p) => {
          const lead = p.leadEmployeeId ? empMap.get(p.leadEmployeeId) : null;
          const count = employees.filter((e) => e.podId === p.id).length;
          return (
            <button
              key={p.id}
              onClick={() => setPodFilter(podFilter === p.id ? "" : p.id)}
              className={`text-left surface-card p-4 cursor-pointer transition-colors ${
                podFilter === p.id ? "border-[#176B60] ring-1 ring-[#176B60]" : ""
              }`}
            >
              <div className="text-[15px] font-semibold text-[#202522]">{p.name}</div>
              <div className="text-[12px] text-[#5A635E] mt-1 truncate">
                Lead: {lead ? `${lead.code} ${lead.name}` : "Unassigned"}
              </div>
              <div className="text-[12px] font-mono-data text-[#176B60] mt-2">
                {count} employees {podFilter === p.id ? "(filtered)" : ""}
              </div>
            </button>
          );
        })}
      </div>

      <div className="surface-card p-4 mb-6 flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={addEmployee} className="flex flex-wrap items-end gap-3 flex-1">
          <div>
            <label className="block text-[12px] font-medium mb-1">Code</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="E33"
              className="px-2.5 py-1.5 text-[13px] font-mono-data border border-[#D4D8D1] rounded-[4px] w-24"
            />
          </div>
          <div className="min-w-[200px]">
            <label className="block text-[12px] font-medium mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Mehta"
              className="w-full px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium mb-1">Pod</label>
            <select
              value={podId}
              onChange={(e) => setPodId(e.target.value)}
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
            <Plus className="w-3.5 h-3.5" />
            Add Employee
          </Button>
        </form>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search employee…"
          className="px-2.5 py-1.5 text-[13px] border border-[#D4D8D1] rounded-[4px] w-56"
        />
      </div>

      <div className="surface-card overflow-x-auto">
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
              <th className="px-3 py-2 font-semibold">Code</th>
              <th className="px-3 py-2 font-semibold">Name</th>
              <th className="px-3 py-2 font-semibold">Pod</th>
              <th className="px-3 py-2 font-semibold">Capacity Rules</th>
              <th className="px-3 py-2 font-semibold">Brand &amp; Process Eligibility</th>
              <th className="px-3 py-2 font-semibold">Leave Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((emp) => {
              const empAsgs = assignments.filter((a) => a.employeeId === emp.id);
              const empLeaves = leaves.filter((l) => l.employeeId === emp.id);
              return (
                <tr key={emp.id} className="border-b border-[#E0E2DC]/70">
                  <td className="px-3 py-2.5 font-mono-data font-medium">{emp.code}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{emp.name}</td>
                  <td className="px-3 py-2.5 text-[#5A635E] whitespace-nowrap">
                    {podMap.get(emp.podId) ?? ""}
                  </td>
                  <td className="px-3 py-2.5 font-mono-data text-[12px] whitespace-nowrap">
                    {emp.weeklyOffPerWeek} off/wk · max {emp.maxConsecutiveDays}d
                  </td>
                  <td className="px-3 py-2.5">
                    {empAsgs.length === 0 ? (
                      <span className="text-[12px] text-[#5A635E]">Pod Lead (no brand load)</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {empAsgs.map((a, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 text-[11px] font-mono-data border border-[#E0E2DC] rounded-[4px] bg-[#F7F7F4]"
                          >
                            {bpMap.get(a.brandProcessId) ?? "BP"} ({a.role[0]} {a.loadUnits})
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono-data text-[11px]">
                    {empLeaves.length === 0 ? (
                      <span className="text-[#2A7B4F]">Available</span>
                    ) : (
                      <div className="space-y-0.5">
                        {empLeaves.map((l, i) => (
                          <div
                            key={i}
                            className={
                              l.status === "approved" ? "text-[#B7791F]" : "text-[#5A635E]"
                            }
                          >
                            {l.dateFrom} ({l.status})
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
