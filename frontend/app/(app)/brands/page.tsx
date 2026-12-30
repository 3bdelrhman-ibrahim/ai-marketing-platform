"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Spinner, Textarea } from "@/components/ui";

interface SocialProfile {
  platform: string;
  url: string;
  username?: string;
  followers_count?: number | null;
  total_likes?: number | null;
}

interface ConnectedAccount {
  id: number;
  platform: string;
  display_name: string;
  status: string;
  adapter: string;
  connected_at: string | null;
}

interface Brand {
  id: number;
  name: string;
  industry: string;
  website: string;
  social_profiles: SocialProfile[];
  connected_accounts?: ConnectedAccount[];
  products: string;
  services: string;
  offers: string;
  audience: string;
  country: string;
  goals: string;
  languages: string;
  brand_voice: string;
  prohibited_claims: string;
  positioning: string;
  value_proposition: string;
  timezone: string;
  currency: string;
  is_demo: boolean;
}

const EMPTY: Partial<Brand> = {
  name: "",
  industry: "",
  website: "",
  social_profiles: [],
  products: "",
  services: "",
  offers: "",
  audience: "",
  country: "مصر",
  goals: "",
  languages: "ar",
  brand_voice: "",
  prohibited_claims: "",
  positioning: "",
  value_proposition: "",
  timezone: "Africa/Cairo",
  currency: "EGP",
};

const PLATFORMS_LIST = [
  { id: "facebook", name: "Facebook Page", icon: "📘", placeholder: "https://facebook.com/mybrand" },
  { id: "instagram", name: "Instagram Profile", icon: "📸", placeholder: "https://instagram.com/mybrand" },
  { id: "tiktok", name: "TikTok Account", icon: "🎵", placeholder: "https://tiktok.com/@mybrand" },
  { id: "x", name: "X (Twitter)", icon: "🐦", placeholder: "https://x.com/mybrand" },
  { id: "telegram", name: "Telegram Channel", icon: "✈️", placeholder: "https://t.me/mybrand" },
  { id: "youtube", name: "YouTube Channel", icon: "▶️", placeholder: "https://youtube.com/@mybrand" },
  { id: "linkedin", name: "LinkedIn Company", icon: "💼", placeholder: "https://linkedin.com/company/mybrand" },
];

