"""Download official map minimaps and agent / ability icons from valorant-api.com.

valorant-api.com is a free community API that serves VALORANT game assets. Its map entries
carry the transform from in-game coordinates to minimap coordinates, and the GRID feed uses
the same in-game coordinates, so positions land on the real map.

Output (all under the gitignored data/generated/):
  assets/maps.json            valorant-api map entries (transform + callouts)
  maps/{map}.official.png     official minimap
  icons/{agent}.png           agent portrait
  icons/{agent}-{slot}.png    ability icon (slot = GRENADE, ABILITY_1, ABILITY_2, ULTIMATE, PASSIVE)
  icons/index.json            {agents: {agent: {name, file, role, slots}}, abilities: {normalised name: {name, icon}}}
"""
from __future__ import annotations

import json
import urllib.request

from common import write_json
from config import GEN_DIR

API = "https://valorant-api.com/v1"
SLOT = {"Grenade": "GRENADE", "Ability1": "ABILITY_1", "Ability2": "ABILITY_2", "Ultimate": "ULTIMATE", "Passive": "PASSIVE"}


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "valc9scout-pipeline"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def key(name: str) -> str:
    """Agent or map name as GRID writes it: lower case, KAY/O -> kay/o, file-safe variant drops the slash."""
    return name.lower()


def file_key(name: str) -> str:
    return key(name).replace("/", "")


def norm(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def save(rel: str, url: str | None) -> bool:
    if not url:
        return False
    p = GEN_DIR / rel
    if p.exists() and p.stat().st_size > 0:
        return True
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(get(url))
    return True


def main():
    maps = json.loads(get(f"{API}/maps"))["data"]
    keep = [m for m in maps if m.get("xMultiplier") and m.get("displayIcon")]
    write_json("assets/maps.json", {key(m["displayName"]): {
        "name": m["displayName"], "xm": m["xMultiplier"], "ym": m["yMultiplier"], "xa": m["xScalarToAdd"], "ya": m["yScalarToAdd"],
        "callouts": [{"super": c["superRegionName"], "region": c["regionName"], "x": c["location"]["x"], "y": c["location"]["y"]} for c in m.get("callouts") or []],
    } for m in keep})
    for m in keep:
        save(f"maps/{key(m['displayName'])}.official.png", m["displayIcon"])
    print("maps", len(keep))

    agents = json.loads(get(f"{API}/agents?isPlayableCharacter=true"))["data"]
    index = {}
    abilities = {}  # normalised ability name -> {name, icon}; GRID names abilities reliably, its slots less so
    for a in agents:
        ak = file_key(a["displayName"])
        save(f"icons/{ak}.png", a.get("displayIconSmall") or a.get("displayIcon"))
        slots = {}
        for ab in a.get("abilities") or []:
            slot = SLOT.get(ab.get("slot"))
            if not slot:
                continue
            slots[slot] = ab["displayName"]
            if save(f"icons/{ak}-{slot}.png", ab.get("displayIcon")):
                abilities[norm(ab["displayName"])] = {"name": ab["displayName"], "icon": f"{ak}-{slot}"}
        index[key(a["displayName"])] = {"name": a["displayName"], "file": ak, "role": (a.get("role") or {}).get("displayName"), "slots": slots}
    # names GRID uses for abilities that have since been renamed
    for old, new in {"cascade": "stormsurge", "nebuladissipate": "nebula", "stars": "astralform"}.items():
        if new in abilities:
            abilities.setdefault(old, abilities[new])
    write_json("icons/index.json", {"agents": index, "abilities": abilities})
    print("agents", len(index))


if __name__ == "__main__":
    main()
