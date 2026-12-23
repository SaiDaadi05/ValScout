/**
 * Hand-reconstructed map detail (mapRegistry `detail`): raised floors, stairs, walls with openings,
 * real crate footprints and map mechanics. Pure functions shared by the collision grid
 * (geometry.ts) and the renderer, so what you see is what sight lines and snapping use.
 */
import { COVER, FLOOR, LEDGE, VOID, WALL, type DoorSpec, type MapConfig3D, type MapDetail, type MechState, type PanelSpec, type Rect, type StairSpec, type XZ, type ZoneSpec } from "./types.ts";

export const DEFAULT_MECH: MechState = { doors: "closed", rotation: 0 };

export function inRect(r: Rect, x: number, z: number) {
  return x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
}

export function pointInPoly(p: XZ[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i];
    const [xj, zj] = p[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function zonePoly(z: ZoneSpec): XZ[] {
  if (z.poly) return z.poly;
  const [x0, z0, x1, z1] = z.rect!;
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

export function inZone(z: ZoneSpec, x: number, zz: number) {
  return z.rect ? inRect(z.rect, x, zz) : pointInPoly(z.poly!, x, zz);
}

/** fraction along a stair from its low end (0) to its high end (1) */
export function stairT(s: StairSpec, x: number, z: number) {
  const [x0, z0, x1, z1] = s.rect;
  return s.up === "n" ? (z1 - z) / (z1 - z0) : s.up === "s" ? (z - z0) / (z1 - z0) : s.up === "e" ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0);
}

/** Authored floor height at a point, or null where the detail says nothing (stairs win over zones; later zones win). */
export function detailHeight(d: MapDetail | undefined, x: number, z: number): number | null {
  if (!d) return null;
  for (const s of d.stairs ?? []) if (inRect(s.rect, x, z)) {
    if (s.ramp) return s.y0 + (s.y1 - s.y0) * Math.max(0, Math.min(1, stairT(s, x, z)));
    // stepped: each tread is level
    const n = Math.max(2, Math.round(Math.abs(s.y1 - s.y0) / 0.18));
    const k = Math.min(n - 1, Math.floor(Math.max(0, Math.min(0.9999, stairT(s, x, z))) * n));
    return s.y0 + ((s.y1 - s.y0) * (k + 1)) / n;
  }
  const zs = d.zones ?? [];
  for (let i = zs.length - 1; i >= 0; i--) if (inZone(zs[i], x, z)) return zs[i].y;
  return null;
}

export function hasFloorDetail(d: MapDetail | undefined) {
  return !!d && ((d.zones?.length ?? 0) > 0 || (d.stairs?.length ?? 0) > 0);
}

/** Cells covered by a segment a->b of thickness t, as [cell index, s along the segment]. */
function segmentCells(n: number, cell: number, a: XZ, b: XZ, t: number, f: (i: number, s: number) => void) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L = Math.hypot(dx, dz) || 1e-6;
  const ux = dx / L;
  const uz = dz / L;
  const half = t / 2 + cell * 0.5;
  const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - half) / cell));
  const x1 = Math.min(n - 1, Math.ceil((Math.max(a[0], b[0]) + half) / cell));
  const z0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - half) / cell));
  const z1 = Math.min(n - 1, Math.ceil((Math.max(a[1], b[1]) + half) / cell));
  for (let gz = z0; gz <= z1; gz++)
    for (let gx = x0; gx <= x1; gx++) {
      const px = (gx + 0.5) * cell - a[0];
      const pz = (gz + 0.5) * cell - a[1];
      const s = px * ux + pz * uz;
      const d = Math.abs(px * -uz + pz * ux);
      if (s >= -cell * 0.25 && s <= L + cell * 0.25 && d <= Math.max(t / 2, cell * 0.5)) f(gz * n + gx, s);
    }
}

/** Widest crack (metres) between a door's end and the wall beside it that is a tracing error, not an opening. */
const SEAL_M = 1.25;
/** Longest free-standing line (metres) beside a door that is read as the rest of the door's wall. */
const STUB_M = 4;

