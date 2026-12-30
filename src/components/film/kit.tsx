"use client";

/* eslint-disable @next/next/no-img-element */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { count, noDot } from "@/lib/playcall/math";
import { agentName, inZone } from "@/lib/playcall/names";
import type { Round, Spot } from "@/lib/playcall/model";
import { useFilm } from "./Film";
import type { Params } from "./names";
import { HOW_NAME, type EcoRound, type How } from "./analysis/economy";
import { cx } from "./ui/base";
import { canvas } from "./ui/heat";
import { Edit as Editable } from "../playcall/kit";
import { Arrow, Flow, isTheirs, MapView, RoundLayer, Token, useLook, useScale, type Box, type RoundLayerProps } from "./ui/map";
import { tinted, useMapArt } from "./ui/mapArt";
import { agentArt, gunArt } from "./ui/media";

// ---- what every page of this direction can ask the stage for

/** Rounds behind a statement. The sheet that shows them belongs to the stage, so it looks the same everywhere. */
export interface Evidence {
  title: string;
  line?: string;
  /** rounds on this map */
  rs?: Round[];
  /** second to open them at */
  t?: number | null | ((r: Round) => number | null);
  /** rounds of the money file, on any map */
  eco?: EcoRound[];
  /** goes along to the page that opens */
  params?: Params;
}
export interface StageValue {
  show: (e: Evidence) => void;
  /** nothing but the page's own picture */
  quiet: boolean;
  setQuiet: (on: boolean) => void;
}
const StageCtx = createContext<StageValue>({ show: () => {}, quiet: false, setQuiet: () => {} });
export const StageProvider = StageCtx.Provider;
export const useStage = () => useContext(StageCtx);

export const money = (n: number) => Math.round(n).toLocaleString("en-US");
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const WORD = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

// ---- type

/** "37 of 114": the number is the picture. */
export const Of = ({ k, n, className, style }: { k: ReactNode; n?: ReactNode; className?: string; style?: CSSProperties }) => (
  <p className={cx("a-of", className)} style={style}>
    <b>{k}</b>
    {n !== undefined && <span> of {n}</span>}
  </p>
);

/** Things in a row, or under each other. The chosen one is large, the rest wait next to it. */
export function Walk<K extends string>({ items, value, onPick, className, label, down }: {
  items: { key: K; name: ReactNode; tip?: string; off?: boolean }[]; value: K | null; onPick: (k: K) => void; className?: string; label: string; down?: boolean;
}) {
  return (
    <div className={cx("a-walk", down && "a-down", className)} role="group" aria-label={label}>
      {items.map((x) => (
        <button key={x.key} aria-pressed={x.key === value} disabled={x.off} data-tip={x.tip} onClick={() => onPick(x.key)}>
          {x.name}
        </button>
      ))}
    </div>
  );
}
export const next = <T,>(L: T[], now: T, by: number): T => L[(Math.max(0, L.indexOf(now)) + by + L.length) % L.length];

// ---- agents

