"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { clock, type Point } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import type { Round, Spot } from "@/lib/playcall/model";
import { polyline, smooth } from "@/lib/playcall/heat";
import type { Floor } from "@/lib/playcall/floor";
import { GRID } from "@/lib/playcall/types";
import { useFilm } from "../Film";
import { canvas, paint, type HeatLayer } from "./heat";
import { tinted, useMapArt } from "./mapArt";
import { agentIcon, useAbility } from "./media";

export type { HeatLayer };
export type Box = readonly [number, number, number, number];

/** How a direction draws its maps. Set it once around the whole direction with <LookProvider>. */
export interface MapLook {
  floor: string;
  wall: string;
  wallAlpha: number;
  /** callout names and their outline */
  label: string;
  halo: string;
  /** big site letters */
  letter: string;
  letterAlpha: number;
  /** our color, theirs */
  us: string;
  them: string;
  /** names and neutral marks on the map */
  ink: string;
  /** behind portraits and ability icons */
  token: string;
  /** behind the white ability icons, dark in every theme */
  chip?: string;
  font?: string;
}
export const DARK_LOOK: MapLook = { floor: "#16202F", wall: "#7E9CC4", wallAlpha: 0.8, label: "#C6D2E4", halo: "#0B111C", letter: "#FFFFFF", letterAlpha: 0.14, us: "#38BDF8", them: "#FB7185", ink: "#F1F5F9", token: "#0B1422" };
const Look = createContext<MapLook>(DARK_LOOK);
export const LookProvider = Look.Provider;
export const useLook = () => useContext(Look);

