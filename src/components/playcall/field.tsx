"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useIcons } from "@/lib/icons";
import { clamp, clock, type Point } from "@/lib/playcall/math";
import { abilityName, agentName } from "@/lib/playcall/names";
import type { Round, Spot } from "@/lib/playcall/model";
import { HEAT, polyline, smooth, type HeatPoint } from "@/lib/playcall/heat";
import type { Floor } from "@/lib/playcall/floor";
import { GRID } from "@/lib/playcall/types";
import { canvas, tinted, useArt } from "./art";
import { usePlaycall } from "./PlaycallContext";
import { DEEP, FLOOR, GRAY, INK, INK2, OPP, OUR } from "./colors";

export type Box = readonly [number, number, number, number];

/** One layer of color on the map: a heat map, the outline of where most rounds stand, or the difference between two groups. */
export interface HeatLayer {
  a?: Float32Array;
  /** compared with */
  b?: Float32Array;
  points?: HeatPoint[];
  sigma?: number;
  color?: string;
  /** color where b is stronger */
  less?: string;
  /** flat steps that hold 50% and 80% of the rounds: a shape with an edge, not a glow */
  bands?: boolean;
  opacity?: number;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function paint({ a = new Float32Array(HEAT * HEAT), b, color = OPP, less = GRAY, bands, opacity = 1 }: HeatLayer): HTMLCanvasElement {
  const up = rgb(color);
  if (bands) {
    const sorted = [...a].sort((x, y) => y - x);
    let half = 1;
    let most = 1;
    let total = 0;
    for (const x of sorted) {
      total += x;
      if (half === 1 && total >= 0.5) half = x;
      if (total >= 0.8) {
        most = x;
        break;
      }
    }
    const S = 300;
    const c = canvas(S);
    const x = c.getContext("2d")!;
    const im = x.createImageData(S, S);
    const v = new Float32Array(S * S);
    for (let py = 0; py < S; py++) {
      const fy = clamp((py * HEAT) / S - 0.5, 0, HEAT - 1.001);
      const y0 = Math.floor(fy);
      const wy = fy - y0;
      for (let px = 0; px < S; px++) {
        const fx = clamp((px * HEAT) / S - 0.5, 0, HEAT - 1.001);
        const x0 = Math.floor(fx);
        const wx = fx - x0;
        const i = y0 * HEAT + x0;
        v[py * S + px] = (a[i] * (1 - wx) + a[i + 1] * wx) * (1 - wy) + (a[i + HEAT] * (1 - wx) + a[i + HEAT + 1] * wx) * wy;
      }
    }
    for (let i = 0; i < S * S; i++) {
      if (v[i] < most) continue;
      const inner = v[i] >= half;
      const around = [v[i - 1], v[i + 1], v[i - S], v[i + S]];
      const edge = around.some((z) => z < most) || (inner && around.some((z) => z < half));
      im.data.set([up[0], up[1], up[2], (edge ? 255 : inner ? 150 : 62) * opacity], i * 4);
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  const down = rgb(less);
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, b ? Math.abs(a[i] - b[i]) : a[i]);
  max ||= 1;
  const c = canvas(HEAT);
  const x = c.getContext("2d")!;
  const im = x.createImageData(HEAT, HEAT);
  for (let i = 0; i < a.length; i++) {
    if (b) {
      const q = (a[i] - b[i]) / max;
      const t = Math.min(1, Math.abs(q)) ** 0.8;
      const k = q > 0 ? up : down;
      im.data.set([k[0], k[1], k[2], t < 0.14 ? 0 : t * 230 * opacity], i * 4);
    } else {
      const t = Math.min(1, a[i] / max) ** 0.5;
      const white = (Math.max(0, t - 0.72) / 0.28) * 0.5;
      im.data.set([up[0] + (255 - up[0]) * white, up[1] + (255 - up[1]) * white, up[2] + (255 - up[2]) * white, t < 0.06 ? 0 : t * 255 * opacity], i * 4);
    }
  }
  x.putImageData(im, 0, 0);
  return c;
}

const areas = new WeakMap<Floor, Map<string, HTMLCanvasElement>>();
function areaCanvas(floor: Floor, callout: number, color: string) {
  let own = areas.get(floor);
  if (!own) areas.set(floor, (own = new Map()));
  const key = `${callout}${color}`;
  let c = own.get(key);
  if (!c) {
    c = canvas(GRID);
    const x = c.getContext("2d")!;
    x.fillStyle = color;
    floor.cell.forEach((q, i) => q === callout && x.fillRect((i % GRID) - 0.5, Math.floor(i / GRID) - 0.5, 2, 2));
    own.set(key, c);
  }
  return c;
}
const outlines = new WeakMap<Floor, string[]>();
/** Every callout as one path of cells, for clicking. */
function areaPaths(floor: Floor): string[] {
  const had = outlines.get(floor);
  if (had) return had;
  const s = 1000 / GRID;
  const d = new Array<string>(floor.count).fill("");
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID;) {
      const c = floor.cell[y * GRID + x];
      let w = 1;
      while (x + w < GRID && floor.cell[y * GRID + x + w] === c) w++;
      if (c >= 0) d[c] += `M${x * s} ${y * s}h${w * s}v${s + 0.2}h${-w * s}z`;
      x += w;
    }
  }
  outlines.set(floor, d);
  return d;
}

