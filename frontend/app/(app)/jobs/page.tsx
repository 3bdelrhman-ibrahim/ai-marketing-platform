"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Select, Spinner, StatusBadge } from "@/components/ui";

interface PublishingJob {
  id: number;
  content_item_id: number;
  platform: string;
  adapter: string;
  scheduled_at: string;
  status: string;
  attempts: number;
  max_attempts: number;
  last_error?: string;
  published_at?: string;
  result_url?: string;
  is_simulated: boolean;
}

interface MediaJob {
  id: number;
  kind: string;
  provider: string;
  status: string;
  error?: string;
  asset_id?: number;
  created_at: string;
}

interface LogEntry {
  id: number;
  job_type: string;
  ref_id?: number;
  status: string;
  message: string;
  created_at: string;
}

export default function JobsPage() {
  const { t, lang } = useI18n();
  const [publishing, setPublishing] = useState<PublishingJob[]>([]);
  const [media, setMedia] = useState<MediaJob[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [logFilter, setLogFilter] = useState("");

  const loadData = useCallback(async () => {
    setErr("");
    try {
      const [allJobs, logEntries] = await Promise.all([
        api.get<{ publishing: PublishingJob[]; media: MediaJob[] }>("/jobs"),
        api.get<LogEntry[]>(`/jobs/logs${logFilter ? `?job_type=${logFilter}` : ""}`),
      ]);
      setPublishing(allJobs.publishing || []);
      setMedia(allJobs.media || []);
      setLogs(logEntries || []);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [logFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRetryPublishing = async (id: number) => {
    try {
      await api.post(`/calendar/jobs/${id}/retry`);
      alert("تمت إعادة جدولة المهمة بنجاح!");
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold">{t("jobs")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "مراقبة مهام الجدولة، سجلات النشر والمحاكاة، وتوليد الوسائط الخلفية"
              : "Background tasks, scheduler monitoring, publishing history, and logs"}
          </p>
        </div>
        <Button variant="ghost" onClick={loadData}>
          🔄 {t("refresh")}
        </Button>
      </div>

      {err && <ErrorNote message={err} />}

      <Card title={`${t("publishingJobs")} (${publishing.length})`}>
        {publishing.length === 0 ? (
          <EmptyState text="لا توجد مهام نشر مسجلة" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="p-2 text-start">#</th>
                  <th className="p-2 text-start">المنصة</th>
                  <th className="p-2 text-start">المحول</th>
                  <th className="p-2 text-start">الموعد</th>
                  <th className="p-2 text-start">الحالة</th>
                  <th className="p-2 text-start">محاولات</th>
                  <th className="p-2 text-start">النتيجة / الرابط</th>
                  <th className="p-2 text-start">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {publishing.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50">
                    <td className="p-2 font-mono">{j.id}</td>
                    <td className="p-2"><Badge tone="blue">{j.platform}</Badge></td>
                    <td className="p-2">
                      <Badge tone={j.is_simulated ? "violet" : "slate"}>
                        {j.is_simulated ? "محاكاة" : j.adapter}
                      </Badge>
                    </td>
                    <td className="p-2 whitespace-nowrap text-slate-600">
                      {new Date(j.scheduled_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}
                    </td>
                    <td className="p-2"><StatusBadge status={j.status} /></td>
                    <td className="p-2">{j.attempts} / {j.max_attempts}</td>
                    <td className="p-2 max-w-xs truncate">
                      {j.last_error ? (
                        <span className="text-red-600">{j.last_error}</span>
                      ) : j.result_url ? (
                        <span className="font-mono text-brand-600" dir="ltr">{j.result_url}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-2">
                      {j.status === "failed" && (
                        <Button variant="soft" onClick={() => handleRetryPublishing(j.id)}>
                          {t("retryBtn")}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`${t("mediaJobs")} (${media.length})`}>
        {media.length === 0 ? (
          <EmptyState text="لا توجد مهام وسائط" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="p-2 text-start">#</th>
                  <th className="p-2 text-start">النوع</th>
                  <th className="p-2 text-start">المزود</th>
                  <th className="p-2 text-start">الحالة</th>
                  <th className="p-2 text-start">التاريخ</th>
                  <th className="p-2 text-start">الملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {media.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="p-2 font-mono">{m.id}</td>
                    <td className="p-2"><Badge tone={m.kind === "video" ? "violet" : "blue"}>{m.kind}</Badge></td>
                    <td className="p-2 font-semibold">{m.provider}</td>
                    <td className="p-2"><StatusBadge status={m.status} /></td>
                    <td className="p-2 whitespace-nowrap text-slate-500">
                      {new Date(m.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en")}
                    </td>
                    <td className="p-2 max-w-xs truncate text-red-600">
                      {m.error || (m.asset_id ? `✓ تم الحفظ برقم أصل #${m.asset_id}` : "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title={t("jobLogs")}
        actions={
          <Select
            value={logFilter}
            onChange={(e) => setLogFilter(e.target.value)}
            className="!w-40 text-xs"
          >
            <option value="">{t("all")} السجلات</option>
            <option value="publishing">النشر (Publishing)</option>
            <option value="media">الوسائط (Media)</option>
            <option value="scheduler">المجدول (Scheduler)</option>
          </Select>
        }
      >
        {logs.length === 0 ? (
          <EmptyState text="لا توجد سجلات بعد" />
        ) : (
          <div className="max-h-80 overflow-y-auto space-y-1.5 font-mono text-xs">
            {logs.map((l) => (
              <div key={l.id} className="rounded bg-slate-50 border border-slate-100 p-2 flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">
                      {new Date(l.created_at).toLocaleTimeString(lang === "ar" ? "ar-EG" : "en")}
                    </span>
                    <Badge tone="slate">{l.job_type}</Badge>
                    <StatusBadge status={l.status} />
                  </div>
                  <div className="mt-1 text-slate-700 font-sans text-xs">{l.message}</div>
                </div>
                {l.ref_id && <span className="text-[11px] text-slate-400">ref: #{l.ref_id}</span>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
