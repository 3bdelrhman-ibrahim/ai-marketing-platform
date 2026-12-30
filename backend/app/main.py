"""FastAPI application assembly: CORS, routers, error handlers, DB init + demo seed + scheduler."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.db.session import SessionLocal, init_db
from app.routers import (
    accounts, auth, brands, calendar, campaigns, competitors, dashboard, intelligence,
    jobs, media, reports, settings, strategy, studio,
)
from app.seed import seed_demo
from app.services.scheduler_service import shutdown_scheduler, start_scheduler

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    for sub in ("assets", "uploads", "tmp", "exports"):
        settings.storage_subdir(sub)
    init_db()
    db = SessionLocal()
    try:
        created = seed_demo(db)
        if created:
            logging.info("Demo workspace seeded (demo@demo.local / demo12345)")
    finally:
        db.close()
    start_scheduler()
    yield
    shutdown_scheduler()


app = FastAPI(
    title="AI Marketing Intelligence & Social Media Management API",
    version="0.1.0",
    description="Arabic-first marketing intelligence, content, scheduling and campaign analytics platform. "
    "Demo mode works with no external services; AI features require a Groq key.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_error_handlers(app)

for router in (auth, brands, competitors, intelligence, strategy, studio, media, calendar,
               accounts, campaigns, reports, jobs, settings, dashboard):
    app.include_router(router.router)


@app.get("/api/meta/health")
def health():
    return {"ok": True, "env": get_settings().app_env}