/** Middle of the face as a share of the picture, and the height of the head. Read off the artwork, so everyone stands on one scale. */
const HEAD: Record<string, [number, number, number]> = {
  astra: [0.55, 0.24, 0.097], breach: [0.56, 0.063, 0.098], brimstone: [0.52, 0.115, 0.1], chamber: [0.42, 0.067, 0.1], clove: [0.56, 0.105, 0.1],
  cypher: [0.54, 0.094, 0.092], deadlock: [0.28, 0.073, 0.103], fade: [0.49, 0.167, 0.09], gekko: [0.42, 0.073, 0.092], harbor: [0.555, 0.063, 0.092],
  hush: [0.67, 0.177, 0.09], iso: [0.54, 0.067, 0.104], jett: [0.38, 0.115, 0.1], kayo: [0.47, 0.058, 0.094], killjoy: [0.53, 0.156, 0.092],
  miks: [0.43, 0.198, 0.092], neon: [0.36, 0.18, 0.092], omen: [0.475, 0.094, 0.108], phoenix: [0.475, 0.073, 0.1], raze: [0.38, 0.1875, 0.086],
  reyna: [0.59, 0.2125, 0.086], sage: [0.43, 0.115, 0.088], skye: [0.48, 0.115, 0.092], sova: [0.477, 0.067, 0.096], tejo: [0.47, 0.073, 0.1],
  veto: [0.52, 0.0625, 0.092], viper: [0.4, 0.0625, 0.092], vyse: [0.45, 0.115, 0.108], waylay: [0.37, 0.161, 0.115], yoru: [0.53, 0.104, 0.097],
};
const headOf = (agent: string) => HEAD[agent.toLowerCase().replace(/[^a-z0-9]/g, "")] ?? [0.5, 0.1, 0.095];
function useArt(agent: string) {
  const { set } = useFilm();
  const a = set.art.agents[agent];
  const [w, h] = a?.size ?? [650, 1100];
  return { ratio: w / h, head: headOf(agent), has: !!a };
}

/** A full figure, placed by the face. `size` is the height an average figure would have, so nobody looks like a giant. Moves when its place changes. */
export function Figure({ agent, x, y, size, flip, dark = 0, z, onClick, tip, className }: { agent: string; x: number; y: number; size: number; flip?: boolean; dark?: number; z?: number; onClick?: () => void; tip?: string; className?: string }) {
  const { ratio, head, has } = useArt(agent);
  if (!has) return null;
  const H = size * (0.096 / head[2]);
  const W = H * ratio;
  const fx = flip ? 1 - head[0] : head[0];
  return (
    <div
      className={cx("a-figure", onClick && "a-hit", className)} data-tip={tip} onClick={onClick}
      style={{ width: 1000 * ratio, height: 1000, transform: `translate(${x - fx * W}px, ${y - head[1] * H}px) scale(${H / 1000})`, zIndex: z, filter: dark ? `brightness(${1 - dark}) saturate(${1 - dark * 0.6})` : undefined }}
    >
      <img src={agentArt(agent)} alt={agentName(agent)} draggable={false} style={{ width: "100%", height: "100%", transform: flip ? "scaleX(-1)" : undefined }} />
    </div>
  );
}

/** Head and shoulders in a tile, always the same head size. */
export function Face({ agent, w, h, head = 0.44, flip, className, style, tip, dark }: { agent: string; w: number; h: number; head?: number; flip?: boolean; className?: string; style?: CSSProperties; tip?: string; dark?: boolean }) {
  const { ratio, head: at, has } = useArt(agent);
  const H = (h * head) / at[2];
  const W = H * ratio;
  const fx = flip ? 1 - at[0] : at[0];
  return (
    <span className={cx("a-face", dark && "a-dark", className)} data-tip={tip} style={{ width: w, height: h, ...style }}>
      {has && <img src={agentArt(agent)} alt={agentName(agent)} draggable={false} style={{ width: W, height: H, left: w / 2 - fx * W, top: h * 0.42 - at[1] * H, transform: flip ? "scaleX(-1)" : undefined }} />}
    </span>
  );
}

// ---- guns