/** Screen pixels per thousandth of the map, so text and arrows keep one size on small and large maps. */
const Scale = createContext(1);
export const useScale = () => useContext(Scale);

export interface FieldProps {
  w: number;
  h: number;
  box?: Box;
  heat?: HeatLayer | (HeatLayer | null)[] | null;
  /** callouts to fill: index to color and strength */
  fill?: Record<number, { color: string; opacity: number }>;
  labels?: boolean | string[];
  siteSize?: number;
  dim?: number;
  children?: ReactNode;
  onPick?: (callout: number, e: MouseEvent) => void;
  pickTip?: (callout: number) => string;
  className?: string;
  style?: CSSProperties;
}

/** The map: flat, attackers at the bottom, with heat below and players, arrows and names on top. */
export function Field({ w, h, box, heat, fill, labels, siteSize = 1, dim = 1, children, onPick, pickTip, className, style }: FieldProps) {
  const { M, H, map, frames } = usePlaycall();
  const art = useArt(map);
  const ref = useRef<HTMLCanvasElement>(null);
  const view = box ?? frames.full;
  const [vx, vy, vw, vh] = view;
  const s = Math.min(w / vw, h / vh) || 1;
  const left = (w - vw * s) / 2 - vx * s;
  const top = (h - vh * s) / 2 - vy * s;
  const text = Math.max(13, 11.5 / s);
  useEffect(() => {
    const c = ref.current;
    if (!c || !art) return;
    const R = 2;
    c.width = Math.round(w * R);
    c.height = Math.round(h * R);
    const x = c.getContext("2d")!;
    x.setTransform(R * s, 0, 0, R * s, left * R, top * R);
    x.imageSmoothingQuality = "high";
    x.drawImage(tinted(art.floor, FLOOR), 0, 0, 1000, 1000);
    const layers = (Array.isArray(heat) ? heat : [heat]).filter((l): l is HeatLayer => !!l && (!l.points || l.points.length > 0));
    const filled = Object.entries(fill ?? {});
    if (layers.length || filled.length) {
      const o = canvas(600);
      const y = o.getContext("2d")!;
      y.imageSmoothingQuality = "high";
      for (const [i, f] of filled) {
        y.globalAlpha = f.opacity;
        y.drawImage(areaCanvas(M.floor, +i, f.color), 0, 0, 600, 600);
      }
      y.globalAlpha = 1;
      for (const l of layers) y.drawImage(paint(l.points ? { ...l, a: H.density(l.points, l.sigma) } : l), 0, 0, 600, 600);
      y.globalCompositeOperation = "destination-in";
      y.drawImage(art.floor, 0, 0, 600, 600);
      x.globalAlpha = dim;
      x.drawImage(o, 0, 0, 1000, 1000);
      x.globalAlpha = 1;
    }
    x.drawImage(tinted(art.walls, "#7E9CC4", 0.8), 0, 0, 1000, 1000);
  }, [art, w, h, s, left, top, heat, fill, dim, M, H]);
  const name = (n: string, i: number, opacity: number) => (
    <text
      key={n}
      x={M.map.cen[i][0] * 1000}
      y={M.map.cen[i][1] * 1000}
      textAnchor="middle"
      fontSize={text}
      fill={INK}
      opacity={opacity}
      stroke={FLOOR}
      strokeWidth={text * 0.28}
      paintOrder="stroke"
      className="still"
    >
      {n}
    </text>
  );
  return (
    <Scale.Provider value={s}>
      <div className={`field ${className ?? ""}`} style={{ position: "relative", width: w, height: h, ...style }}>
        <canvas ref={ref} style={{ position: "absolute", inset: 0, width: w, height: h }} />
        <svg
          width={w}
          height={h}
          viewBox={view.join(" ")}
          preserveAspectRatio="xMidYMid meet"
          style={{ position: "absolute", inset: 0, display: "block", overflow: "hidden" }}
        >
          {siteSize > 0 &&
            M.map.sites.map((q) => (
              <text
                key={q.name}
                x={q.u * 1000}
                y={q.v * 1000}
                dy=".36em"
                textAnchor="middle"
                fontSize={66 * siteSize}
                fontWeight="800"
                fill="#fff"
                opacity=".15"
                className="still"
              >
                {q.name}
              </text>
            ))}
          {labels === true && M.names.map((n, i) => name(n, i, 0.78))}
          {onPick &&
            areaPaths(M.floor).map((d, i) => (
              <path key={i} d={d} fill="#fff" className="pick" onClick={(e) => onPick(i, e)} data-tip={pickTip ? pickTip(i) : M.names[i]} />
            ))}
          {children}
          {Array.isArray(labels) && M.names.map((n, i) => labels.includes(n) && name(n, i, 0.95))}
        </svg>
      </div>
    </Scale.Provider>
  );
}

