"use client";

import { apiFetch } from "@/lib/api-fetch";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ShieldCheck, Zap, CalendarDays } from "lucide-react";
import { Button, ErrorBanner } from "@/components/ui";
import { RevealOnScroll } from "@/components/RevealOnScroll";
import { TiltCard } from "@/components/TiltCard";

type ShowcaseTab = "roster" | "conflicts" | "impact";

const PREVIEW_ROWS = [
  {
    code: "E01",
    emp: "Aarav Sharma",
    meta: "B01 Lumora · CS / ACC / NDR",
    load: "1.00",
    cells: [
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E01 Aarav Sharma - Tue 22: B01 CS (0.40) + ACC (0.30) + NDR (0.30) = 1.00 load" },
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E01 Aarav Sharma - Wed 23: All 3 processes covered within 1.00 daily cap" },
      { label: "OFF", cls: "text-[#5A635E] bg-[#F7F7F4] border-[#E0E2DC]", note: "E01 Aarav Sharma - Thu 24: Scheduled weekly off; floater E25 covers B01" },
      { label: "HOL", cls: "text-[#345982] bg-[#345982]/10 border-[#345982]/25", note: "E01 Aarav Sharma - Fri 25: Christmas holiday (NDR DXH closed; CS & ACC 365 open)" },
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E01 Aarav Sharma - Sat 26: Full primary coverage active" },
    ],
  },
  {
    code: "E04",
    emp: "Ananya Joshi",
    meta: "B04 Zest Protein · No Backup",
    load: "1.00",
    cells: [
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E04 Ananya Joshi - Tue 22: B04 CS (0.60) + ACC (0.40) = 1.00 load" },
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E04 Ananya Joshi - Wed 23: Working primary shift" },
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E04 Ananya Joshi - Thu 24: Working primary shift" },
      { label: "GAP", cls: "text-[#B83227] bg-[#B83227]/10 border-[#B83227]/30", note: "E04 Ananya Joshi - Critical: Weekly off has no backup assigned on B04" },
      { label: "CS+ACC", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E04 Ananya Joshi - Sat 26: Working 365 schedule" },
    ],
  },
  {
    code: "E05",
    emp: "Devansh Patel",
    meta: "B17 Nordwave · Shared CS",
    load: "0.60",
    cells: [
      { label: "CS", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E05 Devansh Patel - Tue 22: Shared B17 CS (0.60) with E06" },
      { label: "LEAVE", cls: "text-[#B7791F] bg-[#B7791F]/12 border-[#B7791F]/30", note: "E05 Devansh Patel - Approved Leave: E07 blocked by 1.00 capacity cap (0.80 + 0.40)" },
      { label: "CS", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E05 Devansh Patel - Thu 24: Shared B17 CS (0.60)" },
      { label: "CS", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E05 Devansh Patel - Fri 25: Minimum staff 2 met on B17 CS" },
      { label: "CS", cls: "text-[#176B60] bg-[#176B60]/10 border-[#176B60]/20", note: "E05 Devansh Patel - Sat 26: Weekend minimum staff 2 met" },
    ],
  },
  {
    code: "E25",
    emp: "Rohan Bhat",
    meta: "Pod Alpha · Floater Backup",
    load: "1.00",
    cells: [
      { label: "READY", cls: "text-[#5A635E] bg-[#F7F7F4] border-[#E0E2DC]", note: "E25 Rohan Bhat - Tue 22: Standby floater (0.00 / 1.00 daily load)" },
      { label: "READY", cls: "text-[#5A635E] bg-[#F7F7F4] border-[#E0E2DC]", note: "E25 Rohan Bhat - Wed 23: Available for leave or weekly-off cover" },
      { label: "COVER", cls: "text-[#2A7B4F] bg-[#2A7B4F]/10 border-[#2A7B4F]/25", note: "E25 Rohan Bhat - Thu 24: Covering E01 weekly off on B01 (1.00 load)" },
      { label: "COVER", cls: "text-[#2A7B4F] bg-[#2A7B4F]/10 border-[#2A7B4F]/25", note: "E25 Rohan Bhat - Fri 25: Covering B01 CS & ACC holiday shift" },
      { label: "OFF", cls: "text-[#5A635E] bg-[#F7F7F4] border-[#E0E2DC]", note: "E25 Rohan Bhat - Sat 26: Rotating weekly off" },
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
  const [introState, setIntroState] = useState<"show" | "fade" | "done">("show");

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = window.setTimeout(() => setIntroState("fade"), reduced ? 0 : 950);
    const t2 = window.setTimeout(() => setIntroState("done"), reduced ? 0 : 1300);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  async function handleViewerDemo() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/demo", {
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
      {introState !== "done" && (
        <div
          onClick={() => setIntroState("done")}
          aria-hidden="true"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,rgba(23,107,96,0.12)_0%,rgba(247,247,244,0.98)_60%)] bg-[#F7F7F4] backdrop-blur-md transition-all duration-350 ease-out cursor-pointer ${
            introState === "fade"
              ? "opacity-0 -translate-y-3 scale-[0.98] pointer-events-none"
              : "opacity-100 translate-y-0 scale-100"
          }`}
        >
          <div className="intro-logo-pop flex flex-col items-center">
            <div className="relative flex items-center justify-center w-24 h-24">
              <span className="absolute inset-0 rounded-[24px] border-2 border-[#176B60]/30 intro-ring-expand" />
              <span className="relative w-20 h-20 rounded-[20px] bg-white border border-[#E6E8EF] shadow-[0_12px_32px_rgba(23,107,96,0.16)] p-2.5 flex items-center justify-center">
                <img
                  src="/rotabase-logo.jpg?v=2"
                  alt="Rotabase"
                  className="w-full h-full object-contain"
                />
              </span>
            </div>
            <div className="mt-4 text-[24px] font-bold tracking-tight text-[#202522]">
              Rotabase
            </div>
            <div className="mt-1 text-[11px] font-mono-data uppercase text-[#176B60] font-semibold intro-subtitle-in">
              Plan · Allocate · Operate
            </div>
          </div>
        </div>
      )}

      {/* Glassmorphic Minimal Navbar */}
      <header className="bg-[#F7F7F4]/80 backdrop-blur-md border-b border-[#E6E8EF] shadow-[0_1px_10px_rgba(32,37,34,0.03)] sticky top-0 z-30">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] bg-white border border-[#E6E8EF] shadow-[0_1px_2px_rgba(16,24,40,0.06)] p-1 flex items-center justify-center shrink-0">
              <img
                src="/rotabase-logo.jpg?v=2"
                alt="Rotabase"
                className="w-full h-full object-contain"
              />
            </span>
            <span className="text-[17px] sm:text-[19px] font-bold tracking-tight text-[#202522]">
              Rotabase
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#5A635E]">
            <a href="#preview" className="hover:text-[#176B60] transition-colors">
              Product
            </a>
            <a href="#how-it-works" className="hover:text-[#176B60] transition-colors">
              How It Works
            </a>
            <a href="#teams" className="hover:text-[#176B60] transition-colors">
              Operations
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              loading={loading}
              onClick={handleViewerDemo}
              className="text-[12px] sm:text-[13px] px-2.5 sm:px-3.5 whitespace-nowrap"
            >
              <span className="hidden sm:inline">Read-Only </span>Demo
            </Button>
            <Link href="/login">
              <Button className="rounded-[8px] px-3 sm:px-4 py-2 text-[12px] sm:text-[13px] whitespace-nowrap">
                Sign In
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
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
        <section className="overflow-x-hidden border-b border-[#E0E2DC] bg-[radial-gradient(ellipse_85%_60%_at_75%_25%,rgba(23,107,96,0.08),transparent_65%)] bg-[#F7F7F4]">
          <div className="max-w-[1140px] mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-20 sm:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-center">
              <div className="lg:col-span-6">
                <h1 className="text-[32px] sm:text-[50px] font-bold leading-[1.12] tracking-tight text-[#202522]">
                  Smart roster scheduling,{" "}
                  <span className="bg-gradient-to-r from-[#176B60] via-[#1B7F72] to-[#2A7B4F] bg-clip-text text-transparent">
                    without blind spots.
                  </span>
                </h1>
              <p className="mt-5 text-[17px] sm:text-[18px] leading-[1.6] text-[#5A635E] max-w-lg">
                Plan, validate, and manage monthly schedules across 32 employees
                and 20 D2C brands - catching coverage gaps and capacity limits
                before you publish.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link href="/login">
                  <Button className="rounded-[6px] px-5 py-2.5 text-[14px] min-h-[42px]">
                    Open Workspace
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  loading={loading}
                  onClick={handleViewerDemo}
                  className="rounded-[6px] px-5 py-2.5 text-[14px] min-h-[42px]"
                >
                  Try Read-Only Demo
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <TiltCard maxTilt={4} className="rounded-xl">
                <div className="group relative rounded-xl overflow-hidden bg-white shadow-[0_12px_36px_rgba(32,37,34,0.10)] border border-white/70">
                  <img
                    src="/hero-ops-desk.jpg"
                    alt="Modern operations workspace"
                    className="w-full h-[280px] sm:h-[380px] object-cover block transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  />
                  <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-[300px] px-3.5 py-2.5 rounded-lg bg-white/85 backdrop-blur-md border border-white/70 shadow-sm">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-wider text-[#176B60] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#2A7B4F] animate-pulse" />
                      Live Schedule Validation
                    </div>
                    <div className="text-[13px] font-medium text-[#202522] mt-0.5">
                      32 employees · 20 brands · 99% covered
                    </div>
                  </div>
                </div>
              </TiltCard>
            </div>
          </div>

          {/* Clean 01-04 Capabilities Strip */}
          <div className="mt-14 pt-6 border-t border-[#E0E2DC] grid grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
            {[
              { n: "01", label: "365, DXH & SXH calendars" },
              { n: "02", label: "1.00 daily capacity cap" },
              { n: "03", label: "5 stakeholder roster views" },
              { n: "04", label: "Monthly & Weekly PDF export" },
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

              {/* Segmented Tabs */}
              <div className="flex justify-center mb-6">
                <div className="inline-flex p-1 rounded-[6px] bg-[#EFEFEA] border border-[#E0E2DC] gap-1 flex-wrap justify-center">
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
                      className={`px-4 py-1.5 rounded-[4px] text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                        tab === item.id
                          ? "bg-white text-[#202522] shadow-[0_1px_2px_rgba(32,37,34,0.06)] border border-[#E0E2DC]"
                          : "text-[#5A635E] hover:text-[#202522] border border-transparent"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Enterprise Preview Frame */}
              <div className="rounded-[8px] border border-[#E0E2DC] bg-white shadow-[0_4px_20px_rgba(32,37,34,0.05)] overflow-hidden">
                <div className="bg-[#F7F7F4] border-b border-[#E0E2DC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-3 text-[#202522] font-medium">
                    <span>December 2026</span>
                    <span className="text-[#CBD0C9]">|</span>
                    <span className="text-[#5A635E] font-normal">Pod Alpha · 32 Employees</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-[4px] bg-[#176B60]/10 text-[#176B60] font-mono-data text-[11px] border border-[#176B60]/20">
                    1,208 / 1,216 Open Slots Covered
                  </span>
                </div>

                {tab === "roster" && (
                  <div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[540px] text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E0E2DC] bg-[#FAFAF8] text-[11px] font-mono-data uppercase tracking-wider text-[#5A635E]">
                            <th className="py-2.5 px-4 font-medium">Employee / Assignment</th>
                            <th className="py-2.5 px-2.5 text-center font-medium">Tue 22</th>
                            <th className="py-2.5 px-2.5 text-center font-medium">Wed 23</th>
                            <th className="py-2.5 px-2.5 text-center font-medium">Thu 24</th>
                            <th className="py-2.5 px-2.5 text-center font-medium">Fri 25</th>
                            <th className="py-2.5 px-2.5 text-center font-medium">Sat 26</th>
                            <th className="py-2.5 px-4 text-right font-medium">Load</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E0E2DC]/80 text-[13px]">
                          {PREVIEW_ROWS.map((row) => (
                            <tr key={row.code} className="hover:bg-[#F7F7F4]/60 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#F7F7F4] border border-[#E0E2DC] font-mono-data text-[11px] text-[#202522]">
                                    {row.code}
                                  </span>
                                  <div>
                                    <div className="font-medium text-[#202522] leading-tight">
                                      {row.emp}
                                    </div>
                                    <div className="text-[12px] text-[#5A635E] mt-0.5">
                                      {row.meta}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              {row.cells.map((c, i) => (
                                <td key={i} className="py-2.5 px-2 text-center">
                                  <button
                                    type="button"
                                    onClick={() => setNote(c.note)}
                                    onMouseEnter={() => setNote(c.note)}
                                    className={`min-w-[58px] px-2 py-1.5 rounded-[4px] border font-mono-data text-[11px] font-medium transition-colors cursor-pointer ${c.cls}`}
                                  >
                                    {c.label}
                                  </button>
                                </td>
                              ))}
                              <td className="py-3 px-4 text-right font-mono-data text-[12px] text-[#202522]">
                                {row.load}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="bg-[#F7F7F4] border-t border-[#E0E2DC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="text-[#176B60] font-medium">{note}</span>
                      <span className="text-[#5A635E] font-mono-data text-[11px]">
                        Hover or click any cell to inspect
                      </span>
                    </div>
                  </div>
                )}

                {tab === "conflicts" && (
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-[#E0E2DC]">
                      <div>
                        <div className="text-[15px] font-semibold text-[#202522]">
                          Publish Gate &amp; Validation Ledger
                        </div>
                        <p className="text-[13px] text-[#5A635E] mt-0.5">
                          Independent validator recomputes coverage, capacity, and shift rules from persisted entries.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-[4px] bg-[#B83227]/10 text-[#B83227] border border-[#B83227]/25 text-[12px] font-mono-data font-medium">
                        Publish Blocked (HTTP 422)
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[13px]">
                        <thead>
                          <tr className="border-b border-[#E0E2DC] text-[11px] font-mono-data uppercase tracking-wider text-[#5A635E]">
                            <th className="py-2 pr-4 font-medium">Brand / Process</th>
                            <th className="py-2 px-3 font-medium">Rule Check</th>
                            <th className="py-2 px-3 font-medium">Staffing</th>
                            <th className="py-2 px-3 font-medium">Severity</th>
                            <th className="py-2 pl-3 text-right font-medium">Resolution</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E0E2DC]/80">
                          <tr>
                            <td className="py-3 pr-4 font-medium text-[#202522]">B04 Zest Protein · CS &amp; ACC</td>
                            <td className="py-3 px-3 font-mono-data text-[12px] text-[#5A635E]">NO_COVER_FOR_WEEKLY_OFF</td>
                            <td className="py-3 px-3 font-mono-data text-[#B83227]">0 / 1</td>
                            <td className="py-3 px-3"><span className="px-2 py-0.5 rounded-[4px] bg-[#B83227]/10 text-[#B83227] text-[11px] font-mono-data">CRITICAL</span></td>
                            <td className="py-3 pl-3 text-right text-[12px] text-[#176B60] font-medium">Assign E25 Backup</td>
                          </tr>
                          <tr>
                            <td className="py-3 pr-4 font-medium text-[#202522]">B17 Nordwave · CS (Sat)</td>
                            <td className="py-3 px-3 font-mono-data text-[12px] text-[#5A635E]">CAPACITY_CAP_1_0</td>
                            <td className="py-3 px-3 font-mono-data text-[#B7791F]">1 / 2</td>
                            <td className="py-3 px-3"><span className="px-2 py-0.5 rounded-[4px] bg-[#B7791F]/12 text-[#B7791F] text-[11px] font-mono-data">CAPACITY</span></td>
                            <td className="py-3 pl-3 text-right text-[12px] text-[#5A635E]">E07 at 0.80 + 0.40 &gt; 1.00</td>
                          </tr>
                          <tr>
                            <td className="py-3 pr-4 font-medium text-[#202522]">B01 Lumora · NDR (25 Dec)</td>
                            <td className="py-3 px-3 font-mono-data text-[12px] text-[#5A635E]">DXH_HOLIDAY_CLOSED</td>
                            <td className="py-3 px-3 font-mono-data text-[#2A7B4F]">0 / 0</td>
                            <td className="py-3 px-3"><span className="px-2 py-0.5 rounded-[4px] bg-[#2A7B4F]/10 text-[#2A7B4F] text-[11px] font-mono-data">PASS</span></td>
                            <td className="py-3 pl-3 text-right text-[12px] text-[#5A635E]">Closed per brand calendar</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {tab === "impact" && (
                  <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-[6px] p-4 border border-[#E0E2DC] bg-[#FAFAF8]">
                      <div className="text-[11px] font-mono-data uppercase tracking-wider text-[#5A635E]">
                        Leave Simulation · E01 (2026-12-09)
                      </div>
                      <div className="text-[15px] font-semibold text-[#202522] mt-1">
                        3 Processes Uncovered on B01 Lumora
                      </div>
                      <div className="mt-3 space-y-2 text-[13px]">
                        <div className="flex justify-between py-1.5 border-b border-[#E0E2DC]">
                          <span className="text-[#202522]">B01 CS (ALL_365)</span>
                          <span className="font-mono-data text-[#B83227]">0 / 1 · 0.40 load</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[#E0E2DC]">
                          <span className="text-[#202522]">B01 ACC (ALL_365)</span>
                          <span className="font-mono-data text-[#B83227]">0 / 1 · 0.30 load</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-[#202522]">B01 NDR (DXH)</span>
                          <span className="font-mono-data text-[#B83227]">0 / 1 · 0.30 load</span>
                        </div>
                      </div>
                    </div>
                    <div className="rounded-[6px] p-4 border border-[#E0E2DC] bg-white">
                      <div className="text-[11px] font-mono-data uppercase tracking-wider text-[#5A635E]">
                        Capacity &amp; Shift Compatibility Ranking
                      </div>
                      <div className="text-[15px] font-semibold text-[#202522] mt-1">
                        Ranked Replacement Candidates
                      </div>
                      <div className="mt-3 space-y-2.5 text-[13px]">
                        <div className="p-2.5 rounded-[4px] border border-[#2A7B4F]/30 bg-[#2A7B4F]/5">
                          <div className="flex items-center justify-between font-medium text-[#202522]">
                            <span>E25 Rohan Bhat (Pod Alpha Floater)</span>
                            <span className="text-[11px] font-mono-data text-[#2A7B4F]">FEASIBLE</span>
                          </div>
                          <div className="text-[12px] text-[#5A635E] mt-0.5">
                            0.00 existing load + 1.00 = 1.00 daily cap · Same shift window
                          </div>
                        </div>
                        <div className="p-2.5 rounded-[4px] border border-[#E0E2DC] bg-[#F7F7F4]">
                          <div className="flex items-center justify-between font-medium text-[#202522]">
                            <span>E07 (B17 Nordwave Scenario)</span>
                            <span className="text-[11px] font-mono-data text-[#B83227]">REJECTED</span>
                          </div>
                          <div className="text-[12px] text-[#5A635E] mt-0.5">
                            0.80 existing load + 0.40 CS exceeds 1.00 daily cap
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </RevealOnScroll>
          </div>
        </section>

        {/* Section 3: How Rotabase Works (Light Pine-Sage Editorial Band) */}
        <section id="how-it-works" className="max-w-[1140px] mx-auto px-6 pt-16 sm:pt-20">
          <RevealOnScroll>
            <div className="rounded-2xl bg-gradient-to-br from-[#EDF5F2] via-[#F5F9F7] to-[#E3EFEA] border border-[#CBE0D8] p-8 sm:p-10">
              <div className="max-w-2xl mb-8">
                <span className="text-[12px] font-mono-data uppercase tracking-wider text-[#176B60] font-semibold">
                  How Rotabase Works
                </span>
                <h2 className="mt-2 text-[28px] sm:text-[34px] font-bold leading-tight tracking-tight text-[#202522]">
                  From complex brand rules to a{" "}
                  <span className="bg-gradient-to-r from-[#176B60] to-[#2A7B4F] bg-clip-text text-transparent">
                    verified monthly roster.
                  </span>
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[#5A635E]">
                  Every brand runs on its own calendar and staffing rules. Rotabase separates client demand from employee availability so managers never publish a broken schedule.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    step: "01",
                    title: "Model Pods, Brands & Rules",
                    desc: "Configure 365, holiday-off (DXH), or Sunday-off (SXH) calendars per process, daily load weights, and primary or backup assignments.",
                  },
                  {
                    step: "02",
                    title: "Generate & Independently Validate",
                    desc: "Build the full monthly schedule in seconds, then recompute every hard constraint from persisted entries before publishing.",
                  },
                  {
                    step: "03",
                    title: "Simulate Changes & Export",
                    desc: "Preview leave impact, rank capacity-checked floaters, lock manual overrides, and export official Weekly or Monthly PDFs and CSVs.",
                  },
                ].map((card) => (
                  <div
                    key={card.step}
                    className="p-5 rounded-xl bg-white/90 border border-[#D4E2DD] shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
                  >
                    <div className="text-[12px] font-mono-data font-semibold text-[#176B60]">
                      STEP {card.step}
                    </div>
                    <h3 className="mt-1.5 text-[16px] font-semibold text-[#202522]">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A635E]">
                      {card.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </RevealOnScroll>
        </section>

        {/* Section 4: Visual Split - Operations Team */}
        <section id="teams" className="max-w-[1140px] mx-auto px-6 py-20 sm:py-24">
          <RevealOnScroll>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6">
                <TiltCard maxTilt={4} className="rounded-xl">
                  <div className="group relative rounded-xl overflow-hidden bg-white shadow-[0_12px_32px_rgba(32,37,34,0.08)] border border-[#E0E2DC]">
                    <img
                      src="/team-pod-collab.jpg"
                      alt="Operations team collaborating"
                      className="w-full h-[280px] sm:h-[360px] object-cover block transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-white/85 backdrop-blur-md border border-white/70 shadow-xs text-[12px] font-medium text-[#202522]">
                      4 Operational Pods · 32 Employees
                    </div>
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
            <div className="rounded-xl bg-gradient-to-r from-[#176B60] via-[#145E54] to-[#0E4A42] shadow-[0_12px_32px_rgba(23,107,96,0.2)] text-white p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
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
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[14px] font-semibold rounded-lg bg-white text-[#145E54] hover:bg-[#F4F8F6] transition-colors cursor-pointer shadow-xs"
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

      {/* Enterprise SaaS Footer */}
      <footer className="bg-white border-t border-[#E0E2DC] pt-12 pb-8">
        <div className="max-w-[1140px] mx-auto px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-[#E0E2DC]">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-[8px] bg-white border border-[#E6E8EF] shadow-xs p-0.5 flex items-center justify-center shrink-0">
                  <img
                    src="/rotabase-logo.jpg?v=2"
                    alt="Rotabase"
                    className="w-full h-full object-contain"
                  />
                </span>
                <span className="text-[16px] font-bold text-[#202522]">Rotabase</span>
              </div>
              <p className="text-[13px] leading-relaxed text-[#5A635E]">
                Smart workforce scheduling, calendar separation, and conflict validation built for D2C operations teams.
              </p>
            </div>

            <div>
              <div className="text-[12px] font-mono-data uppercase tracking-wider text-[#202522] font-semibold mb-3">
                Product
              </div>
              <ul className="space-y-2 text-[13px] text-[#5A635E]">
                <li>
                  <a href="#preview" className="hover:text-[#176B60] transition-colors">
                    Interactive Preview
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#176B60] transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#teams" className="hover:text-[#176B60] transition-colors">
                    Operations Ledger
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-[12px] font-mono-data uppercase tracking-wider text-[#202522] font-semibold mb-3">
                Workspace
              </div>
              <ul className="space-y-2 text-[13px] text-[#5A635E]">
                <li>
                  <Link href="/login" className="hover:text-[#176B60] transition-colors">
                    Manager Sign In
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleViewerDemo}
                    className="hover:text-[#176B60] transition-colors cursor-pointer"
                  >
                    Read-Only Viewer Demo
                  </button>
                </li>
                <li>
                  <Link href="/roster" className="hover:text-[#176B60] transition-colors">
                    Monthly Roster Grid
                  </Link>
                </li>
                <li>
                  <Link href="/availability" className="hover:text-[#176B60] transition-colors">
                    Availability Calendar
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <div className="text-[12px] font-mono-data uppercase tracking-wider text-[#202522] font-semibold mb-3">
                Capabilities
              </div>
              <ul className="space-y-2 text-[13px] text-[#5A635E]">
                <li>32 Employees · 4 Pods · 20 Brands</li>
                <li>365, DXH &amp; SXH Brand Calendars</li>
                <li>Independent Hard-Constraint Validator</li>
                <li>Official Monthly &amp; Weekly PDF + CSV</li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#5A635E]">
            <span>© 2026 Rotabase · Datastraw Technologies</span>
            <span className="font-mono-data">Smart Roster Management System</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
