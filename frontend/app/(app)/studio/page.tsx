"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Select, Spinner, StatusBadge, Textarea } from "@/components/ui";

interface CaptionVariant {
  hook: string;
  caption: string;
  cta: string;
  hashtags: string[];
  angle?: string;
  slides?: string[];
  script?: { sec: number; visual: string; audio: string }[];
}

interface DraftItem {
  id: number;
  platform: string;
  topic: string;
  hook: string;
  caption: string;
  cta: string;
  hashtags: string[];
  status: string;
  created_at: string;
}

const PALETTES: Record<string, { bg1: string; bg2: string; text: string; sub: string; accent: string }> = {
  modern_blue: { bg1: "#1e3a8a", bg2: "#3b82f6", text: "#ffffff", sub: "#bfdbfe", accent: "#fbbf24" },
  emerald_glow: { bg1: "#064e3b", bg2: "#10b981", text: "#ffffff", sub: "#a7f3d0", accent: "#f59e0b" },
  sunset_warm: { bg1: "#831843", bg2: "#f43f5e", text: "#ffffff", sub: "#fbcfe8", accent: "#fbbf24" },
  dark_slate: { bg1: "#0f172a", bg2: "#334155", text: "#ffffff", sub: "#94a3b8", accent: "#38bdf8" },
  purple_luxury: { bg1: "#4c1d95", bg2: "#8b5cf6", text: "#ffffff", sub: "#ddd6fe", accent: "#34d399" },
};

