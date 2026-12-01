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

export function LandingPage({
  onViewerSignedIn,
}: {
  onViewerSignedIn: () => void;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      <header className="bg-white border-b border-[#E0E2DC] sticky top-0 z-30">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[4px] bg-[#176B60] text-white flex items-center justify-center font-bold text-[15px]">
              R
            </div>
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
            <a href="#capabilities" className="hover:text-[#202522]">
              Capabilities
            </a>
            <a href="#engine" className="hover:text-[#202522]">
              Scheduling Engine
            </a>
            <a href="#dataset" className="hover:text-[#202522]">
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

        {/* Hero Section */}
        <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-14 pb-12 sm:pt-20 sm:pb-16">
          <div className="max-w-4xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white border border-[#E0E2DC] rounded-[4px] text-[13px] font-medium text-[#176B60] mb-5">
              <CheckCircle2 className="w-4 h-4" />
              Deterministic Roster Generation &amp; Independent Coverage Validation
            </div>

            <h1 className="text-[40px] sm:text-[56px] font-bold leading-[1.08] tracking-tight text-[#202522]">
              Workforce scheduling built for multi-brand D2C operations.
            </h1>

            <p className="mt-5 text-[18px] sm:text-[20px] leading-[1.6] text-[#5A635E] max-w-3xl">
              Plan, generate, validate, and manage monthly rosters across brands,
              processes, and operational pods—separating client operating calendars
              from employee availability so coverage gaps are never hidden.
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

          {/* Live Operational Metrics Strip */}
          <div
            id="dataset"
            className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4"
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
                    className="p-5 bg-[#F7F7F4]/60 border border-[#E0E2DC] rounded-[4px]"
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
          <div>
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
