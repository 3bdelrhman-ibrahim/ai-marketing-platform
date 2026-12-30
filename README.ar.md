# منصة التسويق الذكي وإدارة السوشيال ميديا (AI Marketing Platform)
**Arabic-First AI Marketing Intelligence & Social Media Management Platform**

منصة متكاملة تجمع بين:
1. **ذكاء السوق والمنافسين (AI Marketing Intelligence):** أبحاث المنافسين، SWOT، فجوات المحتوى، والتموضع الاستراتيجي.
2. **استوديو المحتوى (AI Content Studio):** توليد الخطافات والكابشنز وسيناريوهات الفيديو ولوحة التصميم الفيكتور (SVG Canvas).
3. **تقويم وجدولة المحتوى (Content Calendar & Scheduler):** إدارة المواعيد، دورة الاعتماد، ومحاكاة النشر التلقائي عبر APScheduler.
4. **مساعد الميديا باير (Media Buyer Assistant):** استيراد تقارير الحملات CSV/Excel، حسابات ROAS/CTR/CPA، وتوصيات تحسين الذكاء الاصطناعي.

---

## ⚡ المبدأ الأساسي: Free-First Operation
- تعمل المنظومة بالكامل محلياً وبشكل مجاني 100%.
- لا تتطلب اشتراكات سحابية مدفوعة، أو قواعد بيانات مدفوعة، أو سكريبنج خارجي مدفوع.
- ميزات الذكاء الاصطناعي تعمل مع **Groq API** (المتاح مجاناً عبر [console.groq.com](https://console.groq.com)).
- عند عدم إدخال مفتاح Groq، تعمل المنظومة في **وضع التجربة المحلي (Demo Mode)** بكفاءة تامة.
- مولد الصور الافتراضي محلي بالكامل بصيغة SVG/PNG.
- مولد الفيديو الافتراضي محلي بالكامل عبر مكتبة FFmpeg.

---

## 🚀 تشغيل المشروع محلياً (Quickstart)

### التشغيل السريع بنقرة واحدة (Windows):
اضغط مرتين (Double Click) على ملف `start.bat` أو نفّذه من الطرفية:
```cmd
.\start.bat
```
> سيقوم السكربت بتشغيل الباك إند والفرونت إند معاً، وفحص حالة الخوادم، ولن يفتح المتصفح إلا بعد التأكد من جاهزية واستجابة النظامين 100%.

---

### المتطلبات الأساسية
- **Node.js** (v18 أو أعلى)
- **Python** (3.10 أو أعلى)

---

### أولاً: تشغيل الباك إند (Backend - FastAPI)

#### لنظام Windows (PowerShell):
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env

# تشغيل خادم FastAPI
uvicorn app.main:app --reload --port 8000
```

#### لنظام macOS / Linux (Bash):
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env

# تشغيل خادم FastAPI
uvicorn app.main:app --reload --port 8000
```

> **ملاحظة:** عند تشغيل الباك إند لأول مرة، سيتم تلقائياً إنشاء قاعدة بيانات SQLite (`social_media.db`) وتوليد مساحة عمل تجريبية وحساب تجريبي:
> - **البريد:** `demo@demo.local`
> - **كلمة المرور:** `demo12345`

---

### ثانياً: تشغيل الفرونت إند (Frontend - Next.js)

#### لنظام Windows (PowerShell / CMD):
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
*(إذا كانت صلاحيات تنفيذ السكربتات مقيدة في PowerShell، استخدم `npm.cmd`)*

#### لنظام macOS / Linux:
```bash
cd frontend
npm install
npm run dev
```

افتح المتصفح على: **[http://localhost:3000](http://localhost:3000)**

---

## 🔑 متغيرات البيئة (Environment Variables)

ملف `backend/.env` يحتوي على الإعدادات التالية:

```env
APP_ENV=development
DATABASE_URL=sqlite:///./social_media.db
SECRET_KEY=replace_with_a_secure_random_value

# Groq LLM (اختياري - النظام يعمل محلياً في وضع Demo بدونه)
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
GROQ_BASE_URL=

# مزودات الصور (الافتراضي local = SVG/CSS بدون تكلفة)
IMAGE_PROVIDER=local
IMAGE_GENERATION_API_KEY=
IMAGE_GENERATION_BASE_URL=
IMAGE_GENERATION_MODEL=
IMAGE_GENERATION_EXTRA_CONFIG=

# مزودات الفيديو (الافتراضي local = FFmpeg بدون تكلفة)
VIDEO_PROVIDER=local
VIDEO_GENERATION_API_KEY=
VIDEO_GENERATION_BASE_URL=
VIDEO_GENERATION_MODEL=
VIDEO_GENERATION_EXTRA_CONFIG=

# مجلد حفظ الملفات المرفوعة والأصول
STORAGE_DIR=./storage
```

---

## 🧪 تشغيل الاختبارات (Running Tests)

الباك إند مزود بـ 34 اختباراً شاملاً يغطي:
- عزل مساحات العمل والمصادقة (Workspace isolation & Auth)
- إدارة المنافسين واستيراد CSV (Competitor CRUD & CSV Validation)
- اختبارات نماذج Groq وتجاوز الأخطاء (AI Schemas & Groq handling)
- حسابات مؤشرات الحملات (ROAS, CTR, CPC, CPA calculations)
- مجدول النشر ومحولات الوسائط (Publishing & Media adapters)
- الاستراتيجيات والتقارير الأسبوعية (Strategy & Reports)

لتشغيل الاختبارات:
```powershell
cd backend
python -m pytest
```

---

## 📊 مصفوفة الميزات (Feature Matrix)

| الميزة | الحالة | المتطلبات |
| :--- | :---: | :--- |
| إدارة البراندات ومساحات العمل | **محلي (Local)** | مدمج محلياً 100% |
| تتبع المنافسين ومكتبة المنشورات | **محلي (Local)** | إدخال يدوي أو ملف CSV |
| تحليل SWOT وفجوات المحتوى | **AI (Groq)** | يتطلب `GROQ_API_KEY` (مجاني) |
| توليد خطة تسويق أسبوعية 7 أيام | **AI (Groq)** | يتطلب `GROQ_API_KEY` (مجاني) |
| استوديو كتابة الكابشنز والخطافات | **AI (Groq)** | يتطلب `GROQ_API_KEY` (مجاني) |
| لوحة التصميم البصري (SVG Canvas) | **محلي (Local)** | مدمج محلياً وتصدير متجه SVG |
| إنتاج الفيديو الموشن بالشرائح | **محلي (Local)** | يتطلب تثبيت `FFmpeg` على الجهاز |
| جدولة المنشورات ومحاكاة النشر | **محاكاة (Simulated)** | منبه APScheduler مدمج محلياً |
| ربط الحسابات الحية الحقيقية | **واجهة مهيأة (Ready)** | يتطلب حسابات مطورين رسمية OAuth |
| استيراد حملات الميديا باير والتحليل | **محلي (Local)** | رفع ملفات CSV أو Excel محلياً |
| شرح الحملات وتوصيات التحسين | **AI (Groq)** | يتطلب `GROQ_API_KEY` (مجاني) |
| التقارير الأسبوعية والنسخة القابلة للطباعة | **محلي (Local)** | تصدير CSV وطباعة المتصفح |
| سجلات المهام الخلفية والأتمتة | **محلي (Local)** | قاعدة بيانات SQLite وسجلات المهام |

---

## 🛠️ دليل حل المشكلات (Troubleshooting)

1. **خطأ PowerShell: `File npm.ps1 cannot be loaded because running scripts is disabled`**:
   - الحل: شغل الأمر باستخدام `npm.cmd` بدلاً من `npm` (مثال: `npm.cmd run dev`).
2. **عدم ظهور اقتراحات أو خطة الذكاء الاصطناعي**:
   - إذا لم يكن `GROQ_API_KEY` مدخلاً في `backend/.env`، سيعرض النظام تنبيهاً إرشادياً بأن ميزات الـ AI تعمل في وضع العرض التجريبي لحين إضافة المفتاح.
   - احصل على مفتاح مجاني من [console.groq.com](https://console.groq.com) وضعه في `backend/.env`.
3. **توليد الفيديو المحلي (FFmpeg)**:
   - لإنتاج الفيديو بصيغة MP4، تأكد من تثبيت FFmpeg وإضافته لـ PATH في نظامك (`winget install Gyan.FFmpeg` على ويندوز، أو `brew install ffmpeg` على ماك). إذا لم يكن مثبتاً، تظل المنصة بالكامل وباقي مزودي الوسائط تعمل بشكل كامل وطبيعي.

---

## 📚 وثائق الـ API (FastAPI Docs)
بعد تشغيل الباك إند، يمكنك تصفح وثائق Swagger التفاعلية على:
- **Swagger UI:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **ReDoc:** [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)
