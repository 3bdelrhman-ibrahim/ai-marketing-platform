# AI Marketing Platform

**An Arabic-first, self-hosted marketing intelligence and social media management platform.**

A full-stack SaaS application that replaces a marketing team's toolchain: competitor research, AI content generation, scheduling, and paid-campaign analysis — in a single multi-tenant workspace.

> 🇸🇦 Arabic README: [README.ar.md](README.ar.md)

---

## Why this project

Small businesses in the MENA region run marketing on guesswork. They publish without knowing what works, and they buy ads without knowing which creative to use.

Existing tools are English-first, subscription-heavy, and assume a Western content stack. This platform was built for the opposite constraints: **Arabic RTL throughout, runs entirely on your own machine, and costs nothing to operate by default.**

---

## Core modules

### 1. Marketing Intelligence
Competitor research and strategic positioning — SWOT analysis, content-gap detection, and market positioning, generated from tracked competitor data rather than assumptions.

### 2. AI Content Studio
Generates hooks, captions, and video scripts from a brand profile. Includes a **vector design canvas (SVG)** for producing on-brand graphics without external design tools.

### 3. Content Calendar & Scheduler
Scheduling, an approval workflow, and automated publishing simulation driven by **APScheduler** — content moves from draft to approved to published without manual tracking.

### 4. Media Buyer Assistant
Imports campaign reports (CSV / Excel), computes **ROAS, CTR, and CPA**, and returns AI-generated optimization recommendations — turning raw ad exports into decisions.

---

## Design principle: free-first operation

The platform runs **100% locally at zero cost** with no paid dependency:

| Concern | Default | Optional upgrade |
| :--- | :--- | :--- |
| Database | SQLite (auto-created) | Any SQLAlchemy-supported DB |
| LLM | Demo mode (deterministic fixtures) | Groq API (free tier) |
| Image generation | Local SVG / PNG renderer | Any image API via config |
| Video generation | Local FFmpeg pipeline | Any video API via config |

Every provider is swappable through environment variables — no code changes required.

---

## Architecture

```
┌──────────────────────────────┐
│  Next.js 14 (App Router)     │  TypeScript · Tailwind · Recharts · RTL
└──────────────┬───────────────┘
               │ REST
┌──────────────▼───────────────┐
│  FastAPI                     │  15 routers · JWT auth · workspace isolation
├──────────────────────────────┤
│  Services layer              │  strategy · content · analysis · metrics
│                              │  competitor tracking · reports · publishing
├──────────────────────────────┤
│  APScheduler                 │  background jobs
├──────────────────────────────┤
│  SQLAlchemy 2.0 → SQLite     │
└──────────────────────────────┘
```

**Multi-tenancy:** every record is scoped to a workspace, and isolation is enforced at the query layer and covered by tests.

---

## Tech stack

**Backend** — Python · FastAPI · SQLAlchemy 2.0 · Pydantic v2 · APScheduler · PyJWT · pandas · openpyxl · Pillow · Groq SDK · pytest

**Frontend** — Next.js 14 · React 18 · TypeScript · Tailwind CSS · Recharts

---

## Quick start

**Requirements:** Python 3.10+ and Node.js 18+

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: .\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

On first run the app creates a SQLite database, seeds a demo workspace, and prints the API docs URL.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000**

**Demo credentials:** `demo@demo.local` / `demo12345`

> Windows users can run `start.bat`, which launches both services and waits for health checks before opening the browser.

### API documentation

- Swagger UI — http://127.0.0.1:8000/docs
- ReDoc — http://127.0.0.1:8000/redoc

---

## Configuration

Copy `backend/.env.example` to `backend/.env`. All AI features degrade gracefully to demo mode when keys are absent, so the application is fully explorable with an empty configuration.

```env
APP_ENV=development
DATABASE_URL=sqlite:///./social_media.db
SECRET_KEY=replace_with_a_secure_random_value

GROQ_API_KEY=                     # optional
GROQ_MODEL=llama-3.3-70b-versatile

IMAGE_PROVIDER=local              # local | api
VIDEO_PROVIDER=local              # local | api

STORAGE_DIR=./storage
```

---

## Tests

34 tests covering workspace isolation and authentication, competitor CRUD and CSV import validation, metric computation, and the scheduling workflow.

```bash
cd backend
pytest
```

---

## License

MIT — see [LICENSE](LICENSE).

---

**Built by Abdelrhman Ibrahim** — AI & Automation Engineer
