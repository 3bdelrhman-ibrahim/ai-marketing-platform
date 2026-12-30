"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useI18n, type TKey } from "@/lib/i18n";
import { Spinner } from "@/components/ui";

const NAV: { href: string; key: TKey; icon: string }[] = [
  { href: "/dashboard", key: "dashboard", icon: "📊" },
  { href: "/brands", key: "brands", icon: "🏷️" },
  { href: "/competitors", key: "competitors", icon: "🎯" },
  { href: "/intelligence", key: "intelligence", icon: "🧠" },
  { href: "/strategy", key: "strategy", icon: "🗓️" },
  { href: "/studio", key: "studio", icon: "✍️" },
  { href: "/media", key: "media", icon: "🎨" },
  { href: "/calendar", key: "calendar", icon: "📅" },
  { href: "/accounts", key: "accounts", icon: "🔗" },
  { href: "/campaigns", key: "campaigns", icon: "💰" },
  { href: "/reports", key: "reports", icon: "📄" },
  { href: "/jobs", key: "jobs", icon: "⚙️" },
  { href: "/settings", key: "settings", icon: "🛠️" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, ready, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (ready && !session) router.replace("/login");
  }, [ready, session, router]);

  if (!ready || !session) return <Spinner />;

  return (
    <div className="flex min-h-screen">
      <aside
        className={`no-print fixed z-40 h-full w-60 shrink-0 flex flex-col justify-between overflow-y-auto border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "rtl:-translate-x-full ltr:-translate-x-full lg:rtl:translate-x-0 lg:ltr:translate-x-0"
        } rtl:border-l ltr:border-r`}
      >
        <div className="flex-1 overflow-y-auto">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 font-black text-white shadow-sm">م</div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 truncate">{t("appName")}</div>
              <div className="text-[11px] text-slate-400 truncate">{session.workspace.name}</div>
            </div>
          </div>
          <nav className="p-2" aria-label="main navigation">
            {NAV.map((n) => {
              const active = pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setOpen(false)}
                  className={`mb-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    active ? "bg-brand-50 text-brand-700 font-bold" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <span aria-hidden>{n.icon}</span>
                  {t(n.key)}
                </Link>
              );
            })}
          </nav>
          <div className="mx-3 my-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] leading-4 text-amber-800">
            {t("notRealPublish")}
          </div>
        </div>

        <div className="border-t border-slate-100 p-3 bg-slate-50/70">
          <div className="mb-2.5 flex items-center gap-2.5 px-1">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white shrink-0 shadow-sm">
              {(session.user.name || session.user.email)[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-800 truncate">{session.user.name || "مستخدم"}</div>
              <div className="text-[11px] text-slate-500 truncate" dir="ltr">{session.user.email}</div>
            </div>
          </div>
          <button
            onClick={logout}
            id="sidebar-logout-btn"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 hover:border-rose-300 shadow-sm"
          >
            <span aria-hidden>🚪</span>
            <span>{t("logout")}</span>
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
          <button className="rounded p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(!open)} aria-label="menu">☰</button>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              {lang === "ar" ? "English" : "العربية"}
            </button>
            <div className="hidden sm:flex items-center gap-2 rounded-lg bg-slate-100/80 px-2.5 py-1 text-xs text-slate-700 font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block"></span>
              <span className="max-w-[160px] truncate">{session.user.name || session.user.email}</span>
            </div>
            <button
              onClick={logout}
              id="header-logout-btn"
              title={t("logout")}
              className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 hover:border-rose-300 shadow-sm"
            >
              <span aria-hidden>🚪</span>
              <span>{t("logout")}</span>
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