const pointer = (on: unknown): CSSProperties | undefined => (on ? { cursor: "pointer" } : undefined);

/** Solid: recorded. Hollow and dashed: estimated. */
export function Dot({
  p,
  color = OPP,
  r = 9,
  q = 0,
  hollow,
  label,
  tip,
  opacity = 1,
  onClick,
}: {
  p: { u: number; v: number };
  color?: string;
  r?: number;
  q?: number;
  hollow?: boolean;
  label?: ReactNode;
  tip?: string;
  opacity?: number;
  onClick?: () => void;
}) {
  const open = q === 2 || hollow;
  const [x, y] = [p.u * 1000, p.v * 1000];
  return (
    <g opacity={opacity} data-tip={tip} onClick={onClick} style={pointer(onClick)}>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={open ? "#0B1422" : color}
        stroke={open ? color : "#070C15"}
        strokeWidth={open ? r * 0.25 : r * 0.22}
        strokeDasharray={q === 2 ? `${r * 0.55} ${r * 0.38}` : undefined}
      />
      {label != null && (
        <text x={x} y={y} dy=".35em" textAnchor="middle" fontSize={r * 1.15} fontWeight="700" fill={open ? color : "#070C15"}>
          {label}
        </text>
      )}
    </g>
  );
}

type Edge = "b" | "t" | "r" | "l";

