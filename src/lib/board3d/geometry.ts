/**
 * Builds a 3D map model from the app's own minimap image (the same picture and transform as the
 * 2D board) plus a per-map config of estimated heights. Pure and framework-free so it can be
 * tested in node.
 *
 * What the minimap tells us (confirmed by the image itself):
 *   - where the floor is (dark, opaque pixels) and where the map ends (transparent);
 *   - wall outlines (light lines), and enclosed areas inside the map that are not floor (solid
 *     building blocks);
 *   - small outlined squares inside the floor (boxes, crates, pillars).
 * What it does not tell us, so comes from the config and is labelled an estimate in the UI:
 *   - any height: wall height, box height, floor elevation per area, ramps and steps;
 *   - overlapping floors (a 2.5D height field has one floor per spot);
 *   - doors, windows and openings in walls above head height.
 */
import { COVER, FLOOR, LEDGE, VOID, WALL, type Block, type MapConfig3D, type MapModel, type MechState } from "./types.ts";
import { DEFAULT_MECH, boxCells, detailHeight, hasFloorDetail, stampDetail, wallHeights } from "./detail.ts";

export interface RasterImage {
  /** RGBA, row-major */
  data: Uint8ClampedArray | Uint8Array;
  w: number;
  h: number;
}

/** Target cell size. The minimap's wall lines are about 0.3 m wide and boxes 1-2 m, so 0.25 m keeps a box's inside apart from its outline. */
export const CELL_M = 0.25;
const MAX_N = 640;
/** Largest enclosed floor area (m^2) that is read as a box rather than a room. */
const COVER_MAX_M2 = 18;
/** Line cells within this distance (m) of solid ground are walls; farther ones are box outlines or free-standing ledges. */
const WALL_NEAR_M = 0.5;

/** Per-pixel class of the minimap (0 transparent, 1 floor, 2 line), with the same thresholds as the cells. */
export function rasterPixels(img: RasterImage): { w: number; cls: Uint8Array } {
  const w = Math.min(img.w, img.h);
  const cls = new Uint8Array(w * w);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * img.w + x) * 4;
      cls[y * w + x] = img.data[i + 3] < 100 ? 0 : img.data[i] >= 68 ? 2 : 1;
    }
  return { w, cls };
}

/** Classify each cell of an n x n grid from the minimap pixels: 0 transparent, 1 floor, 2 line. */
export function rasterToCells(img: RasterImage, n: number): Uint8Array {
  const out = new Uint8Array(n * n);
  const sx = img.w / n;
  const sy = img.h / n;
  for (let gy = 0; gy < n; gy++) {
    const y0 = Math.floor(gy * sy);
    const y1 = Math.max(y0 + 1, Math.floor((gy + 1) * sy));
    for (let gx = 0; gx < n; gx++) {
      const x0 = Math.floor(gx * sx);
      const x1 = Math.max(x0 + 1, Math.floor((gx + 1) * sx));
      let clear = 0;
      let line = 0;
      let tot = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * img.w + x) * 4;
          tot++;
          if (img.data[i + 3] < 100) clear++;
          // walls are drawn bright (red ~110-120), box and ledge outlines fainter (~80-100), floor 36
          else if (img.data[i] >= 68) line++;
        }
      out[gy * n + gx] = line >= Math.max(1, tot * 0.2) ? 2 : clear > tot * 0.5 ? 0 : 1;
    }
  }
  return out;
}

function neighbours4(i: number, n: number, f: (j: number) => void) {
  const x = i % n;
  if (x > 0) f(i - 1);
  if (x < n - 1) f(i + 1);
  if (i >= n) f(i - n);
  if (i < n * n - n) f(i + n);
}

/** Multi-source breadth-first fill: for each cell passing `ok`, the index of the nearest seed's label. */
function nearestFill(n: number, seeds: [number, number][], ok: (i: number) => boolean): Int32Array {
  const lab = new Int32Array(n * n).fill(-1);
  const q = new Int32Array(n * n);
  let h = 0;
  let t = 0;
  for (const [i, l] of seeds) if (lab[i] < 0) {
    lab[i] = l;
    q[t++] = i;
  }
  while (h < t) {
    const i = q[h++];
    neighbours4(i, n, (j) => {
      if (lab[j] < 0 && ok(j)) {
        lab[j] = lab[i];
        q[t++] = j;
      }
    });
  }
  return lab;
}

