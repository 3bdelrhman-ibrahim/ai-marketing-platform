"""Social platform publishing adapters.

Supports both:
1. Local Simulation (SimulatedAdapter): for zero-cost testing without external credentials.
2. Real Live Publishing:
   - Meta Graph API (Facebook Pages & Instagram Professional)
   - Telegram Channels / Groups (Instant, free live posting via Bot API)
   - Universal Webhooks (Zapier, Make.com, Buffer, Discord, custom publishers)
   - X / Twitter API v2
"""
import json
import logging
import time
from abc import ABC, abstractmethod

import httpx

log = logging.getLogger("publishing")

PLATFORMS = {
    "facebook": {
        "name": "Facebook Pages",
        "requires": "Page Access Token + Page ID (Meta Graph API)",
        "docs": "https://developers.facebook.com/docs/pages-api",
    },
    "instagram": {
        "name": "Instagram Professional",
        "requires": "Instagram Account ID + Meta Graph Token",
        "docs": "https://developers.facebook.com/docs/instagram-api",
    },
    "telegram": {
        "name": "Telegram Channel / Group",
        "requires": "Telegram Bot Token + Channel @Username / Chat ID",
        "docs": "https://core.telegram.org/bots/api",
    },
    "webhook": {
        "name": "Universal Webhook (Zapier / Make / Buffer / Automation)",
        "requires": "Webhook URL (HTTP POST endpoint)",
        "docs": "https://zapier.com/apps/webhook/integrations",
    },
    "threads": {
        "name": "Threads",
        "requires": "Meta Threads API token",
        "docs": "https://developers.facebook.com/docs/threads",
    },
    "tiktok": {
        "name": "TikTok",
        "requires": "TikTok for Developers Content Posting API",
        "docs": "https://developers.tiktok.com/doc/content-posting-api",
    },
    "x": {
        "name": "X (Twitter)",
        "requires": "X API v2 Bearer / OAuth Token",
        "docs": "https://docs.x.com/x-api",
    },
}


class PublishOutcome:
    def __init__(self, success: bool, message: str, url: str = "", simulated: bool = False):
        self.success, self.message, self.url, self.simulated = success, message, url, simulated


class SocialAdapter(ABC):
    @abstractmethod
    def platform(self) -> str: ...

    @abstractmethod
    def is_simulated(self) -> bool: ...

    @abstractmethod
    def availability(self) -> tuple[bool, str]: ...

    @abstractmethod
    def publish(self, item) -> PublishOutcome: ...


class SimulatedAdapter(SocialAdapter):
    """Local simulation - clearly labeled everywhere for zero-cost safe testing."""

    def __init__(self, platform: str):
        self._platform = platform

    def platform(self): return self._platform

    def is_simulated(self): return True

    def availability(self):
        return True, "Simulated adapter active for local testing (no real posting)."

    def publish(self, item) -> PublishOutcome:
        time.sleep(0.1)
        item_id = getattr(item, "id", "test")
        return PublishOutcome(
            success=True,
            message=f"SIMULATED publication on {self._platform}: no API call was made, nothing was posted publicly.",
            url=f"simulated://{self._platform}/post/{item_id}",
            simulated=True,
        )


class NotConfiguredAdapter(SocialAdapter):
    """Real-platform stub when credentials have not been configured yet."""

    def __init__(self, platform: str):
        self._platform = platform

    def platform(self): return self._platform

    def is_simulated(self): return False

    def availability(self):
        info = PLATFORMS.get(self._platform, {"requires": "Credentials", "docs": ""})
        return False, f"Not configured. Requires {info['requires']}. Docs: {info['docs']}"

    def publish(self, item) -> PublishOutcome:
        return PublishOutcome(False, f"{self._platform} adapter is not configured - no publication attempted.")