/** Design units per thousandth of the map. Divide by it to keep text and lines one size on small and large maps. */
const Scale = createContext(1);
export const useScale = () => useContext(Scale);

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
/** Every callout as one path of cells, for clicking and hovering. In thousandths of the map. */
export function areaPaths(floor: Floor): string[] {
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

export interface MapViewProps {
  w: number;
  h: number;
  /** what the map shows, in one line for a screen reader: the top areas and their counts */
  label: string;
  /** something drawn inside can be pressed, dragged or focused, so it must not be hidden behind one picture. `onPick` says so by itself */
  interactive?: boolean;
  /** part of the map to show, in thousandths: frames.full, frames.near, frames.close or frames.back from useFilm, or your own */
  box?: Box;
  heat?: HeatLayer | (HeatLayer | null | false)[] | null;
  /** callouts to fill: index to color and strength */
  fill?: Record<number, { color: string; opacity: number }>;
  /** true for every callout name, or only the names listed */
  labels?: boolean | string[];
  /** size of the site letters, 0 for none */
  letters?: number;
  onPick?: (callout: number, e: MouseEvent) => void;
  pickTip?: (callout: number) => string;
  /** drawn on top, in thousandths of the map: x = u * 1000, y = v * 1000 */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** The map. Attackers start at the bottom, defenders at the top. */
export function MapView({ w, h, label, interactive, box, heat, fill, labels, letters = 1, onPick, pickTip, children, className, style }: MapViewProps) {
  const { M, H, frames, set } = useFilm();
  const look = useLook();
  const art = useMapArt(set.map);
  const ref = useRef<HTMLCanvasElement>(null);
  const view = box ?? frames.full;
  const [vx, vy, vw, vh] = view;
  const s = Math.min(w / vw, h / vh) || 1;
  const left = (w - vw * s) / 2 - vx * s;
  const top = (h - vh * s) / 2 - vy * s;
  const text = Math.max(12, 13 / s);
  useEffect(() => {
    const c = ref.current;
    if (!c || !art) return;
    const shown = c.getBoundingClientRect().width / w || 1;
    const R = Math.min(3, Math.max(1.5, shown * window.devicePixelRatio));
    c.width = Math.round(w * R);
    c.height = Math.round(h * R);
    const x = c.getContext("2d")!;
    x.setTransform(R * s, 0, 0, R * s, left * R, top * R);
    x.imageSmoothingQuality = "high";
    x.drawImage(tinted(art.floor, look.floor), 0, 0, 1000, 1000);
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
      x.drawImage(o, 0, 0, 1000, 1000);
    }
    x.drawImage(tinted(art.walls, look.wall, look.wallAlpha), 0, 0, 1000, 1000);
  }, [art, w, h, s, left, top, heat, fill, look, M, H]);
  const name = (n: string, i: number, opacity: number) => (
    <text key={n} x={M.map.cen[i][0] * 1000} y={M.map.cen[i][1] * 1000} textAnchor="middle" fontSize={text} fill={look.label} opacity={opacity} stroke={look.halo} strokeWidth={text * 0.28} paintOrder="stroke" style={{ pointerEvents: "none" }}>
      {n}
    </text>
  );
  return (
    <Scale.Provider value={s}>
      <div role={onPick || interactive ? "group" : "img"} aria-label={label} className={className} style={{ position: "relative", width: w, height: h, ...style }}>
        <canvas ref={ref} style={{ position: "absolute", inset: 0, width: w, height: h }} />
        <svg width={w} height={h} viewBox={view.join(" ")} preserveAspectRatio="xMidYMid meet" style={{ position: "absolute", inset: 0, display: "block", overflow: "hidden", fontFamily: look.font }}>
          {letters > 0 &&
            M.map.sites.map((q) => (
              <text key={q.name} x={q.u * 1000} y={q.v * 1000} dy=".36em" textAnchor="middle" fontSize={66 * letters} fontWeight="800" fill={look.letter} opacity={look.letterAlpha} style={{ pointerEvents: "none" }}>
                {q.name}
              </text>
            ))}
          {labels === true && M.names.map((n, i) => name(n, i, 0.8))}
          {onPick &&
            areaPaths(M.floor).map((d, i) => (
              <path key={i} d={d} className="film-area" onClick={(e) => onPick(i, e)} data-tip={pickTip ? pickTip(i) : M.names[i]} />
            ))}
          {children}
          {Array.isArray(labels) && M.names.map((n, i) => labels.includes(n) && name(n, i, 0.95))}
        </svg>
      </div>
    </Scale.Provider>
  );
}

const pointer = (on: unknown): CSSProperties | undefined => (on ? { cursor: "pointer" } : undefined);
type P2 = { u: number; v: number };

/** Solid: recorded. Hollow and dashed: estimated (q = 2). */
export function Dot({ p, color, r = 9, q = 0, hollow, label, tip, opacity = 1, onClick }: { p: P2; color?: string; r?: number; q?: number; hollow?: boolean; label?: ReactNode; tip?: string; opacity?: number; onClick?: () => void }) {
  const look = useLook();
  const c = color ?? look.them;
  const open = q === 2 || hollow;
  const [x, y] = [p.u * 1000, p.v * 1000];
  return (
    <g opacity={opacity} data-tip={tip} onClick={onClick} style={pointer(onClick)}>
      <circle cx={x} cy={y} r={r} fill={open ? look.token : c} stroke={open ? c : look.token} strokeWidth={open ? r * 0.25 : r * 0.22} strokeDasharray={q === 2 ? `${r * 0.55} ${r * 0.38}` : undefined} />
      {label != null && <text x={x} y={y} dy=".35em" textAnchor="middle" fontSize={r * 1.15} fontWeight="700" fill={open ? c : look.token}>{label}</text>}
    </g>
  );
}

export type Edge = "b" | "t" | "r" | "l";
/** A player's portrait on the map. Solid ring: recorded. Dashed ring: estimated (q = 2). `share` fills the ring.
 *  `read` lets the keyboard stop at a portrait that does nothing when pressed, to open its tip. It is the name a screen reader says. */
export function Token({ p, agent, color, r = 20, q = 0, dim, tip, name, share, onClick, selected, dir, at = "b", operator, read }: {
  p: P2; agent: string; color?: string; r?: number; q?: number; dim?: boolean; tip?: string; name?: string | null; share?: number; onClick?: () => void; selected?: boolean; dir?: number | null; at?: Edge; operator?: boolean; read?: string;
}) {
  const look = useLook();
  const c = color ?? look.them;
  const id = useId();
  const s = useScale();
  const size = 13 / s;
  const around = 2 * Math.PI * (r + 4);
  const [nx, ny, anchor] = ({ b: [0, r + size * 1.25, "middle"], t: [0, -r - size * 0.75, "middle"], r: [r + size * 0.75, size * 0.35, "start"], l: [-r - size * 0.75, size * 0.35, "end"] } as const)[at];
  return (
    <g transform={`translate(${p.u * 1000} ${p.v * 1000})`} data-tip={tip} opacity={dim ? 0.3 : 1} onClick={onClick} style={pointer(onClick)} {...(read && { className: "film-read", role: "img", tabIndex: 0, "aria-label": read })}>
      {read && <circle className="film-ring" r={r + 8 + 2 / s} fill="none" stroke={look.ink} strokeWidth={2.5 / s} />}
      {dir != null && <path d="M0-9L26 0L0 9z" transform={`rotate(${dir}) translate(${r + 5} 0)`} fill={c} opacity=".9" />}
      <clipPath id={id}><circle r={r} /></clipPath>
      {selected && <circle r={r + 10} fill="none" stroke={look.ink} strokeWidth="3" />}
      <circle r={r + 4} fill={look.token} stroke={c} strokeOpacity={share != null ? 0.25 : 1} strokeWidth={q === 2 ? 3 : 4.5} strokeDasharray={q === 2 ? "7 5.5" : undefined} />
      {share != null && <circle r={r + 4} fill="none" stroke={c} strokeWidth="5" strokeDasharray={`${around * share} ${around}`} transform="rotate(-90)" />}
      {agent && <image href={agentIcon(agent)} x={-r} y={-r} width={2 * r} height={2 * r} clipPath={`url(#${id})`} opacity={q === 2 ? 0.55 : 1} />}
      {operator && (
        <g transform={`translate(${r * 0.86} ${-r * 0.86}) scale(${r / 19})`}>
          <circle r="11" fill={look.ink} />
          <path d="M0-8v5M0 3v5M-8 0h5M3 0h5" stroke={look.token} strokeWidth="2.2" />
          <circle r="5" fill="none" stroke={look.token} strokeWidth="2" />
        </g>
      )}
      {name && <text x={nx} y={ny} textAnchor={anchor} fontSize={size} fontWeight="650" fill={look.ink} stroke={look.halo} strokeWidth={size * 0.3} paintOrder="stroke">{name}</text>}
    </g>
  );
}

/** Which side of each portrait its name goes on, so names do not run over portraits or each other. Positions in thousandths. */
export function nameSides(list: { x: number; y: number; name: string | null }[], r: number, size: number): Edge[] {
  type Rect = [number, number, number, number];
  const boxes: Rect[] = list.map((p) => [p.x - r - 5, p.y - r - 5, p.x + r + 5, p.y + r + 5]);
  const over = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  return list.map((p, i) => {
    const w = (p.name ?? "").length * size * 0.62;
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

/** An ability, drawn where its user stood when using it. The records do not say where it landed. */
export function AbilityMark({ u, v, ability, r = 15, color, opacity = 1, tip, onClick, dir }: { u: number; v: number; ability: string; r?: number; color?: string; opacity?: number; tip?: string; onClick?: () => void; dir?: number | null }) {
  const look = useLook();
  const c = color ?? look.them;
  const src = useAbility()(ability).src;
  return (
    <g transform={`translate(${u * 1000} ${v * 1000})`} opacity={opacity} data-tip={tip} onClick={onClick} style={pointer(onClick)}>
      {dir != null && <path d="M0-6L18 0L0 6z" transform={`rotate(${dir}) translate(${r + 1} 0)`} fill={c} opacity=".8" />}
      <rect x={-r} y={-r} width={2 * r} height={2 * r} rx={r * 0.28} fill={look.chip ?? "#0B1422"} stroke={c} strokeWidth="2.4" />
      {src && <image href={src} x={-r * 0.78} y={-r * 0.78} width={r * 1.56} height={r * 1.56} />}
    </g>
  );
}

export function Arrow({ d, width = 6, color, opacity = 1, dash, tip, head = true, casing, onClick }: { d: string; width?: number; color?: string; opacity?: number; dash?: string; tip?: string; head?: boolean; casing?: string | null; onClick?: () => void }) {
  const look = useLook();
  const c = color ?? look.them;
  const id = useId();
  const under = casing === undefined ? look.halo : casing;
  return (
    <g opacity={opacity} data-tip={tip} onClick={onClick} style={pointer(onClick)}>
      <marker id={id} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.1" markerHeight="3.1" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10L2.5 5z" fill={c} />
      </marker>
      {under && <path d={d} fill="none" stroke={under} strokeWidth={width * 1.5 + 2} strokeLinecap="round" strokeLinejoin="round" opacity=".55" />}
      <path d={d} fill="none" stroke={c} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} markerEnd={head ? `url(#${id})` : undefined} />
    </g>
  );
}
export const SpikeMark = ({ u, v, tip, size = 1 }: { u: number; v: number; tip?: string; size?: number }) => {
  const look = useLook();
  return (
    <g transform={`translate(${u * 1000} ${v * 1000}) scale(${size})`} data-tip={tip}>
      <path d="M0-20L18 11H-18z" fill={look.token} stroke={look.ink} strokeWidth="4.5" />
    </g>
  );
};

export type Moment = number | ((r: Round) => number);
/** The strongest movement of a group of rounds between two moments, as a few long arrows. */
export function Flow({ rs, from, to, who, color, opacity = 0.95, min = 0.26, cap = 4, width = 1 }: { rs: Round[]; from: Moment; to: Moment; who?: (r: Round) => number[]; color?: string; opacity?: number; min?: number; cap?: number; width?: number }) {
  const { V } = useFilm();
  const look = useLook();
  const s = useScale();
  const wide = ((2.6 + 9 * Math.min(1, s)) / s) * width;
  const list = useMemo(() => V.arrows(V.flow(rs, from, to, who).steps, min, cap), [V, rs, from, to, who, min, cap]);
  return list.map((x, i) => (
    <Arrow key={i} d={smooth(x.line)} width={wide * (0.36 + 0.64 * x.weight)} color={color ?? look.ink} opacity={opacity} tip={`About ${(x.net / Math.max(1, rs.length)).toFixed(1)} players a round go this way`} />
  ));
}

/** Where a group of rounds stands at one moment: one portrait per player at their main spot. The ring shows how often. */
export function Formation({ rs, t, names, r = 19, color, min = 0, selected, onPick, second = false, labels = true, counts = true, everyone }: {
  rs: Round[]; t: Moment; names?: string[]; r?: number; color?: string; min?: number; selected?: string | null; onPick?: (name: string) => void; second?: boolean; labels?: boolean; counts?: boolean; everyone?: boolean;
}) {
  const { V, M } = useFilm();
  const size = 13 / useScale();
  const list = names ?? M.them.roster;
  const items = useMemo(() => {
    const taken: P2[] = [];
    // portraits that would cover each other are pushed apart
    const place = (c: P2) => {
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
    return V.formation(rs, t, list, everyone ? 0 : 0.2)
      .flatMap((f) => f.spots.slice(0, second ? 2 : 1).map((c, i) => ({ f, c, i })))
      .filter((x) => x.c.n / x.f.n >= min)
      .sort((a, b) => a.i - b.i || b.c.n / b.f.n - a.c.n / a.f.n)
      .map((x) => ({ ...x, at: place(x.c), label: labels ? [x.i ? "" : x.f.name, counts ? `${x.c.n}/${x.f.n}` : "", x.c.estimated > 0.5 ? "(est.)" : ""].filter(Boolean).join(" ") || null : null }));
  }, [V, rs, t, list, r, min, second, labels, counts, everyone]);
  const side = nameSides(items.map((x) => ({ x: x.at.u * 1000, y: x.at.v * 1000, name: x.label })), r, size);
  return items.map(({ f, c, i, at, label }, k) => (
    <Token
      key={f.name + i} at={side[k]} p={at} agent={f.agent} color={color} r={i ? r * 0.72 : r} share={c.n / f.n} q={c.estimated > 0.5 ? 2 : 0} dim={!!selected && selected !== f.name} name={label}
      onClick={onPick && (() => onPick(f.name))}
      // where the count or the word for an estimate is not drawn, the keyboard has to reach the tip
      read={!onPick && !(counts && labels) ? (label ?? `${f.name}${i ? ", second spot" : ""}`) : undefined}
      tip={`${f.name}${i ? ", second spot" : ""}|Within 9 m of here in ${c.n} of ${f.n} rounds${c.estimated > 0.5 ? ". Mostly estimated" : ""}`}
    />
  ));
}

// ---- one recorded round on the map

/** True for players of the scouted team. In a round of theirs they are 0 to 4, the opponents 5 to 9. */
export const isTheirs = (r: Round, j: number) => j < 5 === (r.team === "them");
export const CERTAINTY = ["Recorded", "Between two close records", "Estimated"];

/** Direction of the last shot or ability in the past 1.5 s, in screen degrees. */
export function facing(r: Round, j: number, t: number): number | null {
  let last: { t: number; deg: number } | null = null;
  for (const c of r.C) if (c[1] === j && c[5] !== null && t >= c[0] && t - c[0] <= 1.5) last = { t: c[0], deg: c[5] };
  for (const k of r.K) if (k[1] === j && t >= k[0] && t - k[0] <= 1.5 && (!last || k[0] > last.t)) last = { t: k[0], deg: (Math.atan2(k[7] - k[5], k[6] - k[4]) * 180) / Math.PI };
  return last?.deg ?? null;
}

/** The way a player came, split into recorded parts and parts that were filled in. Points in thousandths. */
export function useTrail() {
  const { M } = useFilm();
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
export function Trail({ r, j, from, to, color, width = 5, opacity = 0.5 }: { r: Round; j: number; from: number; to: number; color?: string; width?: number; opacity?: number }) {
  const look = useLook();
  const trail = useTrail();
  return trail(r, j, from, to).map((s, i) => (
    <path key={i} d={polyline(s.line)} fill="none" stroke={color ?? (isTheirs(r, j) ? look.them : look.us)} strokeWidth={width} strokeDasharray={s.filled ? "3 10" : undefined} opacity={opacity} strokeLinejoin="round" strokeLinecap="round" />
  ));
}

export interface RoundLayerProps {
  r: Round;
  /** second of the round */
  t: number;
  names?: "all" | "theirs" | "none";
  size?: number;
  /** seconds an ability stays drawn, 0 to hide abilities */
  util?: number;
  /** seconds of trail behind each player */
  trails?: number;
  /** crosses where players died */
  deaths?: boolean;
  selected?: number | null;
  onSelect?: (j: number | null) => void;
  /** dim everyone but the selected player */
  focus?: boolean;
  /** draw only these players */
  only?: (j: number) => boolean;
  colorOf?: (j: number) => string;
}
/** A recorded round at one second, for use inside <MapView>: players, trails, abilities, fights, deaths and the spike. */
export function RoundLayer({ r, t, names = "all", size = 19, util = 9, trails = 8, deaths = true, selected = null, onSelect, focus, only = () => true, colorOf }: RoundLayerProps) {
  const { M } = useFilm();
  const look = useLook();
  const color = colorOf ?? ((j: number) => (isTheirs(r, j) ? look.them : look.us));
  const text = 13 / useScale();
  const armed = new Set(r.O?.filter(([, from, to]) => t >= from && (to === null || t < to)).map(([j]) => j));
  const list = r.pn.flatMap((name, j) => {
    const p: Spot | null = only(j) ? M.at(r, j, t) : null;
    return p ? [{ name, j, p }] : [];
  });
  const label = (j: number) => (names === "all" || (names === "theirs" && isTheirs(r, j)) ? r.pn[j] : null);
  const side = nameSides(list.map((x) => ({ x: x.p.u * 1000, y: x.p.v * 1000, name: label(x.j) })), size, text);
  return (
    <>
      {trails > 0 && list.map(({ j }) => <Trail key={`t${j}`} r={r} j={j} from={t - trails} to={t} color={color(j)} opacity={focus && selected !== null && selected !== j ? 0.12 : 0.5} />)}
      {util > 0 &&
        r.C.filter((c) => c[0] <= t && c[0] > t - util && only(c[1])).map((c, i) => (
          <AbilityMark key={`c${i}`} u={c[3]} v={c[4]} ability={M.abilityOf(c)} color={color(c[1])} opacity={1 - ((t - c[0]) / util) * 0.75} dir={c[5]} r={size * 0.7} tip={`${abilityName(M.abilityOf(c))}|${r.pn[c[1]]} at ${clock(c[0])}. Shown where ${r.pn[c[1]]} stood`} />
        ))}
      {r.K.filter((k) => k[0] <= t && k[0] > t - 4 && (only(k[1]) || only(k[2]))).map((k, i) => (
        <line key={`k${i}`} x1={k[4] * 1000} y1={k[5] * 1000} x2={k[6] * 1000} y2={k[7] * 1000} stroke={look.ink} strokeWidth="3" opacity={1 - (t - k[0]) / 4} strokeDasharray="8 5" />
      ))}
      {deaths &&
        r.K.filter((k) => k[0] <= t && only(k[2])).map((k, i) => (
          <g key={`x${i}`} transform={`translate(${k[6] * 1000} ${k[7] * 1000}) scale(${size / 19})`} opacity=".85" data-tip={`${r.pn[k[2]]} died here|${clock(k[0], r.pt)}, to ${r.pn[k[1]]}`}>
            <path d="M-8-8L8 8M8-8L-8 8" stroke={color(k[2])} strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      {r.pt !== null && t >= r.pt && r.puv && <SpikeMark u={r.puv[0]} v={r.puv[1]} tip={`Spike down|${clock(r.pt)}`} />}
      {list.map(({ name, j, p }, i) => (
        <Token
          key={j} p={p} at={side[i]} agent={r.ag[j]} color={color(j)} r={size} q={p.q} dir={facing(r, j, t)} name={label(j)} operator={armed.has(j)} selected={selected === j}
          dim={focus && selected !== null && selected !== j}
          onClick={onSelect && (() => onSelect(selected === j ? null : j))}
          tip={`${name}|${CERTAINTY[p.q]}${armed.has(j) ? ", has an Operator" : ""}`}
        />
      ))}
    </>
  );
}