export interface Callout {
  name: string;
  u: number;
  v: number;
}

/** areas at least this far above or below the base floor are not blended into ramps (metres) */
export const HARD_RISE = 2;

/** Largest value of the cells passing `keep` within a (2r+1)-cell square around each cell (-Infinity where none). */
function maxFilter(v: Float32Array, n: number, r: number, keep: (i: number) => boolean): Float32Array {
  const a = new Float32Array(n * n).fill(-Infinity);
  for (let i = 0; i < n * n; i++) if (keep(i)) a[i] = v[i];
  const b = new Float32Array(n * n).fill(-Infinity);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let m = -Infinity;
      for (let d = Math.max(0, x - r); d <= Math.min(n - 1, x + r); d++) m = Math.max(m, a[y * n + d]);
      b[y * n + x] = m;
    }
  const out = new Float32Array(n * n).fill(-Infinity);
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      let m = -Infinity;
      for (let d = Math.max(0, y - r); d <= Math.min(n - 1, y + r); d++) m = Math.max(m, b[d * n + x]);
      out[y * n + x] = m;
    }
  return out;
}

export function buildModel(img: RasterImage, side: number, config: MapConfig3D, callouts: Callout[] = [], mech: MechState = DEFAULT_MECH): MapModel {
  const n = Math.min(MAX_N, Math.max(32, Math.round(side / CELL_M)));
  const cell = side / n;
  const N = n * n;
  const raw = rasterToCells(img, n);
  const kind = new Uint8Array(N);

  // 1. transparent cells connected to the image border are outside the map; the rest are solid blocks
  const outside = new Uint8Array(N);
  {
    const q: number[] = [];
    for (let i = 0; i < n; i++) for (const j of [i, N - n + i, i * n, i * n + n - 1]) if (raw[j] === 0 && !outside[j]) {
      outside[j] = 1;
      q.push(j);
    }
    while (q.length) {
      const i = q.pop()!;
      neighbours4(i, n, (j) => {
        if (raw[j] === 0 && !outside[j]) {
          outside[j] = 1;
          q.push(j);
        }
      });
    }
  }
  const solid = (i: number) => raw[i] === 0; // inside or outside: nothing to stand on

  // 2. line cells touching transparent cells are walls (chessboard distance in cells)
  const WALL_NEAR = Math.max(1, Math.round(WALL_NEAR_M / cell));
  const nearSolid = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (raw[i] !== 2) continue;
    const x = i % n;
    const y = (i / n) | 0;
    search: for (let dy = -WALL_NEAR; dy <= WALL_NEAR; dy++)
      for (let dx = -WALL_NEAR; dx <= WALL_NEAR; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n || solid(yy * n + xx)) {
          nearSolid[i] = 1;
          break search;
        }
      }
  }

  // 3. small floor pockets fully enclosed by lines are boxes; so are small free-standing line blobs
  const comp = new Int32Array(N).fill(-1);
  const coverCells = new Uint8Array(N);
  const maxCover = COVER_MAX_M2 / (cell * cell);
  let nc = 0;
  for (let s = 0; s < N; s++) {
    if (raw[s] !== 1 || comp[s] >= 0) continue;
    const cells = [s];
    comp[s] = nc;
    let open = false;
    for (let k = 0; k < cells.length; k++)
      neighbours4(cells[k], n, (j) => {
        if (raw[j] === 0) open = true;
        else if (raw[j] === 1 && comp[j] < 0) {
          comp[j] = nc;
          cells.push(j);
        }
      });
    const x = s % n;
    if (x === 0 || x === n - 1) open = true;
    if (!open && cells.length <= maxCover) for (const c of cells) coverCells[c] = 1;
    nc++;
  }
  // outline cells around a box belong to the box
  for (let i = 0; i < N; i++) {
    if (raw[i] !== 2) continue;
    const x = i % n;
    const y = (i / n) | 0;
    for (let dy = -1; dy <= 1 && !coverCells[i]; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && coverCells[yy * n + xx] === 1 && raw[yy * n + xx] === 1) {
          coverCells[i] = 2;
          break;
        }
      }
  }
  // free-standing line blobs that are small (pillars, single crates drawn as one square of lines)
  {
    const seen = new Uint8Array(N);
    const maxBlob = 10 / (cell * cell);
    for (let s = 0; s < N; s++) {
      if (raw[s] !== 2 || nearSolid[s] || coverCells[s] || seen[s]) continue;
      const cells = [s];
      seen[s] = 1;
      let touches = false;
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        const x = i % n;
        const y = (i / n) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
            const j = yy * n + xx;
            if (raw[j] !== 2 || seen[j]) continue;
            if (nearSolid[j] || coverCells[j]) touches = true;
            else {
              seen[j] = 1;
              cells.push(j);
            }
          }
      }
      if (!touches && cells.length <= maxBlob) {
        let x0 = n;
        let x1 = 0;
        let y0 = n;
        let y1 = 0;
        for (const c of cells) {
          x0 = Math.min(x0, c % n);
          x1 = Math.max(x1, c % n);
          y0 = Math.min(y0, (c / n) | 0);
          y1 = Math.max(y1, (c / n) | 0);
        }
        // compact blobs only: a long thin free-standing line is a ledge, not a crate
        if ((x1 - x0 + 1) * cell <= 3.5 && (y1 - y0 + 1) * cell <= 3.5) for (const c of cells) coverCells[c] = 2;
      }
    }
  }

  for (let i = 0; i < N; i++) {
    if (outside[i]) kind[i] = VOID;
    else if (raw[i] === 0) kind[i] = WALL;
    else if (coverCells[i]) kind[i] = COVER;
    else if (raw[i] === 2) kind[i] = nearSolid[i] ? WALL : LEDGE;
    else kind[i] = FLOOR;
  }

  // 3b. hand-reconstructed detail: authored walls, crates and mechanics replace what the minimap can't say
  const stamped = config.detail ? stampDetail(kind, n, cell, config.detail, mech) : null;

  // 4. regions: nearest callout through walkable cells (boxes included: they stand on that floor)
  const walk = (i: number) => kind[i] === FLOOR || kind[i] === COVER;
  const seeds: [number, number][] = [];
  callouts.forEach((c, k) => {
    const s = nearestCell(kind, n, Math.floor(c.u * n), Math.floor(c.v * n), FLOOR);
    if (s !== null) seeds.push([s, k]);
  });
  const lab = nearestFill(n, seeds, walk);
  const region = new Int16Array(N).fill(-1);
  for (let i = 0; i < N; i++) if (walk(i)) region[i] = lab[i];

  // 5. floor heights: configured per region, then blended into ramps across open floor (never across a ledge line)
  const base = config.baseHeight ?? 0;
  const floor = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = region[i];
    floor[i] = r >= 0 ? (config.elevations[callouts[r].name] ?? base) : base;
  }
  if (Object.keys(config.elevations).length) {
    const R = Math.max(1, Math.round((config.rampMeters ?? 4) / 2 / cell));
    // two masked box blurs = a smooth ramp about rampMeters long where two areas meet
    // an area a storey or more above (or below) the base is a heaven, a tower or a pit: real ones are
    // reached by stairs, ropes or drops, never by a 4 m ramp, so they keep a hard edge and stay out of the blend
    const hard = (i: number) => region[i] >= 0 && Math.abs((config.elevations[callouts[region[i]].name] ?? base) - base) >= HARD_RISE;
    const soft = (i: number) => walk(i) && !hard(i);
    const lift = (i: number) => (config.elevations[callouts[region[i]].name] ?? base) - base;
    const high = (i: number) => walk(i) && hard(i) && lift(i) > 0;
    const pit = (i: number) => walk(i) && hard(i) && lift(i) < 0;
    // ramps within each group (ground areas among themselves, raised areas among themselves), a hard edge between them
    for (let pass = 0; pass < 2; pass++) {
      maskedBlur(floor, n, R, soft);
      maskedBlur(floor, n, R, high);
      maskedBlur(floor, n, R, pit);
    }
  }
  // hand-reconstructed floors (raised platforms, stairs) override the per-callout estimate where they say something
  if (hasFloorDetail(config.detail))
    for (let i = 0; i < N; i++) {
      const h = detailHeight(config.detail, ((i % n) + 0.5) * cell, (Math.floor(i / n) + 0.5) * cell);
      if (h !== null) floor[i] = h;
    }
  // stray cells: a speck of floor (under half a square metre) left at a level different from everything
  // around it, where a zone edge or a callout boundary cut through a cell. It takes its neighbours' level.
  despeckle(floor, kind, n, Math.max(1, Math.round(0.5 / (cell * cell))));
  // solids stand on the nearest floor
  const fl = nearestFill(n, Array.from({ length: N }, (_, i) => i).filter(walk).map((i) => [i, i] as [number, number]), (i) => !walk(i));
  for (let i = 0; i < N; i++) if (!walk(i) && fl[i] >= 0) floor[i] = floor[fl[i]];

  // 6. tops
  const top = new Float32Array(N);
  const wallH = wallHeights(config, n, cell);
  // a wall beside a ramp or stairs stands on the highest floor within ~6 m, so its top runs level instead of
  // stepping down with the slope
  const wallBase = maxFilter(floor, n, Math.round(6 / cell), (i) => walk(i));
  for (let i = 0; i < N; i++) {
    const k = kind[i];
    if (k === VOID) top[i] = Infinity;
    else if (k === WALL) top[i] = Math.round((Math.max(floor[i], wallBase[i]) + wallH[i]) * 2) / 2;
    else if (k === COVER) top[i] = floor[i] + config.coverHeight.m;
    else if (k === LEDGE) top[i] = floor[i] + config.ledgeHeight.m;
    else top[i] = floor[i];
  }

  // flat roofs: each enclosed solid block gets one top (its highest floor + wall height), and the
  // outline cells around it take the same top, so blocks read as buildings, not terraces
  {
    const seen = new Uint8Array(N);
    for (let s0 = 0; s0 < N; s0++) {
      if (seen[s0] || kind[s0] !== WALL || raw[s0] !== 0) continue;
      const cells = [s0];
      seen[s0] = 1;
      let hi = -Infinity;
      let wh = 0;
      for (let k = 0; k < cells.length; k++) {
        hi = Math.max(hi, floor[cells[k]]);
        wh = Math.max(wh, wallH[cells[k]]);
        neighbours4(cells[k], n, (j) => {
          if (!seen[j] && kind[j] === WALL && raw[j] === 0) {
            seen[j] = 1;
            cells.push(j);
          }
        });
      }
      const t = Math.round((hi + wh) * 2) / 2;
      for (const c of cells) top[c] = t;
    }
    const R = WALL_NEAR + 1;
    for (let i = 0; i < N; i++) {
      if (kind[i] !== WALL || raw[i] !== 2) continue;
      const x = i % n;
      const y = (i / n) | 0;
      let t = -Infinity;
      for (let dy = -R; dy <= R; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const j = yy * n + xx;
          if (kind[j] === WALL && raw[j] === 0) t = Math.max(t, top[j]);
        }
      if (Number.isFinite(t)) top[i] = Math.max(t, top[i]);
    }
  }

  // maps whose outer edge is a cliff, not a wall (Abyss): outline walls that face the outside drop to a parapet
  const rim = config.detail?.rim;
  const rimCell = new Uint8Array(N);
  if (rim) {
    const out = outside;
    const R = Math.max(2, Math.round(1.5 / cell));
    for (let i = 0; i < N; i++) {
      if (kind[i] !== WALL || raw[i] !== 2) continue;
      const x = i % n;
      const y = (i / n) | 0;
      let edge = false;
      for (let dy = -R; dy <= R && !edge; dy++)
        for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < n && yy < n && out[yy * n + xx]) {
            edge = true;
            break;
          }
        }
      if (edge) {
        top[i] = floor[i] + rim.h;
        rimCell[i] = 1;
      }
    }
  }

  // simplified maps draw every wall and filler mass with one flat top (vector simpleSolid): sight lines and
  // things mounted on walls use that same top, so what blocks a line is what is drawn
  if (config.detail?.simplify) {
    let hi = -Infinity;
    for (let i = 0; i < N; i++) if (kind[i] === WALL && !rimCell[i]) hi = Math.max(hi, top[i]);
    const T = Math.round((config.detail.solidTop ?? hi) * 2) / 2;
    if (Number.isFinite(T)) for (let i = 0; i < N; i++) if (kind[i] === WALL && !rimCell[i]) top[i] = Math.max(T, floor[i] + 1);
  }

  // authored solids keep their own height above the floor they stand on
  if (stamped) for (let i = 0; i < N; i++) if (!Number.isNaN(stamped.above[i])) top[i] = floor[i] + stamped.above[i];

  // each box (and on simplified maps each rail) stands level: one base (its lowest floor) and, unless it is a shaped (profiled) piece, one flat top,
  // so boxes on a slope are not drawn as a stack of thin steps
  {
    const simplify = !!config.detail?.simplify;
    const shaped = new Uint8Array(N);
    for (const b of config.detail?.boxes ?? []) if (b.profile) boxCells(n, cell, b.c, b.w, b.d, b.rot ?? 0, (i) => (shaped[i] = 1));
    const seen = new Uint8Array(N);
    for (let s0 = 0; s0 < N; s0++) {
      if (seen[s0] || !(kind[s0] === COVER || (simplify && kind[s0] === LEDGE))) continue;
      const comp = [s0];
      seen[s0] = 1;
      let base = Infinity;
      let rel = 0;
      let shapedComp = false;
      let hiTop = -Infinity;
      const votes = new Map<number, number>();
      for (let k = 0; k < comp.length; k++) {
        const c = comp[k];
        base = Math.min(base, floor[c]);
        const lv = Math.round(floor[c] * 20) / 20;
        votes.set(lv, (votes.get(lv) ?? 0) + 1);
        rel = Math.max(rel, top[c] - floor[c]);
        hiTop = Math.max(hiTop, top[c]);
        if (shaped[c]) shapedComp = true;
        neighbours4(c, n, (j) => {
          if (!seen[j] && kind[j] === kind[s0]) {
            seen[j] = 1;
            comp.push(j);
          }
        });
      }
      // a box across a hard level change (a crate pushed against a step or a platform edge) keeps its height
      // above the level under most of it, not above the lowest cell; a box on a gentle slope is unchanged
      // (minimap boxes only: an authored box keeps the height it was given above its lowest floor)
      if (kind[s0] === COVER && !shapedComp && !comp.some((c) => stamped !== null && !Number.isNaN(stamped.above[c]))) {
        let best = base;
        let bn = -1;
        for (const [lv, c] of votes) if (c > bn || (c === bn && lv < best)) [best, bn] = [lv, c];
        // drawn from the lower floor up, so no gap shows under its overhanging side
        if (best - base >= 0.3) rel += best - base;
      }
      for (const c of comp) {
        // a rail on a slope runs level at its highest point, so it never sinks into the upper floor
        const t = shapedComp ? top[c] : kind[s0] === LEDGE ? hiTop : base + rel;
        floor[c] = base;
        top[c] = t;
      }
    }
  }

  // 7. smooth walkable surface at grid corners
  const corner = new Float32Array((n + 1) * (n + 1));
  for (let cy = 0; cy <= n; cy++)
    for (let cx = 0; cx <= n; cx++) {
      let s = 0;
      let c = 0;
      for (const [x, y] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const i = y * n + x;
        if (kind[i] === FLOOR || kind[i] === COVER) {
          s += floor[i];
          c++;
        }
      }
      corner[cy * (n + 1) + cx] = c ? s / c : base;
    }

  // 8. baked ambient occlusion: how much solid surrounds each floor cell within ~1.5 m
  const ao = new Float32Array(N);
  const R = Math.max(1, Math.round(1.5 / cell));
  for (let i = 0; i < N; i++) {
    if (!walk(i)) continue;
    const x = i % n;
    const y = (i / n) | 0;
    let s = 0;
    let c = 0;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        c++;
        const j = yy * n + xx;
        if (kind[j] === WALL) s++;
        else if (kind[j] === COVER) s += 0.6;
      }
    ao[i] = c ? s / c : 0;
  }

  const blocks = mergeBlocks(kind, floor, top, n, cell);
  return { key: config.key, n, cell, side, kind, floor, top, corner, wallBase, region, regions: callouts.map((c) => c.name), blocks, ao, config, mech, authored: stamped?.own, fine: rasterPixels(img), doors: stamped?.doors, panels: stamped?.panels };
}

