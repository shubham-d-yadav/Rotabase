"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  GitBranch,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";
import { Button, ErrorBanner } from "@/components/ui";

const CAPABILITIES = [
  {
    icon: CalendarDays,
    title: "Independent Operating Calendars",
    desc: "Configure 365-day, daily-except-holidays, or Sundays-and-holidays-off calendars per brand-process—decoupled from individual employee schedules.",
  },
  {
    icon: ShieldCheck,
    title: "Independent Validator & Publish Gate",
    desc: "A standalone validator recomputes coverage, weekly-off entitlements, max consecutive days, and shift overlaps from raw allocations. Critical conflicts block publishing.",
  },
  {
    icon: Layers,
    title: "Capacity & Shift-Group Isolation",
    desc: "Enforces <= 1.0 daily load across multi-brand allocations while distinguishing shared combined work blocks from conflicting shift groups.",
  },
  {
    icon: Zap,
    title: "Change Impact & Backup Ranking",
    desc: "Simulate leave or availability changes before applying. Ranks eligible floaters and colleagues by remaining capacity and shift compatibility.",
  },
  {
    icon: Users,
    title: "Five Stakeholder Views",
    desc: "Inspect monthly schedules at Company, Pod, Brand, Process, and Employee levels with an ARIA keyboard-navigable grid and live coverage strip.",
  },
  {
    icon: GitBranch,
    title: "Immutable Versioning & Audit Trail",
    desc: "Every generation, manual edit, and incremental regeneration creates an immutable child version with before/after diffs and CSV export.",
  },
];

