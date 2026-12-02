"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarDays,
  History,
  LayoutDashboard,
  LogOut,
  Search,
  Users,
  Zap,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/roster", label: "Monthly Roster", icon: CalendarDays },
  { href: "/conflicts", label: "Conflict Center", icon: AlertTriangle },
  { href: "/impact", label: "Change Impact", icon: Zap },
  { href: "/team", label: "Team & Pods", icon: Users },
  { href: "/brands", label: "Brands & Processes", icon: Building2 },
  { href: "/availability", label: "Availability", icon: Activity },
  { href: "/versions", label: "Versions & Publish", icon: History },
];

export interface SessionUserClient {
  email: string;
  name: string;
  role: "manager" | "viewer";
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUserClient | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    fetch("/api/auth/session")
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            return;
          }
        }
        router.push("/login");
      })
      .catch(() => router.push("/login"))
      .finally(() => setAuthChecked(true));
  }, [router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F7F4] text-[#5A635E] text-[13px] font-mono-data">
        Loading Rotabase…
      </div>
    );
  }

  const filteredNav = NAV_ITEMS.filter((it) =>
    it.label.toLowerCase().includes(cmdQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F7F7F4]">
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:w-[56px] lg:w-[224px] shrink-0 flex-col bg-white border-r border-[#E0E2DC] sticky top-0 h-screen"
      >
        <Link
          href="/welcome"
          title="View Rotabase Landing Page"
          className="px-3 lg:px-4 py-4 border-b border-[#E0E2DC] flex items-center gap-2.5 hover:bg-[#F7F7F4]/70 transition-colors"
        >
          <img
            src="/rotabase-logo.jpg"
            alt="Rotabase logo"
            className="w-7 h-7 rounded-[4px] border border-[#E0E2DC] object-cover shrink-0"
          />
          <div className="hidden lg:block">
            <div className="font-heading text-[15px] font-semibold tracking-tight text-[#202522]">
              Rotabase
            </div>
            <div className="text-[10px] text-[#5A635E] font-mono-data uppercase tracking-wider">
              Workforce Ops
            </div>
          </div>
        </Link>

        <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] transition-all duration-150 ${
                  active
                    ? "bg-[#176B60]/10 text-[#176B60] font-semibold border border-[#176B60]/20"
                    : "text-[#5A635E] hover:text-[#202522] hover:bg-[#F6F7FA] border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 lg:p-3 border-t border-[#E6E8EF] space-y-2">
          <button
            onClick={() => setCmdOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-[8px] border border-[#E6E8EF] bg-[#FAFBFD] text-[12px] text-[#5A635E] hover:bg-[#F0F2F7] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Quick jump</span>
            </span>
            <kbd className="hidden lg:inline font-mono-data text-[10px] px-1 border border-[#E0E2DC] rounded-[2px]">
              ⌘K
            </kbd>
          </button>

          {user && (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="hidden lg:block min-w-0">
                <div className="text-[12px] font-medium text-[#202522] truncate">
                  {user.name}
                </div>
                <div className="text-[10px] font-mono-data uppercase text-[#176B60]">
                  {user.role}
                </div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-[4px] text-[#5A635E] hover:text-[#B83227] hover:bg-[#F7F7F4] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col pb-16 md:pb-0">
        <header className="bg-white border-b border-[#E0E2DC] px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-[20px] font-semibold leading-tight text-[#202522]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[12px] text-[#5A635E] mt-0.5">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#E0E2DC] flex items-center overflow-x-auto py-1.5 px-2 gap-1 z-40"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 text-[10px] shrink-0 whitespace-nowrap ${
                active ? "text-[#176B60] font-medium" : "text-[#5A635E]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={handleLogout}
          className="flex flex-col items-center gap-0.5 px-2.5 py-1 text-[10px] shrink-0 whitespace-nowrap text-[#B83227] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign out</span>
        </button>
      </nav>

      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#202522]/30 flex items-start justify-center pt-24 px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#E0E2DC] rounded-[4px] shadow-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-3 py-2.5 border-b border-[#E0E2DC]">
              <Search className="w-4 h-4 text-[#5A635E]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to workspace page…"
                className="w-full text-[13px] outline-none bg-transparent text-[#202522]"
              />
            </div>
            <div className="py-1 max-h-64 overflow-y-auto">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    onClick={() => {
                      setCmdOpen(false);
                      setCmdQuery("");
                      router.push(item.href);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-[13px] hover:bg-[#F7F7F4] cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-[#176B60]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
