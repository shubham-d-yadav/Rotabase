"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  GitBranch,
  Layers,
  Lock,
  ShieldCheck,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { Button, ErrorBanner } from "@/components/ui";
import { RevealOnScroll } from "@/components/RevealOnScroll";

const CAPABILITIES = [
  {
    icon: CalendarDays,
    title: "Independent Operating Calendars",
    desc: "365-day, daily-except-holidays, and Sundays-off rules per brand-process—decoupled from individual employee schedules.",
  },
  {
    icon: ShieldCheck,
    title: "Independent Validator & Publish Gate",
    desc: "Recomputes coverage, weekly offs, consecutive days, and shift overlaps from raw allocations. Critical conflicts block publishing.",
  },
  {
    icon: Layers,
    title: "Capacity & Shift-Group Isolation",
    desc: "Enforces <= 1.0 daily load across multi-brand work while distinguishing combined shift groups from overlapping shifts.",
  },
  {
    icon: Zap,
    title: "Change Impact & Backup Ranking",
    desc: "Simulates leave or availability changes before applying. Ranks eligible floaters by remaining capacity and shift compatibility.",
  },
  {
    icon: Users,
    title: "Five Stakeholder Views",
    desc: "Switch between Company, Pod, Brand, Process, and Employee views with an ARIA keyboard-navigable grid and coverage strip.",
  },
  {
    icon: GitBranch,
    title: "Immutable Versioning & Audit Trail",
    desc: "Every generation, manual edit, and incremental regeneration creates an immutable child version with diffs and CSV export.",
  },
];

const PIPELINE = [
  {
    step: "01",
    title: "Resolve Demand",
    detail:
      "Compute daily open/closed status and minimum staffing per brand-process from calendars, holiday scopes, and overrides.",
  },
  {
    step: "02",
    title: "Place Weekly Offs",
    detail:
      "Schedule mandatory weekly offs for single-resource owners first, guarding max consecutive working days.",
  },
  {
    step: "03",
    title: "Allocate Within Capacity",
    detail:
      "Assign PRIMARY, SHARED, and BACKUP staff subject to <= 1.0 daily load and non-overlapping distinct shift groups.",
  },
  {
    step: "04",
    title: "Validate & Explain",
    detail:
      "Independently verify every rule and emit plain-language conflict explanations with required vs actual headcounts.",
  },
];

const PREVIEW_ROWS = [
  {
    emp: "E01 · Aarav Sharma",
    brand: "B01 Lumora (365/DXH)",
    cells: [
      { g: "●", cls: "text-[#176B60]", note: "E01: CS 0.4 + ACC 0.3 + NDR 0.3 = 1.00 load" },
      { g: "●", cls: "text-[#176B60]", note: "E01: All 3 B01 processes covered" },
      { g: "W", cls: "text-[#5A635E] bg-[#F7F7F4]", note: "Weekly off — E25 floater covers B01" },
      { g: "●", cls: "text-[#176B60]", note: "E01: Working" },
      { g: "H", cls: "text-[#345982] bg-[#345982]/10", note: "25 Dec: CS & ACC open (1/1), NDR closed (—)" },
    ],
  },
  {
    emp: "E04 · Ananya Joshi",
    brand: "B04 Zest Protein",
    cells: [
      { g: "●", cls: "text-[#176B60]", note: "E04: CS 0.6 + ACC 0.4 = 1.00 load" },
      { g: "●", cls: "text-[#176B60]", note: "E04: Working" },
      { g: "●", cls: "text-[#176B60]", note: "E04: Working" },
      { g: "▲", cls: "text-[#B83227] hatch-gap", note: "CRITICAL: NO_COVER_FOR_WEEKLY_OFF (no backup assigned)" },
      { g: "●", cls: "text-[#176B60]", note: "E04: CS 365 open on 25 Dec" },
    ],
  },
  {
    emp: "E05 · Devansh Patel",
    brand: "B17 Nordwave (min 2)",
    cells: [
      { g: "●", cls: "text-[#176B60]", note: "E05 + E06 share CS 365" },
      { g: "L", cls: "text-[#B7791F] bg-[#B7791F]/12", note: "Leave Sat 12 Dec: E07 rejected (0.8 + 0.4 > 1.0 cap)" },
      { g: "●", cls: "text-[#176B60]", note: "E05: Working" },
      { g: "●", cls: "text-[#176B60]", note: "Fri-Sun min staff 2 met" },
      { g: "●", cls: "text-[#176B60]", note: "25 Dec CS covered" },
    ],
  },
  {
    emp: "E23 · Varun Saxena",
    brand: "B13 + B14 Cross-Brand",
    cells: [
      { g: "●", cls: "text-[#176B60]", note: "B13 (0.6) + B14 (0.4) = 1.00 combined shift" },
      { g: "●", cls: "text-[#176B60]", note: "Combined shift_group_id G_DELTA_SHARED" },
      { g: "L", cls: "text-[#B7791F] bg-[#B7791F]/12", note: "Approved leave 14-15 Dec: B13 & B14 flagged together" },
      { g: "●", cls: "text-[#176B60]", note: "E28 floater covers cross-brand gap" },
      { g: "W", cls: "text-[#5A635E] bg-[#F7F7F4]", note: "Weekly off" },
    ],
  },
];