/**
 * A door or panel fills its doorway in game, but its measured ends can fall short of the wall traced
 * from the minimap. Stretch each end to the wall if one is close by, so no sight line slips past. A
 * thin line that carries on from the door to a wall was traced as a low ledge: it is the wall the
 * door sits in, so it becomes one (`kind` is updated).
 */
export function sealToWalls(kind: Uint8Array, n: number, cell: number, a: XZ, b: XZ): [XZ, XZ] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
  const u: XZ = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const reach = (p: XZ, s: number): XZ => {
    const at = (d: number) => {
      const gx = Math.floor((p[0] + u[0] * s * d) / cell);
      const gz = Math.floor((p[1] + u[1] * s * d) / cell);
      return gx < 0 || gz < 0 || gx >= n || gz >= n ? VOID : kind[gz * n + gx];
    };
    const step = cell / 4;
    for (let d = 0; d <= SEAL_M; d += step) {
      const k = at(d);
      if (k !== WALL && k !== VOID && k !== LEDGE) continue;
      const end: XZ = [p[0] + u[0] * s * d, p[1] + u[1] * s * d];
      if (k === LEDGE) {
        let far = d;
        while (at(far) === LEDGE && far - d <= STUB_M) far += step;
        if (at(far) !== WALL && at(far) !== VOID) return p;
        // the line is up to 3 cells wide
        segmentCells(n, cell, end, [p[0] + u[0] * s * far, p[1] + u[1] * s * far], cell * 3, (i) => {
          if (kind[i] === LEDGE) kind[i] = WALL;
        });
      }
      return end;
    }
    return p;
  };
  return [reach(a, -1), reach(b, 1)];
}

/** Cells inside a rotated rectangle (centre c, size w x d, rotation deg clockwise on the map). */
/** Top height of a profiled box at u (0..1 along its width), linear between the profile points. */
export function profileHeight(profile: [number, number][], u: number): number {
  if (u <= profile[0][0]) return profile[0][1];
  for (let k = 1; k < profile.length; k++) {
    const [u0, h0] = profile[k - 1];
    const [u1, h1] = profile[k];
    if (u <= u1) return u1 > u0 ? h0 + ((h1 - h0) * (u - u0)) / (u1 - u0) : h1;
  }
  return profile[profile.length - 1][1];
}

export function boxCells(n: number, cell: number, c: XZ, w: number, d: number, rot: number, f: (i: number, lx: number) => void) {
  const r = (rot * Math.PI) / 180;
  const co = Math.cos(r);
  const si = Math.sin(r);
  const R = Math.hypot(w, d) / 2 + cell;
  const x0 = Math.max(0, Math.floor((c[0] - R) / cell));
  const x1 = Math.min(n - 1, Math.ceil((c[0] + R) / cell));
  const z0 = Math.max(0, Math.floor((c[1] - R) / cell));
  const z1 = Math.min(n - 1, Math.ceil((c[1] + R) / cell));
  for (let gz = z0; gz <= z1; gz++)
    for (let gx = x0; gx <= x1; gx++) {
      const px = (gx + 0.5) * cell - c[0];
      const pz = (gz + 0.5) * cell - c[1];
      const lx = px * co + pz * si;
      const lz = -px * si + pz * co;
      if (Math.abs(lx) <= w / 2 && Math.abs(lz) <= d / 2) f(gz * n + gx, lx);
    }
}

/** Rotating door panel footprint at `deg` from closed: segment through the pivot. */
export function rotatingDoorSegment(pivot: XZ, w: number, axis: "x" | "z" | undefined, deg: number): [XZ, XZ] {
  const base = axis === "z" ? Math.PI / 2 : 0;
  const a = base + (deg * Math.PI) / 180;
  const hx = (Math.cos(a) * w) / 2;
  const hz = (Math.sin(a) * w) / 2;
  return [
    [pivot[0] - hx, pivot[1] - hz],
    [pivot[0] + hx, pivot[1] + hz],
  ];
}

/**
 * Stamps the detail into the cell grid. `kind` is updated in place; the returned array holds, per
 * cell, the height of the stamped solid above its floor (NaN = not stamped).
 */
