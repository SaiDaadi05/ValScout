"use client";

/** Parts the three prototypes share: text on maps, rounds one by one, a round that plays, the rounds filter. */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as KeyPress,
  type ReactNode,
} from "react";
import { useIcons } from "@/lib/icons";
import { clock, day, mean, pct, plural, type Point } from "@/lib/playcall/math";
import { BUYS, abilityName, agentName } from "@/lib/playcall/names";
import type { Mix, Round } from "@/lib/playcall/model";
import type { Verdict } from "@/lib/playcall/cues";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import { Field, MapText, RoundMap, teamColor, useScale, type FieldProps } from "@/components/playcall/field";
import { Agent, Fit, PlayButton, Seg, Slider, cx, usePlay, type Player } from "@/components/playcall/kit";
import { usePlaycall, useRounds } from "@/components/playcall/PlaycallContext";
import { canvas, useArt } from "@/components/playcall/art";
import { DEEP, INK, OPP, OUR } from "@/components/playcall/colors";
import { GRID } from "@/lib/playcall/types";
import { FEW, inOrder, type Group } from "./facts";
import { trustText, trustWord, type PageKey } from "./words";

export { Fit, cx, usePlay, Seg, Slider, Agent };
export type { Player };

// ---------------------------------------------------------------- where the reader is
export type DesignKey = "a" | "b" | "c";
interface LabFrame {
  design: DesignKey;
  page: PageKey;
  /** what another page pointed at, such as "sign:clear" or "turn:won" */
  focus: string | null;
  go: (page: PageKey, focus?: string | null) => void;
}
export const LabCtx = createContext<LabFrame | null>(null);
export function useLab() {
  const v = useContext(LabCtx);
  if (!v) throw new Error("useLab outside the prototype");
  return v;
}
/** The part of the focus after "kind:", when it is of that kind. */
export function useFocus(kind: string): string | null {
  const { focus } = useLab();
  return focus?.startsWith(`${kind}:`) ? focus.slice(kind.length + 1) : null;
}

const onResize = (f: () => void) => {
  window.addEventListener("resize", f);
  return () => window.removeEventListener("resize", f);
};
/** One rem in pixels, for text and marks drawn in SVG. */
export const useRem = () =>
  useSyncExternalStore(
    onResize,
    () => parseFloat(getComputedStyle(document.documentElement).fontSize),
    () => 16,
  );

/** Makes a shape in a picture work like a button, with a mouse and with a keyboard. */
export const press = (act: (() => void) | undefined, label: string) =>
  act && {
    role: "button",
    tabIndex: 0,
    "aria-label": label,
    onClick: act,
    onKeyDown: (e: KeyPress) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      act();
    },
  };

// ---------------------------------------------------------------- icons
export type IconName = "right" | "left" | "down" | "close" | "back" | "check" | "map" | "rounds" | "plus" | "swap" | "film";
const PATHS: Record<IconName, ReactNode> = {
  right: <path d="M6 3l5 5-5 5" />,
  left: <path d="M10 3L5 8l5 5" />,
  down: <path d="M3 6l5 5 5-5" />,
  close: <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />,
  back: <path d="M13.5 8H3M7 3.5L2.5 8 7 12.5" />,
  check: <path d="M3 8.5l3.2 3.2L13 4.8" />,
  map: <path d="M2 4l4-1.5 4 1.5 4-1.5v9.5L10 13.5 6 12l-4 1.5zM6 2.5V12M10 4v9.5" />,
  rounds: <path d="M3 4h10M3 8h10M3 12h6" />,
  plus: <path d="M8 3v10M3 8h10" />,
  swap: <path d="M3 5.5h9M9.5 3L12 5.5 9.5 8M13 10.5H4M6.5 8L4 10.5 6.5 13" />,
  film: <path d="M5.5 3.5l7 4.5-7 4.5z" />,
};
export const Icon = ({ name, size = 1, className }: { name: IconName; size?: number; className?: string }) => (
  <svg
    className={cx("icon", className)}
    style={{ width: `${size}rem`, height: `${size}rem` }}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    {PATHS[name]}
  </svg>
);

// ---------------------------------------------------------------- words and numbers
/** "24 of 35" with equal-width digits. */
export const Of = ({ k, n, className }: { k: number; n: number; className?: string }) => (
  <span className={cx("of", className)}>
    <b>{k}</b> of {n}
  </span>
);

