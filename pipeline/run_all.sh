#!/usr/bin/env bash
# Build all scouting data from a local clone of the GRID starter repo.
set -euo pipefail
cd "$(dirname "$0")"
python3 extract.py
# official minimaps and ability icons; without network the maps fall back to layouts drawn from positions
python3 assets.py || echo "warning: could not reach valorant-api.com, using drawn map layouts and no icons"
python3 geometry.py
python3 aggregate.py
python3 patterns.py
# guns, armor and credits of every round, and the large agent and weapon art
python3 loadouts.py
python3 art.py || echo "warning: could not reach valorant-api.com, pages stay without agent and weapon art"