/** A player's portrait. Solid ring: recorded. Dashed ring: estimated. share draws a ring that fills up. */
export function Face({
  p,
  agent,
  color = OPP,
  r = 20,
  q = 0,
  dim,
  tip,
  name,
  share,
  onClick,
  selected,
  dir,
  at = "b",
  operator,
}: {
  p: { u: number; v: number };
  agent: string;
  color?: string;
  r?: number;
  q?: number;
  dim?: boolean;
  tip?: string;
  name?: string | null;
  share?: number;
  onClick?: () => void;
  selected?: boolean;
  dir?: number | null;
  at?: Edge;
  /** marks the player who carries an Operator */
  operator?: boolean;
}) {
  const id = useId();
  const { agent: icon } = useIcons();
  const size = 12.5 / useScale();
  const around = 2 * Math.PI * (r + 4);
  const [nx, ny, anchor] = (
    {
      b: [0, r + size * 1.25, "middle"],
      t: [0, -r - size * 0.75, "middle"],
      r: [r + size * 0.75, size * 0.35, "start"],
      l: [-r - size * 0.75, size * 0.35, "end"],
    } as const
  )[at];
  const src = icon(agent);
  return (
    <g transform={`translate(${p.u * 1000} ${p.v * 1000})`} data-tip={tip} opacity={dim ? 0.32 : 1} onClick={onClick} style={pointer(onClick)}>
      {dir != null && <path d="M0-9L26 0L0 9z" transform={`rotate(${dir}) translate(${r + 5} 0)`} fill={color} opacity=".9" />}
      <clipPath id={id}>
        <circle r={r} />
      </clipPath>
      {selected && <circle r={r + 10} fill="none" stroke="#fff" strokeWidth="3" />}
      <circle
        r={r + 4}
        fill={DEEP}
        stroke={share != null ? "#33435E" : color}
        strokeWidth={q === 2 ? 3 : 4.5}
        strokeDasharray={q === 2 ? "7 5.5" : undefined}
      />
      {share != null && <circle r={r + 4} fill="none" stroke={color} strokeWidth="5" strokeDasharray={`${around * share} ${around}`} transform="rotate(-90)" />}
      {src && <image href={src} x={-r} y={-r} width={2 * r} height={2 * r} clipPath={`url(#${id})`} opacity={q === 2 ? 0.5 : 1} />}
      {operator && (
        <g transform={`translate(${r * 0.86} ${-r * 0.86}) scale(${r / 19})`}>
          <circle r="11" fill="#fff" />
          <path d="M0-8v5M0 3v5M-8 0h5M3 0h5" stroke={DEEP} strokeWidth="2.2" />
          <circle r="5" fill="none" stroke={DEEP} strokeWidth="2" />
        </g>
      )}
      {name && (
        <text x={nx} y={ny} textAnchor={anchor} fontSize={size} fontWeight="640" fill={INK} stroke="#060A12" strokeWidth={size * 0.3} paintOrder="stroke">
          {name}
        </text>
      )}
    </g>
  );
}

/** Which side of each portrait its name goes on, so that names do not run over portraits or each other. */
function nameSides(list: { x: number; y: number; name: string | null }[], r: number, size: number): Edge[] {
  type Rect = [number, number, number, number];
  const boxes: Rect[] = list.map((p) => [p.x - r - 5, p.y - r - 5, p.x + r + 5, p.y + r + 5]);
  const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return list.map((p, i) => {
    const w = (p.name ?? "").length * size * 0.56;
    const h = size * 1.15;
    const spots: Record<Edge, Rect> = {
      b: [p.x - w / 2, p.y + r + size * 0.3, p.x + w / 2, p.y + r + size * 0.3 + h],
      t: [p.x - w / 2, p.y - r - size * 0.6 - h, p.x + w / 2, p.y - r - size * 0.6],
      r: [p.x + r + size * 0.7, p.y - h / 2, p.x + r + size * 0.7 + w, p.y + h / 2],
      l: [p.x - r - size * 0.7 - w, p.y - h / 2, p.x - r - size * 0.7, p.y + h / 2],
    };
    let best: { k: Edge; cost: number } | null = null;
    for (const k of ["b", "t", "r", "l"] as Edge[]) {
      const o = spots[k];
      const outside = o[0] < 40 || o[2] > 960 || o[1] < 5 || o[3] > 995;
      const cost = (p.name ? boxes.reduce((s, b, j) => s + (j === i ? 0 : over(o, b)), 0) : 0) + (outside ? 1e5 : 0);
      if (!best || cost < best.cost - 1) best = { k, cost };
    }
    if (p.name) boxes.push(spots[best!.k]);
    return best!.k;
  });
}

/** An ability where it was used. */
export function Util({
  u,
  v,
  ability,
  r = 15,
  color = OPP,
  opacity = 1,
  tip,
  onClick,
  dir,
}: {
  u: number;
  v: number;
  ability: string;
  r?: number;
  color?: string;
  opacity?: number;
  tip?: string;
  onClick?: () => void;
  dir?: number | null;
}) {
  const { ability: icon } = useIcons();
  const src = icon(ability)?.src;
  return (
    <g transform={`translate(${u * 1000} ${v * 1000})`} opacity={opacity} data-tip={tip} onClick={onClick} style={pointer(onClick)}>
      {dir != null && <path d="M0-6L18 0L0 6z" transform={`rotate(${dir}) translate(${r + 1} 0)`} fill={color} opacity=".8" />}
      <rect x={-r} y={-r} width={2 * r} height={2 * r} rx={r * 0.28} fill={DEEP} stroke={color} strokeWidth="2.4" />
      {src && <image href={src} x={-r * 0.78} y={-r * 0.78} width={r * 1.56} height={r * 1.56} />}
    </g>
  );
}