export function stampDetail(kind: Uint8Array, n: number, cell: number, d: MapDetail, mech: MechState): { above: Float32Array; own: Uint8Array; doors: DoorSpec[]; panels: PanelSpec[] } {
  const above = new Float32Array(n * n).fill(NaN);
  /** 1 = cell belongs to an authored wall or door: the renderer draws those itself (arches, lintels, door states) */
  const own = new Uint8Array(n * n);
  // 0a. solid minimap areas that are really walkable (ledges): floor
  for (const r of d.walkable ?? [])
    for (let gz = Math.max(0, Math.floor(r[1] / cell)); gz < Math.min(n, Math.ceil(r[3] / cell)); gz++)
      for (let gx = Math.max(0, Math.floor(r[0] / cell)); gx < Math.min(n, Math.ceil(r[2] / cell)); gx++) if (kind[gz * n + gx] === WALL || kind[gz * n + gx] === VOID) kind[gz * n + gx] = FLOOR;
  // 0b. floor the minimap draws wider than it is (a passage pushed in): solid
  for (const r of d.solid ?? [])
    for (let gz = Math.max(0, Math.floor(r[1] / cell)); gz < Math.min(n, Math.ceil(r[3] / cell)); gz++)
      for (let gx = Math.max(0, Math.floor(r[0] / cell)); gx < Math.min(n, Math.ceil(r[2] / cell)); gx++) kind[gz * n + gx] = WALL;
  // 0. minimap drawings that aren't floor (route lines and their arrows): cleared, then the walls and
  // rails that only existed because of them go too
  if (d.voids?.length || d.voidAt?.length) {
    const cleared = new Uint8Array(n * n);
    for (const r of d.voids ?? [])
      for (let gz = Math.max(0, Math.floor(r[1] / cell)); gz < Math.min(n, Math.ceil(r[3] / cell)); gz++)
        for (let gx = Math.max(0, Math.floor(r[0] / cell)); gx < Math.min(n, Math.ceil(r[2] / cell)); gx++) cleared[gz * n + gx] = 1;
    const walkable = (i: number) => kind[i] === FLOOR || kind[i] === COVER || kind[i] === LEDGE;
    for (const [x, z] of d.voidAt ?? []) {
      const s = Math.floor(z / cell) * n + Math.floor(x / cell);
      if (s < 0 || s >= n * n || !walkable(s) || cleared[s]) continue;
      const q = [s];
      cleared[s] = 1;
      while (q.length) {
        const i = q.pop()!;
        const gx = i % n;
        for (const j of [gx > 0 ? i - 1 : -1, gx < n - 1 ? i + 1 : -1, i - n, i + n])
          if (j >= 0 && j < n * n && !cleared[j] && walkable(j)) {
            cleared[j] = 1;
            q.push(j);
          }
      }
    }
    for (let i = 0; i < n * n; i++) if (cleared[i]) kind[i] = VOID;
    // near the cleared area: walls with no floor within 1.5 m go, rails facing the void become walls
    // (box counts from 2D prefix sums, so this stays fast on big maps)
    const sum = (f: (i: number) => boolean) => {
      const S = new Int32Array((n + 1) * (n + 1));
      for (let z = 0; z < n; z++)
        for (let x = 0; x < n; x++) S[(z + 1) * (n + 1) + x + 1] = (f(z * n + x) ? 1 : 0) + S[z * (n + 1) + x + 1] + S[(z + 1) * (n + 1) + x] - S[z * (n + 1) + x];
      return (gx: number, gz: number, r: number) => {
        const x0 = Math.max(0, gx - r);
        const z0 = Math.max(0, gz - r);
        const x1 = Math.min(n, gx + r + 1);
        const z1 = Math.min(n, gz + r + 1);
        return S[z1 * (n + 1) + x1] - S[z0 * (n + 1) + x1] - S[z1 * (n + 1) + x0] + S[z0 * (n + 1) + x0];
      };
    };
    const clearedNear = sum((i) => cleared[i] === 1);
    const floorNear = sum((i) => kind[i] === FLOOR || kind[i] === COVER);
    const R = Math.round(1.5 / cell);
    const span = Math.round(14 / cell);
    const changes: [number, number][] = [];
    for (let i = 0; i < n * n; i++) {
      if (kind[i] !== WALL && kind[i] !== LEDGE) continue;
      const gx = i % n;
      const gz = (i / n) | 0;
      if (!clearedNear(gx, gz, span)) continue;
      if (kind[i] === WALL && !floorNear(gx, gz, R)) changes.push([i, VOID]);
      else if (kind[i] === LEDGE && clearedNear(gx, gz, 1)) changes.push([i, WALL]);
    }
    for (const [i, k] of changes) kind[i] = k;
  }
  // 1. drop auto boxes, ledges and small wall pieces replaced by authored geometry (whole connected
  // pieces: boxes and ledges whose centre is in a remove rect, walls only when entirely inside one)
  if (d.remove?.length) {
    const seen = new Uint8Array(n * n);
    for (let s = 0; s < n * n; s++) {
      if (seen[s] || (kind[s] !== COVER && kind[s] !== LEDGE && kind[s] !== WALL)) continue;
      const k = kind[s];
      const comp = [s];
      seen[s] = 1;
      let cx = 0;
      let cz = 0;
      let x0 = Infinity;
      let x1 = -Infinity;
      let z0 = Infinity;
      let z1 = -Infinity;
      for (let q = 0; q < comp.length; q++) {
        const i = comp[q];
        cx += (i % n) + 0.5;
        cz += Math.floor(i / n) + 0.5;
        x0 = Math.min(x0, i % n);
        x1 = Math.max(x1, (i % n) + 1);
        z0 = Math.min(z0, Math.floor(i / n));
        z1 = Math.max(z1, Math.floor(i / n) + 1);
        const x = i % n;
        for (const j of [i - 1, i + 1, i - n, i + n]) {
          if (j < 0 || j >= n * n || seen[j] || kind[j] !== k) continue;
          if ((j === i - 1 && x === 0) || (j === i + 1 && x === n - 1)) continue;
          seen[j] = 1;
          comp.push(j);
        }
      }
      cx = (cx / comp.length) * cell;
      cz = (cz / comp.length) * cell;
      const hit = k === WALL ? d.remove.some((r) => inRect(r, x0 * cell, z0 * cell) && inRect(r, x1 * cell, z1 * cell)) : d.remove.some((r) => inRect(r, cx, cz));
      if (hit) for (const i of comp) kind[i] = FLOOR;
    }
  }
  // 2. authored walls; doorways stay walkable, windows are solid only up to the sill (sight passes above)
  for (const w of d.walls ?? [])
    segmentCells(n, cell, w.a, w.b, w.t, (i, s) => {
      own[i] = 1;
      const op = (w.openings ?? []).find((o) => s >= o.s0 && s <= o.s1);
      if (op && !op.sill) {
        if (kind[i] === WALL && Number.isNaN(above[i])) return; // never open a hole in a traced wall here
        kind[i] = FLOOR;
        return;
      }
      kind[i] = WALL;
      above[i] = (w.y0 ?? 0) + (op ? op.sill! : w.h);
    });
  // 3. authored cover
  for (const b of d.boxes ?? [])
    boxCells(n, cell, b.c, b.w, b.d, b.rot ?? 0, (i, lx) => {
      if (kind[i] === WALL) return;
      kind[i] = COVER;
      const h = b.profile ? profileHeight(b.profile, lx / b.w + 0.5) : b.h;
      above[i] = Math.max(Number.isNaN(above[i]) ? 0 : above[i], (b.y0 ?? 0) + h);
    });
  // 4. auto boxes with a known height
  for (const bh of d.boxHeights ?? []) {
    const gx = Math.floor(bh.at[0] / cell);
    const gz = Math.floor(bh.at[1] / cell);
    const s = gz * n + gx;
    if (gx < 0 || gz < 0 || gx >= n || gz >= n || kind[s] !== COVER) continue;
    const comp = [s];
    const seen = new Set(comp);
    for (let q = 0; q < comp.length; q++)
      for (const j of [comp[q] - 1, comp[q] + 1, comp[q] - n, comp[q] + n])
        if (j >= 0 && j < n * n && !seen.has(j) && kind[j] === COVER) {
          seen.add(j);
          comp.push(j);
        }
    for (const i of comp) if (Number.isNaN(above[i])) above[i] = bh.h;
  }
  // 5. mechanics in their current state
  const doors = (d.doors ?? []).map((dr) => {
    if (dr.type === "rotating" || !dr.a || !dr.b) return dr;
    const [a, b] = sealToWalls(kind, n, cell, dr.a, dr.b);
    return { ...dr, a, b };
  });
  const panels = (d.panels ?? []).map((p) => {
    if (p.type === "glass") return p;
    const [a, b] = sealToWalls(kind, n, cell, p.a, p.b);
    return { ...p, a, b };
  });
  for (const dr of doors) {
    if (dr.type === "shutter" || dr.type === "auto") {
      if (!dr.a || !dr.b) continue;
      const closed = dr.type === "auto" ? true : mech.doors === "closed";
      segmentCells(n, cell, dr.a, dr.b, dr.t ?? 0.4, (i) => {
        own[i] = 1;
        if (closed) {
          kind[i] = WALL;
          above[i] = (dr.y0 ?? 0) + dr.h;
        } else if (kind[i] !== WALL || !Number.isNaN(above[i])) kind[i] = FLOOR;
      });
    } else if (dr.type === "rotating" && dr.pivot && dr.w) {
      const [a, b] = rotatingDoorSegment(dr.pivot, dr.w, dr.axis, mech.rotation);
      // clear the closed footprint first so a turned door opens the gaps it should
      const [ca, cb] = rotatingDoorSegment(dr.pivot, dr.w, dr.axis, 0);
      segmentCells(n, cell, ca, cb, dr.t ?? 0.5, (i) => {
        own[i] = 1;
        if (Number.isNaN(above[i]) && kind[i] !== WALL) kind[i] = FLOOR;
      });
      segmentCells(n, cell, a, b, dr.t ?? 0.5, (i) => {
        own[i] = 1;
        kind[i] = WALL;
        above[i] = (dr.y0 ?? 0) + dr.h;
      });
    }
  }
  // 6. panels and glass: glass lets sight through above its sill; a breakable panel blocks until destroyed
  for (const p of panels) {
    if (p.type === "glass") {
      segmentCells(n, cell, p.a, p.b, 0.4, (i) => {
        if (kind[i] === WALL) above[i] = p.y0 ?? 1;
      });
      continue;
    }
    segmentCells(n, cell, p.a, p.b, 0.5, (i) => {
      own[i] = 1;
      if (mech.doors === "destroyed") kind[i] = FLOOR;
      else {
        kind[i] = WALL;
        above[i] = (p.y0 ?? 0) + p.h;
      }
    });
  }
  return { above, own, doors, panels };
}

/**
 * Wall height above the floor for every cell (used where the cell is wall): the map default, or within `r` of
 * measured points (detail.wallTops) the height of the nearest one, so each stretch of wall gets one flat top.
 */
export function wallHeights(config: MapConfig3D, n: number, cell: number): Float32Array {
  const out = new Float32Array(n * n).fill(config.wallHeight.m);
  const pts = config.detail?.wallTops;
  if (!pts?.length) return out;
  const best = new Float32Array(n * n).fill(Infinity);
  for (const p of pts) {
    const r = p.r ?? 8;
    const R = Math.ceil(r / cell);
    const cx = Math.floor(p.at[0] / cell);
    const cy = Math.floor(p.at[1] / cell);
    for (let y = Math.max(0, cy - R); y <= Math.min(n - 1, cy + R); y++)
      for (let x = Math.max(0, cx - R); x <= Math.min(n - 1, cx + R); x++) {
        const i = y * n + x;
        const d = Math.hypot((x + 0.5) * cell - p.at[0], (y + 0.5) * cell - p.at[1]);
        if (d > r || d >= best[i]) continue;
        best[i] = d;
        out[i] = p.h;
      }
  }
  return out;
}
