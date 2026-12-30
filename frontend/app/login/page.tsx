"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button, Card, ErrorNote, Field, Input } from "@/components/ui";

export default function LoginPage() {
  const { login, register, session, ready, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [wsName, setWsName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mode") === "register" || params.get("register") === "1") {
        setMode("register");
      }
      if (params.get("logout") === "1" || params.get("logout") === "true") {
        logout();
      }
    }
  }, [logout]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, name, wsName || "مساحة عملي");
      }
      router.replace("/dashboard");
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutAndRegister = () => {
    logout();
    setMode("register");
    setEmail("");
    setPassword("");
    setName("");
    setWsName("");
  };

  const demo = async () => {
    setErr("");
    setBusy(true);
    try {
      await login("demo@demo.local", "demo12345");
      router.replace("/dashboard");
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-50 via-white to-slate-100 p-6">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl font-black text-white shadow-md">
            م
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t("appName")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("tagline")}</p>
          <button
            type="button"
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            className="mt-2.5 rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 shadow-sm"
          >
            {lang === "ar" ? "English" : "العربية"}
          </button>
        </div>

        {ready && session && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/95 p-4 text-xs text-blue-900 shadow-sm">
            <div className="flex items-center gap-2 font-bold text-sm text-blue-950">
              <span>ℹ️</span>
              <span>{lang === "ar" ? "أنت مسجل الدخول حالياً" : "You are currently signed in"}</span>
            </div>
            <p className="mt-1 text-slate-600">
              {lang === "ar" ? "الحساب النشط:" : "Current account:"}{" "}
              <strong className="text-slate-900 font-semibold" dir="ltr">{session.user.email}</strong>{" "}
              ({session.workspace.name})
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="rounded-lg bg-brand-600 px-3.5 py-1.5 font-bold text-white hover:bg-brand-700 transition shadow-sm"
              >
                {lang === "ar" ? "متابعة للوحة التحكم ←" : "Go to Dashboard →"}
              </button>
              <button
                type="button"
                onClick={handleLogoutAndRegister}
                id="login-page-logout-btn"
                className="rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 font-bold text-rose-700 hover:bg-rose-50 transition shadow-sm flex items-center gap-1.5"
              >
                <span>🚪</span>
                <span>{lang === "ar" ? "تسجيل الخروج وإنشاء حساب جديد" : "Logout & Create New"}</span>
              </button>
            </div>
          </div>
        )}

        <Card>
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-bold text-slate-600">
            <button
              type="button"
              onClick={() => { setMode("login"); setErr(""); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                mode === "login" ? "bg-white text-brand-700 shadow-sm font-extrabold" : "hover:text-slate-900"
              }`}
            >
              <span>🔑</span>
              <span>{t("login")}</span>
            </button>
            <button
              type="button"
              onClick={() => { setMode("register"); setErr(""); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                mode === "register" ? "bg-white text-brand-700 shadow-sm font-extrabold" : "hover:text-slate-900"
              }`}
            >
              <span>➕</span>
              <span>{t("register")}</span>
            </button>
          </div>

          <form onSubmit={submit} className="space-y-3.5">
            {mode === "register" && (
              <>
                <Field label={t("name")}>
                  <Input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === "ar" ? "اسمك الكامل (مثال: حسام علي)" : "Full Name"}
                    autoComplete="name"
                  />
                </Field>
                <Field label={t("workspaceName")}>
                  <Input
                    required
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    placeholder={lang === "ar" ? "اسم البراند أو الشركة (مثال: وكالتي للتسويق)" : "Workspace Name"}
                  />
                </Field>
              </>
            )}

            <Field label={t("email")}>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                dir="ltr"
              />
            </Field>

            <Field label={t("password")}>
              <Input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                dir="ltr"
              />
              {mode === "register" && (
                <span className="mt-1 block text-[11px] text-slate-400">
                  {lang === "ar" ? "كلمة المرور يجب ألا تقل عن 8 خانات" : "Minimum 8 characters"}
                </span>
              )}
            </Field>

            {err && <ErrorNote message={err} />}

            <Button type="submit" disabled={busy} className="w-full py-2.5 text-sm font-bold shadow-sm">
              {busy ? (
                t("loading")
              ) : mode === "login" ? (
                `🔑 ${t("login")}`
              ) : (
                `🚀 ${lang === "ar" ? "إنشاء الحساب والدخول مباشرة" : "Create Account & Start"}`
              )}
            </Button>
          </form>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              className="font-bold text-brand-600 hover:underline"
              onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}
            >
              {mode === "login"
                ? (lang === "ar" ? "ليس لديك حساب؟ إنشاء حساب جديد" : "No account? Register")
                : (lang === "ar" ? "لديك حساب بالفعل؟ تسجيل الدخول" : "Have an account? Login")}
            </button>
            <button
              type="button"
              className="font-medium text-slate-500 hover:text-emerald-700 hover:underline"
              onClick={demo}
              disabled={busy}
            >
              🧪 {t("demoLogin")}
            </button>
          </div>
        </Card>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          {lang === "ar"
            ? "الحساب التجريبي المدمج متاح دائماً للتجربة: demo@demo.local / demo12345"
            : "Demo workspace seeded automatically on first run — demo@demo.local / demo12345"}
        </p>
      </div>
    </main>
  );
}
