"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";

export function Button({
  children,
  variant = "primary",
  loading = false,
  disabled = false,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "destructive" | "ghost";
  loading?: boolean;
}) {
  const base =
    "inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium rounded-[8px] transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[34px]";
  const styles = {
    primary:
      "bg-gradient-to-b from-[#1A786B] to-[#145E54] text-white hover:from-[#156459] hover:to-[#104E45] border border-[#145E54] shadow-xs",
    secondary:
      "bg-white text-[#202522] border border-[#D4D8D1] hover:bg-[#F7F7F4] shadow-xs",
    destructive:
      "bg-white text-[#B83227] border border-[#B83227]/60 hover:bg-[#B83227]/5",
    ghost:
      "bg-transparent text-[#5A635E] hover:text-[#202522] hover:bg-[#E0E2DC]/50 border border-transparent",
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${styles[variant]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function StatusChip({
  status,
}: {
  status:
    | "FEASIBLE"
    | "PARTIAL"
    | "INFEASIBLE"
    | "TIMEOUT"
    | "PUBLISHED"
    | "CRITICAL"
    | "WARNING"
    | "SOFT"
    | "INFO"
    | string;
}) {
  const map: Record<
    string,
    { label: string; cls: string; icon: React.ReactNode }
  > = {
    FEASIBLE: {
      label: "Valid Draft",
      cls: "border-[#2A7B4F]/40 text-[#2A7B4F] bg-[#2A7B4F]/8",
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    PUBLISHED: {
      label: "Published",
      cls: "border-[#176B60]/50 text-[#176B60] bg-[#176B60]/10",
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    PARTIAL: {
      label: "Critical Conflicts",
      cls: "border-[#B83227]/45 text-[#B83227] bg-[#B83227]/8",
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    INFEASIBLE: {
      label: "Infeasible",
      cls: "border-[#B83227]/45 text-[#B83227] bg-[#B83227]/8",
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
    CRITICAL: {
      label: "CRITICAL",
      cls: "border-[#B83227]/45 text-[#B83227] bg-[#B83227]/8",
      icon: <AlertTriangle className="w-3 h-3" />,
    },
    WARNING: {
      label: "WARNING",
      cls: "border-[#B7791F]/45 text-[#B7791F] bg-[#B7791F]/10",
      icon: <AlertTriangle className="w-3 h-3" />,
    },
    SOFT: {
      label: "PREFERENCE",
      cls: "border-[#B7791F]/40 text-[#B7791F] bg-[#B7791F]/8",
      icon: <Info className="w-3 h-3" />,
    },
    INFO: {
      label: "INFO",
      cls: "border-[#345982]/40 text-[#345982] bg-[#345982]/8",
      icon: <Info className="w-3 h-3" />,
    },
  };
  const item = map[status] ?? {
    label: status,
    cls: "border-[#E0E2DC] text-[#5A635E] bg-white",
    icon: <Info className="w-3 h-3" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium border rounded-full font-mono-data ${item.cls}`}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#171a22]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[480px] h-full bg-white border-l border-[#E6E8EF] md:rounded-l-2xl flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-5 py-4 border-b border-[#E6E8EF]">
          <div>
            <h2 className="text-[16px] font-semibold text-[#202522]">{title}</h2>
            {subtitle && (
              <p className="text-[12px] text-[#5A635E] font-mono-data mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-[8px] text-[#5A635E] hover:text-[#202522] hover:bg-[#F7F7F4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 px-4 py-3 bg-white border border-[#B83227]/45 rounded-[10px] text-[13px] text-[#B83227] shadow-xs"
    >
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="surface-card p-8 text-center">
      <h3 className="text-[16px] font-semibold text-[#202522]">{title}</h3>
      <p className="text-[13px] text-[#5A635E] mt-1 max-w-md mx-auto">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Legend() {
  const items = [
    { glyph: "●", label: "Work", cls: "text-[#176B60]" },
    { glyph: "W", label: "Weekly Off", cls: "text-[#5A635E]" },
    { glyph: "H", label: "Holiday", cls: "text-[#345982]" },
    { glyph: "L", label: "Leave", cls: "text-[#B7791F]" },
    { glyph: "C", label: "Comp-Off", cls: "text-[#345982]" },
    { glyph: "-", label: "Unavailable", cls: "text-[#5A635E]" },
    {
      glyph: "▲",
      label: "Coverage Gap",
      cls: "text-[#B83227] hatch-gap px-1 border border-[#B83227]/30 rounded-[2px]",
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#5A635E] py-2 px-3 bg-white border border-[#E0E2DC] rounded-[4px]">
      <span className="font-medium text-[#202522]">Legend:</span>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1">
          <span className={`font-mono-data font-semibold ${it.cls}`}>
            {it.glyph}
          </span>
          <span>{it.label}</span>
        </span>
      ))}
    </div>
  );
}
