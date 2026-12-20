"""Minimap and coordinate transform for every map.

Preferred: the official minimap from valorant-api.com (downloaded by assets.py) with its
published in-game -> minimap transform and named callouts (sites, spawns, "A Main", ...).
Fallback when those assets are missing: draw the walkable area from the density of kill
and ability-cast positions and find bomb sites by clustering plant positions.

Output: data/generated/maps/{map}.json and {map}.png
"""
from __future__ import annotations

import collections
import io

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from scipy.cluster.vq import kmeans2

from common import SITE_COUNT, SITE_ORDER, iter_extracts, load_json, write_json
from config import GEN_DIR

N = 320  # density grid
IMG = 900


def tf(x, y, rot):
    """GRID (x, y) -> screen (u right, v down), then rot quarter turns."""
    u, v = np.asarray(y, float), -np.asarray(x, float)
    for _ in range(rot):
        u, v = -v, u
    return u, v


def collect():
    pts = collections.defaultdict(list)
    spawn = collections.defaultdict(lambda: {"attacker": [], "defender": []})
    plants = collections.defaultdict(list)
    for d in iter_extracts():
        for g in d["games"].values():
            m = g["map"]
            side_of = {}
            for rn, r in g["rounds"].items():
                for tid, t in (r.get("teams") or {}).items():
                    side_of[(rn, tid)] = t["side"]
                for k in r["kills"]:
                    for p in (k["kp"], k["vp"]):
                        if p:
                            pts[m].append(p)
                if r.get("plant") and r["plant"].get("p"):
                    plants[m].append(r["plant"]["p"])
            windows = [(r["start"], r["ft"], rn) for rn, r in g["rounds"].items() if r.get("start") and r.get("ft")]
            for c in g["casts"]:
                if c[4]:
                    pts[m].append(c[4])
                if c[4] is None:
                    continue
                p = g["players"].get(c[1])
                if not p:
                    continue
                for s0, f, rn in windows:
                    if s0 <= c[0] < f:  # buy-phase cast: the player is still in spawn
                        sd = side_of.get((rn, p["team"]))
                        if sd in ("attacker", "defender"):
                            spawn[m][sd].append(c[4])
                        break
    return pts, spawn, plants


