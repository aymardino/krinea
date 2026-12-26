"""Krinea API application."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from krinea_api import __version__
from krinea_api.config import get_settings
from krinea_api.db import create_all
from krinea_api.errors import Refusal, refusal_handler
from krinea_api.routers import admin, ai, auth, exports, records, reviews, stats
from krinea_api.services import jobs, storage
from krinea_api.services.ai import AIUnavailable
from krinea_api.services.email import EmailError

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
log = logging.getLogger("krinea")


def create_app() -> FastAPI:
    s = get_settings()               # refuses a weak SECRET_KEY in production (config.check_secret_key)
    if s.env == "production" and not s.base_url_explicit:
        log.warning("BASE_URL is not set: links in e-mails and the Google redirect fall back to the origin "
                    "reported by the web proxy. Set BASE_URL to the public https address in production.")
    app = FastAPI(title="Krinea API", version=__version__, docs_url="/docs" if s.debug else None,
                  redoc_url=None, openapi_url="/openapi.json" if s.debug else None)
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])
    for r in (auth.router, reviews.router, records.router, ai.router, exports.router, admin.router, stats.router):
        app.include_router(r)

    app.add_exception_handler(Refusal, refusal_handler)

    @app.exception_handler(AIUnavailable)
    async def _ai_unavailable(_: Request, exc: AIUnavailable):
        return JSONResponse({"detail": str(exc), "code": "ai_key_needed"}, status_code=402)

    @app.exception_handler(EmailError)
    async def _email_error(_: Request, exc: EmailError):
        return JSONResponse({"detail": str(exc), "code": "email_failed"}, status_code=502)

    @app.get("/health")
    def health():
        # pdf_storage "local" on a hosted service means PDFs are lost at each deploy (D-45);
        # jobs "worker" means queued jobs wait for a worker process (D-63).
        return {"ok": True, "version": __version__, "pdf_storage": storage.mode(), "jobs": jobs.mode()}

    @app.on_event("startup")
    def _startup():
        create_all()          # idempotent; Alembic migrations take over once the schema stabilises
        if jobs.mode() == "embedded" and jobs.start_embedded_worker():
            log.info("EMBEDDED_WORKER: this process runs the queued jobs; no worker service is needed")

    return app


app = create_app()
