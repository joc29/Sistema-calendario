import os
from collections.abc import Generator
from datetime import date
from typing import Any
from pathlib import Path
import re
from datetime import time

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from psycopg import Connection, connect
from psycopg.rows import dict_row

load_dotenv()

app = FastAPI(title="Sistema Calendario API")
_DB_BOOT_ERROR = ""
_INDEX_HTML = Path(__file__).resolve().parent / "index.html"
_STATIC_DIR = Path(__file__).resolve().parent / "static"
_HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

app.mount("/static", StaticFiles(directory=str(_STATIC_DIR)), name="static")


def _candidate_database_urls() -> list[str]:
    database_url = str(os.getenv("DATABASE_URL") or "").strip()
    if not database_url:
        return []

    candidates = [database_url]
    if "@db:" in database_url:
        candidates.append(database_url.replace("@db:", "@127.0.0.1:"))
    return candidates


def _connect_pg():
    urls = _candidate_database_urls()
    if not urls:
        raise RuntimeError("DATABASE_URL no esta configurada")

    last_error: Exception | None = None
    for database_url in urls:
        try:
            return connect(database_url, autocommit=True, row_factory=dict_row)
        except Exception as exc:
            last_error = exc
    raise RuntimeError(last_error or "No se pudo conectar a PostgreSQL")


def _init_db() -> None:
    global _DB_BOOT_ERROR
    try:
        with _connect_pg() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS agenda_items (
                        id BIGSERIAL PRIMARY KEY,
                        plan_date DATE NOT NULL,
                        title VARCHAR(180) NOT NULL,
                        detail TEXT NOT NULL DEFAULT '',
                        color VARCHAR(7) NOT NULL DEFAULT '#be27f5',
                        start_time TIME NULL,
                        end_time TIME NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                    """
                )
                cur.execute(
                    """
                    ALTER TABLE agenda_items
                    ADD COLUMN IF NOT EXISTS color VARCHAR(7) NOT NULL DEFAULT '#be27f5';
                    """
                )
                cur.execute(
                    """
                    ALTER TABLE agenda_items
                    ADD COLUMN IF NOT EXISTS start_time TIME NULL;
                    """
                )
                cur.execute(
                    """
                    ALTER TABLE agenda_items
                    ADD COLUMN IF NOT EXISTS end_time TIME NULL;
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_agenda_items_plan_date
                    ON agenda_items (plan_date);
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_agenda_items_plan_date_start_time
                    ON agenda_items (plan_date, start_time, id);
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_agenda_items_plan_date_color
                    ON agenda_items (plan_date, color);
                    """
                )
        _DB_BOOT_ERROR = ""
    except Exception as exc:
        _DB_BOOT_ERROR = str(exc)


@app.on_event("startup")
def startup() -> None:
    _init_db()


def get_db() -> Generator[Connection, None, None]:
    """FastAPI dependency to get a DB connection."""
    conn = _connect_pg()
    try:
        yield conn
    finally:
        conn.close()



def _pg_status() -> dict[str, Any]:
    if _DB_BOOT_ERROR:
        return {"status": "error", "detail": _DB_BOOT_ERROR}

    urls = _candidate_database_urls()
    if not urls:
        return {"status": "error", "detail": "DATABASE_URL no esta configurada"}

    last_error: Exception | None = None
    for database_url in urls:
        try:
            with connect(database_url) as conn:
                with conn.cursor() as cur: # Use default row_factory for this check
                    cur.execute("SELECT current_database(), current_user;")
                    db_name, db_user = cur.fetchone()
            return {
                "status": "ok",
                "detail": "Conectado a PG",
                "database": str(db_name or ""),
                "user": str(db_user or ""),
            }
        except Exception as exc:
            last_error = exc
    return {"status": "error", "detail": str(last_error) or "No se pudo conectar a PostgreSQL"}


class PlanCreate(BaseModel):
    plan_date: date
    title: str
    detail: str = ""
    color: str = "#be27f5"
    start_time: str | None = None
    end_time: str | None = None


class PlanUpdate(BaseModel):
    title: str | None = None
    detail: str | None = None
    color: str | None = None
    start_time: str | None = None
    end_time: str | None = None


def _normalize_color(value: str | None) -> str:
    text = str(value or "").strip()
    if not text:
        return "#be27f5"
    if not text.startswith("#"):
        text = f"#{text}"
    if not _HEX_COLOR_RE.fullmatch(text):
        raise HTTPException(status_code=400, detail="Color invalido (usa #RRGGBB)")
    return text.lower()


def _normalize_time(value: str | None) -> time | None:
    text = str(value or "").strip()
    if not text:
        return None
    try:
        return time.fromisoformat(text)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Hora invalida (usa HH:MM)") from exc


def _validate_time_range(start: time | None, end: time | None) -> None:
    if start is None or end is None:
        return
    if start > end:
        raise HTTPException(status_code=400, detail="Rango de horas invalido (inicio > fin)")


@app.get("/", response_class=HTMLResponse)
def root() -> HTMLResponse:
    html = _INDEX_HTML.read_text(encoding="utf-8")

    version = 0
    try:
        css = (_STATIC_DIR / "app.css").stat().st_mtime_ns
        js = (_STATIC_DIR / "app.js").stat().st_mtime_ns
        version = int(max(css, js) // 1_000_000_000)
    except FileNotFoundError:
        version = 0

    html = html.replace("__STATIC_VERSION__", str(version))
    return HTMLResponse(
        content=html,
        headers={
            "Cache-Control": "no-store",
            "Pragma": "no-cache",
        },
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/db-check")
def db_check() -> dict[str, Any]:
    return _pg_status()


@app.get("/api/plans")
def list_plans(plan_date: date, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    id,
                    plan_date::text,
                    title,
                    detail,
                    color,
                    start_time::text,
                    end_time::text,
                    created_at::text
                FROM agenda_items
                WHERE plan_date = %s
                ORDER BY start_time IS NULL, start_time ASC, id ASC;
                """,
                (plan_date,),
            )
            items = cur.fetchall()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return {"status": "ok", "items": items}


