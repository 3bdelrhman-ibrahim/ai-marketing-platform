"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Spinner, StatusBadge } from "@/components/ui";

interface SettingsData {
  app_env: string;
  workspace: {
    id: number;
    name: string;
    timezone: string;
    currency: string;
  };
  groq: {
    configured: boolean;
    model: string;
    has_api_key: boolean;
    setup_hint: string;
    base_url?: string;
  };
  media: any;
  storage_dir: string;
  limits: {
    max_upload_mb: number;
    max_import_rows: number;
  };
}

interface FeatureMatrixItem {
  feature: string;
  status: "local" | "ai" | "simulated" | "unimplemented";
  needs?: string;
}

export default function SettingsPage() {
  const { session, logout } = useAuth();
  const { t, lang } = useI18n();
  const [data, setData] = useState<SettingsData | null>(null);
  const [matrix, setMatrix] = useState<FeatureMatrixItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [testingGroq, setTestingGroq] = useState(false);
  const [groqTestResult, setGroqTestResult] = useState<{ ok: boolean; message: string; model?: string } | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [s, m] = await Promise.all([
        api.get<SettingsData>("/settings"),
        api.get<{ matrix: FeatureMatrixItem[] }>("/settings/feature-matrix"),
      ]);
      setData(s);
      setMatrix(m.matrix || []);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleTestGroq = async () => {
    setTestingGroq(true);
    setGroqTestResult(null);
    try {
      const res = await api.post("/settings/test-groq");
      setGroqTestResult(res);
    } catch (e: any) {
      setGroqTestResult({ ok: false, message: e.message || String(e) });
    } finally {
      setTestingGroq(false);
    }
  };

  if (loading) return <Spinner />;
  if (!data) return <ErrorNote message="Failed to load settings" />;

  const statusTone = {
    local: "green",
    ai: "violet",
    simulated: "blue",
    unimplemented: "slate",
  } as const;

  const statusLabel = {
    local: t("worksOffline"),
    ai: t("needsKey"),
    simulated: t("simulated"),
    unimplemented: t("unimplemented"),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold">{t("settings")}</h1>
        <p className="text-xs text-slate-500">
          {lang === "ar"
            ? "إعدادات المنظومة، تشخيص Groq AI، مزودو الوسائط، ومصفوفة الميزات"
            : "Platform settings, Groq LLM setup, media providers, and feature matrix"}
        </p>
      </div>

      {err && <ErrorNote message={err} />}

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="مساحة العمل (Workspace)">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500">الاسم:</dt>
              <dd className="font-bold text-slate-800">{data.workspace.name}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500">المنطقة الزمنية:</dt>
              <dd className="font-semibold text-slate-700">{data.workspace.timezone}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500">العملة الافتراضية:</dt>
              <dd className="font-semibold text-slate-700">{data.workspace.currency}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">البيئة:</dt>
              <dd><Badge tone="slate">{data.app_env}</Badge></dd>
            </div>
          </dl>
        </Card>

        <Card title={lang === "ar" ? "بيانات الحساب والمصادقة" : "Account & Auth"}>
          <div className="flex flex-col justify-between h-full space-y-3 text-xs">
            <dl className="space-y-2">
              <div className="flex justify-between border-b border-slate-100 pb-1.5">
                <dt className="text-slate-500">الاسم:</dt>
                <dd className="font-bold text-slate-800">{session?.user.name || "—"}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-100 pb-1.5">
                <dt className="text-slate-500">البريد:</dt>
                <dd className="font-mono text-slate-700 truncate max-w-[150px]" dir="ltr">{session?.user.email || "—"}</dd>
              </div>
            </dl>
            <button
              onClick={logout}
              id="settings-logout-btn"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 hover:border-rose-300 shadow-sm"
            >
              <span>🚪</span>
              <span>{t("logout")}</span>
            </button>
          </div>
        </Card>

        <Card title="مسار التخزين والحدود المحلية">
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500">مجلد الملفات:</dt>
              <dd className="font-mono text-slate-700 text-[11px] truncate max-w-[150px]">{data.storage_dir}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-1.5">
              <dt className="text-slate-500">الحد الأقصى للملف:</dt>
              <dd className="font-bold text-slate-800">{data.limits.max_upload_mb} MB</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">أقصى أسطر استيراد:</dt>
              <dd className="font-bold text-slate-800">{data.limits.max_import_rows}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title={t("groqSetup")}>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-slate-900">Groq LLM Engine</span>
                <Badge tone={data.groq.configured ? "green" : "amber"}>
                  {data.groq.configured ? "✓ مهيأ وجاهز" : "⚠ غير مهيأ (وضع التجربة يعمل)"}
                </Badge>
              </div>
              <div className="text-xs text-slate-500">
                الموديل: <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">{data.groq.model || "لم يتم تحديد موديل"}</code>
              </div>
            </div>

            <Button onClick={handleTestGroq} disabled={testingGroq}>
              {testingGroq ? t("loading") : `🔌 ${t("testGroq")}`}
            </Button>
          </div>

          <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-3 text-xs text-blue-900 leading-relaxed">
            <b>💡 كيفية تفعيل ميزات الذكاء الاصطناعي مجاناً:</b>
            <p className="mt-1">
              1. أنشئ حساباً مجانياً ومفتاح API من <a href="https://console.groq.com" target="_blank" rel="noreferrer" className="underline font-bold text-blue-700">console.groq.com</a>.
              <br />
              2. افتح ملف <code className="bg-white px-1 rounded font-mono">backend/.env</code> وضع قيمة <code className="bg-white px-1 rounded font-mono">GROQ_API_KEY=gsk_...</code> والموديل المفضل مثل <code className="bg-white px-1 rounded font-mono">GROQ_MODEL=llama-3.3-70b-versatile</code>.
              <br />
              3. أعد تشغيل الخادم، وسيقوم النظام بتفعيل توليد المحتوى، والـ SWOT، وتحليل المنافسين تلقائياً!
            </p>
          </div>

          {groqTestResult && (
            <div className={`rounded-lg p-3 text-xs border ${groqTestResult.ok ? "bg-emerald-50 text-emerald-900 border-emerald-200" : "bg-red-50 text-red-900 border-red-200"}`}>
              <b>{groqTestResult.ok ? "✓ نجح الاتصال بمحرك Groq:" : "✕ فشل الاتصال:"}</b> {groqTestResult.message}
              {groqTestResult.model && <div>الموديل المستجيب: <span className="font-mono">{groqTestResult.model}</span></div>}
            </div>
          )}
        </div>
      </Card>

      <Card title={t("featureMatrix")}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="p-2.5 text-start">الميزة / المكون</th>
                <th className="p-2.5 text-start">حالة التنفيذ</th>
                <th className="p-2.5 text-start">المتطلبات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrix.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="p-2.5 font-bold text-slate-800">{row.feature}</td>
                  <td className="p-2.5">
                    <Badge tone={statusTone[row.status]}>
                      {statusLabel[row.status] || row.status}
                    </Badge>
                  </td>
                  <td className="p-2.5 text-slate-500">
                    {row.needs ? (
                      <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">
                        {row.needs}
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">✓ متوفر ومدمج محلياً</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