export default function StudioPage() {
  const { t, lang } = useI18n();

  const [platform, setPlatform] = useState("instagram");
  const [topic, setTopic] = useState("");
  const [productOffer, setProductOffer] = useState("");
  const [objective, setObjective] = useState("engagement");
  const [format, setFormat] = useState("post");
  const [language, setLanguage] = useState("ar-EG");
  const [tone, setTone] = useState("friendly");
  const [audience, setAudience] = useState("");
  const [ctaStyle, setCtaStyle] = useState("question");
  const [requiredKeywords, setRequiredKeywords] = useState("");
  const [prohibitedTerms, setProhibitedTerms] = useState("");

  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<{ variants: CaptionVariant[]; notes?: string } | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [err, setErr] = useState("");
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [publishingVariant, setPublishingVariant] = useState<number | null>(null);
  const [publishModal, setPublishModal] = useState<any | null>(null);

  const [canvasHeadline, setCanvasHeadline] = useState("نصائح ذهبية لزيادة مبيعاتك 🚀");
  const [canvasSubline, setCanvasSubline] = useState("اكتشف أحدث استراتيجيات التسويق بالذكاء الاصطناعي اليوم");
  const [paletteKey, setPaletteKey] = useState("modern_blue");
  const [aspect, setAspect] = useState<"1:1" | "9:16" | "16:9">("1:1");

  const loadDrafts = useCallback(async () => {
    try {
      const data = await api.get<DraftItem[]>("/studio/drafts");
      setDrafts(data);
    } catch (e: any) {
    }
  }, []);

  useEffect(() => {
    loadDrafts();
  }, [loadDrafts]);

  const handleGenerate = async () => {
    setGenerating(true);
    setErr("");
    setResult(null);
    try {
      const payload = {
        platform,
        topic: topic || "عرض خاص ومميز لعملائنا",
        product_offer: productOffer || undefined,
        objective,
        format,
        language,
        tone,
        audience: audience || undefined,
        cta_style: ctaStyle,
        required_keywords: requiredKeywords ? requiredKeywords.split(",").map((s) => s.trim()) : undefined,
        prohibited_terms: prohibitedTerms ? prohibitedTerms.split(",").map((s) => s.trim()) : undefined,
      };
      const res = await api.post("/studio/generate", payload);
      setResult(res);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setGenerating(false);
    }
  };

  const saveDraft = async (v: CaptionVariant) => {
    setErr("");
    try {
      const payloadBody = {
        platform,
        topic: topic || v.hook,
        product_offer: productOffer,
        objective,
        format,
        language,
        tone,
      };
      await api.post(`/studio/drafts?platform=${platform}`, {
        body: payloadBody,
        variant: v,
      });
      await loadDrafts();
      alert(lang === "ar" ? "تم حفظ المسودة بنجاح في التقويم!" : "Draft saved successfully in Calendar!");
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const publishVariantNow = async (v: CaptionVariant, idx: number) => {
    setPublishingVariant(idx);
    setErr("");
    try {
      const payloadBody = {
        platform,
        topic: topic || v.hook,
        product_offer: productOffer,
        objective,
        format,
        language,
        tone,
      };
      const draft = await api.post<any>(`/studio/drafts?platform=${platform}`, {
        body: payloadBody,
        variant: v,
      });
      await loadDrafts();
      const res = await api.post(`/calendar/items/${draft.id}/publish-now`);
      setPublishModal(res);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setPublishingVariant(null);
    }
  };

  const copyText = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const downloadCanvasSvg = () => {
    const cur = PALETTES[paletteKey] || PALETTES.modern_blue;
    const w = aspect === "9:16" ? 1080 : aspect === "16:9" ? 1920 : 1080;
    const h = aspect === "9:16" ? 1920 : aspect === "16:9" ? 1080 : 1080;

    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${cur.bg1}"/>
      <stop offset="100%" stop-color="${cur.bg2}"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="url(#grad)"/>
  <circle cx="${w * 0.85}" cy="${h * 0.15}" r="${w * 0.25}" fill="${cur.accent}" opacity="0.15" />
  <circle cx="${w * 0.15}" cy="${h * 0.85}" r="${w * 0.3}" fill="${cur.bg2}" opacity="0.25" />
  
  <g transform="translate(${w / 2}, ${h * 0.45})">
    <rect x="-${w * 0.42}" y="-${h * 0.25}" width="${w * 0.84}" height="${h * 0.5}" rx="32" fill="#ffffff" fill-opacity="0.08" stroke="#ffffff" stroke-opacity="0.15" stroke-width="2" filter="url(#shadow)"/>
    <text x="0" y="-30" fill="${cur.text}" font-family="system-ui, 'Segoe UI', Cairo, sans-serif" font-size="${w * 0.05}" font-weight="900" text-anchor="middle" direction="rtl">
      ${escapeXml(canvasHeadline)}
    </text>
    <text x="0" y="50" fill="${cur.sub}" font-family="system-ui, 'Segoe UI', Cairo, sans-serif" font-size="${w * 0.026}" font-weight="600" text-anchor="middle" direction="rtl">
      ${escapeXml(canvasSubline)}
    </text>
    <rect x="-${w * 0.15}" y="110" width="${w * 0.3}" height="8" rx="4" fill="${cur.accent}"/>
  </g>
</svg>`;

    const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `creative_canvas_${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentPal = PALETTES[paletteKey] || PALETTES.modern_blue;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">{t("studio")}</h1>
          <p className="text-xs text-slate-500">{lang === "ar" ? "توليد كابشنز، خطافات إعلانية، نصوص فيديو، وتصميم بوستات نصية" : "AI captions, hooks, video scripts, and text graphic canvas"}</p>
        </div>
      </div>

      {err && <ErrorNote message={err} />}

      <Card title={lang === "ar" ? "مولد المحتوى الذكي" : "AI Content Generator"}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("platform")}>
            <Select value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="tiktok">TikTok</option>
              <option value="x">X (Twitter)</option>
              <option value="threads">Threads</option>
              <option value="linkedin">LinkedIn</option>
            </Select>
          </Field>

          <Field label={t("format")}>
            <Select value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="post">{lang === "ar" ? "منشور عادي" : "Standard Post"}</option>
              <option value="reel_script">{lang === "ar" ? "سيناريو ريلز / تيك توك" : "Reels / TikTok Script"}</option>
              <option value="carousel">{lang === "ar" ? "سلسلة صور (Carousel)" : "Carousel"}</option>
              <option value="promotion">{lang === "ar" ? "ترويج منتج / عرض" : "Product Promotion"}</option>
              <option value="educational">{lang === "ar" ? "محتوى تعليمي / قيمة" : "Educational / Value"}</option>
              <option value="announcement">{lang === "ar" ? "إعلان هام للبراند" : "Announcement"}</option>
              <option value="repurpose">{lang === "ar" ? "إعادة صياغة محتوى" : "Repurpose"}</option>
            </Select>
          </Field>

          <Field label={t("language")}>
            <Select value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="ar-EG">مصري (Egyptian Arabic)</option>
              <option value="ar-SA">سعودي (Saudi Arabic)</option>
              <option value="ar-AE">إماراتي (Gulf Arabic)</option>
              <option value="ar-MSA">فصحى حديثة (Modern Standard)</option>
              <option value="en">English</option>
            </Select>
          </Field>

          <Field label={t("tone")}>
            <Select value={tone} onChange={(e) => setTone(e.target.value)}>
              <option value="friendly">{lang === "ar" ? "ودود وجذاب" : "Friendly & Engaging"}</option>
              <option value="authoritative">{lang === "ar" ? "احترافي وموثوق" : "Professional & Authoritative"}</option>
              <option value="urgent">{lang === "ar" ? "حماسي و FOMO" : "Urgent / FOMO"}</option>
              <option value="humorous">{lang === "ar" ? "مرح وفكاهي" : "Humorous & Casual"}</option>
              <option value="inspiring">{lang === "ar" ? "ملهم ومحفز" : "Inspiring"}</option>
            </Select>
          </Field>

          <Field label={t("objective")}>
            <Select value={objective} onChange={(e) => setObjective(e.target.value)}>
              <option value="engagement">{lang === "ar" ? "زيادة التفاعل والتعليقات" : "Engagement"}</option>
              <option value="conversions">{lang === "ar" ? "تحقيق مبيعات / تحويلات" : "Conversions / Sales"}</option>
              <option value="awareness">{lang === "ar" ? "بناء الوعي بالبراند" : "Brand Awareness"}</option>
              <option value="leads">{lang === "ar" ? "جمع عملاء محتملين" : "Lead Generation"}</option>
            </Select>
          </Field>

          <Field label="CTA Style">
            <Select value={ctaStyle} onChange={(e) => setCtaStyle(e.target.value)}>
              <option value="question">{lang === "ar" ? "سؤال تفاعلي" : "Interactive Question"}</option>
              <option value="direct">{lang === "ar" ? "طلب مباشر (اشتري/احجز)" : "Direct Request"}</option>
              <option value="soft">{lang === "ar" ? "دعوة خفيفة (شارك/احفظ)" : "Soft / Save & Share"}</option>
              <option value="link_in_bio">{lang === "ar" ? "الرابط في البايو" : "Link in Bio"}</option>
            </Select>
          </Field>

          <Field label={t("audience")}>
            <Input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="مثال: رواد الأعمال، أصحاب المتاجر" />
          </Field>

          <Field label={lang === "ar" ? "كلمات مفتاحية مطلوبة" : "Required Keywords"}>
            <Input value={requiredKeywords} onChange={(e) => setRequiredKeywords(e.target.value)} placeholder="مفصولة بفواصل" />
          </Field>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={t("topic")}>
            <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="مثال: 5 أسرار لزيادة تفاعل حسابك هذا الأسبوع" />
          </Field>
          <Field label={t("offers")}>
            <Input value={productOffer} onChange={(e) => setProductOffer(e.target.value)} placeholder="مثال: خصم 30% مع شحن مجاني لأول 50 عميل" />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <p className="text-[11px] text-slate-400">
            {t("groqHint")}
          </p>
          <Button onClick={handleGenerate} disabled={generating} className="px-6">
            {generating ? t("loading") : `✨ ${t("generate")}`}
          </Button>
        </div>
      </Card>

      {result && result.variants && result.variants.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-800">
              {lang === "ar" ? "النتائج المولدة" : "Generated Variations"} ({result.variants.length})
            </h2>
            <Badge tone="violet">AI Groq</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {result.variants.map((v, i) => (
              <Card key={i} className="flex flex-col justify-between" title={<span className="font-extrabold text-brand-600">خيار #{i + 1} {v.angle ? `· ${v.angle}` : ""}</span>}>
                <div className="space-y-3">
                  {v.hook && (
                    <div className="rounded-lg bg-brand-50/60 p-2.5">
                      <div className="text-[11px] font-bold uppercase text-brand-700">{t("hook")}</div>
                      <div className="mt-0.5 font-bold text-slate-900">{v.hook}</div>
                    </div>
                  )}

                  <div>
                    <div className="text-[11px] font-semibold text-slate-400">{t("caption")}</div>
                    <div className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {v.caption}
                    </div>
                  </div>

                  {v.cta && (
                    <div className="text-xs font-semibold text-emerald-700">
                      👉 {t("cta")}: {v.cta}
                    </div>
                  )}

                  {v.hashtags && v.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1 text-[11px] text-brand-600 font-medium">
                      {v.hashtags.map((h, hi) => <span key={hi}>{h.startsWith("#") ? h : `#${h}`}</span>)}
                    </div>
                  )}

                  {v.slides && v.slides.length > 0 && (
                    <div className="rounded border border-slate-200 p-2 text-xs">
                      <div className="font-bold text-slate-700 mb-1">شرائح الكاروسيل:</div>
                      <ol className="list-decimal list-inside space-y-1 text-slate-600">
                        {v.slides.map((s, si) => <li key={si}>{s}</li>)}
                      </ol>
                    </div>
                  )}

                  {v.script && v.script.length > 0 && (
                    <div className="rounded border border-slate-200 p-2 text-xs space-y-1">
                      <div className="font-bold text-slate-700">سيناريو الفيديو:</div>
                      {v.script.map((sc, sci) => (
                        <div key={sci} className="text-slate-600">
                          <span className="font-mono text-brand-600">[{sc.sec}s]</span> <b>مرئي:</b> {sc.visual} | <b>صوتي:</b> {sc.audio}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button variant="ghost" onClick={() => copyText(`${v.hook ? v.hook + "\n\n" : ""}${v.caption}\n\n${v.cta || ""}\n\n${(v.hashtags || []).join(" ")}`, i)}>
                    {copiedIdx === i ? `✓ ${t("copied")}` : t("copy")}
                  </Button>
                  <Button variant="soft" onClick={() => {
                    setCanvasHeadline(v.hook || v.caption.slice(0, 50));
                    setCanvasSubline(v.cta || v.caption.slice(50, 120));
                    window.scrollTo({ top: document.getElementById("canvas-section")?.offsetTop || 800, behavior: "smooth" });
                  }}>
                    🎨 {lang === "ar" ? "تصميم بوستر" : "To Canvas"}
                  </Button>
                  <Button variant="ghost" onClick={() => saveDraft(v)}>
                    💾 {t("saveDraft")}
                  </Button>
                  <Button variant="primary" onClick={() => publishVariantNow(v, i)} disabled={publishingVariant === i}>
                    {publishingVariant === i ? "جاري النشر..." : "🚀 انشر الآن"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div id="canvas-section">
        <Card title={t("canvas")}>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <Field label={t("headline")}>
                <Input value={canvasHeadline} onChange={(e) => setCanvasHeadline(e.target.value)} />
              </Field>
              <Field label={t("subline")}>
                <Textarea rows={3} value={canvasSubline} onChange={(e) => setCanvasSubline(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("palette")}>
                  <Select value={paletteKey} onChange={(e) => setPaletteKey(e.target.value)}>
                    <option value="modern_blue">Modern Blue</option>
                    <option value="emerald_glow">Emerald Glow</option>
                    <option value="sunset_warm">Sunset Warm</option>
                    <option value="dark_slate">Dark Slate</option>
                    <option value="purple_luxury">Purple Luxury</option>
                  </Select>
                </Field>
                <Field label={t("aspect")}>
                  <Select value={aspect} onChange={(e) => setAspect(e.target.value as any)}>
                    <option value="1:1">1:1 Square (Feed)</option>
                    <option value="9:16">9:16 Story / Reel</option>
                    <option value="16:9">16:9 Landscape</option>
                  </Select>
                </Field>
              </div>

              <div className="pt-2 flex flex-wrap gap-2">
                <Button onClick={downloadCanvasSvg} className="w-full">
                  📥 {t("downloadSvg")} (Free Local Vector)
                </Button>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-100 p-4 lg:col-span-7">
              <div
                className="relative overflow-hidden rounded-xl shadow-lg transition-all"
                style={{
                  width: aspect === "9:16" ? "240px" : aspect === "16:9" ? "440px" : "320px",
                  height: aspect === "9:16" ? "426px" : aspect === "16:9" ? "247px" : "320px",
                  background: `linear-gradient(135deg, ${currentPal.bg1}, ${currentPal.bg2})`,
                  color: currentPal.text,
                }}
              >
                <div
                  className="absolute -top-12 -right-12 h-44 w-44 rounded-full opacity-20"
                  style={{ background: currentPal.accent }}
                />
                <div
                  className="absolute -bottom-12 -left-12 h-48 w-48 rounded-full opacity-25"
                  style={{ background: currentPal.bg2 }}
                />

                <div className="relative flex h-full flex-col items-center justify-center p-6 text-center">
                  <div className="rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur-sm shadow-xl w-full">
                    <h3
                      className="font-black leading-tight text-white drop-shadow"
                      style={{ fontSize: aspect === "9:16" ? "18px" : aspect === "16:9" ? "18px" : "20px" }}
                    >
                      {canvasHeadline || "اكتب عنوان البوستر"}
                    </h3>
                    <p
                      className="mt-3 font-semibold leading-relaxed drop-shadow"
                      style={{ color: currentPal.sub, fontSize: "12px" }}
                    >
                      {canvasSubline || "اكتب النص التوضيحي أو الدعوة لاتخاذ إجراء هنا"}
                    </p>
                    <div
                      className="mx-auto mt-4 h-1 w-16 rounded-full"
                      style={{ background: currentPal.accent }}
                    />
                  </div>
                </div>
              </div>
              <span className="mt-2 text-xs text-slate-400">معاينة تفاعلية فورية بدون تكاليف أو خدمات خارجية</span>
            </div>
          </div>
        </Card>
      </div>

      <Card title={`${lang === "ar" ? "مسودات الاستوديو المحفوظة" : "Saved Studio Drafts"} (${drafts.length})`}>
        {drafts.length === 0 ? (
          <EmptyState text={lang === "ar" ? "لا توجد مسودات محفوظة حتى الآن" : "No saved drafts yet"} />
        ) : (
          <div className="space-y-3">
            {drafts.map((d) => (
              <div key={d.id} className="rounded-lg border border-slate-100 p-3 hover:bg-slate-50 transition">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="blue">{d.platform}</Badge>
                    <StatusBadge status={d.status} />
                    <span className="font-bold text-slate-800 text-sm">{d.topic || d.hook}</span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(d.created_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en")}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 line-clamp-2">{d.caption}</p>
                <div className="mt-2 flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => copyText(d.caption, d.id)}>
                    {copiedIdx === d.id ? `✓ ${t("copied")}` : t("copy")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={!!publishModal}
        onClose={() => setPublishModal(null)}
        title={publishModal?.success ? (publishModal.simulated ? "نتيجة النشر (محاكاة)" : "🎉 تم النشر المباشر بنجاح!") : "⚠️ نتيجة النشر"}
      >
        {publishModal && (
          <div className="space-y-3 text-sm">
            {publishModal.success ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-emerald-950 space-y-2">
                <div className="font-extrabold flex items-center gap-2 text-emerald-800">
                  <span>✓</span>
                  <span>{publishModal.simulated ? "تمت المحاكاة بنجاح (وضع التجربة المحلي)" : "تم النشر الحقيقي بنجاح على صفحتك / حسابك!"}</span>
                </div>
                <div className="text-xs text-emerald-900 leading-relaxed">{publishModal.message}</div>
                <div className="text-xs text-slate-600">
                  حالة المنشور: <b>{publishModal.item_status}</b> · رقم المهمة: #{publishModal.job_id}
                </div>
                {publishModal.result_url && !publishModal.simulated && (
                  <div className="pt-2 border-t border-emerald-200">
                    <a
                      href={publishModal.result_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-xs text-emerald-700 hover:text-emerald-900 underline"
                      dir="ltr"
                    >
                      <span>🔗 عرض المنشور المنشور الآن</span>
                      <span>↗</span>
                    </a>
                  </div>
                )}
                {publishModal.simulated && publishModal.result_url && (
                  <div className="font-mono text-[11px] text-slate-500" dir="ltr">{publishModal.result_url}</div>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3.5 text-rose-950 space-y-2">
                <div className="font-extrabold text-rose-800 flex items-center gap-2">
                  <span>⚠️</span>
                  <span>تعذر إتمام النشر على المنصة</span>
                </div>
                <div className="text-xs text-rose-900 leading-relaxed font-semibold">
                  {publishModal.message || "حدث خطأ أثناء الاتصال بالمنصة. يرجى مراجعة صلاحيات التوكن وإعدادات الحساب في صفحة الحسابات."}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button onClick={() => setPublishModal(null)}>{t("close")}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function escapeXml(unsafe: string) {
  return unsafe.replace(new RegExp('[<>&\'"]', "g"), (c) => {
    switch (c) {
      case "<": return "&lt;";
      case ">": return "&gt;";
      case "&": return "&amp;";
      case "'": return "&apos;";
      case '"': return "&quot;";
      default: return c;
    }
  });
}