/** Weapon drawings are 500 px wide. Larger than that they are redrawn with crisp edges. */
const crisp = new Map<string, Promise<HTMLCanvasElement>>();
function redraw(gun: string): Promise<HTMLCanvasElement> {
  let p = crisp.get(gun);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.src = gunArt(gun);
      await img.decode();
      const S = 4;
      const [w, h] = [img.naturalWidth * S, img.naturalHeight * S];
      const c = canvas(w, h);
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.imageSmoothingQuality = "high";
      x.drawImage(img, 0, 0, w, h);
      const im = x.getImageData(0, 0, w, h);
      const d = im.data;
      const n = w * h;
      const src = new Float32Array(n);
      for (let i = 0; i < n; i++) src[i] = (d[i * 4] / 255) * (d[i * 4 + 3] / 255);
      // blur in two passes, then push every value away from its surroundings
      const R = 5;
      const blur = (a: Float32Array, W: number, H: number, sx: number, sy: number) => {
        const o = new Float32Array(n);
        for (let j = 0; j < H; j++) {
          let sum = 0;
          for (let i = -R; i < W; i++) {
            if (i + R < W) sum += a[j * sy + (i + R) * sx];
            if (i - R - 1 >= 0) sum -= a[j * sy + (i - R - 1) * sx];
            if (i >= 0) o[j * sy + i * sx] = sum / (2 * R + 1);
          }
        }
        return o;
      };
      const soft = blur(blur(src, w, h, 1, w), h, w, w, 1);
      for (let i = 0; i < n; i++) {
        const a = d[i * 4 + 3] / 255;
        const v = Math.max(0, Math.min(1, src[i] + (src[i] - soft[i]) * 1.5));
        const A = Math.max(0, Math.min(1, (a - 0.5) * 3 + 0.5));
        const g = A > 0 ? Math.min(255, (v / Math.max(a, 0.5)) * 255) : 0;
        d[i * 4] = g;
        d[i * 4 + 1] = g;
        d[i * 4 + 2] = g;
        d[i * 4 + 3] = A * 255;
      }
      x.putImageData(im, 0, 0);
      return c;
    })();
    crisp.set(gun, p);
    p.catch(() => crisp.delete(gun));
  }
  return p;
}
/** One weapon, very large. `length` is the width an Operator would have, so sizes stay true. */
export function BigGun({ gun, length, flip, className, style }: { gun: string; length: number; flip?: boolean; className?: string; style?: CSSProperties }) {
  const { set } = useFilm();
  const g = set.art.guns[gun];
  const ref = useRef<HTMLCanvasElement>(null);
  const W = g ? (length * g.size[0]) / 505 : 0;
  const H = g ? (W * g.size[1]) / g.size[0] : 0;
  useEffect(() => {
    if (!g) return;
    let live = true;
    redraw(gun).then((c) => {
      const e = ref.current;
      if (!live || !e) return;
      const R = Math.min(2.5, Math.max(1, (e.getBoundingClientRect().width / Math.max(1, e.clientWidth)) * window.devicePixelRatio));
      e.width = Math.round(W * R);
      e.height = Math.round(H * R);
      const x = e.getContext("2d")!;
      x.imageSmoothingQuality = "high";
      x.drawImage(c, 0, 0, e.width, e.height);
    }, console.error);
    return () => void (live = false);
  }, [gun, g, W, H]);
  if (!g) return null;
  return <canvas ref={ref} role="img" aria-label={g.name} className={cx("a-gun", className)} style={{ width: W, height: H, transform: flip ? "scaleX(-1)" : undefined, ...style }} />;
}
export function useGunName() {
  const { set } = useFilm();
  return (gun: string) => set.art.guns[gun]?.name ?? (gun ? cap(gun) : "no gun");
}
/** The `length` at which a weapon fills a box. */
export function useGunFit() {
  const { set } = useFilm();
  return (gun: string, w: number, h: number) => {
    const [gw, gh] = set.art.guns[gun]?.size ?? [505, 120];
    return (Math.min(w / gw, h / gh) * 505) * 0.99;
  };
}
const RECORDED: How[] = ["bought", "kept"];
const WORKED: How[] = ["teammate", "handed", "recovered"];
/** How guns came into their hands: what the records say, what was worked out from them, and what nobody knows. */
export function Hows({ list }: { list: (How | null)[] }) {
  const n = (h: How) => list.filter((x) => x === h).length;
  const group = (name: string, tip: string, L: How[]) => {
    const own = L.filter((h) => n(h));
    return own.length ? (
      <div data-tip={tip}>
        <dt>{name}</dt>
        <dd>{own.map((h) => <span key={h}><b>{n(h)}</b> {HOW_NAME[h][0].toLowerCase() + HOW_NAME[h].slice(1)}</span>)}</dd>
      </div>
    ) : null;
  };
  return (
    <dl className="a-hows">
      {group("Recorded", "Recorded|Read straight off what they held and paid", RECORDED)}
      {group("Worked out", "Worked out|From who had what and whose credits fell", WORKED)}
      {n("unknown") > 0 && <div data-tip="Not known|The records do not say how"><dt>Not known</dt><dd><span><b>{n("unknown")}</b> {n("unknown") === 1 ? "gun" : "guns"}</span></dd></div>}
    </dl>
  );
}
/** "Stingers", "Classics", "Bulldogs". */
export const many = (name: string) => (/s$/i.test(name) ? name : `${name}s`);

