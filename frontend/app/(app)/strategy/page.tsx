"use client";

import { useCallback, useEffect, useState } from "react";
import { api, downloadCsv } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, ErrorNote, Field, Input, Modal, Select, SourceBadge, Spinner, StatusBadge, Textarea, fmt } from "@/components/ui";

interface Item {
  id: number; plan_id: number | null; platform: string; status: string; topic: string; hook: string;
  caption: string; cta: string; hashtags: string[]; objective: string; content_pillar: string; format: string;
  visual_concept: string; image_prompt: string; video_prompt: string; reason: string; evidence_refs: string[];
  scheduled_at: string | null; is_simulated: boolean; is_demo: boolean; source: string; versions: any[];
}
interface Plan { id: number; title: string; week_start: string; summary: string; status: string; platforms: string[]; language: string; items: Item[]; is_demo: boolean; }

const EMPTY_PARAMS = { posts_per_week: 7, platforms: ["instagram", "facebook"], language: "ar-EG", tone: "", objective: "", budget: "" };

export default function StrategyPage() {
  const { t, lang } = useI18n();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [params, setParams] = useState({ ...EMPTY_PARAMS });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [scheduleFor, setScheduleFor] = useState<Item | null>(null);
  const [when, setWhen] = useState("");

  const load = useCallback(async () => {
    try { setPlans(await api.get("/strategy/plans")); } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const generate = async () => {
    setBusy(true); setErr("");
    try {
      await api.post("/strategy/generate", { ...params, budget: params.budget ? Number(params.budget) : null });
      await load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const act = async (fn: () => Promise<any>) => {
    setErr("");
    try { await fn(); await load(); } catch (e: any) { setErr(e.message); }
  };
  const saveEdit = async () => {
    if (!editing) return;
    await act(() => api.patch(`/strategy/items/${editing.id}`, {
      caption: editing.caption, hook: editing.hook, topic: editing.topic, cta: editing.cta,
      hashtags: typeof editing.hashtags === "string" ? (editing.hashtags as any).split(/\s+/) : editing.hashtags,
    }));
    setEditing(null);
  };
  const schedule = async () => {
    if (!scheduleFor || !when) return;
    await act(() => api.post(`/strategy/items/${scheduleFor.id}/to-schedule`, { scheduled_at: new Date(when).toISOString() }));
    setScheduleFor(null);
  };

  if (!plans) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold">{t("strategy")}</h1>
      {err && <ErrorNote message={err} />}

      <Card title={t("generatePlan")}>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label={t("postsPerWeek")}><Input type="number" min={1} max={21} value={params.posts_per_week} onChange={(e) => setParams({ ...params, posts_per_week: Number(e.target.value) })} /></Field>
          <Field label={t("platforms")}><Input value={params.platforms.join(", ")} onChange={(e) => setParams({ ...params, platforms: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} /></Field>
          <Field label={t("language")}>
            <Select value={params.language} onChange={(e) => setParams({ ...params, language: e.target.value })}>
              {["ar-EG", "ar-SA", "ar-AE", "ar-MSA", "en"].map((l) => <option key={l}>{l}</option>)}
            </Select>
          </Field>
          <Field label={t("tone")}><Input value={params.tone} onChange={(e) => setParams({ ...params, tone: e.target.value })} /></Field>
          <Field label={t("objective")}><Input value={params.objective} onChange={(e) => setParams({ ...params, objective: e.target.value })} /></Field>
          <Field label={`budget (${t("currency")})`}><Input type="number" min={0} value={params.budget} onChange={(e) => setParams({ ...params, budget: e.target.value })} /></Field>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <p className="text-[11px] text-slate-400">{t("groqHint")}</p>
          <Button onClick={generate} disabled={busy}>{busy ? t("loading") : t("generatePlan")}</Button>
        </div>
      </Card>

      {plans.length === 0 && <Card><p className="py-8 text-center text-sm text-slate-400">{t("noData")}</p></Card>}

      {plans.map((p) => (
        <Card key={p.id}
          title={<span className="flex flex-wrap items-center gap-2">{p.title} <Badge tone="blue">{p.week_start}</Badge> {p.is_demo && <Badge tone="amber">{t("demo")}</Badge>}</span>}
          actions={<Button variant="ghost" onClick={() => act(async () => downloadCsv(`plan_${p.id}.csv`, (await api.get(`/strategy/plans/${p.id}/export/csv`)).content))}>{t("export")}</Button>}>
          <p className="mb-3 rounded bg-brand-50 px-3 py-2 text-sm text-brand-800">{p.summary}</p>
          <div className="space-y-2">
            {p.items.map((it) => (
              <div key={it.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                    <Badge tone="slate">{it.platform}</Badge>
                    <StatusBadge status={it.status} />
                    <SourceBadge source={it.source} />
                    {it.scheduled_at && <span>🕒 {new Date(it.scheduled_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}</span>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button variant="ghost" onClick={() => setEditing({ ...it })}>{t("edit")}</Button>
                    <Button variant="soft" onClick={() => act(() => api.post(`/strategy/items/${it.id}/status/approved`))}>{t("approve")}</Button>
                    <Button variant="ghost" onClick={() => act(() => api.post(`/strategy/items/${it.id}/status/rejected`))}>{t("reject")}</Button>
                    <Button variant="ghost" onClick={() => act(() => api.post(`/strategy/items/${it.id}/duplicate`))}>{t("duplicate")}</Button>
                    <Button variant="soft" onClick={() => { setScheduleFor(it); const d = it.scheduled_at ? new Date(it.scheduled_at) : new Date(Date.now() + 864e5); setWhen(d.toISOString().slice(0, 16)); }}>{t("schedule")}</Button>
                  </div>
                </div>
                <div className="mt-2 font-bold text-slate-800">{it.hook || it.topic}</div>
                <p className="mt-1 whitespace-pre-wrap text-slate-600">{it.caption}</p>
                <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-slate-400">
                  <span>CTA: {it.cta || "—"}</span>
                  {it.format && <span>· {it.format}</span>}
                  {it.content_pillar && <span>· {it.content_pillar}</span>}
                </div>
                {it.reason && <p className="mt-1 text-[11px] text-slate-400">💡 {it.reason}</p>}
                {it.hashtags?.length > 0 && <div className="mt-1 text-[11px] text-brand-600">{it.hashtags.join(" ")}</div>}
              </div>
            ))}
          </div>
        </Card>
      ))}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={t("edit")} wide>
        {editing && (
          <div className="space-y-3">
            <Field label={t("topic")}><Input value={editing.topic} onChange={(e) => setEditing({ ...editing, topic: e.target.value })} /></Field>
            <Field label={t("hook")}><Input value={editing.hook} onChange={(e) => setEditing({ ...editing, hook: e.target.value })} /></Field>
            <Field label={t("caption")}><Textarea rows={5} value={editing.caption} onChange={(e) => setEditing({ ...editing, caption: e.target.value })} /></Field>
            <Field label={t("cta")}><Input value={editing.cta} onChange={(e) => setEditing({ ...editing, cta: e.target.value })} /></Field>
            <Field label={t("hashtags")}><Input value={(editing.hashtags || []).join(" ")} onChange={(e) => setEditing({ ...editing, hashtags: (e.target.value as any) })} /></Field>
            {editing.versions?.length > 0 && (
              <p className="text-[11px] text-slate-400">versions: {editing.versions.length}</p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>{t("cancel")}</Button>
              <Button onClick={saveEdit}>{t("save")}</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!scheduleFor} onClose={() => setScheduleFor(null)} title={t("schedule")}>
        <Field label={t("date")}><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
        <p className="mt-2 text-[11px] text-violet-700">{t("notRealPublish")}</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setScheduleFor(null)}>{t("cancel")}</Button>
          <Button onClick={schedule}>{t("schedule")}</Button>
        </div>
      </Modal>
    </div>
  );
}