export function Arrow({
  d,
  width = 6,
  color = OPP,
  opacity = 1,
  dash,
  tip,
  head = true,
  casing = DEEP,
}: {
  d: string;
  width?: number;
  color?: string;
  opacity?: number;
  dash?: string;
  tip?: string;
  head?: boolean;
  casing?: string | null;
}) {
  const id = useId();
  return (
    <g opacity={opacity} data-tip={tip}>
      <marker id={id} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10L2.5 5z" fill={color} />
      </marker>
      {casing && <path d={d} fill="none" stroke={casing} strokeWidth={width * 1.5 + 2} strokeLinecap="round" strokeLinejoin="round" opacity=".55" />}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dash}
        markerEnd={head ? `url(#${id})` : undefined}
      />
    </g>
  );
}

type Moment = number | ((r: Round) => number);

/** The strongest net movement between two moments, as a few long arrows. */
export function Moves({
  rs,
  from,
  to,
  who,
  color = "#fff",
  opacity = 0.95,
  min = 0.26,
  cap = 4,
}: {
  rs: Round[];
  from: Moment;
  to: Moment;
  who?: (r: Round) => number[];
  color?: string;
  opacity?: number;
  min?: number;
  cap?: number;
}) {
  const { V } = usePlaycall();
  const s = useScale();
  const width = (2.6 + 9 * Math.min(1, s)) / s;
  const list = useMemo(() => V.arrows(V.flow(rs, from, to, who).steps, min, cap), [V, rs, from, to, who, min, cap]);
  return list.map((x, i) => (
    <Arrow
      key={i}
      d={smooth(x.line)}
      width={width * (0.36 + 0.64 * x.weight)}
      color={color}
      opacity={opacity}
      tip={`About ${(x.net / Math.max(1, rs.length)).toFixed(1)} players a round go this way`}
    />
  ));
}

/** The spots a Formation draws: main spots first, the most common first. */
export const usualSpots = (V: ReturnType<typeof usePlaycall>["V"], rs: Round[], t: Moment, names: string[], { min = 0, second = true, everyone = false }) =>
  V.formation(rs, t, names, everyone ? 0 : 0.2)
    .flatMap((f) => f.spots.slice(0, second ? 2 : 1).map((c, i) => ({ f, c, i })))
    .filter((x) => x.c.n / x.f.n >= min)
    .sort((a, b) => a.i - b.i || b.c.n / b.f.n - a.c.n / a.f.n);

/** Who stands where: one portrait per player at their main spot. The ring shows how often. */
export function Formation({
  rs,
  t,
  names,
  r = 19,
  color = OPP,
  min = 0,
  selected,
  onPick,
  second = true,
  labels = true,
  everyone,
}: {
  rs: Round[];
  t: Moment;
  names?: string[];
  r?: number;
  color?: string;
  min?: number;
  selected?: string | null;
  onPick?: (name: string) => void;
  second?: boolean;
  labels?: boolean;
  everyone?: boolean;
}) {
  const { V, M } = usePlaycall();
  const size = 12.5 / useScale();
  const list = names ?? M.them.roster;
  const items = useMemo(() => {
    const taken: { u: number; v: number }[] = [];
    // portraits that would cover each other are pushed apart
    const place = (c: { u: number; v: number }) => {
      let { u, v } = c;
      for (let g = 0; g < 12; g++) {
        const k = taken.find((q) => Math.hypot(q.u - u, q.v - v) < (r * 2.35) / 1000);
        if (!k) break;
        const a = Math.atan2(v - k.v || 0.01, u - k.u || (g % 2 ? 0.01 : -0.01)) + g * 0.5;
        u = k.u + (Math.cos(a) * r * 2.45) / 1000;
        v = k.v + (Math.sin(a) * r * 2.45) / 1000;
      }
      taken.push({ u, v });
      return { u, v };
    };
    return usualSpots(V, rs, t, list, { min, second, everyone })
      .map((x) => ({ ...x, at: place(x.c), label: labels ? `${x.i ? "" : `${x.f.name} `}${x.c.n}/${x.f.n}${x.c.estimated > 0.5 ? " (est.)" : ""}` : null }));
  }, [V, rs, t, list, r, min, second, labels, everyone]);
  const side = nameSides(
    items.map((x) => ({ x: x.at.u * 1000, y: x.at.v * 1000, name: x.label })),
    r,
    size,
  );
  return items.map(({ f, c, i, at, label }, k) => (
    <Face
      key={f.name + i}
      at={side[k]}
      p={at}
      agent={f.agent}
      color={color}
      r={i ? r * 0.72 : r}
      share={c.n / f.n}
      q={c.estimated > 0.5 ? 2 : 0}
      dim={!!selected && selected !== f.name}
      name={label}
      onClick={onPick && (() => onPick(f.name))}
      tip={`${f.name}${i ? ", second spot" : ""}|Within 9 m of here in ${c.n} of ${f.n} rounds${c.estimated > 0.5 ? ". Mostly estimated" : ""}`}
    />
  ));
}

