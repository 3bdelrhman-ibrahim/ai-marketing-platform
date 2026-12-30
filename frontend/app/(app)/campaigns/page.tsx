"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, downloadCsv } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Select, SourceBadge, Spinner, Stat, fmt } from "@/components/ui";

interface CampaignData {
  rows: any[];
  total_rows: number;
  summary: {
    spend: number | null;
    impressions: number | null;
    reach: number | null;
    clicks: number | null;
    conversions: number | null;
    revenue: number | null;
    ctr: number | null;
    cpc: number | null;
    cpm: number | null;
    cpa: number | null;
    roas: number | null;
    engagement_rate: number | null;
    rows: number;
    source_note: string;
  };
  by_campaign: any[];
  by_platform: any[];
  by_date: any[];
  field_definitions: Record<string, string>;
}

interface ImportItem {
  id: number;
  filename: string;
  rows_total: number;
  rows_valid: number;
  rows_invalid: number;
  duplicates: number;
  status: string;
  created_at: string;
}

export default function CampaignsPage() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<CampaignData | null>(null);
  const [imports, setImports] = useState<ImportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const [platform, setPlatform] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [explaining, setExplaining] = useState(false);
  const [advice, setAdvice] = useState<any | null>(null);

  const [importModal, setImportModal] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);

  const loadData = useCallback(async () => {
    setErr("");
    try {
      const q = new URLSearchParams();
      if (platform) q.set("platform", platform);
      if (campaignName) q.set("campaign", campaignName);
      if (dateFrom) q.set("date_from", dateFrom);
      if (dateTo) q.set("date_to", dateTo);

      const [res, imp] = await Promise.all([
        api.get<CampaignData>(`/campaigns/data?${q}`),
        api.get<ImportItem[]>("/campaigns/imports"),
      ]);
      setData(res);
      setImports(imp);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [platform, campaignName, dateFrom, dateTo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExplain = async () => {
    setExplaining(true);
    setErr("");
    try {
      const res = await api.post("/campaigns/explain", {
        platform: platform || undefined,
        campaign: campaignName || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      setAdvice(res);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setExplaining(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const q = new URLSearchParams();
      if (platform) q.set("platform", platform);
      if (campaignName) q.set("campaign", campaignName);
      if (dateFrom) q.set("date_from", dateFrom);
      if (dateTo) q.set("date_to", dateTo);
      const res = await api.get(`/campaigns/export/csv?${q}`);
      downloadCsv(res.filename, res.content);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleFilePreview = async () => {
    if (!fileRef.current?.files?.[0]) return;
    const fd = new FormData();
    fd.append("file", fileRef.current.files[0]);
    try {
      const p = await api.post("/campaigns/imports/preview", fd);
      setPreview(p);

      const auto: Record<string, string> = {};
      const fields = [
        "date", "platform", "campaign", "ad_set", "ad",
        "impressions", "reach", "clicks", "spend", "conversions",
        "revenue", "likes", "comments", "shares", "saves",
      ];
      for (const col of p.columns) {
        const norm = col.trim().toLowerCase().replace(/[\s_-]+/g, "");
        for (const f of fields) {
          const fnorm = f.replace(/[\s_-]+/g, "");
          if (norm === fnorm && !auto[f]) auto[f] = col;
        }
      }
      setMapping(auto);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleCommitImport = async () => {
    if (!fileRef.current?.files?.[0]) return;
    setImporting(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", fileRef.current.files[0]);
      fd.append("body", JSON.stringify({ mapping }));
      const res = await api.post("/campaigns/imports/commit", fd);
      setImportResult(res);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setImporting(false);
    }
  };

  if (loading) return <Spinner />;
  if (!data) return <ErrorNote message="Failed to load campaign data" />;

  const s = data.summary;
  const campaignChartData = (data.by_campaign || []).slice(0, 8);
  const dateChartData = (data.by_date || []).map((d) => ({
    date: d.date,
    spend: d.spend,
    clicks: d.clicks,
    roas: d.roas,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("campaigns")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "مساعد الميديا باير: استيراد تقارير الحملات، حساب الـ ROAS والـ CTR، وتوصيات تحسين ذكية"
              : "Media buyer assistant: import campaign reports, ROAS/CTR calculations, and AI recommendations"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={handleExportCsv}>📥 {t("export")} CSV</Button>
          <Button variant="soft" onClick={() => { setImportModal(true); setPreview(null); setImportResult(null); }}>
            📤 {t("importCsv")}
          </Button>
          <Button onClick={handleExplain} disabled={explaining}>
            {explaining ? t("loading") : `✨ ${t("explainResults")}`}
          </Button>
        </div>
      </div>

      {err && <ErrorNote message={err} />}

      <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:grid-cols-2 md:grid-cols-4">
        <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">{t("all")} المنصات</option>
          <option value="facebook">Facebook</option>
          <option value="instagram">Instagram</option>
          <option value="tiktok">TikTok</option>
          <option value="snapchat">Snapchat</option>
          <option value="google">Google Ads</option>
        </Select>

        <Input
          value={campaignName}
          onChange={(e) => setCampaignName(e.target.value)}
          placeholder="ابحث باسم الحملة..."
        />

        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          placeholder="من تاريخ"
        />

        <Input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          placeholder="إلى تاريخ"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("spend")} value={fmt(s.spend, 2)} hint={s.source_note} />
        <Stat label={t("impressions")} value={fmt(s.impressions)} />
        <Stat label={t("clicks")} value={fmt(s.clicks)} />
        <Stat label={t("ctr")} value={s.ctr != null ? `${s.ctr}%` : "N/A"} tone="text-brand-600" />
        <Stat label={t("cpc")} value={s.cpc != null ? fmt(s.cpc, 2) : "N/A"} />
        <Stat label={t("roas")} value={s.roas != null ? `${s.roas}x` : "N/A"} tone={s.roas && s.roas >= 2 ? "text-emerald-600" : "text-amber-600"} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label={t("conversions")} value={fmt(s.conversions)} />
        <Stat label={t("cpa")} value={s.cpa != null ? fmt(s.cpa, 2) : "N/A"} />
        <Stat label={t("revenue")} value={fmt(s.revenue, 2)} />
        <Stat label="سجلات البيانات" value={s.rows} hint={`${data.total_rows} إجمالي`} />
      </div>

      {advice && (
        <Card title={<span className="flex items-center gap-2">🧠 {t("aiRecommendations")} <Badge tone="violet">AI Groq</Badge></span>}>
          <div className="space-y-4">
            {advice.summary && (
              <div className="rounded-lg bg-brand-50 border border-brand-200 p-3 text-sm text-brand-900 leading-relaxed">
                <b>الملخص الاستراتيجي:</b> {advice.summary}
              </div>
            )}

            {advice.underperforming_campaigns && advice.underperforming_campaigns.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
                <div className="font-bold text-xs uppercase text-red-700 mb-1">حملات تحتاج لتدخل سريع:</div>
                <ul className="list-disc list-inside space-y-1 text-xs text-red-900">
                  {advice.underperforming_campaigns.map((u: any, i: number) => (
                    <li key={i}>{typeof u === "string" ? u : `${u.campaign}: ${u.issue} (الإجراء: ${u.recommended_action})`}</li>
                  ))}
                </ul>
              </div>
            )}

            {advice.scaling_recommendations && advice.scaling_recommendations.length > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="font-bold text-xs uppercase text-emerald-700 mb-1">فرص التوسع وزيادة الميزانية (Scale):</div>
                <ul className="list-disc list-inside space-y-1 text-xs text-emerald-900">
                  {advice.scaling_recommendations.map((sc: any, i: number) => (
                    <li key={i}>{typeof sc === "string" ? sc : `${sc.campaign}: ${sc.rationale}`}</li>
                  ))}
                </ul>
              </div>
            )}

            {advice.recommendations && advice.recommendations.length > 0 && (
              <div>
                <div className="font-bold text-xs text-slate-700 mb-2">توصيات مخصصة للتحسين:</div>
                <div className="grid gap-2 md:grid-cols-2">
                  {advice.recommendations.map((r: any, i: number) => (
                    <div key={i} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                      <div className="font-bold text-slate-800">{r.title || r.action}</div>
                      <p className="text-slate-600">{r.reasoning || r.details}</p>
                      {r.confidence && <Badge tone="blue">مستوى الثقة: {r.confidence}</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`${t("spend")} و ${t("clicks")} اليومي`}>
          {dateChartData.length === 0 ? (
            <EmptyState />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={dateChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="spend" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="clicks" stroke="#10b981" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card title="الإنفاق و ROAS حسب الحملة">
          {campaignChartData.length === 0 ? (
            <EmptyState />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={campaignChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="campaign" fontSize={9} interval={0} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend />
                <Bar dataKey="spend" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="roas" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <Card title={`سجلات الحملات (${data.rows.length})`}>
        {data.rows.length === 0 ? (
          <EmptyState text={lang === "ar" ? "لا توجد سجلات مطابقة للفلتر" : "No matching rows"} />
        ) : (
          <div className="max-h-96 overflow-x-auto overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="p-2 text-start">{t("date")}</th>
                  <th className="p-2 text-start">{t("platform")}</th>
                  <th className="p-2 text-start">{t("campaign")}</th>
                  <th className="p-2 text-start">{t("spend")}</th>
                  <th className="p-2 text-start">{t("impressions")}</th>
                  <th className="p-2 text-start">{t("clicks")}</th>
                  <th className="p-2 text-start">CTR</th>
                  <th className="p-2 text-start">CPC</th>
                  <th className="p-2 text-start">{t("conversions")}</th>
                  <th className="p-2 text-start">ROAS</th>
                  <th className="p-2 text-start">{t("source")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="p-2 whitespace-nowrap">{r.date}</td>
                    <td className="p-2"><Badge tone="slate">{r.platform}</Badge></td>
                    <td className="p-2 font-semibold max-w-xs truncate">{r.campaign}</td>
                    <td className="p-2 font-mono">{fmt(r.spend, 2)}</td>
                    <td className="p-2 font-mono">{fmt(r.impressions)}</td>
                    <td className="p-2 font-mono">{fmt(r.clicks)}</td>
                    <td className="p-2 font-mono">{r.ctr != null ? `${r.ctr}%` : "—"}</td>
                    <td className="p-2 font-mono">{r.cpc != null ? fmt(r.cpc, 2) : "—"}</td>
                    <td className="p-2 font-mono">{fmt(r.conversions)}</td>
                    <td className="p-2 font-mono font-bold text-amber-600">{r.roas != null ? `${r.roas}x` : "—"}</td>
                    <td className="p-2"><SourceBadge source={r.source} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={importModal} onClose={() => setImportModal(false)} title="استيراد ملف حملات إعلانية (CSV / Excel)" wide>
        <div className="space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.txt"
            onChange={handleFilePreview}
            className="block w-full text-sm text-slate-500 file:me-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
          />

          {preview && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-600">
                تم التعرف على {preview.row_count} سطر و {preview.columns?.length} عمود:
              </div>

              <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 p-2 text-xs space-y-1.5">
                {preview.columns?.map((col: string) => (
                  <div key={col} className="flex items-center justify-between gap-2 border-b border-slate-50 py-1">
                    <span className="font-mono text-slate-700 truncate w-1/2" dir="ltr">{col}</span>
                    <select
                      className="rounded border border-slate-300 text-xs py-1 px-2 w-1/2"
                      value={Object.keys(mapping).find((k) => mapping[k] === col) || ""}
                      onChange={(e) => {
                        const next = { ...mapping };
                        const prevKey = Object.keys(next).find((k) => next[k] === col);
                        if (prevKey) delete next[prevKey];
                        if (e.target.value) next[e.target.value] = col;
                        setMapping(next);
                      }}
                    >
                      <option value="">— تجاهل هذا العمود —</option>
                      <option value="date">Date (التاريخ)</option>
                      <option value="platform">Platform (المنصة)</option>
                      <option value="campaign">Campaign (اسم الحملة)</option>
                      <option value="ad_set">Ad Set (المجموعة الإعلانية)</option>
                      <option value="ad">Ad (الإعلان)</option>
                      <option value="spend">Spend (الميزانية المنفقة)</option>
                      <option value="impressions">Impressions (مرات الظهور)</option>
                      <option value="reach">Reach (الوصول)</option>
                      <option value="clicks">Clicks (النقرات)</option>
                      <option value="conversions">Conversions (التحويلات)</option>
                      <option value="revenue">Revenue (الإيرادات)</option>
                      <option value="likes">Likes (الإعجابات)</option>
                      <option value="comments">Comments (التعليقات)</option>
                      <option value="shares">Shares (المشاركات)</option>
                    </select>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setImportModal(false)}>{t("cancel")}</Button>
                <Button onClick={handleCommitImport} disabled={importing}>
                  {importing ? t("loading") : t("importBtn")}
                </Button>
              </div>
            </div>
          )}

          {importResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
              <div className="font-bold">✓ تم الاستيراد بنجاح!</div>
              <div>سجلات صالحة تم إدخالها: <b>{importResult.imported}</b> / {importResult.total}</div>
              <div>سجلات مكررة تم تجاهلها: {importResult.duplicates}</div>
              {importResult.invalid?.length > 0 && (
                <div className="mt-2 max-h-24 overflow-y-auto text-red-700">
                  {importResult.invalid.map((iv: any, i: number) => (
                    <div key={i}>سطر {iv.row}: {iv.errors?.join(", ")}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
