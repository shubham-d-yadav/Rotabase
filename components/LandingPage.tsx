"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ShieldCheck, Zap, CalendarDays } from "lucide-react";
import { Button, ErrorBanner } from "@/components/ui";
import { RevealOnScroll } from "@/components/RevealOnScroll";
import { TiltCard } from "@/components/TiltCard";

type ShowcaseTab = "roster" | "conflicts" | "impact";

const PREVIEW_ROWS = [
  {
    emp: "Aarav Sharma",
    meta: "B01 Lumora · 365 / DXH",
    cells: [
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "B01 CS + ACC + NDR · 1.00 load" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "All 3 processes covered" },
      { g: "W", cls: "text-[#5A635E] bg-[#F7F7F4]", note: "Weekly off covered by floater E25" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working" },
      { g: "H", cls: "text-[#345982] bg-[#345982]/10", note: "25 Dec: CS open, NDR closed" },
    ],
  },
  {
    emp: "Ananya Joshi",
    meta: "B04 Zest Protein · No Backup",
    cells: [
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "CS 0.6 + ACC 0.4 = 1.00 load" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working" },
      { g: "▲", cls: "text-[#B83227] bg-[#B83227]/10", note: "Critical: Weekly off has no backup" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working 365" },
    ],
  },
  {
    emp: "Devansh Patel",
    meta: "B17 Nordwave · Shared CS",
    cells: [
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Shared CS with E06" },
      { g: "L", cls: "text-[#B7791F] bg-[#B7791F]/12", note: "Leave 12 Dec · E07 blocked by 1.0 cap" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Min staff 2 met" },
      { g: "●", cls: "text-[#176B60] bg-[#176B60]/8", note: "Working" },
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
  const [tab, setTab] = useState<ShowcaseTab>("roster");
  const [note, setNote] = useState("Click any schedule cell to inspect live validation.");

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
      {/* Clean Minimal Navbar */}
      <header className="bg-[#F7F7F4]/90 backdrop-blur-md border-b border-[#E0E2DC]/80 sticky top-0 z-30">
        <div className="max-w-[1140px] mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/welcome" className="flex items-center gap-2.5">
            <img
              src="/rotabase-logo.jpg"
              alt="Rotabase logo"
              className="w-8 h-8 rounded-lg object-cover shadow-xs"
            />
            <span className="text-[18px] font-bold tracking-tight text-[#202522]">
              Rotabase
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-[15px] text-[#5A635E]">
            <a href="#preview" className="hover:text-[#202522] transition-colors">
              Product
            </a>
            <a href="#teams" className="hover:text-[#202522] transition-colors">
              Operations
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              loading={loading}
              onClick={handleViewerDemo}
              className="text-[14px]"
            >
              Read-Only Demo
            </Button>
            <Link href="/login">
              <Button className="rounded-lg px-4 py-2 text-[14px]">
                Sign In
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {error && (
          <div className="max-w-[1140px] mx-auto px-6 pt-4">
            <ErrorBanner message={error} />
          </div>
        )}

        {/* Section 1: Spacious Hero */}
        <section className="relative overflow-hidden bg-[radial-gradient(ellipse_85%_65%_at_78%_28%,rgba(23,107,96,0.09),transparent_65%),radial-gradient(ellipse_60%_50%_at_12%_82%,rgba(42,123,79,0.06),transparent_70%)]">
          <div className="max-w-[1140px] mx-auto px-6 pt-16 pb-20 sm:pt-24 sm:pb-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 animate-fade-up">
                <h1 className="text-[42px] sm:text-[56px] font-bold leading-[1.08] tracking-tight text-[#202522]">
                  Smart roster scheduling,{" "}
                  <span className="bg-gradient-to-r from-[#176B60] via-[#1C8274] to-[#2A7B4F] bg-clip-text text-transparent">
                    without blind spots.
                  </span>
                </h1>
              <p className="mt-6 text-[18px] sm:text-[19px] leading-[1.65] text-[#5A635E] max-w-lg">
                Plan, validate, and manage monthly schedules across 32 employees
                and 20 D2C brands—catching coverage gaps and capacity limits
                before you publish.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link href="/login">
                  <Button className="rounded-lg px-6 py-3 text-[15px] min-h-[46px]">
                    Open Workspace
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="rounded-lg px-6 py-3 text-[15px] min-h-[46px]"
                >
                  Try Read-Only Demo
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6 animate-fade-up animate-delay-1">
              <TiltCard className="rounded-2xl" maxTilt={4}>
                <div className="group rounded-2xl overflow-hidden bg-white shadow-[0_14px_44px_rgba(32,37,34,0.09)] border border-[#E0E2DC]">
                  <img
                    src="/hero-ops-desk.jpg"
                    alt="Modern operations workspace"
                    className="w-full h-[300px] sm:h-[400px] object-cover block transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                </div>
              </TiltCard>
            </div>
          </div>

          {/* Clean 01-04 Numbered Strip (Gridwise-inspired) */}
          <div className="mt-14 pt-6 border-t border-[#E0E2DC] grid grid-cols-2 lg:grid-cols-4 gap-4 text-[13px] animate-fade-up animate-delay-2">
            {[
              { n: "01", label: "Calendar separation" },
              { n: "02", label: "Daily load <= 1.0 cap" },
              { n: "03", label: "Independent validator" },
              { n: "04", label: "Instant leave impact" },
            ].map((item) => (
              <div key={item.n} className="flex items-center gap-2.5">
                <span className="font-mono-data text-[#176B60] font-medium">
                  {item.n}
                </span>
                <span className="text-[#202522] font-medium">{item.label}</span>
              </div>
            ))}
            </div>
          </div>
        </section>

        {/* Section 2: Clean Interactive Product Preview */}
        <section id="preview" className="bg-white border-y border-[#E0E2DC]/80 py-20 sm:py-24">
          <div className="max-w-[1000px] mx-auto px-6">
            <RevealOnScroll>
              <div className="text-center max-w-xl mx-auto mb-10">
                <h2 className="text-[30px] sm:text-[38px] font-medium tracking-tight text-[#202522]">
                  Built for real scheduling constraints
                </h2>
                <p className="mt-3 text-[16px] text-[#5A635E]">
                  Switch views below to see how Rotabase validates coverage,
                  conflicts, and leave impact.
                </p>
              </div>

              {/* Pill Tabs */}
              <div className="flex justify-center gap-2 mb-8 flex-wrap">
                {(
                  [
                    { id: "roster", label: "Monthly Roster" },
                    { id: "conflicts", label: "Conflict Guard" },
                    { id: "impact", label: "Change Impact" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-4 py-2 rounded-lg text-[14px] font-medium transition-all duration-200 cursor-pointer ${
                      tab === item.id
                        ? "bg-[#176B60] text-white shadow-xs"
                        : "bg-[#F7F7F4] text-[#5A635E] hover:text-[#202522]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Clean Preview Surface */}
              <TiltCard className="rounded-2xl" maxTilt={2}>
                <div className="rounded-2xl border border-[#E0E2DC] bg-[#F7F7F4]/60 p-5 sm:p-8 shadow-[0_10px_36px_rgba(32,37,34,0.06)]">
                {tab === "roster" && (
                  <div className="space-y-3 animate-fade-up">
                    {PREVIEW_ROWS.map((row) => (
                      <div
                        key={row.emp}
                        className="bg-white rounded-xl p-4 border border-[#E0E2DC]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-[15px] font-medium text-[#202522]">
                            {row.emp}
                          </div>
                          <div className="text-[13px] text-[#5A635E] mt-0.5">
                            {row.meta}
                          </div>
                        </div>
                        <div className="grid grid-cols-5 gap-2">
                          {row.cells.map((c, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setNote(c.note)}
                              onMouseEnter={() => setNote(c.note)}
                              className={`w-10 h-10 rounded-lg font-medium text-[14px] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer ${c.cls}`}
                            >
                              {c.g}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <div className="pt-2 text-[14px] text-[#176B60] font-medium text-center">
                      {note}
                    </div>
                  </div>
                )}

                {tab === "conflicts" && (
                  <div className="bg-white rounded-xl p-6 border border-[#E0E2DC] space-y-4 animate-fade-up">
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <div>
                        <div className="text-[16px] font-medium text-[#202522]">
                          Publish Blocked — B04 Zest Protein
                        </div>
                        <p className="text-[14px] text-[#5A635E] mt-1">
                          Sole assigned employee E04 has no backup for Sunday weekly offs.
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-lg bg-[#B83227]/10 text-[#B83227] text-[13px] font-medium">
                        HTTP 422 Blocked
                      </span>
                    </div>
                    <div className="pt-3 border-t border-[#E0E2DC] text-[14px] text-[#5A635E]">
                      Assign floater E25 as backup in Brands &amp; Processes and regenerate to clear.
                    </div>
                  </div>
                )}

                {tab === "impact" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-up">
                    <div className="bg-white rounded-xl p-5 border border-[#E0E2DC]">
                      <div className="text-[13px] text-[#5A635E]">
                        Leave Simulation · E01 (9 Dec)
                      </div>
                      <div className="text-[17px] font-medium text-[#202522] mt-1">
                        Floater E25 Ranked Feasible
                      </div>
                      <p className="text-[14px] text-[#5A635E] mt-2 leading-relaxed">
                        Covers B01 CS, ACC, and NDR at 1.00 total daily load with zero shift overlap.
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-5 border border-[#E0E2DC]">
                      <div className="text-[13px] text-[#5A635E]">
                        Leave Simulation · E05 (12 Dec)
                      </div>
                      <div className="text-[17px] font-medium text-[#202522] mt-1">
                        Capacity Guard Triggered
                      </div>
                      <p className="text-[14px] text-[#5A635E] mt-2 leading-relaxed">
                        E07 already carries 0.80 load; adding 0.40 exceeds 1.00 daily cap and is rejected.
                      </p>
                    </div>
                  </div>
                )}
                </div>
              </TiltCard>
            </RevealOnScroll>
          </div>
        </section>

        {/* Section 3: Dark Contrast Signal Band (Gridwise-inspired) */}
        <section className="max-w-[1140px] mx-auto px-6 pt-16 sm:pt-20">
          <RevealOnScroll>
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#131A17] via-[#182420] to-[#112A24] border border-white/10 shadow-[0_20px_50px_rgba(19,26,23,0.18)] text-white p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6">
                <h2 className="text-[28px] sm:text-[36px] font-bold leading-tight tracking-tight">
                  Catch gaps sooner.{" "}
                  <span className="bg-gradient-to-r from-[#5CD6C0] to-[#7AE5A6] bg-clip-text text-transparent">
                    Publish with confidence.
                  </span>
                </h2>
                <p className="mt-4 text-[16px] leading-relaxed text-white/75 max-w-md">
                  Rotabase continuously checks coverage, capacity caps, and shift
                  overlaps—surfacing exact blockers before clients feel them.
                </p>
              </div>
              <div className="lg:col-span-6 space-y-3">
                {[
                  {
                    badge: "CRITICAL",
                    badgeCls: "bg-[#B83227]/20 text-[#FF8A80]",
                    title: "B04 Zest Protein · NO_COVER_FOR_WEEKLY_OFF",
                    sub: "Publish blocked (HTTP 422) until backup E25 is assigned",
                  },
                  {
                    badge: "CAPACITY",
                    badgeCls: "bg-[#B7791F]/20 text-[#FFD57E]",
                    title: "B17 Nordwave · E07 Capacity Guard",
                    sub: "0.80 existing load + 0.40 CS exceeds 1.00 daily cap",
                  },
                  {
                    badge: "VALIDATED",
                    badgeCls: "bg-[#2A7B4F]/25 text-[#7AE5A6]",
                    title: "32 Employees · Independent Validator",
                    sub: "All non-B04 brands 100% covered across Dec 2026",
                  },
                ].map((sig) => (
                  <div
                    key={sig.title}
                    className="p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:translate-x-1 transition-all duration-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-medium text-white">
                        {sig.title}
                      </span>
                      <span
                        className={`text-[11px] font-mono-data px-2 py-0.5 rounded ${sig.badgeCls}`}
                      >
                        {sig.badge}
                      </span>
                    </div>
                    <div className="text-[13px] text-white/65 mt-1">{sig.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </RevealOnScroll>
        </section>

        {/* Section 4: Visual Split — Operations Team */}
        <section id="teams" className="max-w-[1140px] mx-auto px-6 py-20 sm:py-28">
          <RevealOnScroll>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6">
                <TiltCard className="rounded-2xl" maxTilt={4}>
                  <div className="group rounded-2xl overflow-hidden bg-white shadow-[0_14px_44px_rgba(32,37,34,0.09)] border border-[#E0E2DC]">
                    <img
                      src="/team-pod-collab.jpg"
                      alt="Operations team collaborating"
                      className="w-full h-[280px] sm:h-[360px] object-cover block transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                    />
                  </div>
                </TiltCard>
              </div>

              <div className="lg:col-span-6 space-y-6">
                <h2 className="text-[30px] sm:text-[38px] font-medium tracking-tight text-[#202522] leading-tight">
                  One ledger for pods, brands, and availability.
                </h2>

                <div className="space-y-5">
                  {[
                    {
                      icon: CalendarDays,
                      title: "Independent brand calendars",
                      desc: "365-day, holiday-off, and Sunday-off rules per process.",
                    },
                    {
                      icon: ShieldCheck,
                      title: "Independent validation",
                      desc: "Every edit and draft is verified before publishing.",
                    },
                    {
                      icon: Zap,
                      title: "Incremental regeneration",
                      desc: "Update leaves without overwriting locked schedules.",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="flex items-start gap-3.5">
                        <div className="w-9 h-9 rounded-lg bg-[#176B60]/10 text-[#176B60] flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-[16px] font-medium text-[#202522]">
                            {item.title}
                          </div>
                          <div className="text-[14px] text-[#5A635E] mt-0.5">
                            {item.desc}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </RevealOnScroll>
        </section>

        {/* Section 4: Minimal Bottom CTA */}
        <section className="max-w-[1140px] mx-auto px-6 pb-20">
          <RevealOnScroll>
            <div className="rounded-2xl bg-gradient-to-r from-[#176B60] via-[#145E54] to-[#0E4A42] shadow-[0_16px_40px_rgba(23,107,96,0.22)] text-white p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div>
                <h2 className="text-[26px] sm:text-[32px] font-medium leading-tight">
                  Inspect the live December 2026 roster.
                </h2>
                <p className="mt-2 text-[16px] text-white/80 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  32 employees, 20 brands, and 4 pods pre-seeded.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="rounded-lg px-5 py-2.5 text-[14px]"
                >
                  Read-Only Demo
                </Button>
                <Link href="/login">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[14px] font-medium rounded-lg bg-[#202522] text-white hover:bg-black transition-colors cursor-pointer"
                  >
                    Sign In
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </Link>
              </div>
            </div>
          </RevealOnScroll>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="bg-white border-t border-[#E0E2DC] py-6">
        <div className="max-w-[1140px] mx-auto px-6 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#5A635E]">
          <div className="flex items-center gap-2">
            <img
              src="/rotabase-logo.jpg"
              alt="Rotabase logo"
              className="w-5 h-5 rounded object-cover"
            />
            <span className="font-medium text-[#202522]">Rotabase</span>
          </div>
          <div className="flex items-center gap-5">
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
