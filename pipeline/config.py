"""Shared paths and series selection for the data pipeline.

The GRID data is licensed for the hackathon only and must never be committed.
Point STL_DATA_DIR at a local clone of cloud9esports/stl-hackathon-2026-grid-starter
(default: a sibling folder next to this repo).
"""
from __future__ import annotations

import csv
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "stl-hackathon-2026-grid-starter"))
OUT_DIR = ROOT / "data"
EXTRACT_DIR = OUT_DIR / "extract"
GEN_DIR = OUT_DIR / "generated"

# Which events to scout. Pro Americas tier + Masters by default; add Game Changers with STL_EVENTS=all
EVENT_FILTER = os.environ.get("STL_EVENTS", "VCT Americas,VALORANT Masters")


def selected_series() -> list[dict]:
    with open(DATA_DIR / "val" / "series.csv", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if EVENT_FILTER == "all":
        return rows
    keys = [k.strip() for k in EVENT_FILTER.split(",")]
    return [r for r in rows if any(k in r["event"] for k in keys)]