def build(m, P, spawn, plants):
    P = np.array(P, float)
    atk = np.array(spawn["attacker"] or [[0, 0]], float)
    dfd = np.array(spawn["defender"] or [[0, 0]], float)
    best = None
    for rot in range(4):
        _, av = tf(atk[:, 0], atk[:, 1], rot)
        _, dv = tf(dfd[:, 0], dfd[:, 1], rot)
        score = np.median(av) - np.median(dv)
        if best is None or score > best[0]:
            best = (score, rot)
    rot = best[1]
    U, V = tf(P[:, 0], P[:, 1], rot)
    lo = np.percentile(np.c_[U, V], 0.2, axis=0)
    hi = np.percentile(np.c_[U, V], 99.8, axis=0)
    span = float(max(hi - lo) * 1.08)
    c = (lo + hi) / 2
    lo = c - span / 2

    H, _, _ = np.histogram2d(V, U, bins=N, range=[[lo[1], lo[1] + span], [lo[0], lo[0] + span]])
    mask = ndimage.binary_closing(H >= 2, iterations=2)
    hl, hn = ndimage.label(~mask)
    hs = ndimage.sum(~mask, hl, range(1, hn + 1))
    mask |= np.isin(hl, 1 + np.where(hs < 60)[0])
    lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    mask = np.isin(lab, 1 + np.where(sizes > 40)[0])

    big = np.array(Image.fromarray((mask * 255).astype("uint8")).resize((IMG, IMG), Image.BILINEAR).filter(ImageFilter.GaussianBlur(2.2)))
    fl = big > 128
    edge = fl & ~ndimage.binary_erosion(fl, iterations=3)
    dens = np.array(Image.fromarray((np.log1p(H) / max(np.log1p(H).max(), 1) * 255).astype("uint8")).resize((IMG, IMG), Image.BILINEAR)) / 255.0
    img = np.zeros((IMG, IMG, 4), "uint8")
    floor = np.array([30, 41, 59], float)
    deep = np.array([51, 65, 85], float)
    img[fl, :3] = (floor * (1 - dens[fl, None]) + deep * dens[fl, None]).astype("uint8")
    img[fl, 3] = 255
    img[edge, :3] = [100, 116, 139]
    img[edge, 3] = 255

    def norm(x, y):
        u, v = tf(x, y, rot)
        return (u - lo[0]) / span, (v - lo[1]) / span

    # bomb sites
    sites = []
    if plants:
        pl = np.array(plants, float)
        pu, pv = norm(pl[:, 0], pl[:, 1])
        X = np.c_[pu, pv]
        k = SITE_COUNT.get(m, 2)
        cent, labs = kmeans2(X, k, minit="++", seed=7)
        order = list(np.argsort(cent[:, 0]))
        letters = SITE_ORDER.get(m, "ABC"[:k])
        yy, xx = np.mgrid[0:IMG, 0:IMG]
        for i, o in enumerate(order):
            pts = X[labs == o]
            cu, cv = pts.mean(0)
            r = float(np.percentile(np.hypot(pts[:, 0] - cu, pts[:, 1] - cv), 90) + 0.02)
            sites.append({"name": letters[i], "u": round(float(cu), 4), "v": round(float(cv), 4), "r": round(r, 4)})
            sel = fl & ((xx - cu * IMG) ** 2 + (yy - cv * IMG) ** 2 < (r * IMG) ** 2)
            img[sel, :3] = (img[sel, :3] * 0.7 + np.array([56, 140, 190]) * 0.3).astype("uint8")
        sites.sort(key=lambda s: s["name"])

    su = [float(np.median(a)) for a in norm(atk[:, 0], atk[:, 1])]
    sd = [float(np.median(a)) for a in norm(dfd[:, 0], dfd[:, 1])]
    buf = io.BytesIO()
    Image.fromarray(img, "RGBA").save(buf, "PNG", optimize=True)
    (GEN_DIR / "maps").mkdir(parents=True, exist_ok=True)
    (GEN_DIR / "maps" / f"{m}.png").write_bytes(buf.getvalue())
    meta = {
        "map": m, "rot": rot, "lo": [float(lo[0]), float(lo[1])], "span": span, "sites": sites,
        "spawn": {"attacker": su, "defender": sd}, "samples": int(len(P)),
    }
    write_json(f"maps/{m}.json", meta)
    return meta


def rotate(u, v, k):
    """Quarter turns clockwise inside the unit square."""
    for _ in range(k):
        u, v = 1 - v, u
    return u, v