/** A whole map as one flat shape. */
export function MapPicture({ map, size, color = "#8B8880" }: { map: string; size: number; color?: string }) {
  const art = useMapArt(map);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !art) return;
    c.width = c.height = size * 2;
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(tinted(art.floor, color, 1), 0, 0, size * 2, size * 2);
  }, [art, size, color]);
  return <canvas ref={ref} style={{ width: size, height: size, display: "block" }} />;
}

// ---- rounds and fights as blocks: green when they won, red when they lost, gray when neither

/** What the colors of the blocks mean. */
export function Key({ items }: { items: ["won" | "lost" | "even" | "low" | "on", ReactNode][] }) {
  return <span className="a-legend">{items.map(([k, name]) => <span key={k}><i className={`a-${k}`} />{name}</span>)}</span>;
}

export function Block({ won, on, onClick, tip, size, children, dim }: { won: boolean | null; on?: boolean; onClick: () => void; tip: string; size?: number; children?: ReactNode; dim?: boolean }) {
  return (
    <button className={cx("a-block", won === null ? null : won ? "a-won" : "a-lost", on && "a-on", dim && "a-dim")} data-tip={tip} aria-label={tip.replace("|", ", ")} onClick={onClick} style={size ? { width: size, height: size } : undefined}>
      {children}
    </button>
  );
}
/** Largest block size at which `counts` groups of rounds fit side by side into a width and a height. */
export function fitBlocks(counts: number[], width: number, height: number, between: number, sizes = [30, 26, 22, 19, 16, 13, 11, 9]) {
  for (const s of sizes) {
    const rows = Math.max(1, Math.floor((height + 3) / (s + 3)));
    const cols = counts.reduce((a, n) => a + Math.ceil(n / rows), 0);
    if (cols * (s + 3) + between * (counts.length - 1) <= width) return { size: s, rows };
  }
  const s = sizes[sizes.length - 1];
  return { size: s, rows: Math.max(1, Math.floor((height + 3) / (s + 3))) };
}

/** Site letters are on the map already, so a callout named after its site needs no second name. */
export const labelsOf = (L: string[]) => L.filter((n) => !/ Site$/.test(n));

/** Counting the same thing again and again in a round's list. */
export function useRounds() {
  const { M, eco } = useFilm();
  return {
    /** the money file's entry for a round on this map */
    ecoOf: (r: Round) => {
      const gid = M.them.games[r.g]?.gid;
      return r.team === "them" ? (eco.rounds.find((x) => x.rn === r.rn && x.g.gid === gid) ?? null) : null;
    },
    /** the round on this map behind an entry of the money file */
    onMap: (e: EcoRound) => M.them.r.find((r) => r.rn === e.rn && M.them.games[r.g]?.gid === e.g.gid) ?? null,
  };
}

/**
 * Pages about one round follow its side, and the side button leads to a round of the other half. `s` is the side of the round on
 * stage, `other` picks a round once the button was pressed.
 */
