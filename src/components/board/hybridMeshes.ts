"use client";

/**
 * Geometry and materials for the Hybrid map look: clean vector prisms (board3d/vector.ts) instead of
 * 0.25 m cell blocks, walls cut at a section height with hatched cores, outlines, elevation edges,
 * ghost roofs and map mechanics. One merged geometry per layer keeps a map to a few draw calls.
 */
import * as THREE from "three";
import type { Poly, Prism } from "@/lib/board3d/vector";
import type { MapModel, RoofSpec, WallSpec, XZ } from "@/lib/board3d/types";

/** The Hybrid palette (slate), shared by every map; the map's own site tint is mixed in on bomb sites. */
export const HYBRID = {
  bg: "#0A0F1A",
  floor: "#2A3445",
  floorHi: "#4D6080",
  floorLo: "#1A212D",
  riser: "#3A4860",
  mass: "#3B4659",
  massTop: "#8796AB",
  wall: "#4A576C",
  box: "#4F5D72",
  boxTop: "#8A99AE",
  ledge: "#56647A",
  edges: "#B4C2D4",
  elevEdges: "#7DD3FC",
  hatch: "#0B0F17",
  /** map mechanics: doors, panels, ropes, teleporters */
  mech: "#FBBF24",
  hemi: ["#D7E2F2", "#1B2230", 1.25] as const,
  sun: 1.25,
};

const v2 = (p: XZ) => new THREE.Vector2(p[0], p[1]);

function signedArea(l: XZ[]) {
  let s = 0;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1];
  return s / 2;
}