def official(m, api, n_samples):
    """Use the real minimap: uv = (y * xm + xa, x * ym + ya), both in 0..1 of the image."""
    src = GEN_DIR / "maps" / f"{m}.official.png"
    im = Image.open(src).convert("RGBA")
    # crop to a square around the drawn map so it fills the frame, and fold the crop into the transform
    W = im.size[0]
    ys, xs = np.nonzero(np.array(im)[..., 3] > 10)
    x0, x1, y0, y1 = xs.min() / W, (xs.max() + 1) / W, ys.min() / W, (ys.max() + 1) / W
    side = max(x1 - x0, y1 - y0) * 1.04
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bx, by = cx - side / 2, cy - side / 2
    canvas = Image.new("RGBA", (round(side * W), round(side * W)), (0, 0, 0, 0))
    canvas.paste(im, (round(-bx * W), round(-by * W)))
    im = canvas.resize((1000, 1000), Image.LANCZOS)
    # turn the map so attackers spawn at the bottom and defenders at the top
    sp_c = {c["super"].split()[0]: (c["x"], c["y"]) for c in api["callouts"] if c["region"] == "Spawn"}
    side, bx, by = float(side), float(bx), float(by)
    api = {**api, "xm": api["xm"] / side, "ym": api["ym"] / side, "xa": (api["xa"] - bx) / side, "ya": (api["ya"] - by) / side}
    def uv0(x, y):
        return y * api["xm"] + api["xa"], x * api["ym"] + api["ya"]

    rot = 0
    if "Attacker" in sp_c and "Defender" in sp_c:
        best = None
        for k in range(4):
            au, av = rotate(*uv0(*sp_c["Attacker"]), k)
            du, dv = rotate(*uv0(*sp_c["Defender"]), k)
            if best is None or av - dv > best[0]:
                best = (av - dv, k)
        rot = best[1]
    for _ in range(rot):
        im = im.transpose(Image.ROTATE_270)  # 90 degrees clockwise, matching rotate()
    # recolour the white minimap for the dark theme: keep its alpha, tint floors slate and walls lighter
    a = np.array(im)
    lum = a[..., :3].mean(-1) / 255.0
    out = np.zeros_like(a)
    floor = np.array([36, 48, 68], float)
    wall = np.array([120, 138, 164], float)
    mix = np.clip((lum - 0.55) / 0.45, 0, 1)[..., None]
    out[..., :3] = (floor * (1 - mix) + wall * mix).astype("uint8")
    out[..., 3] = a[..., 3]
    buf = io.BytesIO()
    Image.fromarray(out, "RGBA").save(buf, "PNG", optimize=True)
    (GEN_DIR / "maps" / f"{m}.png").write_bytes(buf.getvalue())


    def uv(x, y):
        u, v = rotate(*uv0(x, y), rot)
        return round(u, 4), round(v, 4)

    callouts = []
    sites, spawn = [], {}
    for c in api["callouts"]:
        u, v = uv(c["x"], c["y"])
        name = c["region"] if c["super"] in ("Mid",) and c["region"] != "Mid" else (c["region"] if c["region"].startswith(c["super"]) else f"{c['super']} {c['region']}")
        if c["super"] == "Mid":
            name = "Mid" if c["region"] == "Mid" else f"Mid {c['region']}"
        if c["region"] == "Spawn":
            spawn["attacker" if c["super"].startswith("Attacker") else "defender"] = [u, v]
            name = "Attacker Spawn" if c["super"].startswith("Attacker") else "Defender Spawn"
        if c["region"] == "Site" and c["super"] in "ABC":
            sites.append({"name": c["super"], "u": u, "v": v, "r": 0.06})
        callouts.append({"name": name, "u": u, "v": v})
    sites.sort(key=lambda s: s["name"])
    meta = {
        "map": m, "rot": rot, "lo": [0, 0], "span": 1, "official": True, "api": {k: api[k] for k in ("xm", "ym", "xa", "ya")},
        "sites": sites, "spawn": {"attacker": spawn.get("attacker", [0.5, 0.9]), "defender": spawn.get("defender", [0.5, 0.1])},
        "callouts": callouts, "samples": n_samples,
    }
    write_json(f"maps/{m}.json", meta)
    return meta


def main():
    pts, spawn, plants = collect()
    api_maps = {}
    p = GEN_DIR / "assets" / "maps.json"
    if p.exists():
        api_maps = load_json(p)
    for m in sorted(pts):
        if len(pts[m]) < 3000:
            continue
        if m in api_maps and (GEN_DIR / "maps" / f"{m}.official.png").exists():
            meta = official(m, api_maps[m], len(pts[m]))
            print(m, "official minimap, sites", [s["name"] for s in meta["sites"]], "callouts", len(meta["callouts"]))
            continue
        meta = build(m, pts[m], spawn[m], plants[m])
        print(m, "rot", meta["rot"], "sites", [s["name"] for s in meta["sites"]], "samples", meta["samples"])


if __name__ == "__main__":
    main()