const COMPARISON = [
  {
    aspect: "Brand vs Employee Calendars",
    manual: "Assumes everyone works the same days",
    rotabase: "Per-process 365 / DXH / SXH calendars decoupled from employee offs",
  },
  {
    aspect: "Multi-Brand Load & Shifts",
    manual: "Headcount-only checks cause silent overbooking",
    rotabase: "Enforces <= 1.0 daily load & non-overlapping distinct shift groups",
  },
  {
    aspect: "Post-Generation Leaves",
    manual: "Rebuild the entire spreadsheet manually",
    rotabase: "Change Impact + ranked backups + incremental diff preserving locked cells",
  },
  {
    aspect: "Publishing Safety",
    manual: "Gaps discovered only after client escalation",
    rotabase: "Independent validator blocks publish (HTTP 422) on any CRITICAL gap",
  },
];

const FAQS = [
  {
    q: "How does Rotabase handle single-resource vs multi-employee brands?",
    a: "Single-resource brands have zero slack on open days, so weekly offs are placed on closed days or covered by an eligible floater within their 1.0 daily load cap. If no backup exists (as with B04 Zest Protein), the validator flags NO_COVER_FOR_WEEKLY_OFF and blocks publishing.",
  },
  {
    q: "Why does the independent validator run separately from the generator?",
    a: "The generator should never be the sole judge of its own output. Our validator recomputes every hard constraint—demand, eligibility, daily load, shift overlap, weekly offs, and max consecutive days—directly from persisted entries and allocations.",
  },
  {
    q: "Can operations managers add new brands, processes, or rules without code changes?",
    a: "Yes. Brands, processes, operating calendars, coverage rules, and employee/backup assignments are all stored in PostgreSQL and configurable directly from the Brands & Processes and Team workspaces.",
  },
];

type ShowcaseTab = "roster" | "conflicts" | "impact";