// ---- one real round on the map

export const teamColor = (r: Round, j: number) => (j < 5 === (r.team === "them") ? OPP : OUR);
const CERTAINTY = ["Recorded", "Between two close records", "Estimated"];

/** Direction of the last shot or cast in the past 1.5 s, in screen degrees. */
function facing(r: Round, j: number, t: number): number | null {
  let last: { t: number; deg: number } | null = null;
  for (const c of r.C) if (c[1] === j && c[5] !== null && t >= c[0] && t - c[0] <= 1.5) last = { t: c[0], deg: c[5] };
  for (const k of r.K)
    if (k[1] === j && t >= k[0] && t - k[0] <= 1.5 && (!last || k[0] > last.t)) last = { t: k[0], deg: (Math.atan2(k[7] - k[5], k[6] - k[4]) * 180) / Math.PI };
  return last?.deg ?? null;
}

/** The way a player came, split into what was recorded and what was filled in. */
export function useTrails() {
  const { M } = usePlaycall();
  return (r: Round, j: number, from: number, to: number) => {
    const out: { filled: boolean; line: Point[] }[] = [];
    for (let s = Math.max(0, from); s <= to + 0.01; s += 0.5) {
      const p = M.at(r, j, s);
      if (!p) break;
      const filled = p.gap > 1.6 && p.q !== 0;
      let cur = out[out.length - 1];
      if (!cur || cur.filled !== filled) {
        const joint = cur?.line[cur.line.length - 1];
        out.push((cur = { filled, line: joint ? [joint] : [] }));
      }
      cur.line.push([p.u * 1000, p.v * 1000]);
    }
    return out.filter((x) => x.line.length > 1);
  };
}

export interface RoundMapProps extends Omit<FieldProps, "children"> {
  r: Round;
  t: number;
  names?: boolean;
  size?: number;
  /** seconds an ability stays drawn */
  utilFor?: number;
  /** seconds of trail behind each player */
  trails?: number;
  selected?: number | null;
  onSelect?: (j: number | null) => void;
  /** dim everyone but the selected player */
  focus?: boolean;
  /** a player whose whole way is drawn */
  whole?: number | null;
  children?: ReactNode;
}