/**
 * Floor specks: connected cells of one level (5 cm steps) smaller than `maxCells`, whose open-floor ring is
 * all higher or all lower by more than 10 cm, take the ring's median level (in place). Real steps and
 * platforms are larger than this; specks are cut-offs where a zone edge runs through a cell.
 */
function despeckle(floor: Float32Array, kind: Uint8Array, n: number, maxCells: number) {
  const N = n * n;
  const lv = (i: number) => Math.round(floor[i] * 20);
  const seen = new Uint8Array(N);
  for (let s0 = 0; s0 < N; s0++) {
    if (seen[s0] || kind[s0] !== FLOOR) continue;
    const L = lv(s0);
    const comp = [s0];
    seen[s0] = 1;
    const ring = new Set<number>();
    for (let k = 0; k < comp.length; k++)
      neighbours4(comp[k], n, (j) => {
        if (kind[j] !== FLOOR) return;
        if (lv(j) === L) {
          if (!seen[j]) {
            seen[j] = 1;
            comp.push(j);
          }
        } else ring.add(j);
      });
    if (comp.length > maxCells || !ring.size) continue;
    const r = [...ring].map((j) => floor[j]).sort((a, b) => a - b);
    const h = floor[s0];
    if (r.every((v) => v > h + 0.1) || r.every((v) => v < h - 0.1)) {
      const med = r[r.length >> 1];
      for (const c of comp) floor[c] = med;
    }
  }
}