export function useSideOf(id: string | null, s: 0 | 1 | null, other: () => void) {
  const { side, setSide } = useFilm();
  const own = s === null ? null : s === 0 ? "att" : "def";
  const before = useRef(side);
  const act = useRef(other);
  useEffect(() => void (act.current = other));
  useEffect(() => {
    if (own && own !== side) setSide(own);
    before.current = own ?? side;
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (before.current === side) return;
    before.current = side;
    if (own && own !== side) act.current();
  }, [side]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Someone walks the page by Tab and has a button in focus: Enter and Space belong to that button. */
export const onControl = (e: KeyboardEvent) => (e.target as HTMLElement).matches("button:focus-visible");

// ---- names and letters on the map that never cover each other

export type Rect = [number, number, number, number];
const cover = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
let pen: CanvasRenderingContext2D | null = null;
/** Width of a text on the map for a font size. */
export function wide(text: string, size: number): number {
  pen ??= canvas(8).getContext("2d")!;
  pen.font = '650 100px "Sofia Sans", sans-serif';
  return (pen.measureText(text).width / 100) * size;
}
export interface Tag { x: number; y: number; anchor: "start" | "middle" | "end"; box: Rect; from?: [number, number] }
const WAYS: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.72, 0.8], [-0.72, 0.8], [0.72, -0.8], [-0.72, -0.8]];
/** A free place for the name of each portrait, next to it or one step further out with a line back to it. Without one it gets none. */
export function placeTags(list: { x: number; y: number; name: string | null }[], r: number, size: number, taken: Rect[] = []): (Tag | null)[] {
  const heads: Rect[] = list.map((p) => [p.x - r - 6, p.y - r - 6, p.x + r + 6, p.y + r + 6]);
  const out: (Tag | null)[] = list.map(() => null);
  const h = size * 1.1;
  const find = (i: number): Tag | null => {
    const p = list[i];
    if (!p.name) return null;
    const w = wide(p.name, size);
    let best: { tag: Tag; cost: number } | null = null;
    for (const [step, far] of [r + 7, r * 2.3 + 14, r * 3.6 + 22].entries())
      for (const [k, [dx, dy]] of WAYS.entries()) {
        const anchor = dx > 0.1 ? "start" : dx < -0.1 ? "end" : "middle";
        const x = p.x + dx * far;
        const mid = p.y + dy * far + (Math.abs(dx) < 0.1 ? Math.sign(dy) * h * 0.45 : 0);
        const l = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
        const box: Rect = [l - size * 0.15, mid - h / 2, l + w + size * 0.15, mid + h / 2];
        const hit = heads.reduce((s, b, j) => s + (j === i && step === 0 ? 0 : cover(box, b)), 0) + out.reduce((s, t, j) => s + (t && j !== i ? cover(box, t.box) : 0), 0) + taken.reduce((s, b) => s + cover(box, b), 0);
        const cost = hit * 50 + step * 900 + k * 12 + (box[0] < 10 || box[2] > 990 ? 1e6 : 0);
        if (!best || cost < best.cost) best = { cost, tag: { x, y: mid + size * 0.34, anchor, box, from: step ? [p.x + dx * (r + 6), p.y + dy * (r + 6)] : undefined } };
        if (hit) continue;
      }
    // a name that would still run over something stays away, the portrait says who it is
    return best && best.cost < 4000 ? best.tag : null;
  };
  for (let turn = 0; turn < 2; turn++) for (let i = 0; i < list.length; i++) out[i] = find(i);
  return out;
}
export function Tags({ list, tags, size }: { list: { name: string | null }[]; tags: (Tag | null)[]; size: number }) {
  const look = useLook();
  return tags.map((q, i) => q && (
    <g key={i} pointerEvents="none">
      {q.from && <line x1={q.from[0]} y1={q.from[1]} x2={q.anchor === "start" ? q.box[0] : q.anchor === "end" ? q.box[2] : q.x} y2={q.y - size * 0.34} stroke={look.ink} strokeWidth={size * 0.09} opacity=".7" />}
      <text x={q.x} y={q.y} textAnchor={q.anchor} fontSize={size} fontWeight="650" fill={look.ink} stroke={look.halo} strokeWidth={size * 0.3} paintOrder="stroke">{list[i].name}</text>
    </g>
  ));
}
/** A free place for something `a` by `b` large on or close to a point of the map. */
export function useAside() {
  const { M } = useFilm();
  return (x: number, y: number, a: number, b: number, avoid: Rect[], steps = [60, 85, 110]): [number, number] | null => {
    const spots: [number, number][] = [[x, y]];
    for (const d of steps) for (const [i, j] of WAYS) if (M.floor.calloutAt((x + i * d) / 1000, (y + j * d) / 1000) >= 0) spots.push([x + i * d, y + j * d]);
    return spots.find(([u, v]) => avoid.every((r) => !cover([u - a, v - b, u + a, v + b], r))) ?? null;
  };
}
/** The site letters, behind everything. Where a name, a portrait or a count stands, the letter steps aside or goes. */
export function Letters({ avoid, move, size = 66, opacity }: { avoid: Rect[] | ((scale: number) => Rect[]); move?: boolean; size?: number; opacity?: number }) {
  const { M } = useFilm();
  const look = useLook();
  const aside = useAside();
  const s = useScale();
  const busy = typeof avoid === "function" ? avoid(s) : avoid;
  return M.map.sites.map((q) => {
    const [x, y] = [q.u * 1000, q.v * 1000];
    const at = aside(x, y, size * 0.36, size * 0.42, busy, move ? undefined : []);
    const [u, v] = at ?? [x, y];
    return <text key={q.name} x={u} y={v} dy=".36em" textAnchor="middle" fontSize={size} fontWeight="800" fill={look.letter} opacity={at ? (opacity ?? look.letterAlpha) : 0} pointerEvents="none" style={{ transition: "opacity .2s" }}>{q.name}</text>;
  });
}
/** Room a mark takes, with its name below. */
export const around = (x: number, y: number, r: number, name = 0): Rect => [x - Math.max(r, name), y - r, x + Math.max(r, name), y + r + (name ? 26 : 0)];
/** Room the callout names take. */
export function useNamed() {
  const { M } = useFilm();
  return (L: string[], s: number): Rect[] => labelsOf(L).flatMap((n) => {
    const q = M.map.cen[M.names.indexOf(n)];
    return q ? [[q[0] * 1000 - wide(n, 13 / s) / 2, q[1] * 1000 - 13 / s, q[0] * 1000 + wide(n, 13 / s) / 2, q[1] * 1000 + 5 / s] as Rect] : [];
  });
}
/** A recorded round on the map with names, letters and callouts that keep out of each other's way. For use inside a map with letters={0}. */
export function Scene({ callouts, ...p }: RoundLayerProps & { callouts?: boolean }) {
  const { M } = useFilm();
  const look = useLook();
  const text = 13 / useScale();
  const r = p.size ?? 19;
  const names = p.names ?? "all";
  const list = p.r.pn.flatMap((name, j) => {
    const at = (p.only ?? (() => true))(j) ? M.at(p.r, j, p.t) : null;
    return at ? [{ x: at.u * 1000, y: at.v * 1000, name: names === "all" || (names === "theirs" && isTheirs(p.r, j)) ? name : null }] : [];
  });
  const tags = placeTags(list, r, text);
  const busy: Rect[] = [...list.map((q): Rect => [q.x - r - 6, q.y - r - 6, q.x + r + 6, q.y + r + 6]), ...tags.flatMap((q) => (q ? [q.box] : []))];
  return (
    <>
      <Letters avoid={busy} />
      <RoundLayer {...p} names="none" />
      {callouts && labelsOf(M.names).map((n) => {
        const [u, v] = M.map.cen[M.names.indexOf(n)];
        const w = wide(n, text) / 2;
        const box: Rect = [u * 1000 - w, v * 1000 - text, u * 1000 + w, v * 1000 + text * 0.3];
        return busy.some((b) => cover(b, box)) ? null : <text key={n} x={u * 1000} y={v * 1000} textAnchor="middle" fontSize={text} fill={look.label} stroke={look.halo} strokeWidth={text * 0.28} paintOrder="stroke" pointerEvents="none">{n}</text>;
      })}
      <Tags list={list} tags={tags} size={text} />
    </>
  );
}
/** The part of the map in which these rounds are played, so an empty spawn does not make everything else small. */
export function usePlayed(rs: (Round | undefined)[], from = 0): Box {
  const { M, frames } = useFilm();
  const key = rs.map((r) => r?.id).join();
  return useMemo(() => {
    const [x, y0, w, h] = frames.full;
    let [lo, hi] = [1000, 0];
    for (const r of rs)
      if (r)
        for (let t = from; t <= r.dur; t += 1)
          for (let j = 0; j < 10; j++) {
            const p = M.at(r, j, t);
            if (p) [lo, hi] = [Math.min(lo, p.v * 1000), Math.max(hi, p.v * 1000)];
          }
    if (hi <= lo) return frames.full;
    const [a, b] = [Math.max(y0, lo - 46), Math.min(y0 + h, hi + 46)];
    return [x, a, w, Math.max(b - a, 420)];
  }, [key, M, from]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---- what a map shows, in words for its label

/** The points behind a heat map or its dots by area, most first: "34 around A, 20 in Mid". */
export function useWhere() {
  const { M } = useFilm();
  return useCallback((L: { u: number; v: number }[]) => count(L, (p) => M.floor.zoneAt(p.u, p.v)).map(([z, n]) => `${n} ${inZone(z)}`).join(", ") || "none", [M]);
}
/** The main spot of each player, as <Formation> draws it: "somebody at A Main in 7 of 12". */
export function usePosts() {
  const { M, V } = useFilm();
  return useCallback(
    (rs: Round[], t: number, names = M.them.roster) => V.formation(rs, t, names).flatMap(({ name, n, spots: [s] }) => (s ? [`${name} at ${M.names[M.floor.calloutAt(s.u, s.v)]} in ${s.n} of ${n}`] : [])).join(", ") || "no usual spots",
    [M, V],
  );
}
/** Both teams at one second of a recorded round, as <RoundLayer> draws them with the same `only`. */
export function useStands() {
  const { M, T, U } = useFilm();
  const where = useWhere();
  return (r: Round, t: number, only: (j: number) => boolean = () => true) =>
    ([[r.team === "them" ? T : U, 0], [r.T.games[r.g].opp, 5]] as const).flatMap(([team, first]) => {
      const L = [0, 1, 2, 3, 4].map((i) => (only(first + i) ? M.at(r, first + i, t) : null)).filter((p): p is Spot => !!p);
      const guess = L.filter((p) => p.q === 2).length;
      return L.length ? [`${team}: ${where(L)}${guess ? `, ${guess} estimated` : ""}.`] : [];
    }).join(" ") || "No player shown.";
}

// ---- words staff can change where they stand

export function Edit({ value, on, label, className }: { value: string; on: (v: string) => void; label: string; className?: string }) {
  return <Editable value={value} on={on} label={label} className={cx("a-edit", className)} />;
}

// ---- their rounds on a map, with our five on it

type Spots = Record<string, { u: number; v: number }>;
/** Heat of where they are, the ways they take from there, and our five: a dashed line leads from the usual spot to the new one. Give `move` to let them be dragged. `label` says what the rounds are, the places are added to it. */
export function Ground({ w, h, label, rs, at, span = 20, spots, home, box, r = 30, cap = 3, letters = 1, labels, names = true, move, who }: {
  w: number; h: number; label: string; rs: Round[]; at: (r: Round) => number; span?: number; spots?: Spots; home?: Spots; box?: Box; r?: number; cap?: number; letters?: number; labels?: boolean | string[]; names?: boolean; move?: (name: string, to: { u: number; v: number }) => void; who?: (r: Round) => number[];
}) {
  const { H, M, T, frames } = useFilm();
  const look = useLook();
  const where = useWhere();
  const heat = useMemo(() => { const points = H.points(rs, at); return points.length ? { points, color: look.them, sigma: 2.4 } : null; }, [H, rs, at, look.them]);
  const until = useCallback((x: Round) => Math.min(x.pt !== null && x.pt > at(x) + 2 ? x.pt : x.dur, at(x) + span), [at, span]);
  const ours = Object.entries(spots ?? {}).map(([n, p]) => `${n} at ${M.names[M.floor.calloutAt(p.u, p.v)]}`).join(", ");
  const says = `${noDot(label)}. Recorded positions of ${T}: ${where(heat?.points ?? [])}.${ours && ` Ours: ${ours}.`}`;
  return (
    <MapView w={w} h={h} label={says} interactive={!!spots && !!move} box={box ?? frames.close} labels={labels} letters={letters} heat={heat}>
      {rs.length > 0 && <Flow rs={rs} from={at} to={until} who={who} cap={cap} color={look.ink} />}
      {spots && <Five spots={spots} home={home} r={r} names={names} move={move} />}
    </MapView>
  );
}
function Five({ spots, home, r, names, move }: { spots: Spots; home?: Spots; r: number; names: boolean; move?: (name: string, to: { u: number; v: number }) => void }) {
  const { M } = useFilm();
  const look = useLook();
  const group = useRef<SVGGElement>(null);
  const held = useRef<string | null>(null);
  const drag = (e: PointerEvent, name: string) => {
    const m = group.current?.getScreenCTM();
    if (held.current !== name || !m || !move) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    move(name, { u: Math.min(0.98, Math.max(0.02, p.x / 1000)), v: Math.min(0.98, Math.max(0.02, p.y / 1000)) });
  };
  const list = Object.entries(spots);
  return (
    <g ref={group}>
      {home && list.map(([n, p]) => {
        const a = home[n];
        const [dx, dy] = a ? [p.u - a.u, p.v - a.v] : [0, 0];
        const far = Math.hypot(dx, dy);
        if (!a || far < 0.06) return null;
        const stop = Math.max(0.2, 1 - (r + 8) / 1000 / far);
        return <Arrow key={n} d={`M${a.u * 1000} ${a.v * 1000}L${(a.u + dx * stop) * 1000} ${(a.v + dy * stop) * 1000}`} color={look.us} width={8} dash="4 15" head={false} />;
      })}
      {list.map(([n, p]) => (
        <g
          key={n} className={move && "a-drag"}
          onPointerDown={move && ((e) => { e.currentTarget.setPointerCapture(e.pointerId); held.current = n; })}
          onPointerMove={move && ((e) => drag(e, n))}
          onPointerUp={move && (() => { held.current = null; })}
        >
          <Token p={p} agent={M.agentNow(M.us, n)} color={look.us} r={r} name={names ? n : null} tip={`${n}|${move ? "Drag to another spot" : agentName(M.agentNow(M.us, n))}`} />
        </g>
      ))}
    </g>
  );
}

/** One mark per round, filled where it went the way the sentence says. Press one to watch it. */
export function Dots({ rs, hit, cols = 20, size = 13, onPick, color }: { rs: Round[]; hit: (r: Round) => boolean; cols?: number; size?: number; onPick?: (r: Round) => void; color?: string }) {
  const { M } = useFilm();
  const list = useMemo(() => [...rs].sort((a, b) => Number(hit(b)) - Number(hit(a)) || a.g - b.g || a.rn - b.rn), [rs, hit]);
  return (
    <span className="a-dots" style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)`, color }}>
      {list.map((r) => <button key={r.id} className={hit(r) ? "a-fits" : undefined} style={{ width: size, height: size }} aria-label={M.roundName(r)} data-tip={`${M.roundName(r)}|${r.site ? `Plant at ${r.site}` : "No plant"}, ${r.w ? "won" : "lost"}`} onClick={(e) => (e.stopPropagation(), onPick?.(r))} />)}
    </span>
  );
}