const PIPELINE = [
  {
    step: "01",
    title: "Resolve Demand",
    detail:
      "Compute daily open/closed status and minimum staffing per brand-process from calendars, holiday scopes, and date/weekday overrides.",
  },
  {
    step: "02",
    title: "Place Weekly Offs",
    detail:
      "Schedule mandatory weekly offs for most-constrained single-resource owners first, guarding max consecutive working days.",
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
      { g: "L", cls: "text-[#B7791F] bg-[#B7791F]/12", note: "Leave on Sat 12 Dec: E07 rejected (0.8+0.4 > 1.0 cap)" },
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

export function LandingPage({
  onViewerSignedIn,
}: {
  onViewerSignedIn: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeNote, setActiveNote] = useState(
    "Hover or click any cell in the preview to inspect how Rotabase validates capacity, calendars, and gaps."
  );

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
      {/* Top Navbar */}
      <header className="bg-white/95 border-b border-[#E0E2DC] sticky top-0 z-30">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/rotabase-logo.jpg"
              alt="Rotabase logo"
              className="w-8 h-8 rounded-[4px] border border-[#E0E2DC] object-cover"
            />
            <div>
              <span className="text-[17px] font-bold tracking-tight text-[#202522]">
                Rotabase
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] uppercase tracking-wider text-[#5A635E] border border-[#E0E2DC] px-1.5 py-0.5 rounded-[4px]">
                Workforce Ops
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-[15px] text-[#5A635E]">
            <a href="#capabilities" className="hover:text-[#202522] transition-colors">
              Capabilities
            </a>
            <a href="#engine" className="hover:text-[#202522] transition-colors">
              Scheduling Engine
            </a>
            <a href="#dataset" className="hover:text-[#202522] transition-colors">
              Operational Model
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button
              variant="secondary"
              loading={loading}
              onClick={handleViewerDemo}
              className="text-[14px]"
            >
              Read-Only Demo
            </Button>
            <Link href="/login">
              <Button className="text-[14px]">
                Sign In
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {error && (
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {/* Hero Section + Live Interactive Grid Preview */}
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-12 pb-12 sm:pt-16 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 animate-fade-up">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-[#E0E2DC] rounded-[4px] text-[13px] font-medium text-[#176B60] mb-5">
                <span className="w-2 h-2 rounded-full bg-[#2A7B4F] animate-pulse" />
                Deterministic Roster Engine &amp; Independent Coverage Validator
              </div>

              <h1 className="text-[40px] sm:text-[54px] font-bold leading-[1.08] tracking-tight text-[#202522]">
                Workforce scheduling built for multi-brand D2C operations.
              </h1>

              <p className="mt-5 text-[18px] sm:text-[19px] leading-[1.6] text-[#5A635E] max-w-2xl">
                Plan, generate, validate, and manage monthly rosters across
                brands, processes, and operational pods—separating client
                operating calendars from employee availability so coverage gaps
                are never hidden.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/login">
                  <Button className="px-5 py-2.5 text-[16px] min-h-[44px]">
                    Open Operations Workspace
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="px-5 py-2.5 text-[16px] min-h-[44px]"
                >
                  Explore Read-Only Viewer
                </Button>
              </div>
            </div>

            {/* Interactive Product Preview Card */}
            <div className="lg:col-span-5 animate-fade-up animate-delay-1">
              <div className="surface-card p-4 sm:p-5">
                <div className="flex items-center justify-between border-b border-[#E0E2DC] pb-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#176B60]" />
                    <span className="text-[13px] font-semibold text-[#202522]">
                      Live Validation Preview (2026-12)
                    </span>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 border border-[#B83227]/40 text-[#B83227] bg-[#B83227]/8 rounded-[4px]">
                    1 Publish Blocker
                  </span>
                </div>

                <div className="space-y-2 text-[12px]">
                  <div className="grid grid-cols-12 gap-1 text-[#5A635E] font-medium px-1">
                    <div className="col-span-7">Employee / Brand</div>
                    <div className="col-span-5 grid grid-cols-5 text-center">
                      <span>T</span>
                      <span>W</span>
                      <span>T</span>
                      <span>S</span>
                      <span>H</span>
                    </div>
                  </div>
                  {PREVIEW_ROWS.map((row) => (
                    <div
                      key={row.emp}
                      className="grid grid-cols-12 gap-1 items-center p-1.5 border border-[#E0E2DC] rounded-[4px] bg-white"
                    >
                      <div className="col-span-7 min-w-0 pr-1">
                        <div className="font-medium text-[#202522] truncate">
                          {row.emp}
                        </div>
                        <div className="text-[11px] text-[#5A635E] truncate">
                          {row.brand}
                        </div>
                      </div>
                      <div className="col-span-5 grid grid-cols-5 gap-1">
                        {row.cells.map((cell, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onMouseEnter={() => setActiveNote(cell.note)}
                            onClick={() => setActiveNote(cell.note)}
                            className={`h-7 rounded-[3px] border border-[#E0E2DC] font-semibold flex items-center justify-center cursor-pointer hover:border-[#176B60] transition-colors ${cell.cls}`}
                          >
                            {cell.g}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 p-2.5 bg-[#F7F7F4] border border-[#E0E2DC] rounded-[4px] text-[12px] text-[#202522] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#176B60] shrink-0 mt-0.5" />
                  <span>{activeNote}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Live Operational Metrics Strip */}
          <div
            id="dataset"
            className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up animate-delay-2"
          >
            {[
              { value: "32", label: "Active Employees", sub: "24 core · 4 floaters · 4 leads" },
              { value: "20", label: "D2C Brands", sub: "80% single-resource · 20% multi-staff" },
              { value: "4", label: "Operational Pods", sub: "CS · ACC · RET · NDR processes" },
              { value: "100%", label: "Validated Schedules", sub: "Critical conflicts block publish" },
            ].map((stat) => (
              <div key={stat.label} className="surface-card p-5">
                <div className="text-[32px] font-bold text-[#176B60] font-mono-data leading-none">
                  {stat.value}
                </div>
                <div className="mt-2 text-[15px] font-medium text-[#202522]">
                  {stat.label}
                </div>
                <div className="mt-0.5 text-[13px] text-[#5A635E]">{stat.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities Grid */}
        <section
          id="capabilities"
          className="bg-white border-y border-[#E0E2DC] py-14 sm:py-16"
        >
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
                Solve the scheduling problem, not just the calendar UI.
              </h2>
              <p className="mt-2 text-[16px] text-[#5A635E]">
                Every constraint—from 365-day single-owner brands to cross-brand
                load caps—is modelled explicitly and verified independently.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <div
                    key={cap.title}
                    className="p-5 bg-[#F7F7F4]/60 border border-[#E0E2DC] rounded-[6px] hover:border-[#176B60]/40 hover:bg-white transition-all duration-150"
                  >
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
                );
              })}
            </div>
          </div>
        </section>

        {/* Scheduling Engine Pipeline */}
        <section id="engine" className="max-w-[1240px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-[28px] sm:text-[36px] font-medium text-[#202522] leading-tight">
              How the deterministic engine &amp; validator work.
            </h2>
            <p className="mt-2 text-[16px] text-[#5A635E]">
              Pure TypeScript scheduling logic decoupled from the database, paired
              with an independent validator that never trusts generator flags.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PIPELINE.map((item) => (
              <div key={item.step} className="surface-card p-5">
                <div className="text-[13px] font-bold font-mono-data text-[#176B60] mb-2">
                  STEP {item.step}
                </div>
                <h3 className="text-[18px] font-medium text-[#202522]">
                  {item.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5A635E]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E0E2DC] py-6">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#5A635E]">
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
