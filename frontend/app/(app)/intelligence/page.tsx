"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, ErrorNote, Input, Select, Spinner, fmt } from "@/components/ui";

interface Analysis { id: number; type: string; provider: string; model: string; result_json: any; status: string; error: string; created_at: string; input_refs?: any; }

function List({ title, items, tone }: { title: string; items?: string[]; tone?: string }) {
  if (!items || items.length === 0) return null;
  return (
    <Card title={<span className="flex items-center gap-2">{title} <Badge tone={tone || "slate"}>{items.length}</Badge></span>}>
      <ul className="list-inside list-disc space-y-1.5 text-sm text-slate-700">
        {items.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    </Card>
  );
}

export default function IntelligencePage() {
  const { t, lang } = useI18n();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [comps, setComps] = useState<any[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [focus, setFocus] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setComps(await api.get("/competitors"));
      const list = await api.get<Analysis[]>("/intelligence/analyses?type=competitor&limit=1");
      setAnalysis(list[0] || null);
    } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async () => {
    setBusy(true); setErr("");
    try {
      await api.post("/intelligence/analyze", { competitor_ids: selected, focus });
      await load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const r = analysis?.result_json || {};
  const swot = r.swot || {};

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold">{t("intelligence")}</h1>

      <Card title={t("runAnalysis")} actions={analysis && <Badge tone="violet">{t("ai")}: {analysis.model || "groq"}</Badge>}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-52 flex-1">
            <div className="mb-1 text-xs font-semibold text-slate-600">{t("competitors")}</div>
            <div className="flex flex-wrap gap-1.5">
              {comps.map((c) => (
                <button key={c.id}
                  onClick={() => setSelected((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]))}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${selected.includes(c.id) ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-500"}`}>
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-52 flex-1">
            <div className="mb-1 text-xs font-semibold text-slate-600">focus</div>
            <Input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. عروض رمضان" />
          </div>
          <Button onClick={run} disabled={busy}>{busy ? t("loading") : t("runAnalysis")}</Button>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          {t("groqHint")}
        </p>
        {err && <div className="mt-2"><ErrorNote message={err} /></div>}
      </Card>

      {!analysis ? (
        <Card><p className="py-8 text-center text-sm text-slate-400">{t("noData")} — {t("runAnalysis")}</p></Card>
      ) : (
        <>
          {r.data_quality && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              <Badge tone="slate">{t("dataQuality")}</Badge>
              <span>{t("posts")}: {r.data_quality.posts_used}</span>
              {r.data_quality.posts_missing_metrics > 0 && <span>· missing metrics: {r.data_quality.posts_missing_metrics}</span>}
              {r.data_quality.posts_missing_date > 0 && <span>· missing dates: {r.data_quality.posts_missing_date}</span>}
              <span className="text-slate-400">{new Date(analysis.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}</span>
            </div>
          )}
          <List title={t("observedFacts")} items={r.observed_facts} tone="green" />
          <List title={t("contentGaps")} items={r.content_gaps} tone="amber" />
          <List title={t("hypotheses")} items={r.hypotheses} tone="amber" />
          <Card title={t("swot")}>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {(["strengths", "weaknesses", "opportunities", "threats"] as const).map((k) => (
                <div key={k} className="rounded-lg border border-slate-100 p-3">
                  <div className="mb-2 text-xs font-extrabold uppercase text-slate-400">{k}</div>
                  <ul className="list-inside list-disc space-y-1 text-xs text-slate-700">
                    {(swot[k] || []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </Card>
          <List title={t("recommendations")} items={r.positioning_recommendations} tone="green" />
          <List title="campaign ideas" items={r.campaign_ideas} />
          <List title="experiments" items={r.experiments} />
          <List title={t("missingInfo")} items={r.missing_information} tone="amber" />
          <List title="themes" items={r.themes} />
          <List title="hooks" items={r.hooks} />
        </>
      )}
    </div>
  );
}
