"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Select, Spinner, StatusBadge, Textarea } from "@/components/ui";

interface Asset {
  id: number;
  kind: "image" | "video";
  file_path: string;
  url: string;
  width?: number;
  height?: number;
  size_bytes?: number;
  meta?: any;
  created_at: string;
}

interface MediaJob {
  id: number;
  kind: "image" | "video";
  provider: string;
  status: string;
  error?: string;
  asset_id?: number;
  created_at: string;
}

export default function MediaPage() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"image" | "video" | "assets" | "jobs">("image");
  const [providers, setProviders] = useState<any>(null);
  const [options, setOptions] = useState<{ palettes: string[]; templates: string[]; aspect_ratios: string[] } | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [jobs, setJobs] = useState<MediaJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [imgPrompt, setImgPrompt] = useState("أقوى عروض الموسم لعملائنا المميزين");
  const [imgTitle, setImgTitle] = useState("تخفيضات تصل إلى 50%");
  const [imgSubtitle, setImgSubtitle] = useState("لفترة محدودة - تسوق الآن عبر متجرنا");
  const [imgTemplate, setImgTemplate] = useState("tip_card");
  const [imgPalette, setImgPalette] = useState("bold_indigo");
  const [imgAspect, setImgAspect] = useState("1:1");

  const [vidTitle, setVidTitle] = useState("3 خطوات لنجاح حملتك التسويقية");
  const [vidLines, setVidLines] = useState("الخطوة 1: حدد جمهورك المستهدف بدقة\nالخطوة 2: اكتب إعلانًا بلهجة تناسبهم\nالخطوة 3: تابع مؤشرات الأداء وحسّن الميزانية");
  const [vidPalette, setVidPalette] = useState("emerald_mint");
  const [vidAspect, setVidAspect] = useState("9:16");
  const [vidDuration, setVidDuration] = useState("3");

  const [submitting, setSubmitting] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [prov, opt, ast, jb] = await Promise.all([
        api.get("/media/providers"),
        api.get("/media/options"),
        api.get<Asset[]>("/media/assets"),
        api.get<MediaJob[]>("/media/jobs"),
      ]);
      setProviders(prov);
      setOptions(opt);
      setAssets(ast);
      setJobs(jb);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const testProvider = async (kind: "image" | "video") => {
    try {
      const res = await api.post("/media/providers/test", { kind });
      setTestResult(res);
    } catch (e: any) {
      setTestResult({ ok: false, message: e.message || String(e) });
    }
  };

  const handleGenerateImage = async () => {
    setSubmitting(true);
    setErr("");
    try {
      await api.post("/media/image/generate", {
        prompt: imgPrompt,
        title: imgTitle,
        subtitle: imgSubtitle,
        template: imgTemplate,
        palette: imgPalette,
        aspect_ratio: imgAspect,
      });
      await loadData();
      setTab("jobs");
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateVideo = async () => {
    setSubmitting(true);
    setErr("");
    try {
      const lines = vidLines.split("\n").map((l) => l.trim()).filter(Boolean);
      await api.post("/media/video/generate", {
        title: vidTitle,
        lines,
        palette: vidPalette,
        aspect_ratio: vidAspect,
        duration_per_slide: Number(vidDuration) || 3,
      });
      await loadData();
      setTab("jobs");
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const cancelJob = async (id: number) => {
    try {
      await api.post(`/media/jobs/${id}/cancel`);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const retryJob = async (id: number) => {
    try {
      await api.post(`/media/jobs/${id}/retry`);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">{t("media")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "إنتاج تصاميم وفيديوهات موشن محلية، مع واجهة موحدة لمزودي الـ AI"
              : "Generate local SVG visuals & slide videos, with unified media provider adapters"}
          </p>
        </div>
      </div>

      {err && <ErrorNote message={err} />}

      {providers && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="text-slate-400">مزود الصور:</span>
              <Badge tone="blue">{providers.image?.provider}</Badge>
              <Badge tone="slate">{providers.image?.default_format}</Badge>
            </div>
            <span className="text-slate-300">|</span>
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="text-slate-400">مزود الفيديو:</span>
              <Badge tone="violet">{providers.video?.provider}</Badge>
              <span className="text-[11px] text-slate-500">
                {providers.video?.ffmpeg_available ? "✓ FFmpeg متاح" : "⚠ FFmpeg غير مثبت (سيعمل الفيديو فور تثبيته)"}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => testProvider("image")}>
              اختبار مزود الصور
            </Button>
            <Button variant="ghost" onClick={() => testProvider("video")}>
              اختبار مزود الفيديو
            </Button>
          </div>
        </div>
      )}

      {testResult && (
        <div className={`rounded-lg p-3 text-xs border ${testResult.ok ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>
          <b>{testResult.ok ? "✓ نجح الاختبار: " : "⚠ تنبيه: "}</b> {testResult.message}
        </div>
      )}

      <div className="flex border-b border-slate-200 text-sm font-semibold">
        <button
          onClick={() => setTab("image")}
          className={`border-b-2 px-4 py-2.5 transition ${tab === "image" ? "border-brand-600 text-brand-600 font-bold" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          🖼️ {t("generateImage")} (SVG / Visual)
        </button>
        <button
          onClick={() => setTab("video")}
          className={`border-b-2 px-4 py-2.5 transition ${tab === "video" ? "border-brand-600 text-brand-600 font-bold" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          🎬 {t("generateVideo")} (Local Builder)
        </button>
        <button
          onClick={() => setTab("assets")}
          className={`border-b-2 px-4 py-2.5 transition ${tab === "assets" ? "border-brand-600 text-brand-600 font-bold" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          📁 {t("assets")} ({assets.length})
        </button>
        <button
          onClick={() => setTab("jobs")}
          className={`border-b-2 px-4 py-2.5 transition ${tab === "jobs" ? "border-brand-600 text-brand-600 font-bold" : "border-transparent text-slate-500 hover:text-slate-800"}`}
        >
          ⚙️ {t("mediaJobs")} ({jobs.length})
        </button>
      </div>

      {tab === "image" && (
        <Card title={t("generateImage")}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t("headline")}>
              <Input value={imgTitle} onChange={(e) => setImgTitle(e.target.value)} />
            </Field>
            <Field label={t("subline")}>
              <Input value={imgSubtitle} onChange={(e) => setImgSubtitle(e.target.value)} />
            </Field>
            <Field label={t("template")}>
              <Select value={imgTemplate} onChange={(e) => setImgTemplate(e.target.value)}>
                {(options?.templates || ["tip_card", "headline_stat", "quote_card", "product_feature"]).map((tpl) => (
                  <option key={tpl} value={tpl}>{tpl}</option>
                ))}
              </Select>
            </Field>
            <Field label={t("palette")}>
              <Select value={imgPalette} onChange={(e) => setImgPalette(e.target.value)}>
                {(options?.palettes || ["bold_indigo", "emerald_mint", "sunset_punch", "dark_crimson", "ocean_breeze"]).map((pal) => (
                  <option key={pal} value={pal}>{pal}</option>
                ))}
              </Select>
            </Field>
            <Field label={t("aspect")}>
              <Select value={imgAspect} onChange={(e) => setImgAspect(e.target.value)}>
                <option value="1:1">1:1 Square</option>
                <option value="9:16">9:16 Story / Reel</option>
                <option value="16:9">16:9 Landscape</option>
              </Select>
            </Field>
            <Field label="Prompt / Context">
              <Input value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} />
            </Field>
          </div>

          <div className="mt-4 flex justify-end">
            <Button onClick={handleGenerateImage} disabled={submitting} className="px-6">
              {submitting ? t("loading") : `✨ ${t("generateImage")}`}
            </Button>
          </div>
        </Card>
      )}

      {tab === "video" && (
        <Card title={t("generateVideo")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="عنوان الفيديو الرئيسي">
              <Input value={vidTitle} onChange={(e) => setVidTitle(e.target.value)} />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label={t("aspect")}>
                <Select value={vidAspect} onChange={(e) => setVidAspect(e.target.value)}>
                  <option value="9:16">9:16 Reels / TikTok</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Landscape</option>
                </Select>
              </Field>
              <Field label={t("palette")}>
                <Select value={vidPalette} onChange={(e) => setVidPalette(e.target.value)}>
                  {(options?.palettes || ["emerald_mint", "bold_indigo", "sunset_punch"]).map((pal) => (
                    <option key={pal} value={pal}>{pal}</option>
                  ))}
                </Select>
              </Field>
              <Field label="ثانية لكل شريحة">
                <Input type="number" min={1} max={10} value={vidDuration} onChange={(e) => setVidDuration(e.target.value)} />
              </Field>
            </div>
            <Field label="سطور الفيديو (شريحة لكل سطر)" className="sm:col-span-2">
              <Textarea rows={5} value={vidLines} onChange={(e) => setVidLines(e.target.value)} />
            </Field>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              يتم تجميع الفيديو محلياً عبر محرك FFmpeg بدون أي اشتراكات سحابية مدفوعة
            </span>
            <Button onClick={handleGenerateVideo} disabled={submitting} className="px-6">
              {submitting ? t("loading") : `🎬 ${t("generateVideo")}`}
            </Button>
          </div>
        </Card>
      )}

      {tab === "assets" && (
        <div>
          {assets.length === 0 ? (
            <Card><EmptyState text={lang === "ar" ? "لا توجد وسائط مولدة بعد" : "No generated assets yet"} /></Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {assets.map((a) => (
                <div key={a.id} className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow transition">
                  <div className="relative flex aspect-square items-center justify-center bg-slate-100 p-2 overflow-hidden">
                    {a.kind === "video" ? (
                      <video src={a.url} controls className="h-full w-full object-contain rounded" />
                    ) : (
                      <img src={a.url} alt="asset" className="h-full w-full object-contain rounded transition group-hover:scale-105" />
                    )}
                    <span className="absolute top-2 start-2">
                      <Badge tone={a.kind === "video" ? "violet" : "blue"}>{a.kind}</Badge>
                    </span>
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{a.width && a.height ? `${a.width}x${a.height}` : "Local Asset"}</span>
                      <span>{new Date(a.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en")}</span>
                    </div>
                    <div className="mt-2 flex gap-1">
                      <a
                        href={a.url}
                        download
                        className="inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        📥 {t("download")}
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "jobs" && (
        <Card title={t("mediaJobs")}>
          {jobs.length === 0 ? (
            <EmptyState text={lang === "ar" ? "لا توجد مهام وسائط" : "No media generation jobs"} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-start text-xs text-slate-400">
                    <th className="p-2 text-start">#</th>
                    <th className="p-2 text-start">النوع</th>
                    <th className="p-2 text-start">المزود</th>
                    <th className="p-2 text-start">{t("status")}</th>
                    <th className="p-2 text-start">{t("date")}</th>
                    <th className="p-2 text-start">ملاحظات</th>
                    <th className="p-2 text-start">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="p-2 font-mono text-xs">{j.id}</td>
                      <td className="p-2"><Badge tone={j.kind === "video" ? "violet" : "blue"}>{j.kind}</Badge></td>
                      <td className="p-2 text-xs font-semibold">{j.provider}</td>
                      <td className="p-2"><StatusBadge status={j.status} /></td>
                      <td className="p-2 text-xs text-slate-400">{new Date(j.created_at).toLocaleTimeString(lang === "ar" ? "ar-EG" : "en")}</td>
                      <td className="p-2 text-xs text-red-600 max-w-xs truncate">{j.error || "—"}</td>
                      <td className="p-2">
                        <div className="flex gap-1">
                          {j.status === "failed" && (
                            <Button variant="soft" onClick={() => retryJob(j.id)}>{t("retryBtn")}</Button>
                          )}
                          {(j.status === "pending" || j.status === "running") && (
                            <Button variant="danger" onClick={() => cancelJob(j.id)}>{t("cancelBtn")}</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
