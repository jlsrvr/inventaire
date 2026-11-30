import hmac
import sqlite3
import threading
import time
import uuid
from collections import deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

import config
import db
import timestamps
from models import (
    AuthRequest,
    AuthResponse,
    Item,
    ItemChange,
    SyncRequest,
    SyncResponse,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    config.require_secrets()
    db.init_db()
    yield


app = FastAPI(
    lifespan=lifespan, separate_input_output_schemas=False
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_origin_regex=config.ALLOWED_ORIGIN_REGEX,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_error_without_input(
    request: Request, exc: RequestValidationError
):
    where_and_why = [
        {k: e[k] for k in ("type", "loc", "msg") if k in e} for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": where_and_why})


security = HTTPBearer(auto_error=True)


def _constant_time_equals(given: str, expected: str | None) -> bool:
    return expected is not None and hmac.compare_digest(given.encode(), expected.encode())


def require_token(creds: HTTPAuthorizationCredentials = Depends(security)) -> None:
    if not _constant_time_equals(creds.credentials, config.TOKEN):
        raise HTTPException(status_code=401, detail="invalid token")


AUTH_MAX_FAILURES = 10
AUTH_WINDOW_SECONDS = 15 * 60
_auth_failures: deque[float] = deque()
_auth_lock = threading.Lock()


def reset_auth_failures() -> None:
    with _auth_lock:
        _auth_failures.clear()


def _drop_expired_auth_failures(now: float) -> None:
    failures = _auth_failures
    while failures and now - failures[0] > AUTH_WINDOW_SECONDS:
        failures.popleft()


def _auth_locked_out(now: float) -> bool:
    _drop_expired_auth_failures(now)
    return len(_auth_failures) >= AUTH_MAX_FAILURES


UNAUTHORISED = {401: {"description": "Missing or invalid token"}}


@app.get("/health")
async def get_health():
    return {"status": "ok"}


@app.post(
    "/auth",
    response_model=AuthResponse,
    responses={
        401: {"description": "Wrong passphrase"},
        429: {"description": "Too many failed attempts, try again later"},
    },
)
def auth(req: AuthRequest):
    now = time.monotonic()
    with _auth_lock:
        if _auth_locked_out(now):
            raise HTTPException(status_code=429, detail="too many attempts")
        if not _constant_time_equals(req.passphrase, config.PASSPHRASE):
            _auth_failures.append(now)
            raise HTTPException(status_code=401, detail="wrong passphrase")
    return AuthResponse(token=config.TOKEN)


def _lock_and_read_max_seq(
    conn: sqlite3.Connection,
) -> int:
    conn.execute("BEGIN IMMEDIATE")
    return conn.execute("SELECT COALESCE(MAX(seq), 0) FROM items").fetchone()[0]


def _effective_since(since: int, max_seq: int) -> int:
    return since if since <= max_seq else 0


def _stored_write_is_same_age_or_newer(
    conn: sqlite3.Connection, item_id: uuid.UUID, incoming_updated_at
) -> bool:
    row = conn.execute(
        "SELECT updated_at FROM items WHERE id = ?", (str(item_id),)
    ).fetchone()
    return row is not None and timestamps.parse(row["updated_at"]) >= incoming_updated_at


def _upsert_with_seq(
    conn: sqlite3.Connection, change: ItemChange, updated_at, seq: int
) -> None:
    conn.execute(
        """
        INSERT INTO items
            (id, name, category, quantity, unit, updated_at, updated_by, seq)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            name       = excluded.name,
            category   = excluded.category,
            quantity   = excluded.quantity,
            unit       = excluded.unit,
            updated_at = excluded.updated_at,
            updated_by = excluded.updated_by,
            seq        = excluded.seq
        """,
        (
            str(change.id),
            change.name,
            change.category,
            change.quantity,
            change.unit,
            timestamps.to_js_iso_string(updated_at),
            change.updated_by,
            seq,
        ),
    )


def _apply_last_write_wins(
    conn: sqlite3.Connection, changes: list[ItemChange], max_seq: int
) -> tuple[int, list[uuid.UUID]]:
    next_seq = max_seq
    rejected = []
    for change in changes:
        updated_at = timestamps.clamp_to_server_time(change.updated_at)
        if _stored_write_is_same_age_or_newer(conn, change.id, updated_at):
            rejected.append(change.id)
            continue
        next_seq += 1
        _upsert_with_seq(conn, change, updated_at, next_seq)
    return next_seq, rejected


def _rows_to_return(
    conn: sqlite3.Connection, since: int, rejected: list[uuid.UUID]
) -> list[sqlite3.Row]:
    rejected_ids = list(dict.fromkeys(str(r) for r in rejected))
    placeholders = ",".join("?" * len(rejected_ids))
    rejected_ids_clause = f" OR id IN ({placeholders})" if rejected_ids else ""
    return conn.execute(
        f"SELECT * FROM items WHERE seq > ?{rejected_ids_clause} ORDER BY seq",
        (since, *rejected_ids),
    ).fetchall()


@app.post(
    "/sync",
    response_model=SyncResponse,
    responses=UNAUTHORISED,
    dependencies=[Depends(require_token)],
)
def sync(req: SyncRequest):
    conn = db.connect()
    try:
        max_seq = _lock_and_read_max_seq(conn)
        since = _effective_since(req.since, max_seq)
        cursor, rejected = _apply_last_write_wins(
            conn, req.changes, max_seq
        )
        rows = _rows_to_return(
            conn, since, rejected
        )
        conn.commit()
    finally:
        conn.close()

    changes = [Item(**dict(r)) for r in rows]
    return SyncResponse(cursor=cursor, changes=changes, rejected=rejected)