/** Accumulates non-indexed triangles with normal, colour, uv and a per-vertex "level" (floor height the piece stands on). */
export class TriBuilder {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  lvl: number[] = [];
  /** triangle ranges per material group: 0 = sides, 1 = caps */
  caps: number[] = [];
  sides: number[] = [];
  private tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, color: THREE.Color, level: number, cap: boolean, grad?: [number, number]) {
    // wind counter-clockwise as seen from the normal side
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(c, a);
    if (e1.cross(e2).dot(n) < 0) [b, c] = [c, b];
    const at = this.pos.length / 3;
    for (const p of [a, b, c]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      // tall faces darken toward their foot (about 3 m of gradient): walls read as walls at eye level
      const k = grad ? 0.68 + 0.32 * Math.min(1, Math.max(0, (p.y - grad[0]) / grad[1])) : 1;
      this.col.push(color.r * k, color.g * k, color.b * k);
      this.uv.push(p.x, cap ? p.z : p.y);
      this.lvl.push(level);
    }
    (cap ? this.caps : this.sides).push(at);
  }
  /** one sloped floor triangle (normal from its winding, kept facing up) */
  slopeTri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, level: number) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    if (n.y < 0) n.negate();
    this.tri(a, b, c, n, color, level, true);
  }
  /** horizontal polygon (with holes) at height y, facing up (or down) */
  cap(p: Poly, y: number, color: THREE.Color, level: number, down = false) {
    const outer = p.outer.map(v2);
    const holes = p.holes.map((h) => h.map(v2));
    let tris: number[][];
    try {
      tris = THREE.ShapeUtils.triangulateShape(outer, holes);
    } catch {
      return;
    }
    const all = outer.concat(...holes);
    const n = new THREE.Vector3(0, down ? -1 : 1, 0);
    for (const t of tris) {
      const [a, b, c] = t.map((k) => new THREE.Vector3(all[k].x, y, all[k].y));
      this.tri(a, b, c, n, color, level, true);
    }
  }
  /** vertical faces around every loop of p, from y0 to y1, facing out of the solid */
  sidesOf(p: Poly, y0: number, y1: number, color: THREE.Color, level: number) {
    if (y1 - y0 < 1e-3) return;
    const grad: [number, number] | undefined = y1 - y0 > 1 ? [y0, Math.min(3, y1 - y0)] : undefined;
    const loops: [XZ[], boolean][] = [[p.outer, false], ...p.holes.map((h) => [h, true] as [XZ[], boolean])];
    for (const [l, hole] of loops) {
      // outward normal of edge (dx, dz) for a loop with positive signed area is (dz, -dx)
      const s = Math.sign(signedArea(l)) * (hole ? -1 : 1);
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        const b = l[(i + 1) % l.length];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const L = Math.hypot(dx, dz);
        if (L < 1e-4) continue;
        const n = new THREE.Vector3((s * dz) / L, 0, (-s * dx) / L);
        const p00 = new THREE.Vector3(a[0], y0, a[1]);
        const p10 = new THREE.Vector3(b[0], y0, b[1]);
        const p01 = new THREE.Vector3(a[0], y1, a[1]);
        const p11 = new THREE.Vector3(b[0], y1, b[1]);
        this.tri(p00, p10, p11, n, color, level, false, grad);
        this.tri(p00, p11, p01, n, color, level, false, grad);
      }
    }
  }
  prism(p: Prism, side: THREE.Color, top: THREE.Color, opts: { cut?: number | null; bottom?: boolean; level?: number } = {}) {
    const y1 = opts.cut != null ? Math.min(p.y1, p.y0 + opts.cut) : p.y1;
    const level = opts.level ?? p.y0;
    this.sidesOf(p.poly, p.y0, y1, side, level);
    this.cap(p.poly, y1, top, level);
    if (opts.bottom) this.cap(p.poly, p.y0, side, level, true);
  }
  /** add an already built geometry (non-indexed), with one colour */
  addGeometry(g: THREE.BufferGeometry, color: THREE.Color, level: number, asCap = false) {
    const gg = g.index ? g.toNonIndexed() : g;
    const P = gg.getAttribute("position");
    const N = gg.getAttribute("normal");
    for (let i = 0; i < P.count; i += 3) {
      const at = this.pos.length / 3;
      for (let k = 0; k < 3; k++) {
        this.pos.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k));
        this.nor.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k));
        this.col.push(color.r, color.g, color.b);
        this.uv.push(P.getX(i + k), P.getZ(i + k));
        this.lvl.push(level);
      }
      (asCap ? this.caps : this.sides).push(at);
    }
    if (gg !== g) gg.dispose();
  }
  build(): THREE.BufferGeometry {
    // reorder so sides come first (group 0) and caps second (group 1)
    const order = [...this.sides, ...this.caps];
    const pick = (src: number[], k: number) => {
      const out = new Float32Array(order.length * 3 * k);
      order.forEach((at, t) => {
        for (let v = 0; v < 3; v++) for (let c = 0; c < k; c++) out[(t * 3 + v) * k + c] = src[(at + v) * k + c];
      });
      return out;
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pick(this.pos, 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(pick(this.nor, 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(pick(this.col, 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(pick(this.uv, 2), 2));
    g.setAttribute("aLevel", new THREE.BufferAttribute(pick(this.lvl, 1), 1));
    g.addGroup(0, this.sides.length * 3, 0);
    g.addGroup(this.sides.length * 3, this.caps.length * 3, 1);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * Wall a->b with doorways (optionally arched) and windows, as one extruded piece. Local frame: X along
 * the wall, Y up, Z through it. `cut` lowers the wall to a section height (openings that reach it stay open).
 */
export function wallGeometry(w: WallSpec, floorY: number, cut: number | null): THREE.BufferGeometry {
  const dx = w.b[0] - w.a[0];
  const dz = w.b[1] - w.a[1];
  const L = Math.hypot(dx, dz);
  const H = cut !== null ? Math.min(w.h, cut) : w.h;
  const ops = [...(w.openings ?? [])].sort((a, b) => a.s0 - b.s0);
  // doorways that reach the cut split the wall into pieces; lower openings become holes
  const tall = ops.filter((o) => !o.sill && o.top >= H - 0.05);
  const pieces: [number, number][] = [];
  let s0 = 0;
  for (const o of tall) {
    if (o.s0 > s0 + 0.01) pieces.push([s0, o.s0]);
    s0 = Math.max(s0, o.s1);
  }
  if (L > s0 + 0.01) pieces.push([s0, L]);
  const shapes = pieces.map(([p0, p1]) => {
    const shp = new THREE.Shape();
    shp.moveTo(p0, 0);
    shp.lineTo(p1, 0);
    shp.lineTo(p1, H);
    shp.lineTo(p0, H);
    shp.lineTo(p0, 0);
    for (const o of ops) {
      if (tall.includes(o) || o.s0 < p0 - 0.01 || o.s1 > p1 + 0.01) continue;
      const sill = o.sill ?? 0.001;
      const top = Math.min(o.top, H - 0.08);
      if (top <= sill + 0.05) continue;
      const hole = new THREE.Path();
      const r = (o.s1 - o.s0) / 2;
      hole.moveTo(o.s0, sill);
      hole.lineTo(o.s1, sill);
      if (o.arch && top - r > sill) {
        hole.lineTo(o.s1, top - r);
        hole.absarc(o.s0 + r, top - r, r, 0, Math.PI, false);
      } else {
        hole.lineTo(o.s1, top);
        hole.lineTo(o.s0, top);
      }
      hole.lineTo(o.s0, sill);
      shp.holes.push(hole);
    }
    return shp;
  });
  const g = new THREE.ExtrudeGeometry(shapes, { depth: w.t, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -w.t / 2);
  const X = new THREE.Vector3(dx / L, 0, dz / L);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3().crossVectors(X, Y);
  const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(w.a[0], floorY + (w.y0 ?? 0), w.a[1]);
  g.applyMatrix4(m);
  return g;
}

/** Roof as lines and thin planes: beams, a pitched plank roof or a slab. */
export function roofGeometry(r: RoofSpec): THREE.BufferGeometry[] {
  const [x0, z0, x1, z1] = r.rect;
  const out: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    out.push(g);
  };
  if (r.kind === "beams") {
    const alongX = r.axis !== "z";
    const span = alongX ? z1 - z0 : x1 - x0;
    const n = Math.max(2, Math.round(span / 1.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (alongX) box(x1 - x0, 0.3, 0.22, (x0 + x1) / 2, r.y, z0 + t * (z1 - z0));
      else box(0.22, 0.3, z1 - z0, x0 + t * (x1 - x0), r.y, (z0 + z1) / 2);
    }
  } else if (r.kind === "planks") {
    const ridge = r.ridge ?? 0.6;
    if (r.axis === "x") {
      const half = (z1 - z0) / 2;
      const len = Math.hypot(half, ridge);
      const a = Math.atan2(ridge, half);
      for (const s of [-1, 1]) {
        const g = new THREE.BoxGeometry(x1 - x0, 0.08, len);
        g.rotateX(s * a);
        g.translate((x0 + x1) / 2, r.y + ridge / 2, (z0 + z1) / 2 + (s * half) / 2);
        out.push(g);
      }
    } else {
      const half = (x1 - x0) / 2;
      const len = Math.hypot(half, ridge);
      const a = Math.atan2(ridge, half);
      box(len, 0.08, z1 - z0, x0 + half / 2, r.y + ridge / 2, (z0 + z1) / 2, a);
      box(len, 0.08, z1 - z0, x1 - half / 2, r.y + ridge / 2, (z0 + z1) / 2, -a);
    }
  } else box(x1 - x0, 0.25, z1 - z0, (x0 + x1) / 2, r.y, (z0 + z1) / 2);
  return out;
}

let hatchTex: THREE.Texture | null = null;
/** Diagonal hatch for cut wall cores (poché), in world meters. */
export function hatchTexture(): THREE.Texture {
  if (hatchTex) return hatchTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  x.fillStyle = HYBRID.hatch;
  x.fillRect(0, 0, 64, 64);
  x.strokeStyle = "#" + new THREE.Color(HYBRID.hatch).lerp(new THREE.Color(HYBRID.massTop), 0.22).getHexString();
  x.lineWidth = 4;
  for (let i = -64; i < 128; i += 16) {
    x.beginPath();
    x.moveTo(i, 64);
    x.lineTo(i + 64, 0);
    x.stroke();
  }
  hatchTex = new THREE.CanvasTexture(c);
  hatchTex.wrapS = hatchTex.wrapT = THREE.RepeatWrapping;
  // uv is in meters: one tile per 2.5 m
  hatchTex.repeat.set(0.4, 0.4);
  hatchTex.colorSpace = THREE.SRGBColorSpace;
  return hatchTex;
}

/**
 * Floor shading baked per cell: ambient occlusion from the model, plus the bomb-site tint. Sampled
 * with uv = (x, z) / side, so it lines up with the 2D board.
 */
export function floorShadeTexture(m: MapModel, sites: { x: number; z: number; r: number }[], siteColor: string): THREE.DataTexture {
  const n = m.n;
  const data = new Uint8Array(n * n * 4);
  const site = new THREE.Color(siteColor);
  for (let gz = 0; gz < n; gz++)
    for (let gx = 0; gx < n; gx++) {
      const i = gz * n + gx;
      const x = (gx + 0.5) * m.cell;
      const z = (gz + 0.5) * m.cell;
      const shade = 1 - 0.6 * Math.min(1, (m.ao[i] ?? 0) * 1.5);
      let inSite = 0;
      for (const s of sites) {
        const d = Math.hypot(x - s.x, z - s.z) / s.r;
        inSite = Math.max(inSite, d < 1 ? 1 - Math.max(0, d - 0.75) / 0.25 : 0);
      }
      const k = 0.3 * inSite;
      const r = (1 - k) * 1 + k * site.r * 2.2;
      const g = (1 - k) * 1 + k * site.g * 2.2;
      const b = (1 - k) * 1 + k * site.b * 2.2;
      data.set([Math.min(255, 255 * shade * r), Math.min(255, 255 * shade * g), Math.min(255, 255 * shade * b), 255], i * 4);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Shared uniforms: x-ray focus (walls between the camera and this point fade) and level isolation. */
export const hybridUniforms = {
  uFocus: { value: new THREE.Vector3() },
  uR: { value: 0 },
  /** 0 = all levels, 1 = only raised levels solid, 2 = only ground level solid */
  uIso: { value: 0 },
  uSplit: { value: 0.6 },
  uSide: { value: 100 },
};

/**
 * Adds the Hybrid fragment rules to a standard material: x-ray (screen-door fade between camera and
 * focus), level isolation (other levels dithered), and optional world-uv for the floor shade map.
 */
export function hybridMaterial(m: THREE.MeshStandardMaterial, opts: { xray?: boolean; floorUv?: boolean } = {}) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, hybridUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aLevel;\nvarying float vLevel;\nvarying vec3 vWP;\nuniform float uSide;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLevel = aLevel;")
      .replace("#include <uv_vertex>", opts.floorUv ? "#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2(position.x / uSide, position.z / uSide);\n#endif" : "#include <uv_vertex>");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLevel;\nvarying vec3 vWP;\nuniform vec3 uFocus;\nuniform float uR;\nuniform float uIso;\nuniform float uSplit;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        float dith = mod(gl_FragCoord.x + gl_FragCoord.y, 2.0);
        if (uIso > 0.5) {
          bool upper = vLevel > uSplit;
          if ((uIso < 1.5 && !upper) || (uIso > 1.5 && upper)) { if (dith < 1.0 || mod(gl_FragCoord.y, 2.0) < 1.0) discard; }
        }
        ${
          opts.xray
            ? `if (uR > 0.0) {
          vec3 ca = cameraPosition; vec3 ab = uFocus - ca; float L = length(ab); vec3 dir = ab / L;
          float t = dot(vWP - ca, dir);
          float d = length(vWP - ca - dir * t);
          float rr = uR * clamp(t / L, 0.15, 1.0);
          if (t > 0.0 && t < L - 1.2 && d < rr && vWP.y > uFocus.y + 0.4) {
            if (d / rr < 0.9) discard;
            if (dith < 1.0) discard;
          }
        }`
            : ""
        }`,
      );
  };
  m.customProgramCacheKey = () => `hybrid-${opts.xray ? 1 : 0}-${opts.floorUv ? 1 : 0}`;
  return m;
}

export function linesOf(g: THREE.BufferGeometry, angle = 25) {
  return new THREE.EdgesGeometry(g, angle);
}

/**
 * The sky-blue elevation edge: outline of a raised floor wherever it drops by more than `drop` to
 * the floor beside it (a ledge, a platform edge, a stair nosing), not along smooth ramps.
 */
export function levelEdges(levels: Prism[], floorAt: (x: number, z: number) => number, drop = 0.3): THREE.BufferGeometry {
  const v: number[] = [];
  for (const p of levels)
    for (const l of [p.poly.outer, ...p.poly.holes]) {
      const s = Math.sign(signedArea(l)) * (l === p.poly.outer ? 1 : -1);
      for (let i = 0; i < l.length; i++) {
        const a = l[i];
        const b = l[(i + 1) % l.length];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const L = Math.hypot(dx, dz);
        if (L < 0.05) continue;
        // sample just outside the edge, at a few points along it
        let low = 0;
        for (const t of [0.25, 0.5, 0.75]) {
          const x = a[0] + dx * t + ((s * dz) / L) * 0.4;
          const z = a[1] + dz * t + ((-s * dx) / L) * 0.4;
          if (p.y1 - floorAt(x, z) > drop) low++;
        }
        if (low >= 2) v.push(a[0], p.y1 + 0.03, a[1], b[0], p.y1 + 0.03, b[1]);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return g;
}
