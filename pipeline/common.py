"""Helpers shared by the geometry and aggregation steps."""
from __future__ import annotations

import csv
import json
from functools import lru_cache
from pathlib import Path

import orjson

from config import DATA_DIR, EXTRACT_DIR, GEN_DIR

# Map sites (number of bomb sites per map)
SITE_COUNT = {"haven": 3, "lotus": 3}

# Optional per-map override of inferred site letters, left-to-right order of plant clusters
# after the attackers-at-bottom rotation. e.g. {"ascent": "BA"}
SITE_ORDER: dict[str, str] = {}

ULT_SLOT = "ULTIMATE"
SIGNATURE_SLOT = "ABILITY_2"  # GRID "E" ability. Free each round for most agents.

WEAPONS = {
    "classic", "shorty", "frenzy", "ghost", "sheriff", "bandit", "stinger", "spectre", "bucky", "judge",
    "bulldog", "guardian", "phantom", "vandal", "marshal", "outlaw", "operator", "ares", "odin", "melee", "knife",
}
SNIPERS = {"operator", "marshal", "outlaw"}


def load_json(p: Path):
    return orjson.loads(p.read_bytes())


def write_json(rel: str, obj) -> None:
    dst = GEN_DIR / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(orjson.dumps(obj, option=orjson.OPT_NON_STR_KEYS))


def mark_built() -> None:
    """Tells a running app that a step has finished, so it reads the files again (src/lib/server/build.ts).

    Call it after the last file is written: an earlier stamp would let the app keep half of the old data."""
    GEN_DIR.mkdir(parents=True, exist_ok=True)
    (GEN_DIR / "built").touch()


def iter_extracts(ids=None):
    files = sorted(EXTRACT_DIR.glob("*.json"))
    for f in files:
        if ids is not None and f.stem not in ids:
            continue
        yield load_json(f)


@lru_cache(maxsize=1)
def series_index() -> dict[str, dict]:
    with open(DATA_DIR / "val" / "series.csv", newline="", encoding="utf-8") as f:
        return {r["series_id"]: r for r in csv.DictReader(f)}


def circuit(event: str) -> str:
    return "gc" if "Game Changers" in event else "vct"


def title(s: str | None) -> str:
    if not s:
        return "Unknown"
    special = {"kay/o": "KAY/O", "kayo": "KAY/O"}
    return special.get(s.lower(), s.replace("-", " ").title())


def dumps(obj) -> str:
    return json.dumps(obj, separators=(",", ":"))
