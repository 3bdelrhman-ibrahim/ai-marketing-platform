"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Select, SourceBadge, Spinner, Textarea, fmt } from "@/components/ui";

interface SocialProfile {
  platform: string;
  url: string;
  username?: string;
  followers_count?: number | null;
  following_count?: number | null;
  posts_count?: number | null;
  total_likes?: number | null;
  total_views?: number | null;
  last_synced_at?: string | null;
}

interface Competitor {
  id: number;
  name: string;
  category?: string;
  website: string;
  social_profiles: SocialProfile[];
  industry: string;
  notes: string;
  is_enabled: boolean;
  is_demo: boolean;
}

interface Post {
  id: number;
  competitor_id: number;
  platform: string;
  post_url: string | null;
  text: string;
  content_type: string;
  published_at: string | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  source_method: string;
  completeness: string;
  is_demo: boolean;
}

interface ComparisonCompetitor {
  id: number;
  name: string;
  category?: string;
  platforms: string[];
  social_profiles: SocialProfile[];
  total_followers?: number | null;
  is_demo: boolean;
  enabled: boolean;
  posts_collected: number;
  avg_likes: number | null;
  max_likes: number | null;
  avg_comments: number | null;
  metrics_available: boolean;
  latest_post?: Post | null;
  previous_post?: Post | null;
  trend?: {
    has_comparison: boolean;
    likes_delta: number | null;
    likes_pct: number | null;
    comments_delta: number | null;
    comments_pct: number | null;
    views_delta: number | null;
    views_pct: number | null;
    direction: "growth" | "declining" | "steady";
    badge_text: string;
  };
  brand_comparison?: {
    followers_diff?: number | null;
    followers_pct?: number | null;
    followers_badge?: string;
    likes_diff?: number | null;
    position?: "leader" | "high_engagement" | "challenger" | "tracking";
    gap_insight?: string;
  };
  note: string;
}

interface Comparison {
  brand?: {
    id: number | null;
    name: string;
    industry: string;
    total_followers: number | null;
    avg_likes: number | null;
    avg_comments: number | null;
    published_posts_count: number;
    social_profiles: SocialProfile[];
    connected_accounts: any[];
  };
  competitors: ComparisonCompetitor[];
  categories: string[];
  caveat: string;
}

