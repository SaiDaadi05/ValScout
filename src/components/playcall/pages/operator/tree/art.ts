import type { TreeRound } from "@/lib/operator/tree/types";
import { abilityIcon, agentIcon, enclose, font } from "./assets";
import { BG, INK, OPP, OUR, rose } from "./colors";

/** Map units (0 to 1000) to the canvas. */
export interface Proj {
  x: number;
  y: number;
  k: number;
}
export type Ctx = CanvasRenderingContext2D;

/** A map inside a circle. */
export const fit = (map: string, cx: number, cy: number, r: number): Proj => {
  const e = enclose(map);
  const k = r / e.r;
  return { x: cx - e.x * k, y: cy - e.y * k, k };
};

function dot(ctx: Ctx, x: number, y: number, r: number, won: boolean, color = OPP, width = 1.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  if (won) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.fillStyle = BG;
    ctx.fill();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

const pics = new Map<string, HTMLImageElement>();
const onPic = new Set<() => void>();
export const whenPictures = (f: () => void) => {
  onPic.add(f);
  return () => void onPic.delete(f);
};
function pic(src: string | null | undefined) {
  if (!src) return null;
  let i = pics.get(src);
  if (!i) {
    i = new Image();
    i.onload = () => onPic.forEach((f) => f());
    i.src = src;
    pics.set(src, i);
  }
  return i.complete && i.naturalWidth ? i : null;
}

const tracks = new WeakMap<TreeRound, Float32Array[]>();
/** Every player's spots, one a second. */
export function track(r: TreeRound) {
  let t = tracks.get(r);
  if (!t) {
    t = r.P.map(([, d]) => {
      const out = new Float32Array(d.length);
      let u = 0;
      let v = 0;
      for (let i = 0; i < d.length; i += 2) {
        u += d[i];
        v += d[i + 1];
        out[i] = u;
        out[i + 1] = v;
      }
      return out;
    });
    tracks.set(r, t);
  }
  return t;
}
const deathOf = (r: TreeRound, j: number) => r.K.find((k) => k[2] === j) ?? null;
/** Further than anyone runs in a second: a teleport or a dash. */
const JUMP = 78;
export const jumps = (s: Float32Array, i: number) => Math.hypot(s[i * 2 + 2] - s[i * 2], s[i * 2 + 3] - s[i * 2 + 1]) > JUMP;
/** Where a player is, or null when dead or not recorded yet. */
export function spot(r: TreeRound, j: number, t: number): [number, number] | null {
  const from = r.P[j][0];
  const s = track(r)[j];
  const n = s.length / 2;
  if (!n) return null;
  const x = Math.max(0, Math.min(n - 1, t - from));
  const i = Math.floor(x);
  const b = Math.min(n - 1, i + 1);
  const w = b > i && jumps(s, i) ? (x - i > 0.85 ? 1 : 0) : x - i;
  return [s[i * 2] + (s[b * 2] - s[i * 2]) * w, s[i * 2 + 1] + (s[b * 2 + 1] - s[i * 2 + 1]) * w];
}
const holdsAt = (r: TreeRound, t: number) => t <= (r.lost ?? Infinity);

/** The way of the Operator player up to a second. Dotted where the feed has no close record, open where they teleported. */
function drawWay(ctx: Ctx, r: TreeRound, p: Proj, t0: number, t1: number, color: string, width: number) {
  const from = r.P[r.j][0];
  const s = track(r)[r.j];
  const n = s.length / 2;
  if (!n) return;
  const lines = { solid: new Path2D(), guess: new Path2D() };
  let t = Math.max(from, t0);
  const stop = Math.min(t1, from + n - 1);
  let prev = spot(r, r.j, t)!;
  while (t < stop) {
    const i = Math.floor(t);
    const next = Math.min(i + 1, stop);
    const q = spot(r, r.j, next)!;
    if (!jumps(s, i - from)) {
      const l = r.gaps.some(([a, b]) => i >= a && i <= b) ? lines.guess : lines.solid;
      l.moveTo(p.x + prev[0] * p.k, p.y + prev[1] * p.k);
      l.lineTo(p.x + q[0] * p.k, p.y + q[1] * p.k);
    }
    prev = q;
    t = next;
  }
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.stroke(lines.solid);
  ctx.setLineDash([width * 0.4, width * 2.6]);
  ctx.stroke(lines.guess);
  ctx.restore();
}

function face(ctx: Ctx, x: number, y: number, r: number, agent: string, ring: string, width: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = "#16233a";
  ctx.fill();
  const i = pic(agentIcon(agent));
  if (i) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.clip();
    ctx.drawImage(i, x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.lineWidth = width;
  ctx.strokeStyle = ring;
  ctx.stroke();
}
/** The mark of the Operator: a small scope. */
function scope(ctx: Ctx, x: number, y: number, r: number, color = INK, back = BG) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = back;
  ctx.lineWidth = r * 0.2;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.52, 0, 7);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(x + dx * r * 0.28, y + dy * r * 0.28);
    ctx.lineTo(x + dx * r * 0.86, y + dy * r * 0.86);
  }
  ctx.stroke();
  ctx.restore();
}
function cross(ctx: Ctx, x: number, y: number, r: number, color: string, w: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r);
  ctx.lineTo(x + r, y + r);
  ctx.moveTo(x + r, y - r);
  ctx.lineTo(x - r, y + r);
  ctx.stroke();
}
function tag(ctx: Ctx, text: string, x: number, y: number, size: number, color = INK, weight = 650) {
  ctx.font = font(weight, size);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.34;
  ctx.strokeStyle = "rgba(7,11,18,.92)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** One moment of a round: all ten, the way of the Operator so far, utility that was just thrown, and who just died. */
export function drawMoment(ctx: Ctx, r: TreeRound, abilities: string[], t: number, p: Proj, { size, names }: { size: number; names: boolean }) {
  const px = (u: number) => p.x + u * p.k;
  const py = (v: number) => p.y + v * p.k;
  drawWay(ctx, r, p, 0, Math.min(t, r.lost ?? Infinity), rose(0.75), Math.max(1.5, size * 0.17));
  for (const c of r.C) {
    const age = t - c[0];
    if (age < 0 || age > 5 || c[0] < 0) continue;
    const a = Math.min(1, (5 - age) / 1.5);
    const [x, y, s] = [px(c[3]), py(c[4]), size * 0.72];
    const mine = c[5] < 4;
    ctx.save();
    ctx.globalAlpha *= a * (mine ? 1 : 0.6);
    if (age < 0.9) {
      ctx.beginPath();
      ctx.arc(x, y, s * (1 + age * 1.6), 0, 7);
      ctx.strokeStyle = mine ? rose(0.5 * (1 - age / 0.9)) : `rgba(56,189,248,${0.5 * (1 - age / 0.9)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // beside the thrower, so it does not hide them
    const oy = y - size - s * 1.2;
    ctx.beginPath();
    ctx.roundRect(x - s, oy - s, s * 2, s * 2, 3);
    ctx.fillStyle = "#0A1220";
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = mine ? OPP : OUR;
    ctx.stroke();
    const i = pic(abilityIcon(abilities[c[2]]));
    if (i) ctx.drawImage(i, x - s * 0.8, oy - s * 0.8, s * 1.6, s * 1.6);
    ctx.restore();
  }
  // the dead first, so nobody living is hidden
  for (const k of r.K) {
    if (k[0] > t) continue;
    const age = t - k[0];
    ctx.save();
    ctx.globalAlpha *= age < 6 ? 0.9 : 0.35;
    cross(ctx, px(k[5]), py(k[6]), size * 0.42, k[2] < 5 ? OPP : OUR, Math.max(1.5, size * 0.16));
    ctx.restore();
    if (age < 1.6) {
      ctx.save();
      ctx.globalAlpha *= 1 - age / 1.6;
      ctx.beginPath();
      ctx.moveTo(px(k[3]), py(k[4]));
      ctx.lineTo(px(k[5]), py(k[6]));
      ctx.strokeStyle = k[1] < 5 ? OPP : OUR;
      ctx.lineWidth = k[7] ? 2.5 : 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }
  const order = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].filter((j) => j !== r.j).concat(r.j);
  for (const j of order) {
    const k = deathOf(r, j);
    if (k && k[0] <= t) continue;
    const q = spot(r, j, t);
    if (!q) continue;
    const [x, y] = [px(q[0]), py(q[1])];
    const own = j < 5;
    const has = j === r.j && holdsAt(r, t);
    const s = has ? size * 1.15 : size * 0.86;
    if (has) {
      ctx.beginPath();
      ctx.arc(x, y, s + 5, 0, 7);
      ctx.fillStyle = rose(0.2);
      ctx.fill();
    }
    face(ctx, x, y, s, r.agents[j], own ? OPP : OUR, has ? 2.4 : 1.6);
    if (has) scope(ctx, x + s * 0.78, y - s * 0.78, Math.max(5, s * 0.42));
    if (names) tag(ctx, r.names[j], x, y + s + size * 0.72, Math.max(10.5, Math.min(12, size * 0.8)), j === r.j ? INK : "#C3CEDF", j === r.j ? 700 : 550);
  }
}
/** The Operator player of many rounds at one moment, one dot a round. */
export function drawGhosts(ctx: Ctx, list: TreeRound[], t: number, p: Proj, r = 5, on: (r: TreeRound) => number = () => 1, color = OPP) {
  for (const o of list) {
    const a = on(o);
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha *= a;
    const gone = o.lost !== null && t > o.lost;
    drawWay(ctx, o, p, Math.max(0, t - 7), Math.min(t, o.lost ?? Infinity), color === OPP ? rose(0.4) : "rgba(56,189,248,.45)", 2);
    const q = spot(o, o.j, Math.min(t, o.lost ?? Infinity));
    if (q) {
      const [x, y] = [p.x + q[0] * p.k, p.y + q[1] * p.k];
      const c = o.contact;
      if (c && t >= c.t && t < c.t + 2.5) {
        const age = (t - c.t) / 2.5;
        ctx.beginPath();
        ctx.arc(x, y, r + age * 16, 0, 7);
        ctx.strokeStyle = c.first ? rose(1 - age) : `rgba(56,189,248,${1 - age})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (gone) {
        ctx.globalAlpha *= 0.55;
        cross(ctx, x, y, r * 0.75, color, 1.6);
      } else dot(ctx, x, y, r, true, color);
    }
    ctx.restore();
  }
}
