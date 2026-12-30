"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Select, SourceBadge, Spinner, StatusBadge, Textarea } from "@/components/ui";

interface ContentItem {
  id: number;
  platform: string;
  status: string;
  topic: string;
  hook: string;
  caption: string;
  cta: string;
  hashtags: string[];
  objective?: string;
  format?: string;
  scheduled_at: string | null;
  source: string;
  is_simulated: boolean;
  publishing_job?: {
    id: number;
    status: string;
    attempts: number;
    last_error?: string;
    is_simulated: boolean;
    result_url?: string;
  } | null;
}

export default function CalendarPage() {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const [filterPlatform, setFilterPlatform] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const [editItem, setEditItem] = useState<Partial<ContentItem> | null>(null);
  const [newItemModal, setNewItemModal] = useState(false);
  const [scheduleItem, setScheduleItem] = useState<ContentItem | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");
  const [jobModal, setJobModal] = useState<any | null>(null);

  const [form, setForm] = useState({
    platform: "instagram",
    topic: "",
    hook: "",
    caption: "",
    cta: "",
    hashtags: "",
    scheduled_at: "",
    status: "draft",
  });

  const loadCalendar = useCallback(async () => {
    setErr("");
    try {
      const q = new URLSearchParams();
      if (filterPlatform) q.set("platform", filterPlatform);
      if (filterStatus) q.set("status", filterStatus);
      const data = await api.get<ContentItem[]>(`/calendar?${q}`);
      setItems(data);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [filterPlatform, filterStatus]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const handleCreate = async () => {
    if (!form.caption.trim()) {
      setErr(t("caption") + " مطلوب");
      return;
    }
    try {
      await api.post("/calendar/items", {
        platform: form.platform,
        topic: form.topic || form.hook || "منشور جديد",
        hook: form.hook,
        caption: form.caption,
        cta: form.cta,
        hashtags: form.hashtags ? form.hashtags.split(/\s+/).filter(Boolean) : [],
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        status: form.status,
      });
      setNewItemModal(false);
      setForm({ platform: "instagram", topic: "", hook: "", caption: "", cta: "", hashtags: "", scheduled_at: "", status: "draft" });
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleSaveEdit = async () => {
    if (!editItem?.id) return;
    try {
      await api.patch(`/calendar/items/${editItem.id}`, {
        platform: editItem.platform,
        topic: editItem.topic,
        hook: editItem.hook,
        caption: editItem.caption,
        cta: editItem.cta,
        hashtags: typeof editItem.hashtags === "string" ? (editItem.hashtags as string).split(/\s+/) : editItem.hashtags,
        scheduled_at: editItem.scheduled_at ? new Date(editItem.scheduled_at).toISOString() : null,
        status: editItem.status,
      });
      setEditItem(null);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm(t("confirmDelete"))) return;
    try {
      await api.del(`/calendar/items/${id}`);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleApprove = async (id: number) => {
    try {
      await api.post(`/calendar/items/${id}/approve`);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleReject = async (id: number) => {
    try {
      await api.post(`/calendar/items/${id}/reject`);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleScheduleSubmit = async () => {
    if (!scheduleItem || !scheduleDate) return;
    try {
      await api.post(`/calendar/items/${scheduleItem.id}/schedule`, {
        scheduled_at: new Date(scheduleDate).toISOString(),
      });
      setScheduleItem(null);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handlePublishNow = async (id: number) => {
    try {
      const res = await api.post(`/calendar/items/${id}/publish-now`);
      setJobModal(res);
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  const handleRetryJob = async (jobId: number) => {
    try {
      await api.post(`/calendar/jobs/${jobId}/retry`);
      alert("تمت إعادة جدولة المهمة بنجاح!");
      await loadCalendar();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("calendar")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar" ? "إدارة مواعيد المنشورات، دورة الاعتماد، والجدولة التلقائية" : "Content scheduling, approval workflow, and simulated publisher"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setNewItemModal(true)}>+ {t("newPost")}</Button>
        </div>
      </div>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-base">🚀</span>
          <div>
            <span className="font-bold">محرك النشر والجدولة الذكي:</span> يدعم النشر المباشر الحقيقي للحسابات المربوطة (Meta Graph API / تيليجرام / Webhooks)، ويوفر وضع المحاكاة الآمنة للاختبار والتجربة.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="green">مجدول APScheduler نشط (كل 30 ثانية)</Badge>
        </div>
      </div>

      {err && <ErrorNote message={err} />}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <Select value={filterPlatform} onChange={(e) => setFilterPlatform(e.target.value)} className="!w-36">
            <option value="">{t("all")} المنصات</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="tiktok">TikTok</option>
            <option value="x">X (Twitter)</option>
            <option value="threads">Threads</option>
          </Select>

          <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="!w-36">
            <option value="">{t("all")} الحالات</option>
            <option value="draft">{t("draft")}</option>
            <option value="pending_approval">{t("pendingApproval")}</option>
            <option value="approved">{t("approved")}</option>
            <option value="scheduled">{t("scheduled")}</option>
            <option value="published">{t("published")}</option>
            <option value="rejected">{t("rejected")}</option>
            <option value="failed">{t("failed")}</option>
          </Select>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1">
          <button
            onClick={() => setViewMode("list")}
            className={`rounded px-2.5 py-1 text-xs font-semibold ${viewMode === "list" ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-50"}`}
          >
            📋 قائمة
          </button>
          <button
            onClick={() => setViewMode("grid")}
            className={`rounded px-2.5 py-1 text-xs font-semibold ${viewMode === "grid" ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-50"}`}
          >
            ▦ شبكة
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <Card><EmptyState text={lang === "ar" ? "لا توجد منشورات مجدولة حالياً" : "No content scheduled yet"} /></Card>
      ) : viewMode === "list" ? (
        <div className="space-y-3">
          {items.map((it) => (
            <Card key={it.id} className="hover:border-slate-300 transition">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{it.platform}</Badge>
                    <StatusBadge status={it.status} />
                    <SourceBadge source={it.source} />
                    {it.status === "published" && (!it.is_simulated ? (
                      <Badge tone="green">🟢 مباشر (Live)</Badge>
                    ) : (
                      <Badge tone="violet">{t("simulated")}</Badge>
                    ))}
                    {it.scheduled_at && (
                      <span className="text-xs text-slate-500 font-semibold">
                        📅 {new Date(it.scheduled_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}
                      </span>
                    )}
                  </div>
                  <h3 className="font-extrabold text-slate-900 text-sm mt-1">{it.topic || it.hook}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <Button variant="ghost" onClick={() => setEditItem(it)}>{t("edit")}</Button>
                  {it.status !== "approved" && it.status !== "published" && (
                    <Button variant="soft" onClick={() => handleApprove(it.id)}>{t("approve")}</Button>
                  )}
                  {it.status !== "rejected" && it.status !== "published" && (
                    <Button variant="ghost" onClick={() => handleReject(it.id)}>{t("reject")}</Button>
                  )}
                  {it.status !== "published" && (
                    <Button
                      variant="soft"
                      onClick={() => {
                        setScheduleItem(it);
                        const d = it.scheduled_at ? new Date(it.scheduled_at) : new Date(Date.now() + 3600000);
                        setScheduleDate(d.toISOString().slice(0, 16));
                      }}
                    >
                      🕒 {t("schedule")}
                    </Button>
                  )}
                  {it.status !== "published" && (
                    <Button variant="primary" onClick={() => handlePublishNow(it.id)}>
                      🚀 {t("publishNow")}
                    </Button>
                  )}
                  {it.publishing_job && it.publishing_job.status === "failed" && (
                    <Button variant="danger" onClick={() => handleRetryJob(it.publishing_job!.id)}>
                      {t("retryBtn")}
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => handleDelete(it.id)}>{t("delete")}</Button>
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">{it.caption}</p>

              {it.cta && (
                <div className="mt-2 text-xs font-semibold text-emerald-700">
                  👉 CTA: {it.cta}
                </div>
              )}

              {it.hashtags && it.hashtags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-brand-600">
                  {it.hashtags.map((h, i) => <span key={i}>{h.startsWith("#") ? h : `#${h}`}</span>)}
                </div>
              )}

              {it.publishing_job && (
                <div className="mt-3 rounded border border-slate-100 bg-slate-50 p-2 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 font-mono">Job #{it.publishing_job.id}</span>
                    <StatusBadge status={it.publishing_job.status} />
                    <span className="text-[11px] text-slate-500">محاولات: {it.publishing_job.attempts}</span>
                    {it.publishing_job.last_error && <span className="text-red-600 truncate max-w-xs">{it.publishing_job.last_error}</span>}
                  </div>
                  {it.publishing_job.result_url && (
                    <span className="font-mono text-[11px] text-brand-600">{it.publishing_job.result_url}</span>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <Card key={it.id} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1 text-xs">
                  <Badge tone="blue">{it.platform}</Badge>
                  <StatusBadge status={it.status} />
                </div>
                <div className="mt-2 font-bold text-slate-900 text-sm line-clamp-1">{it.topic || it.hook}</div>
                <p className="mt-1 text-xs text-slate-600 line-clamp-3">{it.caption}</p>
                {it.scheduled_at && (
                  <div className="mt-2 text-[11px] text-slate-400">
                    🕒 {new Date(it.scheduled_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}
                  </div>
                )}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-2 flex items-center justify-between">
                <Button variant="ghost" onClick={() => setEditItem(it)}>{t("edit")}</Button>
                {it.status !== "published" && (
                  <Button variant="soft" onClick={() => handlePublishNow(it.id)}>🚀 {t("publishNow")}</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={newItemModal} onClose={() => setNewItemModal(false)} title={t("newPost")} wide>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("platform")}>
              <Select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="telegram">Telegram Channel</option>
                <option value="webhook">Webhook / Zapier</option>
                <option value="tiktok">TikTok</option>
                <option value="x">X</option>
                <option value="threads">Threads</option>
              </Select>
            </Field>
            <Field label={t("status")}>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="draft">{t("draft")}</option>
                <option value="approved">{t("approved")}</option>
                <option value="scheduled">{t("scheduled")}</option>
              </Select>
            </Field>
            <Field label={t("date")}>
              <Input type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
            </Field>
          </div>
          <Field label={t("topic")}>
            <Input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="موضوع المنشور" />
          </Field>
          <Field label={t("hook")}>
            <Input value={form.hook} onChange={(e) => setForm({ ...form, hook: e.target.value })} placeholder="الخطاف الجذاب في أول سطر" />
          </Field>
          <Field label={t("caption")}>
            <Textarea rows={4} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} placeholder="نص المنشور الكامل..." />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("cta")}>
              <Input value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} />
            </Field>
            <Field label={t("hashtags")}>
              <Input value={form.hashtags} onChange={(e) => setForm({ ...form, hashtags: e.target.value })} placeholder="#تسويق #ريادة_أعمال" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setNewItemModal(false)}>{t("cancel")}</Button>
            <Button onClick={handleCreate}>{t("save")}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!editItem} onClose={() => setEditItem(null)} title={t("edit")} wide>
        {editItem && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("platform")}>
                <Select value={editItem.platform} onChange={(e) => setEditItem({ ...editItem, platform: e.target.value })}>
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook</option>
                  <option value="tiktok">TikTok</option>
                  <option value="x">X</option>
                  <option value="threads">Threads</option>
                </Select>
              </Field>
              <Field label={t("status")}>
                <Select value={editItem.status} onChange={(e) => setEditItem({ ...editItem, status: e.target.value })}>
                  <option value="draft">{t("draft")}</option>
                  <option value="pending_approval">{t("pendingApproval")}</option>
                  <option value="approved">{t("approved")}</option>
                  <option value="scheduled">{t("scheduled")}</option>
                  <option value="rejected">{t("rejected")}</option>
                </Select>
              </Field>
            </div>
            <Field label={t("topic")}>
              <Input value={editItem.topic || ""} onChange={(e) => setEditItem({ ...editItem, topic: e.target.value })} />
            </Field>
            <Field label={t("hook")}>
              <Input value={editItem.hook || ""} onChange={(e) => setEditItem({ ...editItem, hook: e.target.value })} />
            </Field>
            <Field label={t("caption")}>
              <Textarea rows={4} value={editItem.caption || ""} onChange={(e) => setEditItem({ ...editItem, caption: e.target.value })} />
            </Field>
            <Field label={t("cta")}>
              <Input value={editItem.cta || ""} onChange={(e) => setEditItem({ ...editItem, cta: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setEditItem(null)}>{t("cancel")}</Button>
              <Button onClick={handleSaveEdit}>{t("save")}</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!scheduleItem} onClose={() => setScheduleItem(null)} title={t("schedule")}>
        <div className="space-y-3">
          <Field label="موعد النشر المحدد">
            <Input type="datetime-local" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
          </Field>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-700 leading-relaxed">
            ℹ️ عند حلول الموعد المحدد، سيقوم المجدول الآلي (APScheduler) بتنفيذ النشر الحقيقي على الحساب المتصل، أو تنفيذ المحاكاة إذا كان الحساب في وضع التجربة.
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setScheduleItem(null)}>{t("cancel")}</Button>
            <Button onClick={handleScheduleSubmit}>{t("schedule")}</Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!jobModal}
        onClose={() => setJobModal(null)}
        title={jobModal?.success ? (jobModal.simulated ? "نتيجة النشر (محاكاة)" : "🎉 تم النشر المباشر بنجاح!") : "⚠️ نتيجة النشر"}
      >
        {jobModal && (
          <div className="space-y-3 text-sm">
            {jobModal.success ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-emerald-950 space-y-2">
                <div className="font-extrabold flex items-center gap-2 text-emerald-800">
                  <span>✓</span>
                  <span>{jobModal.simulated ? "تمت المحاكاة بنجاح (وضع التجربة المحلي)" : "تم النشر الحقيقي بنجاح على صفحتك / حسابك!"}</span>
                </div>
                <div className="text-xs text-emerald-900">{jobModal.message}</div>
                <div className="text-xs text-slate-600">
                  حالة المنشور: <b>{jobModal.item_status}</b> · رقم المهمة: #{jobModal.job_id}
                </div>
                {jobModal.result_url && !jobModal.simulated && (
                  <div className="pt-2 border-t border-emerald-200">
                    <a
                      href={jobModal.result_url}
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
                {jobModal.simulated && jobModal.result_url && (
                  <div className="font-mono text-[11px] text-slate-500" dir="ltr">{jobModal.result_url}</div>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3.5 text-rose-950 space-y-2">
                <div className="font-extrabold text-rose-800 flex items-center gap-2">
                  <span>⚠️</span>
                  <span>تعذر إتمام النشر على المنصة</span>
                </div>
                <div className="text-xs text-rose-900 leading-relaxed font-semibold">
                  {jobModal.message || "حدث خطأ أثناء الاتصال بالمنصة. يرجى مراجعة صلاحيات التوكن وإعدادات الحساب في صفحة الحسابات."}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button onClick={() => setJobModal(null)}>{t("close")}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