@app.get("/api/plans/month")
def list_month_counts(year: int, month: int, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    if year < 1900 or year > 2300:
        raise HTTPException(status_code=400, detail="Anio fuera de rango")
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Mes fuera de rango")

    start = date(year, month, 1)
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                WITH days AS (
                    SELECT plan_date, COUNT(*) as count, COUNT(DISTINCT color) as color_count
                    FROM agenda_items
                    WHERE plan_date >= %s AND plan_date < %s
                    GROUP BY plan_date
                )
                SELECT
                    days.plan_date::text,
                    days.count,
                    days.color_count,
                    ARRAY(
                        SELECT DISTINCT ai.color
                        FROM agenda_items ai
                        WHERE ai.plan_date = days.plan_date
                        ORDER BY ai.color
                        LIMIT 4
                    ) AS colors
                FROM days
                ORDER BY days.plan_date;
                """,
                (start, end),
            )
            rows = cur.fetchall()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    counts = {row["plan_date"]: row["count"] for row in rows}
    colors = {row["plan_date"]: row["colors"] for row in rows}
    color_counts = {row["plan_date"]: row["color_count"] for row in rows}
    return {"status": "ok", "counts": counts, "colors": colors, "color_counts": color_counts}


@app.get("/api/plans/year")
def list_year_counts(year: int, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    if year < 1900 or year > 2300:
        raise HTTPException(status_code=400, detail="Anio fuera de rango")

    start = date(year, 1, 1)
    end = date(year + 1, 1, 1)

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                WITH days AS (
                    SELECT plan_date, COUNT(*) as count, COUNT(DISTINCT color) as color_count
                    FROM agenda_items
                    WHERE plan_date >= %s AND plan_date < %s
                    GROUP BY plan_date
                )
                SELECT
                    days.plan_date::text,
                    days.count,
                    days.color_count,
                    ARRAY(
                        SELECT DISTINCT ai.color
                        FROM agenda_items ai
                        WHERE ai.plan_date = days.plan_date
                        ORDER BY ai.color
                        LIMIT 4
                    ) AS colors
                FROM days
                ORDER BY days.plan_date;
                """,
                (start, end),
            )
            rows = cur.fetchall()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    counts = {row["plan_date"]: row["count"] for row in rows}
    colors = {row["plan_date"]: row["colors"] for row in rows}
    color_counts = {row["plan_date"]: row["color_count"] for row in rows}
    return {"status": "ok", "counts": counts, "colors": colors, "color_counts": color_counts}


