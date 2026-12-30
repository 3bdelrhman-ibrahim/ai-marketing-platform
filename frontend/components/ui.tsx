"use client";

import React, { useEffect } from "react";
import { useI18n } from "@/lib/i18n";

export function Button({
  children, onClick, variant = "primary", disabled, type = "button", className = "", title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger" | "soft";
  disabled?: boolean;
  type?: "button" | "submit";
  className?: string;
  title?: string;
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed";
  const styles = {
    primary: "bg-brand-600 text-white hover:bg-brand-700",
    ghost: "text-slate-600 hover:bg-slate-100 border border-slate-200",
    soft: "bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200",
    danger: "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100",
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title} className={`${base} ${styles} ${className}`}>
      {children}
    </button>
  );
}

export function Card({ children, className = "", title, actions }: {
  children?: React.ReactNode; className?: string; title?: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          <div className="flex items-center gap-2">{actions}</div>
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-700 border-slate-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    red: "bg-red-50 text-red-700 border-red-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    violet: "bg-violet-50 text-violet-700 border-violet-200",
  };
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tones[tone] || tones.slate}`}>{children}</span>;
}

export function SourceBadge({ source }: { source: string }) {
  const { t } = useI18n();
  const map: Record<string, { tone: string; key?: any; label?: string }> = {
    demo: { tone: "amber", key: "demo" },
    imported: { tone: "blue", key: "imported" },
    manual: { tone: "slate", key: "manual" },
    simulated: { tone: "violet", key: "simulated" },
    live: { tone: "green", key: "live" },
    ai: { tone: "violet", key: "ai" },
    local: { tone: "slate", key: "local" },
    csv_import: { tone: "blue", key: "imported" },
    web_tracker: { tone: "blue", label: "رصد آلي" },
    manual_verified: { tone: "green", label: "موثق يدوياً" },
  };
  const m = map[source] || { tone: "slate" };
  return <Badge tone={m.tone}>{m.label || (m.key ? t(m.key) : source)}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const tones: Record<string, string> = {
    published: "green", scheduled: "blue", approved: "green", draft: "slate",
    pending: "amber", pending_approval: "amber", rejected: "red", failed: "red",
    succeeded: "green", running: "blue", queued: "amber", cancelled: "slate",
    not_configured: "slate", connected: "green", simulated: "violet",
  };
  const key = (status || "").replace("-", "_");
  const label = (t as any)[key] ?? status;
  return <Badge tone={tones[key] || "slate"}>{label}</Badge>;
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 ${props.className || ""}`}
    />
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 ${props.className || ""}`}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 ${props.className || ""}`}
    />
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export function Modal({ open, onClose, title, children, wide }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    if (open) window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={onClose}>
      <div
        className={`max-h-[90vh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} overflow-auto rounded-xl bg-white shadow-xl`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h3 className="font-bold text-slate-800">{title}</h3>
          <button onClick={onClose} aria-label="close" className="rounded p-1 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ text }: { text?: string }) {
  const { t } = useI18n();
  return <div className="py-10 text-center text-sm text-slate-400">{text || t("noData")}</div>;
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-10" role="status" aria-label="loading">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{message}</div>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-extrabold ${tone || "text-slate-900"}`}>{value ?? "N/A"}</div>
      {hint && <div className="mt-1 text-[11px] text-slate-400">{hint}</div>}
    </div>
  );
}

export function fmt(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined) return "N/A";
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