/** Separable box blur of `h` over cells passing `ok`, ignoring the rest (in place). */
function maskedBlur(h: Float32Array, n: number, R: number, ok: (i: number) => boolean) {
  const tmp = new Float32Array(h.length);
  const line = (get: (k: number) => number, set: (k: number, v: number) => void) => {
    let s = 0;
    let c = 0;
    const val = new Float32Array(n);
    const msk = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      const i = get(k);
      msk[k] = ok(i) ? 1 : 0;
      val[k] = msk[k] ? h[i] : 0;
    }
    for (let k = 0; k < Math.min(n, R); k++) {
      s += val[k];
      c += msk[k];
    }
    for (let k = 0; k < n; k++) {
      if (k + R < n) {
        s += val[k + R];
        c += msk[k + R];
      }
      if (k - R - 1 >= 0) {
        s -= val[k - R - 1];
        c -= msk[k - R - 1];
      }
      set(k, msk[k] && c ? s / c : h[get(k)]);
    }
  };
  for (let y = 0; y < n; y++) line((k) => y * n + k, (k, v) => (tmp[y * n + k] = v));
  h.set(tmp);
  for (let x = 0; x < n; x++) line((k) => k * n + x, (k, v) => (tmp[k * n + x] = v));
  h.set(tmp);
}

