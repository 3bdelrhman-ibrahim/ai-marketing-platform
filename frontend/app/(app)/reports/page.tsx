"use client";

import { useCallback, useEffect, useState } from "react";
import { api, downloadCsv } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Select, Spinner, Stat, fmt } from "@/components/ui";

interface ReportItem {
  id: number;
  week_start: string;
  provider?: string;
  generated_with_ai: boolean;
  created_at: string;
}

interface FullReport {
  id: number;
  week_start: string;
  created_at: string;
  generated_with_ai: boolean;
  executive_summary?: string;
  kpis?: {
    posts_published?: number;
    impressions?: number;
    clicks?: number;
    spend?: number;
    conversions?: number;
    roas?: number;
  };
  top_posts?: any[];
  weak_posts?: any[];
  platform_breakdown?: any[];
  competitor_observations?: string[];
  strategic_recommendations?: string[];
  experiments?: string[];
  limitations?: string[];
}

export default function ReportsPage() {
  const { t, lang } = useI18n();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [activeReport, setActiveReport] = useState<FullReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const [weekStart, setWeekStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - d.getDay());
    return d.toISOString().slice(0, 10);
  });
  const [useAi, setUseAi] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const list = await api.get<ReportItem[]>("/reports");
      setReports(list);
      if (list.length > 0 && !activeReport) {
        const full = await api.get<FullReport>(`/reports/${list[0].id}`);
        setActiveReport(full);
      }
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [activeReport]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleGenerate = async () => {
    setGenerating(true);
    setErr("");
    try {
      const rep = await api.post<FullReport>("/reports/generate", {
        week_start: weekStart,
        use_ai: useAi,
      });
      setActiveReport(rep);
      await loadReports();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectReport = async (id: number) => {
    setLoading(true);
    try {
      const full = await api.get<FullReport>(`/reports/${id}`);
      setActiveReport(full);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = async (id: number) => {
    try {
      const csvContent = await api.get<string>(`/reports/${id}/export/csv`);
      downloadCsv(`report_week_${activeReport?.week_start || id}.csv`, csvContent);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (loading && !activeReport) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("reports")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "التقارير الأسبوعية الشاملة للأداء، تحليلات المنافسين، وتوصيات الأسبوع القادم"
              : "Weekly performance reports, competitor observations, and AI strategic insights"}
          </p>
        </div>
        {activeReport && (
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => window.print()}>
              🖨️ {t("printView")}
            </Button>
            <Button variant="soft" onClick={() => handleExportCsv(activeReport.id)}>
              📥 {t("export")} CSV
            </Button>
          </div>
        )}
      </div>

      {err && <ErrorNote message={err} />}

      <Card title={t("generateReport")} className="no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-44 flex-1">
            <Field label="بداية الأسبوع (Week Start)">
              <Input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} />
            </Field>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <input
              type="checkbox"
              id="useAi"
              checked={useAi}
              onChange={(e) => setUseAi(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <label htmlFor="useAi" className="text-xs font-semibold text-slate-700">
              تضمين استنتاجات Groq AI
            </label>
          </div>
          <Button onClick={handleGenerate} disabled={generating} className="px-6">
            {generating ? t("loading") : `📊 ${t("generateReport")}`}
          </Button>
        </div>
      </Card>

      {reports.length > 0 && (
        <div className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <span className="text-xs font-bold text-slate-500">التقارير السابقة:</span>
          {reports.map((r) => (
            <button
              key={r.id}
              onClick={() => handleSelectReport(r.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                activeReport?.id === r.id ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>أسبوع {r.week_start}</span>
              {r.generated_with_ai && <Badge tone="violet">AI</Badge>}
            </button>
          ))}
        </div>
      )}

      {!activeReport ? (
        <Card><EmptyState text={lang === "ar" ? "لا توجد تقارير منشأة بعد" : "No reports generated yet"} /></Card>
      ) : (
        <div className="print-block space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-black text-white text-sm">م</span>
                <h2 className="text-xl font-black text-slate-900">
                  التقرير التسويقي الأسبوعي
                </h2>
                {activeReport.generated_with_ai && <Badge tone="violet">مدعوم بالذكاء الاصطناعي</Badge>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                الفترة: أسبوع <b>{activeReport.week_start}</b> · تاريخ الإنشاء: {new Date(activeReport.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en")}
              </p>
            </div>
          </div>

          {activeReport.executive_summary && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <h3 className="text-sm font-extrabold text-slate-800 mb-2">الملخص التنفيذي</h3>
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                {activeReport.executive_summary}
              </p>
            </div>
          )}

          {activeReport.kpis && (
            <div>
              <h3 className="text-sm font-extrabold text-slate-800 mb-3">مؤشرات الأداء الرئيسية (KPIs)</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Stat label="منشورات نشرت" value={activeReport.kpis.posts_published ?? 0} />
                <Stat label={t("impressions")} value={fmt(activeReport.kpis.impressions)} />
                <Stat label={t("clicks")} value={fmt(activeReport.kpis.clicks)} />
                <Stat label={t("spend")} value={fmt(activeReport.kpis.spend, 2)} />
                <Stat label={t("conversions")} value={fmt(activeReport.kpis.conversions)} />
                <Stat label={t("roas")} value={activeReport.kpis.roas != null ? `${activeReport.kpis.roas}x` : "N/A"} tone="text-emerald-600" />
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
              <h4 className="text-xs font-extrabold text-emerald-800 mb-2 flex items-center gap-1.5">
                <span>🌟 أفضل المنشورات أداءً:</span>
              </h4>
              {(!activeReport.top_posts || activeReport.top_posts.length === 0) ? (
                <p className="text-xs text-slate-400">لا توجد منشورات مسجلة لهذه الفترة</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {activeReport.top_posts.map((p, i) => (
                    <li key={i} className="rounded border border-emerald-200/60 bg-white p-2">
                      <div className="font-bold text-slate-800">{p.topic || p.hook || `منشور #${p.id}`}</div>
                      <div className="mt-1 flex gap-3 text-slate-500 text-[11px]">
                        <span>المنصة: {p.platform}</span>
                        <span>الظهور: {fmt(p.impressions)}</span>
                        <span>التفاعل: {fmt(p.engagement)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50/40 p-4">
              <h4 className="text-xs font-extrabold text-amber-800 mb-2 flex items-center gap-1.5">
                <span>📉 منشورات تحتاج لتحسين:</span>
              </h4>
              {(!activeReport.weak_posts || activeReport.weak_posts.length === 0) ? (
                <p className="text-xs text-slate-400">لا توجد منشورات ضعيفة مسجلة</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {activeReport.weak_posts.map((p, i) => (
                    <li key={i} className="rounded border border-amber-200/60 bg-white p-2">
                      <div className="font-bold text-slate-800">{p.topic || p.hook || `منشور #${p.id}`}</div>
                      <div className="mt-1 flex gap-3 text-slate-500 text-[11px]">
                        <span>المنصة: {p.platform}</span>
                        <span>التفاعل: {fmt(p.engagement)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {activeReport.competitor_observations && activeReport.competitor_observations.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-extrabold text-slate-800 mb-2">ملاحظات المنافسين في السوق</h3>
              <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
                {activeReport.competitor_observations.map((obs, i) => (
                  <li key={i}>{obs}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {activeReport.strategic_recommendations && activeReport.strategic_recommendations.length > 0 && (
              <div className="rounded-xl border border-brand-200 bg-brand-50/30 p-4">
                <h4 className="text-xs font-extrabold text-brand-800 mb-2">توصيات استراتيجية للأسبوع القادم:</h4>
                <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-800">
                  {activeReport.strategic_recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeReport.experiments && activeReport.experiments.length > 0 && (
              <div className="rounded-xl border border-violet-200 bg-violet-50/30 p-4">
                <h4 className="text-xs font-extrabold text-violet-800 mb-2">تجارب تسويقية مقترحة (A/B Tests):</h4>
                <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-800">
                  {activeReport.experiments.map((exp, i) => (
                    <li key={i}>{exp}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {activeReport.limitations && activeReport.limitations.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-500">
              <span className="font-bold">حدود البيانات ودقة القياس: </span>
              {activeReport.limitations.join(" · ")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
