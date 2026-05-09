"""Sky Ace 1942 — FastAPI server: static game + score API."""

from __future__ import annotations

import re
from pathlib import Path

from database import connect, init_db
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

STATIC_DIR = Path(__file__).resolve().parent / "static"

app = FastAPI(title="Sky Ace 1942 API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()


class ScoreSubmit(BaseModel):
    player_name: str = Field(..., min_length=1, max_length=24)
    score: int = Field(..., ge=0, le=99_999_999)
    kills: int = Field(default=0, ge=0, le=50_000)
    shots_fired: int = Field(default=0, ge=0, le=500_000)
    shots_hit: int = Field(default=0, ge=0, le=500_000)
    flight_seconds: float = Field(default=0.0, ge=0.0, le=86_400.0)
    mission_won: bool = False


class ScoreRow(BaseModel):
    id: int
    player_name: str
    score: int
    kills: int
    accuracy_percent: float | None
    flight_seconds: float | None
    mission_won: bool
    created_at: str


def _sanitize_name(name: str) -> str:
    cleaned = re.sub(r"[^\w\s\-]", "", name.strip(), flags=re.UNICODE)
    return cleaned[:24] or "ACE"


def _plausible_score(payload: ScoreSubmit) -> bool:
    """Reject obviously fabricated totals (light sanity check)."""
    if payload.shots_hit > payload.shots_fired:
        return False
    max_from_kills = payload.kills * 15000 + 2_000_000
    if payload.score > max_from_kills:
        return False
    return True


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "game": "sky_ace_1942"}


@app.get("/api/scores", response_model=list[ScoreRow])
def leaderboard(limit: int = Query(default=20, ge=1, le=100)) -> list[ScoreRow]:
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT id, player_name, score, kills, accuracy_percent, flight_seconds,
                   mission_won, created_at
            FROM scores
            ORDER BY score DESC, id ASC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [
        ScoreRow(
            id=r["id"],
            player_name=r["player_name"],
            score=r["score"],
            kills=r["kills"],
            accuracy_percent=r["accuracy_percent"],
            flight_seconds=r["flight_seconds"],
            mission_won=bool(r["mission_won"]),
            created_at=str(r["created_at"]),
        )
        for r in rows
    ]


@app.post("/api/scores", response_model=ScoreRow)
def submit_score(body: ScoreSubmit) -> ScoreRow:
    if not _plausible_score(body):
        raise HTTPException(status_code=400, detail="Score statistics inconsistent")

    name = _sanitize_name(body.player_name)
    acc = None
    if body.shots_fired > 0:
        acc = round(100.0 * body.shots_hit / body.shots_fired, 1)

    with connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO scores (
                player_name, score, kills, shots_fired, shots_hit,
                accuracy_percent, flight_seconds, mission_won
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                name,
                body.score,
                body.kills,
                body.shots_fired,
                body.shots_hit,
                acc,
                round(body.flight_seconds, 2),
                1 if body.mission_won else 0,
            ),
        )
        conn.commit()
        rid = cur.lastrowid
        row = conn.execute(
            """
            SELECT id, player_name, score, kills, accuracy_percent, flight_seconds,
                   mission_won, created_at
            FROM scores WHERE id = ?
            """,
            (rid,),
        ).fetchone()

    assert row is not None
    return ScoreRow(
        id=row["id"],
        player_name=row["player_name"],
        score=row["score"],
        kills=row["kills"],
        accuracy_percent=row["accuracy_percent"],
        flight_seconds=row["flight_seconds"],
        mission_won=bool(row["mission_won"]),
        created_at=str(row["created_at"]),
    )


app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")