/** How far to trust it: a filled, half-filled or open mark and one word. */
export function Trust({ v, word = true }: { v: Verdict; word?: boolean }) {
  const { M } = usePlaycall();
  const strong = v === "held" || v === "lean";
  const since = M.them.since?.text ?? null;
  return (
    <span className={cx("trust", `is-${v}`)} data-tip={`${trustWord(v, since)}|${trustText(v, since)}`}>
      <svg viewBox="0 0 12 12" aria-hidden>
        <circle
          cx="6"
          cy="6"
          r="4.6"
          fill={v === "held" ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeDasharray={strong || v === "none" || v === "gone" ? undefined : "2 1.7"}
        />
        {v === "lean" && <path d="M6 1.4a4.6 4.6 0 0 1 0 9.2z" fill="currentColor" />}
        {(v === "gone" || v === "none") && <path d="M2.8 9.2l6.4-6.4" stroke="currentColor" strokeWidth="1.6" />}
      </svg>
      {word && trustWord(v, since)}
    </span>
  );
}

/** One share as a bar, with a line where it normally is. */
export function ShareBar({ k, n, base, color = OPP, label }: { k: number; n: number; base?: number | null; color?: string; label?: string }) {
  return (
    <div
      className="share"
      role="img"
      aria-label={`${label ? `${label}: ` : ""}${k} of ${n}${base != null ? `, normally ${Math.round(base * 100)}%` : ""}`}
      data-tip={base != null ? `${pct(k, n)}%|Normally ${Math.round(base * 100)}%` : `${pct(k, n)}%`}
    >
      <i style={{ width: `${pct(k, n)}%`, background: color }} />
      {base != null && <u style={{ left: `${base * 100}%` }} />}
    </div>
  );
}

/** Where rounds ended, as one bar. Sites with no rounds are left out, and every part says what it is. */
export function FinishBar({
  mix,
  read = "",
  onPick,
  tall,
  picked,
}: {
  mix: Mix;
  read?: string;
  onPick?: (z: string) => void;
  tall?: boolean;
  picked?: string | null;
}) {
  const parts = [...Object.entries(mix.by), ["no", mix.no] as [string, number]].filter(([, n]) => n);
  // a site in color beside a longer "No plant" would read as the usual ending
  const most = Math.max(...parts.map(([, n]) => n));
  return (
    <div
      className={cx("finish", tall && "tall", picked && "has-picked")}
      role="group"
      aria-label={parts.map(([z, n]) => `${z === "no" ? "No plant" : z} ${n}`).join(", ")}
    >
      {parts.map(([z, n]) => {
        const p = {
          className: cx("part", z === read && n === most && "read", z === "no" && "none", picked === z && "picked"),
          style: { flex: `${n} 1 0` },
          "data-tip": `${z === "no" ? "No plant" : `Plant ${z}`}|${n} of ${mix.n} rounds, ${pct(n, mix.n)}%`,
        };
        const wide = n / mix.n > 0.2;
        const text = (
          <span>
            <b>{z === "no" ? (wide ? "No plant" : "None") : z}</b> {n}
          </span>
        );
        return onPick ? (
          <button key={z} {...p} aria-pressed={picked === z} onClick={() => onPick(z)}>
            {text}
          </button>
        ) : (
          <span key={z} {...p}>
            {text}
          </span>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- the map
/** Callout names at a readable size. */
export function Names({ list, size = 0.8125, color = "#C7D3E6" }: { list?: string[]; size?: number; color?: string }) {
  const { M } = usePlaycall();
  const rem = useRem();
  return M.names.map((n, i) =>
    !list || list.includes(n) ? (
      <MapText key={n} u={M.map.cen[i][0]} v={M.map.cen[i][1] + 0.006} size={size * rem} color={color}>
        {n}
      </MapText>
    ) : null,
  );
}
/** The site letters, with the share of rounds that finish there when a mix is given. */
export function Sites({ mix, read, size = 1.5, onPick, sub = true }: { mix?: Mix; read?: string; size?: number; onPick?: (z: string) => void; sub?: boolean }) {
  const { M } = usePlaycall();
  const rem = useRem();
  const s = useScale();
  return M.map.sites.map((q) => {
    const n = mix?.by[q.name] ?? 0;
    const big = (size * rem) / s;
    const on = read === q.name;
    return (
      <g
        key={q.name}
        transform={`translate(${q.u * 1000} ${q.v * 1000})`}
        className={cx("lab-site", onPick && "can", on && "on")}
        {...press(onPick && (() => onPick(q.name)), `Site ${q.name}`)}
        data-tip={mix ? `Plant ${q.name}|${n} of ${mix.n} rounds` : undefined}
      >
        {onPick && <circle r={big * 1.5} fill="transparent" pointerEvents="all" />}
        <text
          textAnchor="middle"
          dy={mix && sub ? "-.08em" : ".35em"}
          fontSize={big}
          fontWeight="800"
          fill={on ? OPP : "#fff"}
          stroke={DEEP}
          strokeWidth={big * 0.22}
          paintOrder="stroke"
        >
          {mix && !sub ? n : q.name}
        </text>
        {mix && sub && (
          <text
            textAnchor="middle"
            dy="1.05em"
            fontSize={big * 0.56}
            fontWeight="650"
            fill={on ? "#FFC2CC" : "#C7D3E6"}
            stroke={DEEP}
            strokeWidth={big * 0.16}
            paintOrder="stroke"
          >
            {n} of {mix.n}
          </text>
        )}
      </g>
    );
  });
}

/** Callouts lit in one color, the stronger the brighter, without seams where two of them meet. Goes first inside a Field. */
export function Lit({ areas, dim = 1 }: { areas?: FieldProps["fill"]; dim?: number }) {
  const { M, map } = usePlaycall();
  const art = useArt(map);
  const src = useMemo(() => {
    const list = Object.entries(areas ?? {});
    if (!art || !list.length) return null;
    const own = new Map(list.map(([i, a]) => [+i, [...[1, 3, 5].map((k) => parseInt(a.color.slice(k, k + 2), 16)), a.opacity * 255] as const]));
    const small = canvas(GRID);
    const x = small.getContext("2d")!;
    const im = x.createImageData(GRID, GRID);
    const at = (px: number, py: number) => (px < 0 || py < 0 || px >= GRID || py >= GRID ? -1 : M.floor.cell[py * GRID + px]);
    for (let py = 0; py < GRID; py++)
      for (let px = 0; px < GRID; px++) {
        let c = at(px, py);
        // cells just off the floor take the color next to them, so it reaches the walls once the floor cuts it out
        if (c < 0)
          c =
            [
              at(px - 1, py),
              at(px + 1, py),
              at(px, py - 1),
              at(px, py + 1),
              at(px - 1, py - 1),
              at(px + 1, py + 1),
              at(px - 1, py + 1),
              at(px + 1, py - 1),
            ].find((q) => q >= 0) ?? -1;
        const a = own.get(c);
        if (a) im.data.set(a, (py * GRID + px) * 4);
      }
    x.putImageData(im, 0, 0);
    const big = canvas(1000);
    const y = big.getContext("2d")!;
    y.drawImage(small, 0, 0, 1000, 1000);
    y.globalCompositeOperation = "destination-in";
    y.drawImage(art.floor, 0, 0, 1000, 1000);
    return big.toDataURL();
  }, [areas, art, M]);
  return src && <image href={src} width="1000" height="1000" opacity={dim} pointerEvents="none" />;
}

type Rect = [number, number, number, number];
const crosses = (a: Rect, b: Rect) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
/** Finds each name a place next to its face where it covers nothing. Without one the name waits for the pointer. */
export function nameSpots(people: { name: string; x: number; y: number }[], size: number, text: number, taken: Rect[] = []) {
  const full = [...taken, ...people.map((p): Rect => [p.x - size, p.y - size, p.x + size, p.y + size])];
  return people.flatMap(({ name, x, y }) => {
    const [tw, th, gap] = [name.length * text * 0.6, text * 1.15, size * 1.08];
    const spots: [Rect, "middle" | "start" | "end", number, number][] = [
      [[x - tw / 2, y + gap, x + tw / 2, y + gap + th], "middle", x, y + gap + text * 0.95],
      [[x - tw / 2, y - gap - th, x + tw / 2, y - gap], "middle", x, y - gap - text * 0.25],
      [[x + gap, y - th / 2, x + gap + tw, y + th / 2], "start", x + gap + text * 0.1, y + text * 0.35],
      [[x - gap - tw, y - th / 2, x - gap, y + th / 2], "end", x - gap - text * 0.1, y + text * 0.35],
    ];
    const free = spots.find(([a]) => !full.some((b) => crosses(a, b)));
    if (!free) return [];
    full.push(free[0]);
    return [{ name, anchor: free[1], x: free[2], y: free[3] }];
  });
}

/** A player's portrait with a name that can be read, at the spot they return to most. */
export function Person({
  u,
  v,
  agent,
  name,
  label,
  color = OPP,
  size = 1.25,
  dim,
  selected,
  onClick,
  tip,
  estimated,
  below = true,
}: {
  u: number;
  v: number;
  agent: string;
  /** what the button is called when the name is drawn elsewhere */
  name?: string;
  label?: string | null;
  color?: string;
  /** radius in rem */
  size?: number;
  dim?: boolean;
  selected?: boolean;
  onClick?: () => void;
  tip?: string;
  estimated?: boolean;
  below?: boolean;
}) {
  const { agent: icon } = useIcons();
  const rem = useRem();
  const s = useScale();
  const r = (size * rem) / s;
  const text = (0.875 * rem) / s;
  const src = icon(agent);
  return (
    <g
      transform={`translate(${u * 1000} ${v * 1000})`}
      opacity={dim ? 0.3 : 1}
      data-tip={tip}
      {...press(onClick, name ?? label ?? "Player")}
      className={cx("lab-person", onClick && "can")}
    >
      {selected && <circle r={r * 1.32} fill="none" stroke="#fff" strokeWidth={r * 0.1} />}
      <circle
        r={r * 1.12}
        fill={DEEP}
        stroke={color}
        strokeWidth={r * 0.13}
        strokeDasharray={estimated ? `${r * 0.34} ${r * 0.24}` : undefined}
        pointerEvents="all"
      />
      {src && <image href={src} x={-r} y={-r} width={2 * r} height={2 * r} clipPath="circle(50%)" />}
      {label && (
        <text
          y={below ? r * 1.2 + text * 1.05 : -r * 1.2 - text * 0.35}
          textAnchor="middle"
          fontSize={text}
          fontWeight="650"
          fill={INK}
          stroke={DEEP}
          strokeWidth={text * 0.3}
          paintOrder="stroke"
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Few rounds: every player as one point instead of a heat map. */
export function Spots({ rs, at }: { rs: Round[]; at: (r: Round) => number }) {
  const { H } = usePlaycall();
  const s = useScale();
  return H.points(rs, at, { certainty: 2 }).map((q, i) => (
    <circle
      key={i}
      cx={q.u * 1000}
      cy={q.v * 1000}
      r={6 / s}
      // hollow like everywhere else: the spot is estimated, not recorded
      fill={q.q === 2 ? DEEP : OPP}
      stroke={q.q === 2 ? OPP : DEEP}
      strokeWidth={1.5 / s}
      data-tip={`${q.r.pn[q.j]}|Round ${q.r.rn}${q.q === 2 ? ", estimated" : ""}`}
    />
  ));
}

// ---------------------------------------------------------------- rounds, one by one
/** "Their opponent, 12 Mar" */
export function useRoundText() {
  const { M } = usePlaycall();
  return (r: Round) => {
    const g = M[r.team].games[r.g];
    const how = r.site ? `Planted ${r.site} at ${clock(r.pt ?? 0)}` : r.s === 0 ? "No plant" : "No plant against them";
    return {
      match: g.opp,
      date: day(g.date),
      round: r.rn,
      end: r.s === 1 && r.site ? `Attackers planted ${r.site} at ${clock(r.pt ?? 0)}` : how,
      won: r.w ? `${r.T.name} won` : `${r.T.name} lost`,
      buy: BUYS[r.b],
    };
  };
}

/** Every round of a group as one mark. Filled: it counts. Click one to watch it. */
export function RoundDots({ g, onPick, selected, size = 0.75 }: { g: Group; onPick?: (r: Round) => void; selected?: string | null; size?: number }) {
  const text = useRoundText();
  const sorted = useMemo(() => inOrder(g), [g]);
  return (
    <div className="round-dots" style={{ "--d": `${size}rem` } as CSSProperties}>
      {sorted.map((r) => {
        const x = text(r);
        return (
          <button
            key={r.id}
            className={cx(g.hit(r) && "hit", selected === r.id && "on")}
            aria-label={`${x.match}, ${x.date}, round ${x.round}. ${x.end}`}
            data-tip={`${x.match}, ${x.date}, round ${x.round}|${x.end}. ${x.won}`}
            disabled={!onPick}
            onClick={onPick && (() => onPick(r))}
          />
        );
      })}
    </div>
  );
}

/** The rounds as readable lines: the ones that count first, a few at a time. */
export function RoundRows({ g, onPick, selected, first = 6 }: { g: Group; onPick: (r: Round) => void; selected?: string | null; first?: number }) {
  const text = useRoundText();
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => inOrder(g), [g]);
  const shown = all ? sorted : sorted.slice(0, first);
  return (
    <div className="round-rows">
      {shown.map((r) => {
        const x = text(r);
        return (
          <button key={r.id} className={cx(g.hit(r) && "hit", selected === r.id && "on")} onClick={() => onPick(r)}>
            <i />
            <b>{x.match}</b>
            <span>
              {x.date}, round {x.round}
            </span>
            <em>{x.end}</em>
          </button>
        );
      })}
      {sorted.length > first && (
        <button className="more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </button>
      )}
    </div>
  );
}

/** Plays one round. t is seconds after the barriers drop. */
export function useReplay(r: Round | null, start = 0) {
  return usePlay(r ? r.dur : 100, start, 4);
}
/** The clock of a round: drag it, or click a kill or the plant. */
export function RoundClock({ r, p, events = true }: { r: Round; p: Player; events?: boolean }) {
  const rem = useRem();
  const x = (t: number) => `${(100 * t) / r.dur}%`;
  return (
    <div className="lab-clock">
      <PlayButton p={p} size={2.5 * rem} />
      <div className="rail">
        <Slider value={p.t} max={r.dur} on={(t) => (p.stop(), p.set(t))} label="Time in the round" />
        {events && (
          <div className="beats-on">
            {r.K.map((k, i) => (
              <button
                key={i}
                style={{ left: x(k[0]), background: teamColor(r, k[2]) }}
                data-tip={`${r.pn[k[1]]} kills ${r.pn[k[2]]}|${clock(k[0], r.pt)}`}
                aria-label={`${r.pn[k[1]]} kills ${r.pn[k[2]]}`}
                onClick={() => (p.stop(), p.set(k[0]))}
              />
            ))}
            {r.pt !== null && (
              <button
                className="plant"
                style={{ left: x(r.pt) }}
                data-tip={`Spike down at ${r.site}|${clock(r.pt)}`}
                aria-label="Spike down"
                onClick={() => (p.stop(), p.set(r.pt!))}
              />
            )}
          </div>
        )}
      </div>
      <time>{clock(p.t, r.pt)}</time>
    </div>
  );
}
/** What has happened so far, latest last. */
export function KillFeed({ r, t, onPick }: { r: Round; t: number; onPick?: (t: number) => void }) {
  const list = [...r.K.map((k) => ({ t: k[0], k })), ...(r.pt !== null ? [{ t: r.pt, k: null }] : [])].sort((a, b) => a.t - b.t);
  return (
    <ol className="feed">
      {list.map((e, i) => (
        <li key={i} className={cx(e.t <= t && "past")}>
          <button onClick={onPick && (() => onPick(e.t))}>
            <time>{clock(e.t, r.pt)}</time>
            {e.k ? (
              <span>
                <b style={{ color: teamColor(r, e.k[1]) }}>{r.pn[e.k[1]]}</b> kills <b style={{ color: teamColor(r, e.k[2]) }}>{r.pn[e.k[2]]}</b>
              </span>
            ) : (
              <span>Spike down at {r.site}</span>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}
/** One real round on the map, with names that can be read. Where players stand on each other a name waits for the pointer. */
export function ReplayMap({ r, t, w, h, box, size = 1.1 }: { r: Round; t: number; w: number; h: number; box?: FieldProps["box"]; size?: number }) {
  const { M, frames } = usePlaycall();
  const rem = useRem();
  const [, , vw, vh] = box ?? frames.full;
  const s = Math.min(w / vw, h / vh) || 1;
  const people = r.pn.flatMap((name, j) => {
    const p = M.at(r, j, t);
    return p ? [{ name, x: p.u * 1000, y: p.v * 1000 }] : [];
  });
  return (
    <RoundMap r={r} t={t} w={w} h={h} box={box ?? frames.full} names={false} size={(size * rem) / s} trails={6} siteSize={1}>
      {nameSpots(people, (size * 1.15 * rem) / s, (0.8125 * rem) / s).map((n) => (
        <MapText key={n.name} u={n.x / 1000} v={n.y / 1000} anchor={n.anchor} size={0.8125 * rem} color={INK}>
          {n.name}
        </MapText>
      ))}
    </RoundMap>
  );
}

// ---------------------------------------------------------------- the rounds that count
const BUY_NAMES = [
  ["all", "Any buy"],
  ["full", "Full buys"],
  ["half", "Eco and half buys"],
  ["pistol", "Pistol rounds"],
] as const;
/** One button that says which rounds count, and opens the few choices behind it. */
export function RoundsFilter({ up }: { up?: boolean }) {
  const { M, side, filter, setFilter } = usePlaycall();
  const { pool } = useRounds();
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  const since = M.them.since;
  const parts = [
    filter.era === "all" ? null : filter.era === "now" ? since?.text : `before ${since?.text.replace("since ", "")}`,
    filter.buy === "all" ? null : BUY_NAMES.find(([k]) => k === filter.buy)![1].toLowerCase(),
    filter.opp === "all" ? null : `against ${M.them.games[+filter.opp].opp}`,
  ].filter(Boolean);
  return (
    <div className="rounds-filter" ref={ref}>
      <button aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <b>{plural(pool.length, `${side === "att" ? "attack" : "defense"} round`)}</b>
        <span>{parts.length ? parts.join(", ") : `all ${plural(M.them.games.length, "match", "matches")}`}</span>
        <Icon name="down" size={0.75} />
      </button>
      {open && (
        <div className={cx("pop", up && "up")} role="dialog" aria-label="Which rounds count">
          {since && (
            <div>
              <h4>When</h4>
              <Seg
                label="When"
                value={filter.era}
                on={(era) => setFilter({ ...filter, era })}
                options={
                  [
                    ["all", "All season"],
                    ["now", since.label],
                    ["old", since.before],
                  ] as const
                }
              />
            </div>
          )}
          <div>
            <h4>What they could buy</h4>
            <Seg label="Buy" value={filter.buy} on={(buy) => setFilter({ ...filter, buy })} options={BUY_NAMES} />
          </div>
          <div>
            <h4>Against</h4>
            <div className="opps">
              <button aria-pressed={filter.opp === "all"} onClick={() => setFilter({ ...filter, opp: "all" })}>
                Everyone
              </button>
              {M.them.games.map((g, i) => (
                <button key={g.gid} aria-pressed={filter.opp === String(i)} onClick={() => setFilter({ ...filter, opp: String(i) })}>
                  {g.opp} <i>{day(g.date)}</i>
                </button>
              ))}
            </div>
          </div>
          {parts.length > 0 && (
            <button className="more" onClick={() => setFilter(EVERY_ROUND)}>
              Use every round again
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function usePopover<T extends HTMLElement>() {
  const [open, setOpen] = useState(false);
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/** Moves an open menu left until it fits the column it opened in. */
const keepInside = (el: HTMLElement | null) => {
  if (!el) return;
  const room = (el.closest(".scroll") ?? document.documentElement).getBoundingClientRect();
  const over = el.getBoundingClientRect().right + 8 - room.right;
  if (over > 0) el.style.translate = `${-over}px 0`;
};
/** A choice inside a sentence: "What happens after [the first fight]?" */
export function InlinePick<T extends string>({
  value,
  options,
  on,
  label,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  on: (v: T) => void;
  label: string;
}) {
  const { open, setOpen, ref } = usePopover<HTMLSpanElement>();
  return (
    <span className="inline-pick" ref={ref}>
      <button aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {options.find((x) => x[0] === value)?.[1] ?? value}
        <Icon name="down" size={0.8} />
      </button>
      {open && (
        <span role="listbox" className="pop" ref={keepInside}>
          {options.map(([k, t]) => (
            <button key={k} role="option" aria-selected={k === value} onClick={() => (on(k), setOpen(false))}>
              {t}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** Shown in place of shares when only a handful of rounds are left. */
export function FewNote({ n }: { n: number }) {
  return n < FEW ? <p className="few-note">Only {plural(n, "round")}. Watch them, do not plan around them.</p> : null;
}

export const middle = (points: { u: number; v: number }[]): Point => [mean(points.map((p) => p.u)), mean(points.map((p) => p.v))];
export { abilityName, agentName, Field, MapText, OPP, OUR };
