import sqlite3

import config
import timestamps

WRITE_LOCK_TIMEOUT_SECONDS = 10


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(
        config.DB_PATH, timeout=WRITE_LOCK_TIMEOUT_SECONDS
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db() -> None:
    conn = connect()
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS items (
                id         TEXT PRIMARY KEY,
                name       TEXT    NOT NULL,
                category   TEXT    NOT NULL DEFAULT 'other',
                quantity   REAL    NOT NULL,
                unit       TEXT,
                updated_at TEXT    NOT NULL,
                updated_by TEXT    NOT NULL,
                seq        INTEGER NOT NULL
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_items_seq ON items(seq)")
        _canonicalise_legacy_timestamps(conn)
        conn.commit()
    finally:
        conn.close()


def _canonicalise_legacy_timestamps(
    conn: sqlite3.Connection,
) -> None:
    rows = conn.execute("SELECT id, updated_at FROM items").fetchall()
    for row in rows:
        canonical = timestamps.to_js_iso_string(timestamps.parse(row["updated_at"]))
        if canonical != row["updated_at"]:
            conn.execute(
                "UPDATE items SET updated_at = ? WHERE id = ?", (canonical, row["id"])
            )
