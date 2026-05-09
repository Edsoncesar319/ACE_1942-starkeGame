"""SQLite persistence for Sky Ace 1942 scores."""

from __future__ import annotations

import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "data" / "aces.db"


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_name TEXT NOT NULL,
                score INTEGER NOT NULL,
                kills INTEGER NOT NULL DEFAULT 0,
                shots_fired INTEGER NOT NULL DEFAULT 0,
                shots_hit INTEGER NOT NULL DEFAULT 0,
                accuracy_percent REAL,
                flight_seconds REAL,
                mission_won INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT (datetime('now'))
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_scores_points ON scores(score DESC)")
        conn.commit()