/** Nearest cell of a kind within a small search radius, or null. */
export function nearestCell(kind: Uint8Array, n: number, x: number, y: number, want: number, maxR = 12): number | null {
  x = Math.min(n - 1, Math.max(0, x));
  y = Math.min(n - 1, Math.max(0, y));
  for (let r = 0; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && kind[yy * n + xx] === want) return yy * n + xx;
      }
  return null;
}

/** Greedy merge of solid cells into boxes with the same kind and (rounded) bottom and top. */
export function mergeBlocks(kind: Uint8Array, floor: Float32Array, top: Float32Array, n: number, cell: number): Block[] {
  const q = (v: number) => Math.round(v * 5) / 5;
  const key = (i: number) => {
    const k = kind[i];
    if (k !== WALL && k !== COVER && k !== LEDGE) return null;
    return `${k}:${q(floor[i])}:${q(top[i])}`;
  };
  const used = new Uint8Array(n * n);
  const out: Block[] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (used[i]) continue;
      const k = key(i);
      if (!k) continue;
      let w = 1;
      while (x + w < n && !used[i + w] && key(i + w) === k) w++;
      let h = 1;
      grow: while (y + h < n) {
        for (let dx = 0; dx < w; dx++) {
          const j = (y + h) * n + x + dx;
          if (used[j] || key(j) !== k) break grow;
        }
        h++;
      }
      for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) used[(y + dy) * n + x + dx] = 1;
      const kd = kind[i];
      out.push({
        x0: x * cell,
        z0: y * cell,
        x1: (x + w) * cell,
        z1: (y + h) * cell,
        // sink the base a little so no gap shows where floors ramp next to a wall
        y0: q(floor[i]) - 0.6,
        y1: q(top[i]),
        kind: kd === WALL ? "wall" : kd === COVER ? "cover" : "ledge",
      });
    }
  return out;
}
