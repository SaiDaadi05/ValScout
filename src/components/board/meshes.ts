"use client";

/**
 * Geometry builders for the 3D board: one merged BufferGeometry per layer, so a whole map is a
 * handful of draw calls. Inputs are a MapModel (board3d/geometry.ts) and scene-meter points.
 */
import * as THREE from "three";
import { floorAt } from "@/lib/board3d/collision";
import { COVER, FLOOR, LEDGE, WALL, type MapModel } from "@/lib/board3d/types";
import type { Viewshed } from "@/lib/board3d/visibility";

const col = (hex: string) => new THREE.Color(hex);

/** Small, stable per-region shade shift so neighbouring areas read as separate spaces. */
function regionShade(r: number) {
  if (r < 0) return 1;
  const h = Math.sin(r * 12.9898 + 4.1414) * 43758.5453;
  return 0.94 + (h - Math.floor(h)) * 0.1;
}

export interface SiteTint {
  /** scene meters */
  x: number;
  z: number;
  r: number;
}

/** Walkable surface: a smooth height field over the floor cells, vertex-coloured with baked occlusion, height and site tint. */
export function floorGeometry(m: MapModel, sites: SiteTint[], palette: { floor: string; site: string }): THREE.BufferGeometry {
  const n = m.n;
  const V = (n + 1) * (n + 1);
  const pos = new Float32Array(V * 3);
  const colors = new Float32Array(V * 3);
  const base = col(palette.floor);
  const site = col(palette.site);
  const walk = (i: number) => m.kind[i] === FLOOR || m.kind[i] === COVER;
  let minH = Infinity;
  let maxH = -Infinity;
  for (let i = 0; i < m.corner.length; i++) {
    minH = Math.min(minH, m.corner[i]);
    maxH = Math.max(maxH, m.corner[i]);
  }
  const span = Math.max(1, maxH - minH);
  const c = new THREE.Color();
  for (let cz = 0; cz <= n; cz++)
    for (let cx = 0; cx <= n; cx++) {
      const vi = cz * (n + 1) + cx;
      const x = cx * m.cell;
      const z = cz * m.cell;
      const h = m.corner[vi];
      pos.set([x, h, z], vi * 3);
      // average the surrounding cells' occlusion and region shade
      let ao = 0;
      let sh = 0;
      let k = 0;
      for (const [gx, gz] of [[cx - 1, cz - 1], [cx, cz - 1], [cx - 1, cz], [cx, cz]]) {
        if (gx < 0 || gz < 0 || gx >= n || gz >= n) continue;
        const i = gz * n + gx;
        if (!walk(i)) {
          ao += 0.55;
          sh += 1;
        } else {
          ao += m.ao[i];
          sh += regionShade(m.region[i]);
        }
        k++;
      }
      ao = k ? ao / k : 0;
      sh = k ? sh / k : 1;
      c.copy(base);
      let inSite = 0;
      for (const s of sites) {
        const d = Math.hypot(x - s.x, z - s.z) / s.r;
        inSite = Math.max(inSite, d < 1 ? 1 - Math.max(0, d - 0.75) / 0.25 : 0);
      }
      if (inSite) c.lerp(site, 0.35 * inSite);
      const lift = 0.9 + 0.25 * ((h - minH) / span);
      const shade = 1.25 * sh * lift * (1 - 0.45 * Math.min(1, ao * 1.6));
      colors.set([c.r * shade, c.g * shade, c.b * shade], vi * 3);
    }
  const idx: number[] = [];
  for (let gz = 0; gz < n; gz++)
    for (let gx = 0; gx < n; gx++) {
      if (!walk(gz * n + gx)) continue;
      const a = gz * (n + 1) + gx;
      const b = a + 1;
      const d = a + n + 1;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Solids of the given kinds as one geometry, built from the grid like a height field: a roof per
 * row run and a side wherever a neighbour is lower, so there are no hidden faces and no seams.
 * Sides darken toward the floor (a cheap contact shadow) and roofs are lighter, so the layout reads
 * from above. `cap` limits the height above each cell's floor (cutaway view).
 */
export function solidGeometry(m: MapModel, kinds: number[], side: string, top: string, cap: number | null): THREE.BufferGeometry {
  const n = m.n;
  const cs = m.cell;
  const want = new Uint8Array(8);
  for (const k of kinds) want[k] = 1;
  const isSolid = (k: number) => k === WALL || k === COVER || k === LEDGE;
  const topOf = (i: number) => (cap === null ? m.top[i] : Math.min(m.top[i], m.floor[i] + cap));
  const pos: number[] = [];
  const nor: number[] = [];
  const colr: number[] = [];
  const sc = col(side);
  const tc = col(top);
  const dark = sc.clone().multiplyScalar(0.5);
  const tmp = new THREE.Color();
  const shadeAt = (h: number, base: number, height: number) => tmp.copy(dark).lerp(sc, Math.max(0, Math.min(1, (h - base) / Math.max(0.5, height))));
  const push = (p: number[], c: THREE.Color, nrm: number[]) => {
    pos.push(...p);
    nor.push(...nrm);
    colr.push(c.r, c.g, c.b);
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, cd: THREE.Color, nrm: number[]) => {
    const A = ca.clone();
    const B = cb.clone();
    const C = cc.clone();
    const D = cd.clone();
    push(a, A, nrm);
    push(b, B, nrm);
    push(c, C, nrm);
    push(a, A, nrm);
    push(c, C, nrm);
    push(d, D, nrm);
  };
  for (let z = 0; z < n; z++) {
    // roofs: merge runs of equal height along x
    let x = 0;
    while (x < n) {
      const i = z * n + x;
      if (!want[m.kind[i]]) {
        x++;
        continue;
      }
      const t = topOf(i);
      let w = 1;
      while (x + w < n && want[m.kind[i + w]] && Math.abs(topOf(i + w) - t) < 1e-3) w++;
      const x0 = x * cs;
      const x1 = (x + w) * cs;
      const z0 = z * cs;
      const z1 = z0 + cs;
      quad([x0, t, z0], [x0, t, z1], [x1, t, z1], [x1, t, z0], tc, tc, tc, tc, [0, 1, 0]);
      x += w;
    }
    // sides
    for (let xx = 0; xx < n; xx++) {
      const i = z * n + xx;
      if (!want[m.kind[i]]) continue;
      const t = topOf(i);
      const base = m.floor[i] - 0.6;
      const x0 = xx * cs;
      const x1 = x0 + cs;
      const z0 = z * cs;
      const z1 = z0 + cs;
      const sides: [number | null, number[][], number[]][] = [
        [z > 0 ? i - n : null, [[x1, z0], [x0, z0]], [0, 0, -1]],
        [z < n - 1 ? i + n : null, [[x0, z1], [x1, z1]], [0, 0, 1]],
        [xx > 0 ? i - 1 : null, [[x0, z0], [x0, z1]], [-1, 0, 0]],
        [xx < n - 1 ? i + 1 : null, [[x1, z1], [x1, z0]], [1, 0, 0]],
      ];
      for (const [j, [[ax, az], [bx, bz]], nrm] of sides) {
        const below = j !== null && isSolid(m.kind[j]) ? topOf(j) : base;
        if (below >= t - 1e-3) continue;
        const height = t - m.floor[i];
        const cb = shadeAt(below, m.floor[i], height);
        const ct = shadeAt(t, m.floor[i], height);
        quad([ax, below, az], [bx, below, bz], [bx, t, bz], [ax, t, az], cb, cb, ct, ct, nrm);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colr, 3));
  g.computeBoundingSphere();
  return g;
}

/** Top outlines of solids: only where a solid meets open floor, so merged blocks show no seams. */
export function edgeGeometry(m: MapModel, cap: number | null): THREE.BufferGeometry {
  const n = m.n;
  const pts: number[] = [];
  const solid = (i: number) => m.kind[i] === WALL || m.kind[i] === COVER || m.kind[i] === LEDGE;
  const topOf = (i: number) => (cap === null ? m.top[i] : Math.min(m.top[i], m.floor[i] + cap)) + 0.01;
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const i = z * n + x;
      if (!solid(i)) continue;
      const y = topOf(i);
      const x0 = x * m.cell;
      const x1 = x0 + m.cell;
      const z0 = z * m.cell;
      const z1 = z0 + m.cell;
      const open = (j: number | null) => j === null || !solid(j) || Math.abs(m.top[j] - m.top[i]) > 0.4;
      if (open(z > 0 ? i - n : null)) pts.push(x0, y, z0, x1, y, z0);
      if (open(z < n - 1 ? i + n : null)) pts.push(x0, y, z1, x1, y, z1);
      if (open(x > 0 ? i - 1 : null)) pts.push(x0, y, z0, x0, y, z1);
      if (open(x < n - 1 ? i + 1 : null)) pts.push(x1, y, z0, x1, y, z1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/** Tactical grid every `spacing` meters, draped on the floor. */
export function gridGeometry(m: MapModel, spacing: number): THREE.BufferGeometry {
  const pts: number[] = [];
  const step = m.cell;
  const lift = 0.04;
  const onFloor = (x: number, z: number) => {
    const cx = Math.floor(x / m.cell);
    const cz = Math.floor(z / m.cell);
    return cx >= 0 && cz >= 0 && cx < m.n && cz < m.n && (m.kind[cz * m.n + cx] === FLOOR || m.kind[cz * m.n + cx] === COVER);
  };
  for (let a = spacing; a < m.side; a += spacing)
    for (let b = 0; b + step <= m.side; b += step) {
      // vertical line x = a, horizontal line z = a
      for (const [x0, z0, x1, z1] of [[a, b, a, b + step], [b, a, b + step, a]]) {
        const mx = (x0 + x1) / 2;
        const mz = (z0 + z1) / 2;
        if (!onFloor(mx + 0.01, mz + 0.01) && !onFloor(mx - 0.01, mz - 0.01)) continue;
        pts.push(x0, floorAt(m, x0, z0) + lift, z0, x1, floorAt(m, x1, z1) + lift, z1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/** Visible ground of a viewshed as a draped triangle mesh (only quads whose four corners are visible). */
export function viewshedGeometry(m: MapModel, v: Viewshed, closed: boolean, lift = 0.07): THREE.BufferGeometry {
  const pos: number[] = [];
  const [ox, oz] = v.origin;
  const at = (r: Viewshed["rays"][number], k: number): [number, number, number] => {
    const d = k < 0 ? 0 : r.samples[k];
    const x = ox + r.dx * d;
    const z = oz + r.dz * d;
    return [x, floorAt(m, x, z) + lift, z];
  };
  const count = closed ? v.rays.length : v.rays.length - 1;
  for (let i = 0; i < count; i++) {
    const a = v.rays[i];
    const b = v.rays[(i + 1) % v.rays.length];
    const len = Math.min(a.samples.length, b.samples.length);
    for (let k = 0; k < len; k++) {
      if (!a.visible[k] || !b.visible[k]) continue;
      const prevVis = k === 0 || (a.visible[k - 1] && b.visible[k - 1]);
      const p0 = at(a, prevVis ? k - 1 : k);
      const p1 = at(b, prevVis ? k - 1 : k);
      const p2 = at(b, k);
      const p3 = at(a, k);
      pos.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Flat ribbon along points, draped on the floor: used for drawings and paths. */
export function ribbonGeometry(m: MapModel, pts: [number, number][], width: number, lift = 0.09): THREE.BufferGeometry {
  // resample so the ribbon follows ramps
  const P: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) {
      P.push(pts[0]);
      continue;
    }
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const d = Math.hypot(bx - ax, bz - az);
    const k = Math.max(1, Math.ceil(d / 0.5));
    for (let s = 1; s <= k; s++) P.push([ax + ((bx - ax) * s) / k, az + ((bz - az) * s) / k]);
  }
  const pos: number[] = [];
  const h = width / 2;
  const side = (i: number): [number, number] => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];
  };
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i];
    const [bx, bz] = P[i + 1];
    const [nax, naz] = side(i);
    const [nbx, nbz] = side(i + 1);
    const ya = floorAt(m, ax, az) + lift;
    const yb = floorAt(m, bx, bz) + lift;
    const a0 = [ax + nax * h, ya, az + naz * h];
    const a1 = [ax - nax * h, ya, az - naz * h];
    const b0 = [bx + nbx * h, yb, bz + nbz * h];
    const b1 = [bx - nbx * h, yb, bz - nbz * h];
    pos.push(...a0, ...a1, ...b1, ...a0, ...b1, ...b0);
  }
  // round dots at the ends and joints are not needed at this width; a single point gets a small square
  if (P.length === 1) {
    const [x, z] = P[0];
    const y = floorAt(m, x, z) + lift;
    pos.push(x - h, y, z - h, x - h, y, z + h, x + h, y, z + h, x - h, y, z - h, x + h, y, z + h, x + h, y, z - h);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Flat polygon (scene x, z points) draped at one height. */
export function flatPolygon(pts: [number, number][], y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

/** Vertical wall strip along a polyline, from y0 up `height` meters. */
export function wallStrip(pts: [number, number, number][], height: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay, az] = pts[i];
    const [bx, by, bz] = pts[i + 1];
    pos.push(ax, ay, az, bx, by, bz, bx, by + height, bz, ax, ay, az, bx, by + height, bz, ax, ay + height, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