export function RoundMap({
  r,
  t,
  names = true,
  size = 19,
  utilFor = 9,
  trails = 8,
  selected = null,
  onSelect,
  focus,
  whole = null,
  children,
  ...field
}: RoundMapProps) {
  const { M } = usePlaycall();
  const trail = useTrails();
  return (
    <Field {...field}>
      {trails > 0 &&
        r.pn.map((_, j) =>
          M.at(r, j, t) || whole === j
            ? trail(r, j, whole === j ? 0 : t - trails, t).map((s, i) => (
                <path
                  key={`${j}-${i}`}
                  d={polyline(s.line)}
                  fill="none"
                  stroke={teamColor(r, j)}
                  strokeWidth={whole === j ? 6 : 5}
                  strokeDasharray={s.filled ? "3 10" : undefined}
                  opacity={s.filled ? 0.55 : whole === j ? 0.9 : 0.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))
            : null,
        )}
      {whole !== null &&
        Array.from({ length: r.S[whole].length / 3 }, (_, i) => r.S[whole].slice(i * 3, i * 3 + 3))
          .filter((q) => q[0] <= t)
          .map((q, i) => (
            <circle key={`rec${i}`} cx={q[1] * 1000} cy={q[2] * 1000} r="4.5" fill="#fff" data-tip={`${r.pn[whole]} recorded here|${clock(q[0], r.pt)}`} />
          ))}
      {r.C.filter((c) => c[0] <= t && c[0] > t - utilFor).map((c, i) => (
        <Util
          key={i}
          u={c[3]}
          v={c[4]}
          ability={M.abilityOf(c)}
          color={teamColor(r, c[1])}
          opacity={1 - ((t - c[0]) / utilFor) * 0.75}
          dir={c[5]}
          r={13}
          tip={`${abilityName(M.abilityOf(c))}|${r.pn[c[1]]} at ${clock(c[0])}`}
        />
      ))}
      {r.K.filter((k) => k[0] <= t && k[0] > t - 4).map((k, i) => (
        <line
          key={i}
          x1={k[4] * 1000}
          y1={k[5] * 1000}
          x2={k[6] * 1000}
          y2={k[7] * 1000}
          stroke="#fff"
          strokeWidth="3"
          opacity={1 - (t - k[0]) / 4}
          strokeDasharray="8 5"
        />
      ))}
      {r.K.filter((k) => k[0] <= t).map((k, i) => (
        <g
          key={`x${i}`}
          transform={`translate(${k[6] * 1000} ${k[7] * 1000})`}
          opacity=".85"
          data-tip={`${r.pn[k[2]]} died here|${clock(k[0], r.pt)}, to ${r.pn[k[1]]}`}
        >
          <path d="M-8-8L8 8M8-8L-8 8" stroke={teamColor(r, k[2])} strokeWidth="5" strokeLinecap="round" />
        </g>
      ))}
      {r.pt !== null && t >= r.pt && r.puv && <Spike u={r.puv[0]} v={r.puv[1]} tip={`Spike down|${clock(r.pt)}`} />}
      <Players r={r} t={t} size={size} names={names} selected={selected} onSelect={onSelect} focus={focus} />
      {children}
    </Field>
  );
}

export const Spike = ({ u, v, tip, size = 1 }: { u: number; v: number; tip?: string; size?: number }) => (
  <g transform={`translate(${u * 1000} ${v * 1000}) scale(${size})`} data-tip={tip}>
    <path d="M0-20L18 11H-18z" fill="#070C15" stroke="#fff" strokeWidth="4.5" />
  </g>
);

function Players({
  r,
  t,
  size,
  names,
  selected,
  onSelect,
  focus,
}: {
  r: Round;
  t: number;
  size: number;
  names: boolean;
  selected: number | null;
  onSelect?: (j: number | null) => void;
  focus?: boolean;
}) {
  const { M } = usePlaycall();
  const text = 12.5 / useScale();
  const armed = new Set(r.O?.filter(([, from, to]) => t >= from && (to === null || t < to)).map(([j]) => j));
  const list = r.pn.flatMap((name, j) => {
    const p: Spot | null = M.at(r, j, t);
    return p ? [{ name, j, p }] : [];
  });
  const side = nameSides(
    list.map((x) => ({ x: x.p.u * 1000, y: x.p.v * 1000, name: names ? x.name : null })),
    size,
    text,
  );
  return list.map(({ name, j, p }, i) => (
    <Face
      key={j}
      at={side[i]}
      p={p}
      agent={r.ag[j]}
      color={teamColor(r, j)}
      r={size}
      q={p.q === 2 ? 2 : 0}
      selected={selected === j}
      dim={selected !== null && !!focus && selected !== j}
      dir={facing(r, j, t)}
      onClick={onSelect && (() => onSelect(selected === j ? null : j))}
      name={names ? name : null}
      operator={armed.has(j)}
      tip={`${name}, ${agentName(r.ag[j])}${armed.has(j) ? ", with an Operator" : ""}|${CERTAINTY[p.q]}${p.q ? `, ${Math.round(p.gap)} s between records` : ""}`}
    />
  ));
}

/** Text that sits on the map without catching clicks. */
export const MapText = ({
  u,
  v,
  children,
  size = 12.5,
  color = INK2,
  anchor = "middle",
}: {
  u: number;
  v: number;
  children: ReactNode;
  size?: number;
  color?: string;
  anchor?: "start" | "middle" | "end";
}) => {
  const s = size / useScale();
  return (
    <text
      x={u * 1000}
      y={v * 1000}
      textAnchor={anchor}
      fontSize={s}
      fontWeight="640"
      fill={color}
      stroke="#060A12"
      strokeWidth={s * 0.3}
      paintOrder="stroke"
      className="still"
    >
      {children}
    </text>
  );
};