export function LandingPage({
  onViewerSignedIn,
}: {
  onViewerSignedIn: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>("roster");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [scrollPct, setScrollPct] = useState(0);
  const [activeNote, setActiveNote] = useState(
    "Hover or click any cell to inspect how Rotabase validates capacity, calendars, and gaps."
  );

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      setScrollPct(total > 0 ? Math.min(100, Math.round((window.scrollY / total) * 100)) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  async function handleViewerDemo() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "viewer" }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Viewer demo login failed");
      }
      onViewerSignedIn();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start viewer session");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#202522] flex flex-col">
      {/* Top Navbar with Smooth Scroll Progress */}
      <header className="bg-white/95 backdrop-blur-[2px] border-b border-[#E0E2DC] sticky top-0 z-30">
        <div
          className="h-[2px] bg-[#176B60] transition-all duration-150"
          style={{ width: `${scrollPct}%` }}
        />
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/rotabase-logo.jpg"
              alt="Rotabase logo"
              className="w-8 h-8 rounded-[4px] border border-[#E0E2DC] object-cover"
            />
            <span className="text-[17px] font-bold tracking-tight text-[#202522]">
              Rotabase
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5A635E]">
            <a href="#showcase" className="hover:text-[#202522] transition-colors">
              Product
            </a>
            <a href="#capabilities" className="hover:text-[#202522] transition-colors">
              Capabilities
            </a>
            <a href="#comparison" className="hover:text-[#202522] transition-colors">
              Why Rotabase
            </a>
            <a href="#engine" className="hover:text-[#202522] transition-colors">
              Engine
            </a>
            <a href="#faq" className="hover:text-[#202522] transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              variant="secondary"
              loading={loading}
              onClick={handleViewerDemo}
              className="text-[13px]"
            >
              Read-Only Demo
            </Button>
            <Link href="/login">
              <Button className="text-[13px]">
                Sign In
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {error && (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {/* Hero Section with Floating Metric Callouts */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 animate-fade-up">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-white border border-[#E0E2DC] rounded-[4px] text-[12px] font-medium text-[#176B60] mb-6">
                <span className="w-2 h-2 rounded-full bg-[#2A7B4F] animate-pulse" />
                Workforce Scheduling &amp; Coverage Ledger
              </div>

              <h1 className="text-[40px] sm:text-[54px] font-bold leading-[1.06] tracking-tight text-[#202522]">
                Rosters that prove coverage before you publish.
              </h1>

              <p className="mt-5 text-[18px] leading-[1.6] text-[#5A635E] max-w-xl">
                Built for multi-brand D2C operations teams. Separate client
                operating calendars from employee schedules, catch capacity
                breaches automatically, and resolve leave impact in seconds.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/login">
                  <Button className="px-5 py-2.5 text-[15px] min-h-[44px]">
                    Open Operations Workspace
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="px-5 py-2.5 text-[15px] min-h-[44px]"
                >
                  Explore Read-Only Viewer
                </Button>
              </div>
            </div>

            {/* Framed Console Card + Restrained Floating Callouts */}
            <div className="lg:col-span-6 relative py-4 animate-fade-up animate-delay-1">
              {/* Top-Right Floating Callout */}
              <div className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-[#E0E2DC] rounded-[6px] shadow-md absolute -top-2 right-2 z-20 animate-float-slow">
                <div className="w-7 h-7 rounded-[4px] bg-[#2A7B4F]/10 text-[#2A7B4F] flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[12px] font-medium text-[#202522]">
                    Coverage Validated
                  </div>
                  <div className="text-[11px] font-mono-data text-[#2A7B4F]">
                    100% Rule Checked
                  </div>
                </div>
              </div>

              {/* Center Roster Preview Card */}
              <div className="surface-card p-4 sm:p-5 relative z-10">
                <div className="flex items-center justify-between border-b border-[#E0E2DC] pb-3 mb-3">
                  <span className="text-[13px] font-medium text-[#202522]">
                    December 2026 · Pod Alpha &amp; Delta Snapshot
                  </span>
                  <span className="text-[11px] font-mono-data text-[#176B60] bg-[#176B60]/10 px-2 py-0.5 rounded-[4px]">
                    32 Staff · 20 Brands
                  </span>
                </div>
                <div className="space-y-2 text-[12px]">
                  {PREVIEW_ROWS.slice(0, 3).map((row) => (
                    <div
                      key={row.emp}
                      className="grid grid-cols-12 gap-1.5 items-center p-2 border border-[#E0E2DC] rounded-[4px] bg-white"
                    >
                      <div className="col-span-7 min-w-0">
                        <div className="font-medium text-[#202522] truncate">
                          {row.emp}
                        </div>
                        <div className="text-[11px] text-[#5A635E] truncate">
                          {row.brand}
                        </div>
                      </div>
                      <div className="col-span-5 grid grid-cols-5 gap-1">
                        {row.cells.map((cell, idx) => (
                          <div
                            key={idx}
                            className={`h-7 rounded-[3px] border border-[#E0E2DC] font-mono-data flex items-center justify-center ${cell.cls}`}
                          >
                            {cell.g}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bottom-Left Floating Callout */}
              <div className="hidden sm:flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-[#E0E2DC] rounded-[6px] shadow-md absolute -bottom-2 left-2 z-20 animate-float-delayed">
                <div className="w-7 h-7 rounded-[4px] bg-[#B83227]/10 text-[#B83227] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[12px] font-medium text-[#202522]">
                    Zero Silent Failures
                  </div>
                  <div className="text-[11px] font-mono-data text-[#5A635E]">
                    HTTP 422 Publish Gate
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Operational Metrics Strip */}
          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up animate-delay-2">
            {[
              { value: "32", label: "Active Employees", sub: "24 core · 4 floaters · 4 leads" },
              { value: "20", label: "D2C Brands", sub: "80% single-resource · 20% multi-staff" },
              { value: "4", label: "Operational Pods", sub: "CS · ACC · RET · NDR processes" },
              { value: "0", label: "Silent Invalid Rosters", sub: "Critical conflicts block publish" },
            ].map((stat) => (
              <div key={stat.label} className="surface-card p-5">
                <div className="text-[32px] font-medium text-[#176B60] font-mono-data leading-none">
                  {stat.value}
                </div>
                <div className="mt-2.5 text-[15px] font-medium text-[#202522]">
                  {stat.label}
                </div>
                <div className="mt-0.5 text-[13px] text-[#5A635E]">{stat.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive 3-Tab Product Showcase */}
        <section id="showcase" className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-20">
          <RevealOnScroll>
            <div className="surface-card overflow-hidden">
              <div className="bg-[#F7F7F4] border-b border-[#E0E2DC] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "roster", label: "1. Monthly Roster Grid" },
                      { id: "conflicts", label: "2. Conflict Center & Gate" },
                      { id: "impact", label: "3. Change Impact & Backups" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setShowcaseTab(t.id)}
                      className={`px-3 py-1.5 text-[13px] font-medium rounded-[4px] transition-all duration-150 cursor-pointer ${
                        showcaseTab === t.id
                          ? "bg-white text-[#202522] border border-[#E0E2DC] shadow-xs"
                          : "text-[#5A635E] hover:text-[#202522]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <span className="text-[12px] font-mono-data text-[#5A635E]">
                  2026-12 · Independent Validator Active
                </span>
              </div>

              <div className="p-5 sm:p-6 bg-white">
                {showcaseTab === "roster" && (
                  <div className="space-y-3 animate-fade-up">
                    <div className="grid grid-cols-12 gap-2 text-[12px] text-[#5A635E] font-medium px-2">
                      <div className="col-span-7">Employee / Brand Assignment</div>
                      <div className="col-span-5 grid grid-cols-5 text-center font-mono-data">
                        <span>Tue</span>
                        <span>Sat</span>
                        <span>Mon</span>
                        <span>Sun</span>
                        <span>25 Dec</span>
                      </div>
                    </div>
                    {PREVIEW_ROWS.map((row) => (
                      <div
                        key={row.emp}
                        className="grid grid-cols-12 gap-2 items-center p-2 border border-[#E0E2DC] rounded-[4px] bg-white hover:border-[#CBD0C9] transition-colors"
                      >
                        <div className="col-span-7 min-w-0 pr-2">
                          <div className="font-medium text-[13px] text-[#202522] truncate">
                            {row.emp}
                          </div>
                          <div className="text-[12px] text-[#5A635E] truncate">
                            {row.brand}
                          </div>
                        </div>
                        <div className="col-span-5 grid grid-cols-5 gap-1.5">
                          {row.cells.map((cell, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onMouseEnter={() => setActiveNote(cell.note)}
                              onClick={() => setActiveNote(cell.note)}
                              className={`h-8 rounded-[4px] border border-[#E0E2DC] font-mono-data text-[13px] flex items-center justify-center cursor-pointer hover:border-[#176B60] transition-colors ${cell.cls}`}
                            >
                              {cell.g}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="p-3 bg-[#F7F7F4] border border-[#E0E2DC] rounded-[4px] text-[13px] text-[#202522] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#176B60] shrink-0" />
                      <span>{activeNote}</span>
                    </div>
                  </div>
                )}

                {showcaseTab === "conflicts" && (
                  <div className="space-y-4 animate-fade-up">
                    <div className="p-3.5 border border-[#B83227]/40 bg-[#B83227]/5 rounded-[4px] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-[#B83227]" />
                        <div>
                          <div className="font-semibold text-[14px] text-[#202522]">
                            Publish Blocked (HTTP 422) — Unresolved Critical Conflict
                          </div>
                          <div className="text-[12px] text-[#5A635E]">
                            B04 (Zest Protein) has no backup assigned for E04&apos;s weekly offs on Sundays.
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium border border-[#B83227]/40 text-[#B83227] bg-white rounded-[4px]">
                        <Lock className="w-3.5 h-3.5" />
                        Publish Locked
                      </span>
                    </div>

                    <div className="border border-[#E0E2DC] rounded-[4px] overflow-x-auto">
                      <table className="w-full text-[13px] border-collapse">
                        <thead>
                          <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                            <th className="px-3 py-2 font-semibold">Code</th>
                            <th className="px-3 py-2 font-semibold">Date</th>
                            <th className="px-3 py-2 font-semibold">Req / Act</th>
                            <th className="px-3 py-2 font-semibold">Explanation</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-[#E0E2DC]">
                            <td className="px-3 py-2.5 font-medium text-[#B83227]">
                              NO_COVER_FOR_WEEKLY_OFF
                            </td>
                            <td className="px-3 py-2.5 font-mono-data">2026-12-06</td>
                            <td className="px-3 py-2.5 font-mono-data">0 / 1</td>
                            <td className="px-3 py-2.5 text-[#5A635E]">
                              B04 CS requires 1 on Sun; sole owner E04 is on weekly off with no backup.
                            </td>
                          </tr>
                          <tr>
                            <td className="px-3 py-2.5 font-medium text-[#B83227]">
                              NO_COVER_FOR_WEEKLY_OFF
                            </td>
                            <td className="px-3 py-2.5 font-mono-data">2026-12-13</td>
                            <td className="px-3 py-2.5 font-mono-data">0 / 1</td>
                            <td className="px-3 py-2.5 text-[#5A635E]">
                              Assign E25 as BACKUP in Brands &amp; Processes and regenerate to clear.
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {showcaseTab === "impact" && (
                  <div className="space-y-4 animate-fade-up">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 border border-[#E0E2DC] rounded-[4px] bg-[#F7F7F4]/50">
                        <div className="text-[12px] font-medium text-[#5A635E]">
                          Simulated Leave: E05 · Sat 12 Dec (Nordwave CS min 2)
                        </div>
                        <div className="mt-2 text-[15px] font-semibold text-[#202522]">
                          B17-CS: 2 → 1 (Partial Gap)
                        </div>
                        <p className="mt-1 text-[13px] text-[#5A635E]">
                          E06 covers 1 slot. E07 is eligible as BACKUP (0.4) but already carries
                          0.8 load on ACC + NDR (0.8 + 0.4 = 1.20 &gt; 1.00 cap).
                        </p>
                      </div>
                      <div className="p-4 border border-[#2A7B4F]/40 rounded-[4px] bg-[#2A7B4F]/5">
                        <div className="text-[12px] font-medium text-[#2A7B4F]">
                          Simulated Leave: E01 · Wed 9 Dec (Lumora B01)
                        </div>
                        <div className="mt-2 text-[15px] font-semibold text-[#202522]">
                          E25 (Floater) Ranked Feasible
                        </div>
                        <p className="mt-1 text-[13px] text-[#5A635E]">
                          B01 CS (0.4) + ACC (0.3) + NDR (0.3) = 1.00 daily load. Shift group
                          compatible. Incremental regeneration preserves all locked cells.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </RevealOnScroll>
        </section>

        {/* Capabilities Grid */}
        <section
          id="capabilities"
          className="bg-white border-y border-[#E0E2DC] py-16 sm:py-20"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-2xl mb-10">
                <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
                  Built to solve the scheduling problem, not just draw a calendar.
                </h2>
                <p className="mt-2 text-[16px] text-[#5A635E]">
                  Every operational constraint—from 365-day single-owner brands to
                  cross-brand capacity caps—is modelled explicitly.
                </p>
              </div>
            </RevealOnScroll>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {CAPABILITIES.map((cap, idx) => {
                const Icon = cap.icon;
                return (
                  <RevealOnScroll key={cap.title} delayMs={(idx % 3) * 70}>
                    <div className="h-full p-5 bg-[#F7F7F4]/60 border border-[#E0E2DC] rounded-[6px] hover:border-[#176B60]/40 hover:bg-white transition-all duration-150">
                      <div className="w-9 h-9 rounded-[4px] bg-[#176B60]/10 text-[#176B60] flex items-center justify-center mb-3.5">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-[18px] font-medium text-[#202522]">
                        {cap.title}
                      </h3>
                      <p className="mt-2 text-[14px] leading-relaxed text-[#5A635E]">
                        {cap.desc}
                      </p>
                    </div>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* Spreadsheets vs Rotabase Comparison */}
        <section id="comparison" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <RevealOnScroll>
            <div className="max-w-2xl mb-8">
              <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
                Spreadsheets vs. Constraint-Validated Scheduling
              </h2>
              <p className="mt-2 text-[16px] text-[#5A635E]">
                Why manual spreadsheets break once teams scale past 30 employees and 20 brands.
              </p>
            </div>
            <div className="surface-card overflow-x-auto">
              <table className="w-full text-[14px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F7F4] border-b border-[#E0E2DC] text-left">
                    <th className="px-4 py-3 font-semibold">Operational Area</th>
                    <th className="px-4 py-3 font-semibold text-[#5A635E]">Manual Spreadsheets</th>
                    <th className="px-4 py-3 font-semibold text-[#176B60]">Rotabase Engine</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row) => (
                    <tr key={row.aspect} className="border-b border-[#E0E2DC]/70 last:border-0">
                      <td className="px-4 py-3 font-medium text-[#202522]">{row.aspect}</td>
                      <td className="px-4 py-3 text-[#5A635E]">{row.manual}</td>
                      <td className="px-4 py-3 text-[#202522] font-medium">{row.rotabase}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </RevealOnScroll>
        </section>

        {/* Scheduling Engine Pipeline */}
        <section id="engine" className="bg-white border-y border-[#E0E2DC] py-16 sm:py-20">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <RevealOnScroll>
              <div className="max-w-2xl mb-10">
                <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
                  How the deterministic engine &amp; validator work.
                </h2>
                <p className="mt-2 text-[16px] text-[#5A635E]">
                  Pure TypeScript scheduling logic decoupled from the database, paired
                  with an independent validator that never trusts generator flags.
                </p>
              </div>
            </RevealOnScroll>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PIPELINE.map((item, idx) => (
                <RevealOnScroll key={item.step} delayMs={idx * 70}>
                  <div className="surface-card p-5 h-full">
                    <div className="text-[12px] font-medium font-mono-data text-[#176B60] mb-2">
                      STEP {item.step}
                    </div>
                    <h3 className="text-[18px] font-medium text-[#202522]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-[#5A635E]">
                      {item.detail}
                    </p>
                  </div>
                </RevealOnScroll>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive FAQ */}
        <section id="faq" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <RevealOnScroll>
            <div className="max-w-2xl mb-8">
              <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
                Architecture &amp; Scheduling FAQ
              </h2>
            </div>
            <div className="space-y-3 max-w-3xl">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="surface-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between text-left font-medium text-[15px] text-[#202522] cursor-pointer hover:bg-[#F7F7F4]/50 transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#5A635E] transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-[14px] leading-relaxed text-[#5A635E] border-t border-[#E0E2DC]/60 pt-3">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </RevealOnScroll>
        </section>

        {/* Clean CTA Band */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-16">
          <RevealOnScroll>
            <div className="bg-[#176B60] text-white rounded-[6px] p-8 sm:p-10 flex flex-wrap items-center justify-between gap-6">
              <div className="max-w-xl">
                <h2 className="text-[24px] sm:text-[30px] font-bold leading-tight">
                  Ready to inspect the live December 2026 roster?
                </h2>
                <p className="mt-2 text-[15px] text-white/85">
                  Explore 32 employees, 20 brands, conflict triage, and change-impact
                  simulations in seconds.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="px-4 py-2.5 text-[14px]"
                >
                  Launch Read-Only Viewer
                </Button>
                <Link href="/login">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-[14px] font-medium rounded-[4px] bg-[#202522] text-white hover:bg-black transition-colors cursor-pointer"
                  >
                    Manager Sign In
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </Link>
              </div>
            </div>
          </RevealOnScroll>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E0E2DC] py-6">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#5A635E]">
          <div className="flex items-center gap-2">
            <img
              src="/rotabase-logo.jpg"
              alt="Rotabase logo"
              className="w-5 h-5 rounded-[3px] border border-[#E0E2DC] object-cover"
            />
            <span className="font-semibold text-[#202522]">Rotabase</span> — Smart
            Workforce Scheduling &amp; Operations Platform
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-[#202522]">
              Manager Sign In
            </Link>
            <button
              type="button"
              onClick={handleViewerDemo}
              className="hover:text-[#202522] cursor-pointer"
            >
              Read-Only Viewer
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
