"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";
import { Badge, Card, ErrorNote, fmt, Select, SourceBadge, Spinner, Stat, StatusBadge } from "@/components/ui";

interface Dash {
  content: {
    total: number; by_status: Record<string, number>;
    scheduled_upcoming: { id: number; platform: string; topic: string; scheduled_at: string }[];
    top: ItemRow[]; weak: ItemRow[];
  };
  metrics: { impressions: number | null; reach: number | null; clicks: number | null; engagement: number | null; ctr: number | null; source_note: string; present: boolean };
  campaigns: any;
  competitors: { activity: { competitor: string; posts_collected: number }[]; tracked: number; note: string };
  ai: { recent: any[]; recommendations: string[]; analysis_id: number | null };
  data_quality: { live_integrations: number; post_metric_sources: string[]; campaign_row_mix: { demo: number; imported: number }; demo_labeled_data_present: boolean };
  definitions: Record<string, string>;
}
interface ItemRow {
  id: number; platform: string; topic: string; status: string; is_demo: boolean; is_simulated: boolean;
  impressions: number | null; clicks: number | null; engagement: number; source: string;
}

const COLORS = ["#3d6eeb", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#14b8a6"];

export default function DashboardPage() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<Dash | null>(null);
  const [platform, setPlatform] = useState("");
  const [days, setDays] = useState("30");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setErr("");
    try {
      const q = new URLSearchParams();
      if (platform) q.set("platform", platform);
      q.set("days", days);
      setData(await api.get(`/dashboard/summary?${q}`));
    } catch (e: any) {
      setErr(e.message);
    }
  }, [platform, days]);

  useEffect(() => { load(); }, [load]);

  if (err) return <ErrorNote message={err} />;
  if (!data) return <Spinner />;

  const m = data.metrics;
  const c = data.campaigns;
  const statusData = Object.entries(data.content.by_status).map(([k, v]) => ({ name: t((k as TKey) in {} ? "draft" : (k as any)) ?? k, name_raw: k, value: v }));
  const campaignSeries = (c.by_date || []).map((d: any) => ({
    date: d.date, spend: d.spend, clicks: d.clicks, roas: d.roas,
  })).filter((x: any) => x.spend !== null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold">{t("dashboard")}</h1>
        <div className="flex gap-2">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value)} className="!w-36" aria-label={t("platform")}>
            <option value="">{t("all")}</option>
            {["instagram", "facebook", "tiktok", "x", "threads"].map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Select value={days} onChange={(e) => setDays(e.target.value)} className="!w-28" aria-label={t("days")}>
            {["7", "14", "30", "90"].map((d) => <option key={d} value={d}>{d} {t("days")}</option>)}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("totalPosts")} value={fmt(data.content.total)} hint={`${data.content.by_status.published || 0} ${t("published")}`} />
        <Stat label={t("scheduledPosts")} value={fmt(data.content.by_status.scheduled || 0)} />
        <Stat label={t("impressions")} value={fmt(m.impressions)} hint={m.present ? undefined : t("noData")} />
        <Stat label={t("clicks")} value={fmt(m.clicks)} hint={m.ctr != null ? `${t("ctr")}: ${m.ctr}%` : undefined} />
        <Stat label={t("engagement")} value={fmt(m.engagement)} />
        <Stat label={t("spend")} value={fmt(c.spend, 2)} hint={`${c.rows || 0} ${t("imported")}`} />
        <Stat label={t("conversions")} value={fmt(c.conversions)} />
        <Stat label={t("roas")} value={c.roas != null ? `${c.roas}x` : "N/A"} hint={t("campaign") + ": " + (c.source_note || "")} />
      </div>

      {data.data_quality.demo_labeled_data_present && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <Badge tone="amber">{t("demoData")}</Badge> {t("demoNote")} · {m.source_note}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t("topContent")} className="lg:col-span-2">
          {data.content.top.length === 0 ? <p className="text-sm text-slate-400">{t("noData")}</p> : (
            <div className="space-y-2">
              {data.content.top.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{r.topic || "—"}</div>
                    <div className="text-xs text-slate-400">{r.platform} · <SourceBadge source={r.source} /> {r.is_simulated && <Badge tone="violet">{t("simulated")}</Badge>}</div>
                  </div>
                  <div className="flex gap-4 text-xs text-slate-600">
                    <span>{t("impressions")}: <b>{fmt(r.impressions)}</b></span>
                    <span>{t("engagement")}: <b>{fmt(r.engagement)}</b></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <Card title={t("status")}>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name_raw" innerRadius={45} outerRadius={80}>
                {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`${t("spend")} / ${t("clicks")} (${t("daily")})`}>
          {campaignSeries.length === 0 ? <p className="text-sm text-slate-400">{t("noData")}</p> : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={campaignSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" fontSize={10} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="spend" stroke="#3d6eeb" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="clicks" stroke="#10b981" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>
        <Card title={t("byCampaign")}>
          {(c.by_campaign || []).length === 0 ? <p className="text-sm text-slate-400">{t("noData")}</p> : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={(c.by_campaign || []).slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="campaign" fontSize={9} interval={0} />
                <YAxis fontSize={10} />
                <Tooltip />
                <Bar dataKey="spend" fill="#3d6eeb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="roas" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t("upcoming")}>
          {data.content.scheduled_upcoming.length === 0 ? <p className="text-sm text-slate-400">{t("noData")}</p> : (
            <ul className="space-y-2 text-sm">
              {data.content.scheduled_upcoming.map((s) => (
                <li key={s.id} className="rounded-lg border border-slate-100 px-3 py-2">
                  <div className="font-semibold">{s.topic || "—"}</div>
                  <div className="text-xs text-slate-400">{s.platform} · {new Date(s.scheduled_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("aiRecommendations")}>
          {data.ai.recommendations.length === 0 ? (
            <p className="text-sm text-slate-400">{t("aiNotConfigured")}</p>
          ) : (
            <ul className="list-inside list-disc space-y-1.5 text-sm text-slate-700">
              {data.ai.recommendations.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
          {data.ai.analysis_id && (
            <a href="/intelligence" className="mt-3 inline-block text-xs font-semibold text-brand-600 hover:underline">{t("intelligence")} →</a>
          )}
        </Card>
        <Card title={t("competitorActivity")}>
          {data.competitors.activity.length === 0 ? (
            <p className="text-sm text-slate-400">{data.competitors.note}</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {data.competitors.activity.map((a) => (
                <li key={a.competitor} className="flex justify-between">
                  <span>{a.competitor}</span><b>{a.posts_collected}</b>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>{t("dataQuality")}:</span>
            <Badge tone="slate">{t("live")}: {data.data_quality.live_integrations}</Badge>
            {data.data_quality.post_metric_sources.map((s) => <SourceBadge key={s} source={s} />)}
          </div>
        </Card>
      </div>

      <Card title={t("metricDefs")}>
        <ul className="list-inside list-disc text-xs text-slate-500">
          {Object.entries(data.definitions).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
        </ul>
      </Card>
    </div>
  );
}
