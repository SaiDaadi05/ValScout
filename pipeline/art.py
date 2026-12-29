"""Large agent art and weapon pictures from valorant-api.com, the source the app already uses.

  data/generated/art/agent/{agent}.webp   full agent, trimmed, 1100 px high
  data/generated/art/gun/{weapon}.webp    weapon, 720 px wide at most
  data/generated/art/gear/{1,2,3}.webp    light armor, regen shield, heavy armor
  data/generated/art/index.json            sizes, facing, colors, prices

They are game art, so they stay in the gitignored data folder.

Usage: npm run loadouts, after npm run pipeline (which runs it too)
"""
from __future__ import annotations

import io
import json
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from assets import API, file_key, get, key
from config import GEN_DIR

OUT = GEN_DIR / "art"


def fetch(url: str) -> Image.Image:
    im = Image.open(io.BytesIO(get(url)))
    im.load()
    return im.convert("RGBA")


def trim(im: Image.Image) -> Image.Image:
    box = im.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox()
    return im.crop(box) if box else im


def save(im: Image.Image, rel: str, h: int | None = None, w: int | None = None, q: int = 82) -> list[int]:
    s = min((h or 1e9) / im.height, (w or 1e9) / im.width, 1)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    im.save(p, "WEBP", quality=q, method=5)
    return [im.width, im.height]


def agent(a: dict) -> tuple[str, dict]:
    k = file_key(a["displayName"])
    full = trim(fetch(a.get("fullPortraitV2") or a["fullPortrait"]))
    size = save(full, f"agent/{k}.webp", h=1100)
    return key(a["displayName"]), {
        "file": k, "name": a["displayName"], "role": (a.get("role") or {}).get("displayName"), "size": size,
        "right": a.get("isFullPortraitRightFacing"), "colors": ["#" + c[:6] for c in a.get("backgroundGradientColors") or []],
    }


def gun(w: dict) -> tuple[str, dict]:
    k = key(w["displayName"])
    size = save(trim(fetch(w["displayIcon"])), f"gun/{k}.webp", w=720)
    return k, {"name": w["displayName"], "size": size, "cost": (w.get("shopData") or {}).get("cost") or 0, "kind": w["category"].split("::")[-1]}


def main() -> None:
    js = lambda p: json.loads(get(f"{API}/{p}"))["data"]  # noqa: E731
    with ThreadPoolExecutor(6) as ex:
        agents = dict(ex.map(agent, js("agents?isPlayableCharacter=true")))
        guns = dict(ex.map(gun, js("weapons")))
    code = {"Light Armor": 1, "Regen Shield": 2, "Heavy Armor": 3}
    for g in js("gear"):
        if g["displayName"] in code:
            save(trim(fetch(g["displayIcon"])), f"gear/{code[g['displayName']]}.webp", h=120)
    (OUT / "index.json").write_text(json.dumps({"agents": agents, "guns": guns}))
    print(len(agents), "agents,", len(guns), "weapons")


if __name__ == "__main__":
    main()