@app.get("/api/plans/{plan_id}")
def get_plan(plan_id: int, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    id,
                    plan_date::text,
                    title,
                    detail,
                    color,
                    start_time::text,
                    end_time::text,
                    created_at::text
                FROM agenda_items
                WHERE id = %s;
                """,
                (plan_id,),
            )
            item = cur.fetchone()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not item:
        raise HTTPException(status_code=404, detail="Actividad no encontrada")
    return {"status": "ok", "item": item}


@app.post("/api/plans")
def create_plan(payload: PlanCreate, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    title = str(payload.title or "").strip()[:180]
    detail = str(payload.detail or "").strip()[:4000]
    color = _normalize_color(payload.color)
    start_time = _normalize_time(payload.start_time)
    end_time = _normalize_time(payload.end_time)
    _validate_time_range(start_time, end_time)
    if not title:
        raise HTTPException(status_code=400, detail="El titulo es obligatorio")

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO agenda_items (plan_date, title, detail, color, start_time, end_time)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING
                    id,
                    plan_date::text,
                    title,
                    detail,
                    color,
                    start_time::text,
                    end_time::text,
                    created_at::text;
                """,
                (payload.plan_date, title, detail, color, start_time, end_time),
            )
            item = cur.fetchone()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return {"status": "ok", "item": item}


@app.put("/api/plans/{plan_id}")
def update_plan(plan_id: int, payload: PlanUpdate, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    provided = set(
        getattr(payload, "model_fields_set", None)
        or getattr(payload, "__fields_set__", None)
        or set()
    )

    title: str | None = None
    if "title" in provided:
        title = str(payload.title or "").strip()[:180]
        if not title:
            raise HTTPException(status_code=400, detail="El titulo es obligatorio")

    detail: str | None = None
    if "detail" in provided:
        detail = str(payload.detail or "").strip()[:4000]

    color: str | None = None
    if "color" in provided:
        color = _normalize_color(payload.color)

    start_time: time | None = None
    start_time_set = "start_time" in provided
    if start_time_set:
        start_time = _normalize_time(payload.start_time)

    end_time: time | None = None
    end_time_set = "end_time" in provided
    if end_time_set:
        end_time = _normalize_time(payload.end_time)

    if not provided:
        raise HTTPException(status_code=400, detail="Nada para actualizar")

    if start_time_set or end_time_set:
        try:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT start_time, end_time
                    FROM agenda_items
                    WHERE id = %s;
                    """,
                    (plan_id,),
                )
                current = cur.fetchone()
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc

        if not current:
            raise HTTPException(status_code=404, detail="Actividad no encontrada")

        current_start = current["start_time"]
        current_end = current["end_time"]
        effective_start = start_time if start_time_set else current_start
        effective_end = end_time if end_time_set else current_end
        _validate_time_range(effective_start, effective_end)

    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE agenda_items
                SET
                    title = COALESCE(%s, title),
                    detail = COALESCE(%s, detail),
                    color = COALESCE(%s, color),
                    start_time = CASE WHEN %s THEN %s ELSE start_time END,
                    end_time = CASE WHEN %s THEN %s ELSE end_time END
                WHERE id = %s
                RETURNING
                    id,
                    plan_date::text,
                    title,
                    detail,
                    color,
                    start_time::text,
                    end_time::text,
                    created_at::text;
                """,
                (title, detail, color, start_time_set, start_time, end_time_set, end_time, plan_id),
            )
            item = cur.fetchone()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not item:
        raise HTTPException(status_code=404, detail="Actividad no encontrada")
    return {"status": "ok", "item": item}


@app.delete("/api/plans/{plan_id}")
def delete_plan(plan_id: int, conn: Connection = Depends(get_db)) -> dict[str, Any]:
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                DELETE FROM agenda_items
                WHERE id = %s
                RETURNING id;
                """,
                (plan_id,),
            )
            row = cur.fetchone()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not row:
        raise HTTPException(status_code=404, detail="Actividad no encontrada")
    return {"status": "ok"}