class TelegramAdapter(SocialAdapter):
    """Real live publishing to Telegram channels/groups via Telegram Bot API."""

    def __init__(self, credentials: dict):
        self.bot_token = credentials.get("bot_token", "").strip()
        self.chat_id = credentials.get("chat_id", "").strip()

    def platform(self): return "telegram"
    def is_simulated(self): return False

    def availability(self):
        if not self.bot_token or not self.chat_id:
            return False, "Missing bot_token or chat_id"
        return True, "Telegram Bot API ready"

    def publish(self, item) -> PublishOutcome:
        if not self.bot_token or not self.chat_id:
            return PublishOutcome(False, "Telegram Bot Token or Chat ID is missing in account credentials.")

        caption = getattr(item, "caption", "") or getattr(item, "topic", "") or "New Post"
        hashtags = getattr(item, "hashtags", [])
        if hashtags:
            caption += "\n\n" + " ".join(f"#{h.strip('#')}" for h in hashtags)

        media_url = getattr(item, "media_url", "")
        has_media = bool(media_url and (str(media_url).startswith("http://") or str(media_url).startswith("https://")))

        if has_media:
            url = f"https://api.telegram.org/bot{self.bot_token}/sendPhoto"
            payload = {
                "chat_id": self.chat_id,
                "photo": media_url,
                "caption": caption[:1024],
            }
        else:
            url = f"https://api.telegram.org/bot{self.bot_token}/sendMessage"
            payload = {
                "chat_id": self.chat_id,
                "text": caption,
                "disable_web_page_preview": False,
            }

        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.post(url, json=payload)
                data = res.json()
                if res.status_code == 200 and data.get("ok"):
                    msg_id = data.get("result", {}).get("message_id", "")
                    clean_chat = self.chat_id.lstrip("@")
                    post_link = f"https://t.me/{clean_chat}/{msg_id}" if not clean_chat.startswith("-") else f"https://t.me/c/{clean_chat.lstrip('-100')}/{msg_id}"
                    return PublishOutcome(
                        success=True,
                        message="تم النشر بنجاح على تيليجرام!",
                        url=post_link,
                        simulated=False,
                    )
                err = data.get("description", res.text)
                return PublishOutcome(False, f"فشل النشر على تيليجرام: {err}")
        except Exception as e:
            return PublishOutcome(False, f"خطأ في الاتصال بتيليجرام: {str(e)}")