export default function BrandsPage() {
  const { t, lang } = useI18n();
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<Partial<Brand> | null>(null);
  const [activeTab, setActiveTab] = useState<"info" | "social" | "voice">("info");
  const [socialInputs, setSocialInputs] = useState<Record<string, { url: string; followers: string }>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setBrands(await api.get("/brands"));
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (b: Brand | Partial<Brand>) => {
    setEditing({ ...b });
    setActiveTab("info");
    const initialSocials: Record<string, { url: string; followers: string }> = {};
    for (const p of PLATFORMS_LIST) {
      const match = (b.social_profiles || []).find((sp) => sp.platform === p.id);
      initialSocials[p.id] = {
        url: match?.url || "",
        followers: match?.followers_count ? String(match.followers_count) : "",
      };
    }
    setSocialInputs(initialSocials);
    setErr("");
  };

  const save = async () => {
    if (!editing?.name?.trim()) {
      setErr(t("brandName") + " مطلوب");
      return;
    }
    setBusy(true);
    setErr("");

    const profiles: SocialProfile[] = [];
    for (const [plt, data] of Object.entries(socialInputs)) {
      if (data.url && data.url.trim()) {
        profiles.push({
          platform: plt,
          url: data.url.trim(),
          followers_count: data.followers ? parseInt(data.followers.replace(/,/g, ""), 10) || null : null,
        });
      }
    }

    const payload = {
      ...editing,
      social_profiles: profiles,
    };

    try {
      if (editing.id) await api.put(`/brands/${editing.id}`, payload);
      else await api.post("/brands", payload);
      setEditing(null);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const del = async (id: number) => {
    if (!confirm(t("confirmDelete"))) return;
    try {
      await api.del(`/brands/${id}`);
      await load();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  if (err && !brands) return <ErrorNote message={err} />;
  if (!brands) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("brands")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "إدارة هوية البراند، شخصية المحتوى، وربط صفحات السوشيال ميديا الخاصة بك من مكان واحد"
              : "Manage brand identity, tone of voice, and official social media channels in one place"}
          </p>
        </div>
        <Button onClick={() => openEdit({ ...EMPTY })}>+ {lang === "ar" ? "إضافة براند جديد" : "Add Brand"}</Button>
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-base">🏢</span>
          <div>
            <b>مركز إدارة البراند (SaaS Hub):</b> هنا تحدد بيانات براندك وروابط صفحاتك الرسمية وأرقام المتابعين لتكون المقياس المرجعي (Baseline) لمقارنة أداء وتفوق المنافسين.
          </div>
        </div>
        <Link href="/accounts" className="inline-flex items-center gap-1 font-bold text-brand-700 hover:text-brand-900 bg-white px-3 py-1.5 rounded-lg border border-indigo-200 shadow-xs">
          <span>⚡ ربط النشر التلقائي</span>
          <span>↗</span>
        </Link>
      </div>

      {err && <ErrorNote message={err} />}

      {brands.length === 0 ? (
        <Card>
          <EmptyState text={lang === "ar" ? "لم تقم بإضافة براند بعد. ابدأ بإضافة بيانات براندك وصفحاتك الآن." : "No brand profiles yet"} />
        </Card>
      ) : (
        <div className="grid gap-6">
          {brands.map((b) => {
            const totalFollowers = (b.social_profiles || []).reduce((acc, p) => acc + (p.followers_count || 0), 0);
            const liveAccounts = b.connected_accounts || [];

            return (
              <Card key={b.id} className="overflow-hidden p-0 border border-slate-200 shadow-xs">
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-5 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">✨</span>
                        <h2 className="text-lg font-black">{b.name}</h2>
                        {b.is_demo && <Badge tone="amber">{t("demo")}</Badge>}
                        {b.industry && <Badge tone="blue">{b.industry}</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                        {b.website && (
                          <a href={b.website} target="_blank" rel="noreferrer" className="hover:text-white underline" dir="ltr">
                            🔗 {b.website}
                          </a>
                        )}
                        {b.country && <span>📍 {b.country}</span>}
                        {b.currency && <span>💰 {b.currency} · {b.timezone}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button variant="ghost" className="!bg-white/10 !text-white hover:!bg-white/20" onClick={() => openEdit(b)}>
                        ✏️ {t("edit")}
                      </Button>
                      <Button variant="danger" onClick={() => del(b.id)}>
                        {t("delete")}
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="p-5 grid gap-5 lg:grid-cols-12 bg-white">
                  <div className="lg:col-span-6 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                        <span>📱</span>
                        <span>صفحات وحسابات البراند الرسمية</span>
                      </h3>
                      {totalFollowers > 0 && (
                        <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {totalFollowers.toLocaleString()} إجمالي المتابعين
                        </span>
                      )}
                    </div>

                    {(!b.social_profiles || b.social_profiles.length === 0) ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                        لم تقم بإضافة روابط صفحات البراند بعد. اضغط على <b>تعديل</b> لإضافة حساباتك لتفعيل المقارنة مع المنافسين.
                      </div>
                    ) : (
                      <div className="grid gap-2">
                        {b.social_profiles.map((p, pi) => {
                          const pltInfo = PLATFORMS_LIST.find((item) => item.id === p.platform);
                          const liveConnected = liveAccounts.find((a) => a.platform === p.platform && a.status === "connected");

                          return (
                            <div key={pi} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs hover:bg-slate-50 transition">
                              <div className="flex items-center gap-2">
                                <span className="text-base">{pltInfo?.icon || "🌐"}</span>
                                <div>
                                  <a href={p.url} target="_blank" rel="noreferrer" className="font-bold text-slate-900 hover:text-brand-600 underline">
                                    {pltInfo?.name || p.platform}
                                  </a>
                                  <div className="text-[11px] text-slate-400 truncate max-w-[200px]" dir="ltr">
                                    {p.url}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {p.followers_count ? (
                                  <Badge tone="green">{p.followers_count.toLocaleString()} متابع</Badge>
                                ) : (
                                  <Badge tone="gray">لم يحدد</Badge>
                                )}
                                {liveConnected ? (
                                  <Badge tone="green">🟢 نشر تلقائي نشط</Badge>
                                ) : (
                                  <Link href="/accounts" className="text-[11px] font-bold text-brand-600 hover:text-brand-800 underline">
                                    ربط النشر
                                  </Link>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="pt-2">
                      <Button variant="soft" className="w-full text-xs" onClick={() => { openEdit(b); setActiveTab("social"); }}>
                        + تعديل وإضافة صفحات البراند
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-6 space-y-3">
                    <div className="border-b border-slate-100 pb-2">
                      <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                        <span>🎯</span>
                        <span>الهوية والاستراتيجية التسويقية</span>
                      </h3>
                    </div>

                    <div className="space-y-2 text-xs">
                      {b.value_proposition && (
                        <div className="rounded-lg bg-indigo-50/50 p-2.5 border border-indigo-100">
                          <span className="font-bold text-indigo-950 block mb-0.5">💎 القيمة التنافسية (Value Proposition):</span>
                          <span className="text-slate-700 leading-relaxed">{b.value_proposition}</span>
                        </div>
                      )}

                      {b.brand_voice && (
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                          <span className="font-bold text-slate-800 block mb-0.5">🗣️ نبرة صوت المحتوى (Brand Voice):</span>
                          <span className="text-slate-600">{b.brand_voice}</span>
                        </div>
                      )}

                      {b.audience && (
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                          <span className="font-bold text-slate-800 block mb-0.5">👥 الجمهور المستهدف (Target Audience):</span>
                          <span className="text-slate-600">{b.audience}</span>
                        </div>
                      )}

                      {b.offers && (
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                          <span className="font-bold text-slate-800 block mb-0.5">🎁 العروض والمنتجات المميزة:</span>
                          <span className="text-slate-600">{b.offers}</span>
                        </div>
                      )}

                      {b.positioning && (
                        <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                          <span className="font-bold text-slate-800 block mb-0.5">📍 التموضع في السوق (Positioning):</span>
                          <span className="text-slate-600">{b.positioning}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? `تعديل براند: ${editing.name || ""}` : "إضافة براند جديد"} wide>
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1 text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => setActiveTab("info")}
                className={`py-2 rounded-lg transition ${
                  activeTab === "info" ? "bg-white text-brand-700 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                🏢 البيانات الأساسية
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("social")}
                className={`py-2 rounded-lg transition ${
                  activeTab === "social" ? "bg-white text-indigo-700 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                📱 صفحات السوشيال والمتابعين
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("voice")}
                className={`py-2 rounded-lg transition ${
                  activeTab === "voice" ? "bg-white text-emerald-700 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                🎯 نبرة الصوت والاستراتيجية
              </button>
            </div>

            {activeTab === "info" && (
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("brandName")}>
                  <Input value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="مثال: متجر سوليمان للأزياء" />
                </Field>
                <Field label={t("industry")}>
                  <Input value={editing.industry || ""} onChange={(e) => setEditing({ ...editing, industry: e.target.value })} placeholder="مثال: أزياء وملابس رجالي" />
                </Field>
                <Field label={t("website")}>
                  <Input dir="ltr" value={editing.website || ""} onChange={(e) => setEditing({ ...editing, website: e.target.value })} placeholder="https://mybrand.com" />
                </Field>
                <Field label={t("country")}>
                  <Input value={editing.country || ""} onChange={(e) => setEditing({ ...editing, country: e.target.value })} placeholder="مثال: مصر، السعودية" />
                </Field>
                <Field label={t("currency")}>
                  <Input value={editing.currency || ""} onChange={(e) => setEditing({ ...editing, currency: e.target.value })} placeholder="EGP / SAR / USD" />
                </Field>
                <Field label="المنطقة الزمنية (Timezone)">
                  <Input dir="ltr" value={editing.timezone || ""} onChange={(e) => setEditing({ ...editing, timezone: e.target.value })} placeholder="Africa/Cairo" />
                </Field>
                <div className="md:col-span-2">
                  <Field label={t("products")}>
                    <Textarea rows={2} value={editing.products || ""} onChange={(e) => setEditing({ ...editing, products: e.target.value })} placeholder="أهم المنتجات والخدمات التي يقدمها البراند..." />
                  </Field>
                </div>
              </div>
            )}

            {activeTab === "social" && (
              <div className="space-y-3">
                <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 text-xs text-blue-900">
                  💡 أضف روابط صفحات براندك الرسمية وعدد المتابعين الحالي لتستخدم كـ <b>مستوى مرجعي (Baseline)</b> لمقارنة أداء وتفوق المنافسين عليها تلقائياً.
                </div>

                <div className="grid gap-3 max-h-[380px] overflow-y-auto pr-1">
                  {PLATFORMS_LIST.map((p) => (
                    <div key={p.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
                      <div className="md:col-span-3 flex items-center gap-1.5 font-bold text-xs text-slate-800">
                        <span>{p.icon}</span>
                        <span>{p.name}</span>
                      </div>
                      <div className="md:col-span-6">
                        <Input
                          dir="ltr"
                          placeholder={p.placeholder}
                          value={socialInputs[p.id]?.url || ""}
                          onChange={(e) =>
                            setSocialInputs({
                              ...socialInputs,
                              [p.id]: { ...(socialInputs[p.id] || { followers: "" }), url: e.target.value },
                            })
                          }
                        />
                      </div>
                      <div className="md:col-span-3">
                        <Input
                          dir="ltr"
                          placeholder="المتابعين (e.g. 25000)"
                          value={socialInputs[p.id]?.followers || ""}
                          onChange={(e) =>
                            setSocialInputs({
                              ...socialInputs,
                              [p.id]: { ...(socialInputs[p.id] || { url: "" }), followers: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "voice" && (
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={t("brandVoice")}>
                  <Textarea rows={3} value={editing.brand_voice || ""} onChange={(e) => setEditing({ ...editing, brand_voice: e.target.value })} placeholder="مثال: ودود، حماسي، احترافي، يركز على الجودة والأناقة..." />
                </Field>
                <Field label={t("audience")}>
                  <Textarea rows={3} value={editing.audience || ""} onChange={(e) => setEditing({ ...editing, audience: e.target.value })} placeholder="مثال: الشباب من سن 20 إلى 40 المهتمين بالأزياء والموضة العصرية..." />
                </Field>
                <Field label={t("valueProp")}>
                  <Textarea rows={3} value={editing.value_proposition || ""} onChange={(e) => setEditing({ ...editing, value_proposition: e.target.value })} placeholder="ما الذي يميزك عن المنافسين؟ (مثال: أقمشة مستوردة بأسعار مصنعية وتوصيل فوري)..." />
                </Field>
                <Field label={t("positioning")}>
                  <Textarea rows={3} value={editing.positioning || ""} onChange={(e) => setEditing({ ...editing, positioning: e.target.value })} placeholder="التموضع الذهني للبراند أمام العميل..." />
                </Field>
                <div className="md:col-span-2">
                  <Field label={t("offers")}>
                    <Textarea rows={2} value={editing.offers || ""} onChange={(e) => setEditing({ ...editing, offers: e.target.value })} placeholder="العروض والخصومات الحالية..." />
                  </Field>
                </div>
              </div>
            )}

            {err && <ErrorNote message={err} />}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                {t("cancel")}
              </Button>
              <Button onClick={save} disabled={busy}>
                {busy ? t("loading") : t("save")}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
