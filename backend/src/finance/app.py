"""HTTP routes and loopback request boundary for the finance application."""

import json
import re
from html import escape
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import FastAPI, Query, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .db import Database
from .models import (
    Budget,
    BudgetInput,
    Category,
    Health,
    Summary,
    Transaction,
    TransactionInput,
)
from .service import Finance, InvalidReference, MissingResource

DEFAULT_ORIGINS = ("http://127.0.0.1:8031", "http://127.0.0.1:5031")


def checked_origins(origins: tuple[str, ...]) -> tuple[str, ...]:
    for origin in origins:
        if not re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}", origin):
            raise ValueError("Only exact http://127.0.0.1:PORT origins are supported")
        port = urlsplit(origin).port
        if port is None or not 1 <= port <= 65535:
            raise ValueError("Origin port is outside the supported range")
    if not origins:
        raise ValueError("At least one allowed origin is required")
    return origins


def create_app(
    database_path: Path,
    frontend_dir: Path | None = None,
    *,
    allowed_origins: tuple[str, ...] = DEFAULT_ORIGINS,
) -> FastAPI:
    """Create an independently configured app; import never opens a database."""
    origins = checked_origins(allowed_origins)
    hosts = {urlsplit(origin).netloc for origin in origins}
    service = Finance(Database(database_path))
    app = FastAPI(
        title="Project 031 · Personal Finance",
        version="1.0.0",
        docs_url=None,
        redoc_url=None,
    )
    app.state.finance = service

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        if (
            len(request.headers.getlist("host")) != 1
            or request.headers.get("host") not in hosts
        ):
            return JSONResponse({"detail": "Untrusted request host"}, status_code=400)
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            if request.headers.getlist("origin") not in [
                [origin] for origin in origins
            ] or request.headers.getlist("x-requested-with") != ["Project100"]:
                return JSONResponse(
                    {"detail": "Mutation origin or request header rejected"},
                    status_code=403,
                )
            if (
                request.method in {"POST", "PUT", "PATCH"}
                and request.headers.get("content-type", "").split(";")[0]
                != "application/json"
            ):
                return JSONResponse({"detail": "Use application/json"}, status_code=415)
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "connect-src 'self'; frame-ancestors 'none'"
        )
        return response

    @app.exception_handler(MissingResource)
    async def missing(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=404)

    @app.exception_handler(InvalidReference)
    async def invalid_reference(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.exception_handler(ValueError)
    async def invalid_value(_request, exc):
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.get("/api/health", response_model=Health)
    def health():
        with service.database.connect() as conn:
            conn.execute("SELECT 1").fetchone()
        return {
            "status": "ok",
            "application": "project100-finance",
            "schema_version": 1,
        }

    @app.get("/api/categories", response_model=list[Category])
    def categories():
        return service.categories()

    @app.get("/api/transactions", response_model=list[Transaction])
    def transactions(
        start: str | None = None,
        end: str | None = None,
        category_id: Annotated[str | None, Query(max_length=64)] = None,
    ):
        return service.transactions(start, end, category_id)

    @app.post("/api/transactions", response_model=Transaction, status_code=201)
    def create_transaction(data: TransactionInput):
        return service.save_transaction(data)

    @app.put("/api/transactions/{identifier}", response_model=Transaction)
    def update_transaction(identifier: str, data: TransactionInput):
        return service.save_transaction(data, identifier)

    @app.delete("/api/transactions/{identifier}", status_code=204)
    def delete_transaction(identifier: str):
        service.delete_transaction(identifier)
        return Response(status_code=204)

    @app.get("/api/summary", response_model=Summary)
    def summary(
        start: str | None = None,
        end: str | None = None,
        category_id: Annotated[str | None, Query(max_length=64)] = None,
    ):
        return service.summary(start, end, category_id)

    @app.get("/api/budgets", response_model=list[Budget])
    def budgets(month: str):
        return service.budgets(month)

    @app.put("/api/budgets/{category_id}", response_model=Budget)
    def save_budget(category_id: str, data: BudgetInput):
        return service.save_budget(category_id, data)

    @app.delete("/api/budgets/{category_id}", status_code=204)
    def delete_budget(category_id: str, month: str):
        service.delete_budget(category_id, month)
        return Response(status_code=204)

    @app.get("/docs", response_class=HTMLResponse, include_in_schema=False)
    def documentation():
        schema = app.openapi()
        operations = "".join(
            "<details><summary>"
            + escape(method.upper() + " " + path)
            + "</summary><pre>"
            + escape(json.dumps(operation, indent=2))
            + "</pre></details>"
            for path, methods in schema["paths"].items()
            for method, operation in methods.items()
        )
        return (
            "<!doctype html><html lang='en'><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>Finance API reference</title><style>"
            "body{font:1rem system-ui;max-width:70rem;margin:2rem auto;padding:1rem}"
            "summary{cursor:pointer;padding:.8rem;background:#e9f1ef;margin-top:1rem}"
            "pre{white-space:pre-wrap;overflow-wrap:anywhere}"
            ":focus-visible{outline:3px solid #086b57}</style><main>"
            "<h1>Finance API reference</h1><p>Generated from the OpenAPI contract. "
            "<a href='/openapi.json'>Download OpenAPI JSON</a>.</p>"
            "<p>Mutations require an allowed Origin and "
            "X-Requested-With: Project100 header. Amounts use integer USD cents.</p>"
            + operations
            + "<h2>Models</h2><pre>"
            + escape(json.dumps(schema.get("components", {}), indent=2))
            + "</pre></main></html>"
        )

    if frontend_dir is not None:
        directory = frontend_dir.resolve(strict=True)
        if not directory.is_dir() or not (directory / "index.html").is_file():
            raise ValueError("Frontend directory must contain a production index.html")
        app.mount("/", StaticFiles(directory=directory, html=True), name="frontend")
    return app
