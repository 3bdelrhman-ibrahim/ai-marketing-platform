"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { Badge, Button, Card, EmptyState, ErrorNote, Field, Input, Modal, Spinner, StatusBadge } from "@/components/ui";

interface AccountPlatform {
  platform: string;
  name: string;
  status: string;
  adapter: string;
  display_name: string;
  connected_at: string | null;
  account_id: number | null;
  note: string;
  requirements?: string[];
  requires?: string;
}

export default function AccountsPage() {
  const { t, lang } = useI18n();
  const [accounts, setAccounts] = useState<AccountPlatform[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [connectModal, setConnectModal] = useState<AccountPlatform | null>(null);
  const [connMode, setConnMode] = useState<"real" | "simulated">("real");

  const [displayName, setDisplayName] = useState("");
  const [creds, setCreds] = useState<{
    page_access_token?: string;
    page_id?: string;
    bot_token?: string;
    chat_id?: string;
    webhook_url?: string;
    secret_key?: string;
    bearer_token?: string;
  }>({});

  const [testingId, setTestingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const data = await api.get<AccountPlatform[]>("/accounts");
      setAccounts(data);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const openConnectModal = (acc: AccountPlatform) => {
    setConnectModal(acc);
    setConnMode(acc.platform === "webhook" || acc.platform === "telegram" ? "real" : "real");
    setDisplayName(acc.name);
    setCreds({});
    setErr("");
  };

  const handleConnect = async () => {
    if (!connectModal) return;
    setBusy(true);
    setErr("");
    setSuccessMsg("");

    try {
      const payload: any = {
        platform: connectModal.platform,
        display_name: displayName || connectModal.name,
        adapter: connMode,
        credentials: connMode === "real" ? creds : {},
      };

      const res = await api.post("/accounts/connect", payload);
      setSuccessMsg(res.message || res.warning || "تم ربط الحساب بنجاح!");
      setConnectModal(null);
      await loadAccounts();
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async (accId: number) => {
    setTestingId(accId);
    setErr("");
    try {
      const res = await api.post(`/accounts/${accId}/test`);
      if (res.ok) {
        alert(`✓ ${res.message}`);
      } else {
        setErr(res.message);
      }
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setTestingId(null);
    }
  };

  const handleDisconnect = async (accountId: number) => {
    if (!confirm(t("confirmDelete"))) return;
    try {
      await api.del(`/accounts/${accountId}`);
      await loadAccounts();
    } catch (e: any) {
      setErr(e.message || String(e));
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold">{t("accounts")}</h1>
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "ربط وإدارة حساباتك الاجتماعية للنشر الحقيقي المباشر (Official APIs & Webhooks) أو التجربة بالمحاكاة"
              : "Connect and manage your social accounts for real live publishing or local simulation"}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 leading-relaxed space-y-1">
        <div className="font-bold text-sm">⚡ النشر المباشر الحقيقي (Live Publishing Architecture):</div>
        <div>
          يدعم النظام الآن **النشر الحقيقي المباشر** على حساباتك وصفحاتك عبر واجهات برمجة التطبيقات الرسمية:
          <span className="font-semibold text-slate-800"> Meta Graph API (فيسبوك وإنستغرام)</span>،
          <span className="font-semibold text-slate-800"> بوتات تيليجرام (نشر فوري ومجاني للقنوات)</span>،
          و<span className="font-semibold text-slate-800">الويب هوك الموحد (Zapier / Make / Buffer)</span>.
          كما يمكنك استخدام وضع **المحاكاة (Simulated)** في أي وقت للاختبار المحلي بدون أي مفاتيح.
        </div>
      </div>

      {successMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 shadow-sm">
          <span>✨ {successMsg}</span>
          <button onClick={() => setSuccessMsg("")} className="text-emerald-700 hover:text-emerald-900">✕</button>
        </div>
      )}

      {err && <ErrorNote message={err} />}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {accounts.map((acc) => {
          const isConnected = acc.status === "simulated" || acc.status === "connected";
          const isReal = acc.adapter === "real";

          return (
            <Card
              key={acc.platform}
              className="flex flex-col justify-between"
              title={
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-900">{acc.name}</span>
                  {isReal ? (
                    <Badge tone="green">🟢 مباشر (Live)</Badge>
                  ) : isConnected ? (
                    <Badge tone="violet">🟣 محاكاة</Badge>
                  ) : (
                    <StatusBadge status="not_configured" />
                  )}
                </div>
              }
            >
              <div className="space-y-3">
                {isConnected ? (
                  <div className={`rounded-xl border p-3 text-xs ${isReal ? "bg-emerald-50 border-emerald-200 text-emerald-950" : "bg-purple-50 border-purple-200 text-purple-950"}`}>
                    <div className="font-bold flex items-center justify-between">
                      <span>{isReal ? "✓ متصل بنجاح (نشر حقيقي)" : "✓ متصل (محاكاة محلية)"}</span>
                      <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-slate-200">
                        {acc.adapter}
                      </span>
                    </div>
                    <div className="mt-1.5 text-slate-800 font-semibold">{acc.display_name}</div>
                    {acc.connected_at && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        تاريخ الربط: {new Date(acc.connected_at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en")}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-500">
                    غير متصل حالياً
                  </div>
                )}

                <p className="text-xs text-slate-600 leading-relaxed">{acc.note}</p>

                {acc.requires && (
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 text-[11px] text-slate-600">
                    <span className="font-bold text-slate-800">المتطلبات: </span>
                    <span>{acc.requires}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3 flex flex-wrap items-center justify-end gap-2">
                {isConnected && acc.account_id ? (
                  <>
                    <Button
                      variant="soft"
                      onClick={() => handleTestConnection(acc.account_id!)}
                      disabled={testingId === acc.account_id}
                      className="text-xs !py-1"
                    >
                      {testingId === acc.account_id ? "جاري الفحص..." : "🔌 فحص الاتصال"}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => handleDisconnect(acc.account_id!)}
                      className="text-xs !py-1"
                    >
                      {t("disconnect")}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    onClick={() => openConnectModal(acc)}
                    className="text-xs !py-1"
                  >
                    🔗 ربط الحساب
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={!!connectModal}
        onClose={() => setConnectModal(null)}
        title={`ربط منصة: ${connectModal?.name}`}
        wide
      >
        {connectModal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-bold text-slate-600">
              <button
                type="button"
                onClick={() => setConnMode("real")}
                className={`py-2 rounded-lg transition ${
                  connMode === "real" ? "bg-white text-emerald-700 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                🟢 ربط حقيقي مباشر (Live API / Webhook)
              </button>
              <button
                type="button"
                onClick={() => setConnMode("simulated")}
                className={`py-2 rounded-lg transition ${
                  connMode === "simulated" ? "bg-white text-purple-700 shadow-sm font-extrabold" : "hover:text-slate-900"
                }`}
              >
                🟣 محاكاة تجريبية (Simulated Testing)
              </button>
            </div>

            <Field label="اسم الحساب المعروض">
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={`مثال: صفحة ${connectModal.name} الرسمية`}
              />
            </Field>

            {connMode === "real" ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3 text-xs">
                <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <span>🔑</span>
                  <span>بيانات الاتصال ومفاتيح واجهة البرمجة (Credentials):</span>
                </div>

                {connectModal.platform === "facebook" && (
                  <>
                    <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 text-[11px] text-blue-900 leading-relaxed">
                      💡 يمكنك استخراج <b>Page ID</b> و <b>Page Access Token</b> خلال دقيقة واحدة عبر أداة{" "}
                      <a
                        href="https://developers.facebook.com/tools/explorer/"
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline text-blue-700 hover:text-blue-900"
                      >
                        Meta Graph API Explorer ↗
                      </a>{" "}
                      عبر اختيار صفحتك وتحديد أذونات: <code className="font-mono bg-blue-100 px-1 rounded">pages_manage_posts</code> و <code className="font-mono bg-blue-100 px-1 rounded">pages_read_engagement</code>.
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Facebook Page ID:</label>
                      <Input
                        dir="ltr"
                        value={creds.page_id || ""}
                        onChange={(e) => setCreds({ ...creds, page_id: e.target.value })}
                        placeholder="e.g. 109283746501928"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Page Access Token:</label>
                      <Input
                        type="password"
                        dir="ltr"
                        value={creds.page_access_token || ""}
                        onChange={(e) => setCreds({ ...creds, page_access_token: e.target.value })}
                        placeholder="EAAB..."
                      />
                    </div>
                  </>
                )}

                {connectModal.platform === "instagram" && (
                  <>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Instagram Account ID:</label>
                      <Input
                        dir="ltr"
                        value={creds.page_id || ""}
                        onChange={(e) => setCreds({ ...creds, page_id: e.target.value })}
                        placeholder="e.g. 17841400000000000"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Meta Access Token:</label>
                      <Input
                        type="password"
                        dir="ltr"
                        value={creds.page_access_token || ""}
                        onChange={(e) => setCreds({ ...creds, page_access_token: e.target.value })}
                        placeholder="EAAB..."
                      />
                    </div>
                  </>
                )}

                {connectModal.platform === "telegram" && (
                  <>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Telegram Bot Token (من @BotFather):</label>
                      <Input
                        type="password"
                        dir="ltr"
                        value={creds.bot_token || ""}
                        onChange={(e) => setCreds({ ...creds, bot_token: e.target.value })}
                        placeholder="123456789:AAH..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Channel @Username أو Chat ID:</label>
                      <Input
                        dir="ltr"
                        value={creds.chat_id || ""}
                        onChange={(e) => setCreds({ ...creds, chat_id: e.target.value })}
                        placeholder="@my_channel_name أو -100123456789"
                      />
                      <span className="mt-1 block text-[11px] text-slate-500">
                        تأكد من إضافة البوت كأدمن (Administrator) في القناة بصلاحية نشر الرسائل (Post Messages).
                      </span>
                    </div>
                  </>
                )}

                {(connectModal.platform === "webhook" || !["facebook", "instagram", "telegram", "x"].includes(connectModal.platform)) && (
                  <>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Webhook URL (Zapier / Make / Buffer / Automation):</label>
                      <Input
                        dir="ltr"
                        value={creds.webhook_url || ""}
                        onChange={(e) => setCreds({ ...creds, webhook_url: e.target.value })}
                        placeholder="https://hooks.zapier.com/hooks/catch/..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">Secret Key (اختياري للتحقق):</label>
                      <Input
                        type="password"
                        dir="ltr"
                        value={creds.secret_key || ""}
                        onChange={(e) => setCreds({ ...creds, secret_key: e.target.value })}
                        placeholder="Secret header key..."
                      />
                    </div>
                  </>
                )}

                {connectModal.platform === "x" && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">X (Twitter) Bearer Token / API Token:</label>
                    <Input
                      type="password"
                      dir="ltr"
                      value={creds.bearer_token || ""}
                      onChange={(e) => setCreds({ ...creds, bearer_token: e.target.value })}
                      placeholder="AAAAAAAAAAAAAAAAAAAA..."
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 text-xs text-purple-950 space-y-1">
                <div className="font-bold">🟣 وضع المحاكاة التجريبي:</div>
                <p>
                  يتيح لك اختبار جدولة المنشورات ودورة النشر التلقائي عبر مجدول APScheduler محلياً بدون إرسال طلبات حقيقية للمنصات وبدون تكلفة.
                </p>
              </div>
            )}

            {err && <ErrorNote message={err} />}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="ghost" onClick={() => setConnectModal(null)}>{t("cancel")}</Button>
              <Button onClick={handleConnect} disabled={busy}>
                {busy ? "جاري الفحص والحفظ..." : connMode === "real" ? "🔌 فحص وربط الحساب الحقيقي" : "🟣 تفعيل المحاكاة"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