export default function CompetitorsPage() {
  const { t, lang } = useI18n();
  const [comps, setComps] = useState<Competitor[] | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedCompForEvolution, setSelectedCompForEvolution] = useState<number | null>(null);
  const [trackPostUrl, setTrackPostUrl] = useState("");
  const [trackingPost, setTrackingPost] = useState(false);
  const [editStatsModal, setEditStatsModal] = useState<{ competitor_id: number; profile: SocialProfile } | null>(null);
  const [err, setErr] = useState("");
  const [trackMsg, setTrackMsg] = useState("");
  const [trackingId, setTrackingId] = useState<number | null>(null);
  const [trackingAll, setTrackingAll] = useState(false);
  const [editing, setEditing] = useState<Partial<Competitor> | null>(null);
  const [socialInputs, setSocialInputs] = useState<{ facebook: string; instagram: string; x: string; tiktok: string; linkedin: string }>({
    facebook: "",
    instagram: "",
    x: "",
    tiktok: "",
    linkedin: "",
  });

  const [postModal, setPostModal] = useState<{ competitor_id: number } | null>(null);
  const [editPostModal, setEditPostModal] = useState<Post | null>(null);
  const [importModal, setImportModal] = useState<Competitor | null>(null);
  const [filterComp, setFilterComp] = useState("");
  const [filterPlatform, setFilterPlatform] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);

  const load = useCallback(async () => {
    setErr("");
    try {
      const cList = await api.get<Competitor[]>("/competitors");
      setComps(cList);
      setComparison(await api.get("/competitors/comparison"));
      const q = new URLSearchParams();
      if (filterComp) q.set("competitor_id", filterComp);
      if (filterPlatform) q.set("platform", filterPlatform);
      setPosts(await api.get(`/competitors/posts?${q}`));
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  }, [filterComp, filterPlatform]);

  useEffect(() => {
    load();
  }, [load]);

  const openAddModal = () => {
    setSocialInputs({ facebook: "", instagram: "", x: "", tiktok: "", linkedin: "" });
    setEditing({ name: "", category: "عام", website: "", industry: "", notes: "", social_profiles: [] });
  };

  const openEditModal = (c: Competitor) => {
    const sMap = { facebook: "", instagram: "", x: "", tiktok: "", linkedin: "" };
    for (const p of c.social_profiles || []) {
      if (p.platform in sMap) (sMap as any)[p.platform] = p.url;
    }
    setSocialInputs(sMap);
    setEditing({ ...c });
  };

  const saveComp = async () => {
    if (!editing?.name?.trim()) return;
    setErr("");

    const profiles: { platform: string; url: string }[] = [];
    for (const [plt, url] of Object.entries(socialInputs)) {
      if (url.trim()) profiles.push({ platform: plt, url: url.trim() });
    }

    const payload = {
      ...editing,
      category: editing.category || "عام",
      social_profiles: profiles,
    };

    try {
      if ((editing as any).id) {
        await api.put(`/competitors/${(editing as any).id}`, payload);
      } else {
        await api.post("/competitors", payload);
      }
      setEditing(null);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const delComp = async (id: number) => {
    if (!confirm(t("confirmDelete"))) return;
    try {
      await api.del(`/competitors/${id}`);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const delPost = async (id: number) => {
    if (!confirm(lang === "ar" ? "هل أنت متأكد من حذف هذا المنشور؟" : "Delete this post?")) return;
    try {
      await api.del(`/competitors/posts/${id}`);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleTrackPost = async (compId?: number) => {
    if (!trackPostUrl.trim() || !compId) return;
    setTrackingPost(true);
    setTrackMsg("");
    setErr("");
    try {
      const res = await api.post(`/competitors/${compId}/track-post`, {
        post_url: trackPostUrl.trim(),
      });
      setTrackMsg(res.message || "تم رصد المنشور بنجاح وإضافته للتحليل المقارن!");
      setTrackPostUrl("");
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setTrackingPost(false);
    }
  };

  const handleSaveProfileStats = async (compId: number, data: any) => {
    try {
      await api.put(`/competitors/${compId}/profile-stats`, data);
      setEditStatsModal(null);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const trackComp = async (id: number) => {
    setTrackingId(id);
    setTrackMsg("");
    setErr("");
    try {
      const res = await api.post(`/competitors/${id}/track`);
      setTrackMsg(res.message || "تم فحص الروابط وتحديث أحدث المنشورات والتفاعل بنجاح!");
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setTrackingId(null);
    }
  };

  const trackAll = async () => {
    setTrackingAll(true);
    setTrackMsg("");
    setErr("");
    try {
      const res = await api.post("/competitors/track-all");
      setTrackMsg(`تم فحص وتحديث ${res.competitors_tracked} منافس وإضافة/تحديث ${res.total_new_posts} منشور جديد!`);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setTrackingAll(false);
    }
  };

  const exportCsv = async () => {
    try {
      const r = await api.get(`/competitors/export/csv${filterComp ? `?competitor_id=${filterComp}` : ""}`);
      const blob = new Blob(["\uFEFF" + r.content], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = r.filename;
      a.click();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const doPreview = async () => {
    if (!importModal || !fileRef.current?.files?.[0]) return;
    const fd = new FormData();
    fd.append("file", fileRef.current.files[0]);
    try {
      const p = await api.post(`/competitors/${importModal.id}/import/preview`, fd);
      setPreview(p);
      const auto: Record<string, string> = {};
      for (const col of p.columns) {
        const norm = col.trim().toLowerCase();
        for (const f of ["platform", "post_url", "text", "content_type", "published_at", "likes", "comments", "shares", "views", "media_url", "evidence_url"]) {
          if (norm === f && !auto[f]) auto[f] = col;
        }
      }
      setMapping(auto);
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const doImport = async () => {
    if (!importModal || !fileRef.current?.files?.[0]) return;
    setImporting(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", fileRef.current.files[0]);
      fd.append("mapping", JSON.stringify(mapping));
      setImportResult(await api.post(`/competitors/${importModal.id}/import/commit`, fd));
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setImporting(false);
    }
  };

  if (err && !comps) return <ErrorNote message={err} />;
  if (!comps) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("competitors")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "متابعة صفحات المنافسين، رصد المنشورات الجديدة وتفاعل الجمهور، والتحليل التنافسي"
              : "Track competitors' social links, monitor recent posts & engagement, and compare metrics"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="soft" onClick={trackAll} disabled={trackingAll}>
            {trackingAll ? "جاري الفحص الشامل..." : "📡 فحص وتحديث جميع المنافسين"}
          </Button>
          <Button onClick={openAddModal}>+ {t("addCompetitor")}</Button>
        </div>
      </div>

      {trackMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 shadow-sm">
          <span>✨ {trackMsg}</span>
          <button onClick={() => setTrackMsg("")} className="text-emerald-700 hover:text-emerald-900">✕</button>
        </div>
      )}

      {err && <ErrorNote message={err} />}

      {comparison && comparison.brand && (
        <Card title={lang === "ar" ? "📊 مقارنة أداء المنافسين بمستوى البراند الخاص بك (Brand Benchmark)" : "Brand Benchmark Matrix"}>
          <div className="grid gap-4 lg:grid-cols-12 mb-4">
            <div className="lg:col-span-4 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-blue-50/60 to-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="font-extrabold text-sm text-indigo-950 flex items-center gap-1.5">
                  <span>🏢</span>
                  <span>براندك المرجعي (Your Brand):</span>
                </div>
                <Badge tone="blue">{comparison.brand.name}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-white p-2.5 border border-indigo-100 shadow-2xs">
                  <div className="text-slate-500 text-[11px] font-semibold">إجمالي المتابعين</div>
                  <div className="font-black text-sm text-indigo-900 mt-0.5">
                    {comparison.brand.total_followers ? comparison.brand.total_followers.toLocaleString() : "—"}
                  </div>
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-indigo-100 shadow-2xs">
                  <div className="text-slate-500 text-[11px] font-semibold">متوسط التفاعل</div>
                  <div className="font-black text-sm text-indigo-900 mt-0.5">
                    {comparison.brand.avg_likes ? comparison.brand.avg_likes.toLocaleString() : "—"}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-indigo-900 flex items-center justify-between border-t border-indigo-100 pt-2">
                <span>المنشورات المنشورة: <b>{comparison.brand.published_posts_count}</b></span>
                <Link href="/brands" className="font-bold underline text-indigo-700 hover:text-indigo-950">
                  تعديل بيانات وصفحات البراند ↗
                </Link>
              </div>
            </div>

            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-xs">
              <div className="font-extrabold text-xs text-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span>🎯</span>
                  <span>تحليل الفجوات والفرص التنافسية (Competitive Gap Insights):</span>
                </div>
                <span className="text-[11px] text-slate-400 font-normal">مقارنة تلقائية محسوبة فورياً</span>
              </div>

              <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
                {comparison.competitors.length === 0 ? (
                  <div className="text-xs text-slate-400 py-3 text-center">لا يوجد منافسين مسجلين بعد.</div>
                ) : (
                  comparison.competitors.map((comp) => {
                    const bc = comp.brand_comparison;
                    const isLeader = bc?.position === "leader";
                    const isChallenger = bc?.position === "challenger";

                    return (
                      <div
                        key={comp.id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-slate-900">{comp.name}</span>
                            <Badge tone="gray">📁 {comp.category || "عام"}</Badge>
                            {bc?.followers_badge && (
                              <Badge tone={isLeader ? "amber" : isChallenger ? "green" : "blue"}>
                                {bc.followers_badge}
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 leading-relaxed">
                            {bc?.gap_insight || "جاري تجميع المزيد من المؤشرات."}
                          </div>
                        </div>

                        <div className="text-end">
                          <div className="font-extrabold text-slate-800">
                            {comp.total_followers ? `${comp.total_followers.toLocaleString()} متابع` : "— متابع"}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {comp.avg_likes ? `متوسط إعجاب: ${comp.avg_likes}` : "تفاعل غير مسجل"}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {comparison && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
          <span className="text-xs font-bold text-slate-600 flex items-center gap-1">
            <span>📁</span>
            <span>المجلدات والتصنيفات:</span>
          </span>

          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              selectedCategory === "all" ? "bg-brand-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            📁 كل المنافسين ({comparison.competitors.length})
          </button>

          {(comparison.categories || ["عام"]).map((cat) => {
            const count = comparison.competitors.filter((c) => (c.category || "عام") === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  selectedCategory === cat ? "bg-brand-600 text-white shadow-xs" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <span>📁 {cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    selectedCategory === cat ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {comparison && (
        <Card title={lang === "ar" ? `قائمة المنافسين ${selectedCategory !== "all" ? `(مجلد: ${selectedCategory})` : ""}` : t("comparison")}>
          <div className="mb-3 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 flex items-center justify-between">
            <span>💡 {comparison.caveat}</span>
            <span className="font-semibold text-slate-600">
              المعروض: {comparison.competitors.filter((c) => selectedCategory === "all" || (c.category || "عام") === selectedCategory).length} منافس
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs text-slate-400 border-b border-slate-100">
                  <th className="p-2.5 text-start">{t("competitorName")} والمجلد</th>
                  <th className="p-2.5 text-start">{lang === "ar" ? "الروابط والمنصات" : t("platform")}</th>
                  <th className="p-2.5 text-start">{t("posts")}</th>
                  <th className="p-2.5 text-start">{lang === "ar" ? "متوسط الإعجابات" : "avg likes"}</th>
                  <th className="p-2.5 text-start">{lang === "ar" ? "المقارنة بالبراند" : "vs Brand"}</th>
                  <th className="p-2.5 text-start">{lang === "ar" ? "الإجراءات والمتابعة" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparison.competitors
                  .filter((c) => selectedCategory === "all" || (c.category || "عام") === selectedCategory)
                  .map((c) => {
                    const fullComp = comps.find((x) => x.id === c.id);
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition">
                        <td className="p-2.5 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{c.name}</span>
                            <Badge tone="gray">📁 {c.category || "عام"}</Badge>
                            {c.is_demo && <Badge tone="amber">{t("demo")}</Badge>}
                          </div>
                          {fullComp?.website && (
                            <a
                              href={fullComp.website}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-[11px] font-normal text-brand-600 hover:underline mt-0.5"
                              dir="ltr"
                            >
                              🌐 {fullComp.website.replace(/^https?:\/\//, "")}
                            </a>
                          )}
                        </td>
                      <td className="p-2.5">
                        <div className="flex flex-wrap gap-1.5 max-w-sm">
                          {fullComp?.social_profiles && fullComp.social_profiles.length > 0 ? (
                            fullComp.social_profiles.map((p, idx) => (
                              <div
                                key={idx}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] shadow-2xs hover:border-brand-400 transition"
                              >
                                <a
                                  href={p.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-medium text-slate-700 hover:text-brand-600 flex items-center gap-1"
                                  title={p.url}
                                >
                                  <span>{p.platform === "facebook" ? "📘" : p.platform === "instagram" ? "📸" : p.platform === "x" ? "🐦" : p.platform === "tiktok" ? "🎵" : p.platform === "linkedin" ? "💼" : "🔗"}</span>
                                  <span className="capitalize">{p.platform}</span>
                                </a>
                                <span className="font-bold text-brand-700 bg-brand-50 px-1 py-0.2 rounded text-[10px]" title="عدد المتابعين">
                                  {p.followers_count ? `${fmt(p.followers_count)} متابع` : "— متابع"}
                                </span>
                                <button
                                  onClick={() => setEditStatsModal({ competitor_id: c.id, profile: p })}
                                  className="text-slate-400 hover:text-brand-600 text-[11px]"
                                  title="تعديل وتوثيق عدد المتابعين والإحصائيات"
                                >
                                  ✏️
                                </button>
                              </div>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">لا توجد روابط مضافة</span>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 font-semibold text-slate-700">{c.posts_collected}</td>
                      <td className="p-2.5 font-semibold text-emerald-700">{c.metrics_available && c.avg_likes !== null ? fmt(c.avg_likes, 1) : "—"}</td>
                      <td className="p-2.5">
                        {c.brand_comparison ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Badge tone={c.brand_comparison.position === "leader" ? "amber" : c.brand_comparison.position === "challenger" ? "green" : "blue"}>
                                {c.brand_comparison.followers_badge || "—"}
                              </Badge>
                              {typeof c.brand_comparison.followers_diff === "number" && (
                                <span className={`text-[10px] font-bold ${c.brand_comparison.followers_diff >= 0 ? "text-amber-600" : "text-emerald-600"}`} dir="ltr">
                                  {c.brand_comparison.followers_diff >= 0 ? `+${c.brand_comparison.followers_diff.toLocaleString()}` : c.brand_comparison.followers_diff.toLocaleString()}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 max-w-[220px] truncate" title={c.brand_comparison.gap_insight}>
                              {c.brand_comparison.gap_insight}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="primary"
                            onClick={() => trackComp(c.id)}
                            disabled={trackingId === c.id}
                            className="text-xs !py-1"
                            title="فحص روابط صفحات المنافس ورصد المنشورات ومعدلات التفاعل تلقائياً"
                          >
                            {trackingId === c.id ? "جاري الفحص..." : "📡 فحص وتحديث التفاعل"}
                          </Button>
                          {fullComp && (
                            <Button
                              variant="soft"
                              onClick={() => openEditModal(fullComp)}
                              className="text-xs !py-1"
                            >
                              ✏️ {t("edit")}
                            </Button>
                          )}
                          <Button variant="ghost" onClick={() => setPostModal({ competitor_id: c.id })} className="text-xs !py-1">
                            + {t("addPost")}
                          </Button>
                          {fullComp && (
                            <Button variant="ghost" onClick={() => { setImportModal(fullComp); setPreview(null); setImportResult(null); }} className="text-xs !py-1">
                              {t("importCsv")}
                            </Button>
                          )}
                          <Button variant="danger" onClick={() => delComp(c.id)} className="text-xs !py-1">
                            {t("delete")}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {comps && comps.length > 0 && comparison && (
        <Card
          title={lang === "ar" ? "📈 رصد المنشورات ومقارنة التطور بين آخر منشورين" : "Posts Evolution & Trend Analysis"}
          actions={
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 font-semibold">{lang === "ar" ? "اختيار المنافس:" : "Competitor:"}</label>
              <Select
                value={selectedCompForEvolution !== null ? String(selectedCompForEvolution) : String(comps[0]?.id || "")}
                onChange={(e) => setSelectedCompForEvolution(Number(e.target.value))}
                className="!w-48 text-xs font-bold"
              >
                {comps.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
          }
        >
          {(() => {
            const activeId = selectedCompForEvolution !== null ? selectedCompForEvolution : comps[0]?.id;
            const activeComp = comparison.competitors.find((c) => c.id === activeId) || comparison.competitors[0];
            const activeFullComp = comps.find((c) => c.id === activeId) || comps[0];
            const latest = activeComp?.latest_post;
            const previous = activeComp?.previous_post;
            const trend = activeComp?.trend;

            return (
              <div className="space-y-4">
                <div className="rounded-xl border border-brand-200 bg-gradient-to-r from-brand-50/60 to-purple-50/40 p-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold text-brand-900 flex items-center gap-1.5">
                      <span>⚡</span>
                      <span>{lang === "ar" ? `رصد فوري لأي منشور أو فيديو جديد لـ ${activeFullComp?.name || "المنافس"}:` : "Quick-track new competitor post:"}</span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {lang === "ar" ? "الصق رابط المنشور وسيتولى النظام جلبه وإضافته ومقارنته بالمنشور السابق تلقائياً" : "Paste link to auto-track and compare"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      dir="ltr"
                      value={trackPostUrl}
                      onChange={(e) => setTrackPostUrl(e.target.value)}
                      placeholder="https://www.instagram.com/p/... أو https://www.tiktok.com/@.../video/..."
                      className="flex-1 text-xs bg-white"
                    />
                    <Button
                      variant="primary"
                      onClick={() => handleTrackPost(activeId)}
                      disabled={trackingPost || !trackPostUrl.trim()}
                      className="text-xs shrink-0"
                    >
                      {trackingPost ? "جاري الرصد..." : "🚀 رصد المنشور وإضافته للتحليل"}
                    </Button>
                  </div>
                </div>

                {trend && trend.has_comparison && (
                  <div className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border ${
                    trend.direction === "growth"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : trend.direction === "declining"
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : "border-slate-200 bg-slate-50 text-slate-800"
                  }`}>
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <span>{trend.direction === "growth" ? "🚀" : trend.direction === "declining" ? "📉" : "📊"}</span>
                      <span>{trend.badge_text}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      {trend.likes_delta !== null && (
                        <span>الإعجابات: {trend.likes_delta > 0 ? `+${fmt(trend.likes_delta)}` : fmt(trend.likes_delta)}</span>
                      )}
                      {trend.comments_delta !== null && (
                        <span>التعليقات: {trend.comments_delta > 0 ? `+${fmt(trend.comments_delta)}` : fmt(trend.comments_delta)}</span>
                      )}
                      {trend.views_delta !== null && (
                        <span>المشاهدات: {trend.views_delta > 0 ? `+${fmt(trend.views_delta)}` : fmt(trend.views_delta)}</span>
                      )}
                    </div>
                  </div>
                )}

                {latest ? (
                  <div className="grid gap-3.5 md:grid-cols-2">
                    <div className="rounded-xl border-2 border-brand-400/80 bg-white p-3.5 shadow-xs relative">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-extrabold text-brand-800">
                          <span>🌟</span>
                          <span>أحدث منشور تم رصده</span>
                        </span>
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Badge tone="slate">{latest.platform}</Badge>
                          <span>{latest.published_at ? new Date(latest.published_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en") : "—"}</span>
                        </div>
                      </div>
                      <p className="text-slate-800 text-sm leading-relaxed font-normal min-h-[48px]">
                        {latest.text || <span className="text-slate-300">بدون نص</span>}
                      </p>
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 font-semibold text-slate-700 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">
                          <span>❤️ {latest.likes !== null ? fmt(latest.likes) : "—"}</span>
                          <span>💬 {latest.comments !== null ? fmt(latest.comments) : "—"}</span>
                          <span>🔁 {latest.shares !== null ? fmt(latest.shares) : "—"}</span>
                          {latest.views !== null && latest.views > 0 && <span>👁️ {fmt(latest.views)}</span>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {latest.post_url && (
                            <a href={latest.post_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline flex items-center gap-1" dir="ltr">
                              <span>🔗</span>
                              <span className="truncate max-w-[140px]">{latest.post_url}</span>
                            </a>
                          )}
                          <Button variant="soft" onClick={() => setEditPostModal(latest)} className="text-xs !py-0.5 !px-2">
                            ✏️ تعديل
                          </Button>
                        </div>
                      </div>
                    </div>

                    {previous ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 shadow-2xs">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                            <span>⏮️</span>
                            <span>المنشور السابق له</span>
                          </span>
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <Badge tone="slate">{previous.platform}</Badge>
                            <span>{previous.published_at ? new Date(previous.published_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en") : "—"}</span>
                          </div>
                        </div>
                        <p className="text-slate-700 text-sm leading-relaxed font-normal min-h-[48px]">
                          {previous.text || <span className="text-slate-300">بدون نص</span>}
                        </p>
                        <div className="mt-3 pt-2.5 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 font-semibold text-slate-700 bg-white px-2 py-1 rounded-lg border border-slate-200/80">
                            <span>❤️ {previous.likes !== null ? fmt(previous.likes) : "—"}</span>
                            <span>💬 {previous.comments !== null ? fmt(previous.comments) : "—"}</span>
                            <span>🔁 {previous.shares !== null ? fmt(previous.shares) : "—"}</span>
                            {previous.views !== null && previous.views > 0 && <span>👁️ {fmt(previous.views)}</span>}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {previous.post_url && (
                              <a href={previous.post_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline flex items-center gap-1" dir="ltr">
                                <span>🔗</span>
                                <span className="truncate max-w-[140px]">{previous.post_url}</span>
                              </a>
                            )}
                            <Button variant="soft" onClick={() => setEditPostModal(previous)} className="text-xs !py-0.5 !px-2">
                              ✏️ تعديل
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/40 p-6 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl mb-1">⏳</span>
                        <p className="text-xs font-bold text-slate-700">لا يوجد منشور سابق حتى الآن</p>
                        <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
                          بمجرد رصد منشور جديد قادم أو لصق رابط منشور إضافي، سيتم عرضه هنا بجانب المنشور الأحدث لحساب نسبة النمو والتفاعل تلقائياً.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/30 p-6 text-center">
                    <p className="text-xs font-bold text-slate-600">لم يتم رصد أي منشورات لهذا المنافس بعد</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      اضغط على زر "📡 فحص وتحديث التفاعل" في الجدول بالأعلى أو الصق رابط أي بوست أو فيديو لرصده وتحليله فوراً.
                    </p>
                  </div>
                )}
              </div>
            );
          })()}
        </Card>
      )}

      <Card
        title={t("postLibrary")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={filterComp} onChange={(e) => setFilterComp(e.target.value)} className="!w-40 text-xs">
              <option value="">{t("all")}</option>
              {comps.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
            <Select value={filterPlatform} onChange={(e) => setFilterPlatform(e.target.value)} className="!w-32 text-xs">
              <option value="">{t("all")}</option>
              {["instagram", "facebook", "tiktok", "x", "threads", "website"].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </Select>
            <Button variant="ghost" onClick={exportCsv} className="text-xs">{t("export")}</Button>
          </div>
        }
      >
        {posts.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="max-h-96 space-y-2.5 overflow-y-auto">
            {posts.map((p) => {
              const compName = comps.find((x) => x.id === p.competitor_id)?.name || "";
              return (
                <div key={p.id} className="rounded-xl border border-slate-200/90 bg-white p-3 text-sm shadow-2xs hover:border-brand-300 transition">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {compName && <Badge tone="brand">{compName}</Badge>}
                      <Badge tone="slate">{p.platform}</Badge>
                      <Badge tone="slate">{p.content_type}</Badge>
                      <SourceBadge source={p.source_method} />
                      <span className="text-slate-400">
                        {p.published_at ? new Date(p.published_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en") : "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100">
                      <span title="الإعجابات">❤️ {p.likes !== null ? fmt(p.likes) : "—"}</span>
                      <span title="التعليقات">💬 {p.comments !== null ? fmt(p.comments) : "—"}</span>
                      <span title="المشاركات">🔁 {p.shares !== null ? fmt(p.shares) : "—"}</span>
                      {p.views !== null && p.views > 0 && <span title="المشاهدات">👁️ {fmt(p.views)}</span>}
                    </div>
                  </div>
                  <p className="mt-2 text-slate-800 leading-relaxed font-normal">
                    {p.text || <span className="text-slate-300">—</span>}
                  </p>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {p.post_url ? (
                      <a href={p.post_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline flex items-center gap-1 max-w-sm truncate" dir="ltr">
                        <span>🔗</span>
                        <span className="truncate">{p.post_url}</span>
                      </a>
                    ) : (
                      <span className="text-slate-400 text-[11px]">بدون رابط مباشر</span>
                    )}
                    <div className="flex items-center gap-1.5">
                      <Button variant="soft" onClick={() => setEditPostModal(p)} className="text-xs !py-0.5 !px-2">
                        ✏️ تعديل الأرقام
                      </Button>
                      <Button variant="ghost" onClick={() => delPost(p.id)} className="text-xs !py-0.5 !px-2 text-red-600 hover:text-red-700" title="حذف المنشور">
                        🗑️
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing && (editing as any).id ? `✏️ تعديل المنافس: ${(editing as any).name}` : `+ ${t("addCompetitor")}`}
        wide
      >
        {editing && (
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t("competitorName")}>
                <Input
                  required
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="مثال: متجر الرياض للقهوة"
                />
              </Field>
              <Field label={t("industry")}>
                <Input
                  value={editing.industry || ""}
                  onChange={(e) => setEditing({ ...editing, industry: e.target.value })}
                  placeholder="مثال: مقاهي وأغذية"
                />
              </Field>
              <Field label="المجلد / التصنيف (Folder / Category)">
                <Input
                  value={editing.category || ""}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  placeholder="مثال: منافسين مباشرين، متاجر أزياء، مطاعم (الافتراضي: عام)"
                />
              </Field>
              <Field label={t("website")} className="md:col-span-2">
                <Input
                  dir="ltr"
                  value={editing.website || ""}
                  onChange={(e) => setEditing({ ...editing, website: e.target.value })}
                  placeholder="https://competitor.com"
                />
              </Field>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="font-extrabold text-xs text-slate-800 flex items-center gap-2">
                <span>🔗</span>
                <span>روابط صفحات وحسابات المنافس للمتابعة والرصد التلقائي:</span>
              </div>
              <p className="text-[11px] text-slate-500">
                أدخل روابط صفحات المنافس هنا، وسيقوم النظام بفحصها دورياً ورصد أحدث المنشورات ومعدلات التفاعل تلقائياً.
              </p>

              <div className="grid gap-2.5 md:grid-cols-2 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">📘 صفحة فيسبوك (Facebook URL):</label>
                  <Input
                    dir="ltr"
                    value={socialInputs.facebook}
                    onChange={(e) => setSocialInputs({ ...socialInputs, facebook: e.target.value })}
                    placeholder="https://facebook.com/competitor_page"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">📸 حساب إنستغرام (Instagram URL):</label>
                  <Input
                    dir="ltr"
                    value={socialInputs.instagram}
                    onChange={(e) => setSocialInputs({ ...socialInputs, instagram: e.target.value })}
                    placeholder="https://instagram.com/competitor_profile"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">🐦 حساب إكس / تويتر (X / Twitter URL):</label>
                  <Input
                    dir="ltr"
                    value={socialInputs.x}
                    onChange={(e) => setSocialInputs({ ...socialInputs, x: e.target.value })}
                    placeholder="https://x.com/competitor_brand"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">🎵 حساب تيك توك (TikTok URL):</label>
                  <Input
                    dir="ltr"
                    value={socialInputs.tiktok}
                    onChange={(e) => setSocialInputs({ ...socialInputs, tiktok: e.target.value })}
                    placeholder="https://tiktok.com/@competitor"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">💼 صفحة لينكد إن (LinkedIn URL):</label>
                  <Input
                    dir="ltr"
                    value={socialInputs.linkedin}
                    onChange={(e) => setSocialInputs({ ...socialInputs, linkedin: e.target.value })}
                    placeholder="https://linkedin.com/company/competitor"
                  />
                </div>
              </div>
            </div>

            <Field label="ملاحظات استراتيجية عن المنافس">
              <Textarea
                rows={2}
                value={editing.notes || ""}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                placeholder="نقاط القوة لديهم، حملاتهم الحالية، أو شريحتهم المستهدفة..."
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="ghost" onClick={() => setEditing(null)}>{t("cancel")}</Button>
              <Button onClick={saveComp}>💾 {t("save")}</Button>
            </div>
          </div>
        )}
      </Modal>

      <AddPostModal open={!!postModal} competitorId={postModal?.competitor_id} onClose={() => setPostModal(null)} onSaved={load} />

      <EditPostMetricsModal post={editPostModal} onClose={() => setEditPostModal(null)} onSaved={load} />

      <EditProfileStatsModal data={editStatsModal} onClose={() => setEditStatsModal(null)} onSaved={handleSaveProfileStats} />

      <Modal open={!!importModal} onClose={() => setImportModal(null)} title={`${t("importCsv")} — ${importModal?.name}`} wide>
        <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx" className="block w-full text-sm" onChange={doPreview} />
        {preview && (
          <div className="mt-3">
            <div className="text-xs font-semibold text-slate-500">{t("preview")} — {preview.row_count} rows</div>
            <div className="mt-2 grid max-h-40 gap-1 overflow-y-auto rounded border border-slate-100 p-2 text-[11px]">
              {preview.columns.map((c: string) => (
                <div key={c} className="flex items-center gap-2">
                  <span className="w-40 truncate font-mono text-slate-500" dir="ltr">{c}</span>
                  <select
                    className="rounded border border-slate-200 text-xs"
                    value={mapping[Object.keys(mapping).find((k) => mapping[k] === c) || ""] || ""}
                    onChange={(e) => {
                      const field = Object.keys(mapping).find((k) => mapping[k] === c);
                      const next = { ...mapping };
                      if (field) delete next[field];
                      if (e.target.value) next[e.target.value] = c;
                      setMapping(next);
                    }}
                  >
                    <option value="">—</option>
                    {["platform", "post_url", "text", "content_type", "published_at", "likes", "comments", "shares", "views", "media_url", "evidence_url"].map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <Button className="mt-3" onClick={doImport} disabled={importing}>{importing ? t("loading") : t("importBtn")}</Button>
          </div>
        )}
        {importResult && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {t("importBtn")}: {importResult.imported} / {importResult.total} · duplicates: {importResult.duplicates}
            {importResult.invalid?.length > 0 && (
              <div className="mt-2 max-h-32 overflow-y-auto text-[11px] text-red-700">
                {importResult.invalid.map((iv: any, i: number) => (
                  <div key={i}>row {iv.row}: {iv.errors.join(", ")}</div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function AddPostModal({ open, competitorId, onClose, onSaved }: { open: boolean; competitorId?: number; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [form, setForm] = useState({ platform: "instagram", post_url: "", text: "", content_type: "post", published_at: "", likes: "", comments: "", shares: "", views: "", evidence_url: "" });
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) {
      setForm({ platform: "instagram", post_url: "", text: "", content_type: "post", published_at: "", likes: "", comments: "", shares: "", views: "", evidence_url: "" });
    }
  }, [open]);

  const save = async () => {
    if (!competitorId) return;
    setErr("");
    try {
      const num = (v: string) => (v === "" ? null : Number(v));
      await api.post(`/competitors/${competitorId}/posts`, {
        platform: form.platform,
        post_url: form.post_url,
        text: form.text,
        content_type: form.content_type,
        published_at: form.published_at ? new Date(form.published_at).toISOString() : null,
        likes: num(form.likes),
        comments: num(form.comments),
        shares: num(form.shares),
        views: num(form.views),
        evidence_url: form.evidence_url,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t("addPost")} wide>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t("platform")}>
          <Select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
            {["instagram", "facebook", "tiktok", "x", "threads", "website"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="نوع المحتوى">
          <Select value={form.content_type} onChange={(e) => setForm({ ...form, content_type: e.target.value })}>
            {["post", "reel", "video", "carousel", "story", "ad"].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="رابط المنشور (URL)">
          <Input dir="ltr" value={form.post_url} onChange={(e) => setForm({ ...form, post_url: e.target.value })} placeholder="https://…" />
        </Field>
        <Field label={t("date")}>
          <Input type="datetime-local" value={form.published_at} onChange={(e) => setForm({ ...form, published_at: e.target.value })} />
        </Field>
        <Field label={t("caption")} className="md:col-span-2">
          <Textarea rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="نص المنشور..." />
        </Field>
        {(["likes", "comments", "shares", "views"] as const).map((k) => (
          <Field key={k} label={k === "likes" ? "الإعجابات (Likes)" : k === "comments" ? "التعليقات" : k === "shares" ? "المشاركات" : "المشاهدات"}>
            <Input type="number" min={0} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </Field>
        ))}
        <Field label="رابط إثبات / مصدر" className="md:col-span-2">
          <Input dir="ltr" value={form.evidence_url} onChange={(e) => setForm({ ...form, evidence_url: e.target.value })} placeholder="https://…" />
        </Field>
        {err && <div className="md:col-span-2"><ErrorNote message={err} /></div>}
        <div className="flex justify-end gap-2 md:col-span-2 pt-2 border-t border-slate-100">
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save}>{t("save")}</Button>
        </div>
      </div>
    </Modal>
  );
}

function EditPostMetricsModal({
  post,
  onClose,
  onSaved,
}: {
  post: Post | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    likes: "",
    comments: "",
    shares: "",
    views: "",
    text: "",
    post_url: "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (post) {
      setForm({
        likes: post.likes !== null && post.likes !== undefined ? String(post.likes) : "",
        comments: post.comments !== null && post.comments !== undefined ? String(post.comments) : "",
        shares: post.shares !== null && post.shares !== undefined ? String(post.shares) : "",
        views: post.views !== null && post.views !== undefined ? String(post.views) : "",
        text: post.text || "",
        post_url: post.post_url || "",
      });
      setErr("");
    }
  }, [post]);

  const save = async () => {
    if (!post) return;
    setSaving(true);
    setErr("");
    try {
      const num = (v: string) => (v === "" ? null : Number(v));
      await api.put(`/competitors/posts/${post.id}`, {
        likes: num(form.likes),
        comments: num(form.comments),
        shares: num(form.shares),
        views: num(form.views),
        text: form.text,
        post_url: form.post_url || undefined,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!post} onClose={onClose} title="✏️ تعديل وتوثيق أرقام التفاعل الحقيقية">
      <div className="space-y-3">
        <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          💡 يمكنك هنا إدخال وتعديل الأرقام الحقيقية الموثوقة للمنشور مباشرة. عند الحفظ سيتم تمييز المنشور بـ <span className="text-emerald-700 font-bold">موثق يدوياً</span> وتحديث المتوسطات فوراً بدون أي أرقام وهمية.
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="❤️ الإعجابات (Likes)">
            <Input type="number" min={0} value={form.likes} onChange={(e) => setForm({ ...form, likes: e.target.value })} placeholder="مثال: 450" />
          </Field>
          <Field label="💬 التعليقات (Comments)">
            <Input type="number" min={0} value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} placeholder="مثال: 32" />
          </Field>
          <Field label="🔁 المشاركات (Shares)">
            <Input type="number" min={0} value={form.shares} onChange={(e) => setForm({ ...form, shares: e.target.value })} placeholder="مثال: 12" />
          </Field>
          <Field label="👁️ المشاهدات (Views)">
            <Input type="number" min={0} value={form.views} onChange={(e) => setForm({ ...form, views: e.target.value })} placeholder="مثال: 3200" />
          </Field>
        </div>
        <Field label="نص المنشور">
          <Textarea rows={2} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
        </Field>
        <Field label="رابط المنشور">
          <Input dir="ltr" value={form.post_url} onChange={(e) => setForm({ ...form, post_url: e.target.value })} />
        </Field>
        {err && <ErrorNote message={err} />}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("loading") : "💾 حفظ وتوثيق الأرقام"}</Button>
        </div>
      </div>
    </Modal>
  );
}

function EditProfileStatsModal({
  data,
  onClose,
  onSaved,
}: {
  data: { competitor_id: number; profile: SocialProfile } | null;
  onClose: () => void;
  onSaved: (compId: number, body: any) => Promise<void>;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    followers_count: "",
    following_count: "",
    posts_count: "",
    total_likes: "",
    total_views: "",
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (data?.profile) {
      const p = data.profile;
      setForm({
        followers_count: p.followers_count !== null && p.followers_count !== undefined ? String(p.followers_count) : "",
        following_count: p.following_count !== null && p.following_count !== undefined ? String(p.following_count) : "",
        posts_count: p.posts_count !== null && p.posts_count !== undefined ? String(p.posts_count) : "",
        total_likes: p.total_likes !== null && p.total_likes !== undefined ? String(p.total_likes) : "",
        total_views: p.total_views !== null && p.total_views !== undefined ? String(p.total_views) : "",
      });
      setErr("");
    }
  }, [data]);

  const save = async () => {
    if (!data) return;
    setSaving(true);
    setErr("");
    try {
      const num = (v: string) => (v === "" ? null : Number(v));
      await onSaved(data.competitor_id, {
        platform: data.profile.platform,
        followers_count: num(form.followers_count),
        following_count: num(form.following_count),
        posts_count: num(form.posts_count),
        total_likes: num(form.total_likes),
        total_views: num(form.total_views),
      });
      onClose();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!data} onClose={onClose} title={`✏️ توثيق إحصائيات حساب: ${data?.profile?.platform || ""}`}>
      <div className="space-y-3">
        <div className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          💡 يمكنك توثيق وتعديل عدد المتابعين والإحصائيات الإجمالية لحساب المنافس على هذه المنصة. ستظهر هذه الأرقام مباشرة في جدول المقارنة والتحليلات.
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="👥 عدد المتابعين (Followers)">
            <Input type="number" min={0} value={form.followers_count} onChange={(e) => setForm({ ...form, followers_count: e.target.value })} placeholder="مثال: 15400" />
          </Field>
          <Field label="📝 إجمالي عدد المنشورات">
            <Input type="number" min={0} value={form.posts_count} onChange={(e) => setForm({ ...form, posts_count: e.target.value })} placeholder="مثال: 120" />
          </Field>
          <Field label="❤️ إجمالي الإعجابات بالمنصة">
            <Input type="number" min={0} value={form.total_likes} onChange={(e) => setForm({ ...form, total_likes: e.target.value })} placeholder="مثال: 45000" />
          </Field>
          <Field label="👁️ إجمالي المشاهدات">
            <Input type="number" min={0} value={form.total_views} onChange={(e) => setForm({ ...form, total_views: e.target.value })} placeholder="مثال: 120000" />
          </Field>
        </div>
        {err && <ErrorNote message={err} />}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={saving}>{saving ? t("loading") : "💾 حفظ الإحصائيات"}</Button>
        </div>
      </div>
    </Modal>
  );
}