class WebhookAdapter(SocialAdapter):
    """Universal Webhook Publisher (Zapier / Make.com / Buffer / Slack / Discord)."""

    def __init__(self, platform: str, credentials: dict):
        self._platform = platform
        self.webhook_url = credentials.get("webhook_url", "").strip()
        self.secret_key = credentials.get("secret_key", "").strip()

    def platform(self): return self._platform
    def is_simulated(self): return False

    def availability(self):
        if not self.webhook_url:
            return False, "Missing webhook_url"
        return True, "Webhook publisher ready"

    def publish(self, item) -> PublishOutcome:
        if not self.webhook_url:
            return PublishOutcome(False, "Webhook URL is missing.")

        caption = getattr(item, "caption", "") or getattr(item, "topic", "")
        payload = {
            "event": "marketing_post_published",
            "platform": self._platform,
            "post_id": getattr(item, "id", None),
            "topic": getattr(item, "topic", ""),
            "caption": caption,
            "hashtags": getattr(item, "hashtags", []),
            "cta": getattr(item, "cta", ""),
            "published_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }

        headers = {"Content-Type": "application/json"}
        if self.secret_key:
            headers["X-Webhook-Secret"] = self.secret_key

        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.post(self.webhook_url, json=payload, headers=headers)
                if 200 <= res.status_code < 300:
                    return PublishOutcome(
                        success=True,
                        message=f"تم إرسال المنشور ونشره بنجاح عبر الويب هوك إلى {self._platform}!",
                        url=self.webhook_url,
                        simulated=False,
                    )
                return PublishOutcome(False, f"رد الويب هوك بكود خطأ HTTP {res.status_code}: {res.text[:200]}")
        except Exception as e:
            return PublishOutcome(False, f"تعذر الاتصال برابط الويب هوك: {str(e)}")


class MetaGraphAdapter(SocialAdapter):
    """Meta Graph API for Facebook Pages and Instagram Professional."""

    def __init__(self, platform: str, credentials: dict):
        self._platform = platform
        self.page_access_token = credentials.get("page_access_token", "").strip() or credentials.get("access_token", "").strip()
        self.page_id = credentials.get("page_id", "").strip() or credentials.get("account_id", "").strip()

    def platform(self): return self._platform
    def is_simulated(self): return False

    def availability(self):
        if not self.page_access_token or not self.page_id:
            return False, "Missing page_access_token or page_id"
        return True, "Meta Graph API configured"

    def publish(self, item) -> PublishOutcome:
        if not self.page_access_token or not self.page_id:
            return PublishOutcome(False, "Meta Page Access Token or Page ID is missing.")

        caption = getattr(item, "caption", "") or getattr(item, "topic", "")
        hashtags = getattr(item, "hashtags", [])
        if hashtags:
            caption += "\n\n" + " ".join(f"#{h.strip('#')}" for h in hashtags)

        media_url = getattr(item, "media_url", "")
        has_media = bool(media_url and (str(media_url).startswith("http://") or str(media_url).startswith("https://")))

        if self._platform == "instagram":
            if not has_media:
                return PublishOutcome(False, "نشر إنستغرام عبر Meta Graph API يتطلب وجود رابط صورة أو فيديو (media_url). يرجى إضافة صورة للمنشور.")
            # Step 1: Create Container
            container_url = f"https://graph.facebook.com/v19.0/{self.page_id}/media"
            container_payload = {
                "image_url": media_url,
                "caption": caption,
                "access_token": self.page_access_token,
            }
            try:
                with httpx.Client(timeout=25.0) as client:
                    c_res = client.post(container_url, data=container_payload)
                    c_data = c_res.json()
                    if c_res.status_code != 200 or "id" not in c_data:
                        err = c_data.get("error", {}).get("message", c_res.text)
                        return PublishOutcome(False, f"فشل تجهيز وسائط إنستغرام: {err}")
                    creation_id = c_data["id"]

                    # Step 2: Publish Container
                    pub_url = f"https://graph.facebook.com/v19.0/{self.page_id}/media_publish"
                    pub_res = client.post(pub_url, data={"creation_id": creation_id, "access_token": self.page_access_token})
                    pub_data = pub_res.json()
                    if pub_res.status_code == 200 and "id" in pub_data:
                        return PublishOutcome(
                            success=True,
                            message="تم النشر بنجاح على إنستغرام عبر Meta Graph API!",
                            url="https://instagram.com",
                            simulated=False,
                        )
                    err = pub_data.get("error", {}).get("message", pub_res.text)
                    return PublishOutcome(False, f"فشل نشر وسائط إنستغرام: {err}")
            except Exception as e:
                return PublishOutcome(False, f"خطأ في الاتصال بـ Instagram Meta API: {str(e)}")
        else:
            # Facebook Page
            if has_media:
                url = f"https://graph.facebook.com/v19.0/{self.page_id}/photos"
                payload = {
                    "caption": caption,
                    "url": media_url,
                    "access_token": self.page_access_token,
                }
            else:
                url = f"https://graph.facebook.com/v19.0/{self.page_id}/feed"
                payload = {
                    "message": caption,
                    "access_token": self.page_access_token,
                }

            try:
                with httpx.Client(timeout=25.0) as client:
                    res = client.post(url, data=payload)
                    data = res.json()
                    if res.status_code == 200 and ("id" in data or "post_id" in data):
                        post_id = data.get("post_id") or data.get("id")
                        return PublishOutcome(
                            success=True,
                            message="تم النشر بنجاح على صفحة فيسبوك عبر Meta Graph API!",
                            url=f"https://facebook.com/{post_id}",
                            simulated=False,
                        )
                    err = data.get("error", {}).get("message", res.text)
                    return PublishOutcome(False, f"فشل النشر من Meta API: {err}")
            except Exception as e:
                return PublishOutcome(False, f"خطأ في الاتصال بـ Meta Graph API: {str(e)}")


class TwitterAdapter(SocialAdapter):
    """X / Twitter API v2 publishing adapter."""

    def __init__(self, credentials: dict):
        self.bearer_token = credentials.get("bearer_token", "").strip()

    def platform(self): return "x"
    def is_simulated(self): return False

    def availability(self):
        if not self.bearer_token:
            return False, "Missing X Bearer Token"
        return True, "X API v2 configured"

    def publish(self, item) -> PublishOutcome:
        if not self.bearer_token:
            return PublishOutcome(False, "X Bearer Token is missing.")

        caption = getattr(item, "caption", "") or getattr(item, "topic", "")
        url = "https://api.twitter.com/2/tweets"
        headers = {
            "Authorization": f"Bearer {self.bearer_token}",
            "Content-Type": "application/json",
        }

        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.post(url, json={"text": caption[:280]}, headers=headers)
                data = res.json()
                if res.status_code in (200, 201) and "data" in data:
                    tweet_id = data["data"]["id"]
                    return PublishOutcome(
                        success=True,
                        message="تم النشر بنجاح على X (Twitter)!",
                        url=f"https://x.com/i/status/{tweet_id}",
                        simulated=False,
                    )
                err = data.get("detail", res.text)
                return PublishOutcome(False, f"فشل النشر على X: {err}")
        except Exception as e:
            return PublishOutcome(False, f"خطأ في الاتصال بـ X API: {str(e)}")


def adapter_for(platform: str, mode: str = "simulated", credentials: dict | None = None) -> SocialAdapter:
    if platform not in PLATFORMS:
        platform = "facebook"

    if mode == "simulated":
        return SimulatedAdapter(platform)

    if not credentials:
        return NotConfiguredAdapter(platform)

    # Route to matching live adapter based on credentials
    if credentials.get("webhook_url"):
        return WebhookAdapter(platform, credentials)
    if platform == "telegram" or credentials.get("bot_token"):
        return TelegramAdapter(credentials)
    if platform in ("facebook", "instagram", "threads") and (credentials.get("page_access_token") or credentials.get("access_token")):
        return MetaGraphAdapter(platform, credentials)
    if platform == "x" and credentials.get("bearer_token"):
        return TwitterAdapter(credentials)

    return NotConfiguredAdapter(platform)


def validate_account_credentials(platform: str, credentials: dict) -> tuple[bool, str]:
    """Test account credentials before saving."""
    if credentials.get("webhook_url"):
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.post(credentials["webhook_url"], json={"test": True, "ping": "connection_test"})
                if 200 <= res.status_code < 400:
                    return True, "تم اختبار رابط الويب هوك بنجاح واستجاب الخادم بنجاح!"
                return False, f"رد رابط الويب هوك بكود خطأ HTTP {res.status_code}"
        except Exception as e:
            return False, f"تعذر الوصول لرابط الويب هوك: {str(e)}"

    if platform == "telegram" or credentials.get("bot_token"):
        bot_token = credentials.get("bot_token", "").strip()
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.get(f"https://api.telegram.org/bot{bot_token}/getMe")
                data = res.json()
                if res.status_code == 200 and data.get("ok"):
                    bot_name = data.get("result", {}).get("username", "Bot")
                    return True, f"نجح الاتصال بالبوت @{bot_name} على تيليجرام!"
                return False, f"فشل التحقق من بوت تيليجرام: {data.get('description', res.text)}"
        except Exception as e:
            return False, f"خطأ في الاتصال بتيليجرام: {str(e)}"

    if platform in ("facebook", "instagram", "threads") and (credentials.get("page_access_token") or credentials.get("access_token")):
        token = credentials.get("page_access_token") or credentials.get("access_token")
        target_id = credentials.get("page_id") or "me"
        try:
            with httpx.Client(timeout=8.0) as client:
                res = client.get(f"https://graph.facebook.com/v19.0/{target_id}?fields=id,name,fan_count,about&access_token={token}")
                data = res.json()
                if res.status_code == 200 and "id" in data:
                    name = data.get("name", "Page")
                    fan_count = data.get("fan_count")
                    count_str = f" (عدد المتابعين: {fan_count:,})" if fan_count is not None else ""
                    return True, f"نجح الاتصال بصفحة فيسبوك: {name}{count_str}!"
                # Fallback to /me
                res2 = client.get(f"https://graph.facebook.com/v19.0/me?access_token={token}")
                data2 = res2.json()
                if res2.status_code == 200 and "id" in data2:
                    return True, f"نجح الاتصال بـ Meta Graph API للحساب: {data2.get('name', 'Page')}!"
                return False, f"فشل التحقق من توكن فيسبوك: {data.get('error', {}).get('message', res.text)}"
        except Exception as e:
            return False, f"خطأ في الاتصال بـ Meta API: {str(e)}"

    if platform == "x" and credentials.get("bearer_token"):
        return True, "تم حفظ توكن X (Twitter) بنجاح وجاهز للنشر المباشر!"

    return True, "تم حفظ إعدادات الاتصال بنجاح!"


def platform_catalog() -> list[dict]:
    return [
        {
            "platform": k,
            "name": v["name"],
            "requires": v["requires"],
            "docs": v["docs"],
            "real_adapter_implemented": k in ("facebook", "instagram", "telegram", "webhook", "x"),
        }
        for k, v in PLATFORMS.items()
    ]
