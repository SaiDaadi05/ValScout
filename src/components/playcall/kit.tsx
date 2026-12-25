"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useIcons } from "@/lib/icons";
import { clamp, day, interval, pct, type Point } from "@/lib/playcall/math";
import { KNOW_NAME, KNOW_TEXT, type CuePart, type Judgement, type Know, type Verdict } from "@/lib/playcall/cues";
import { abilityName, agentName } from "@/lib/playcall/names";
import { polyline } from "@/lib/playcall/heat";
import type { Mix, Round, Team } from "@/lib/playcall/model";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import { usePlaycall, type EvidenceRequest } from "./PlaycallContext";
import { INK, INK2, OPP, OUR, RAIL, STEEL } from "./colors";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

type FlexProps = HTMLAttributes<HTMLDivElement> & {
  gap?: number;
  align?: CSSProperties["alignItems"];
  justify?: CSSProperties["justifyContent"];
  wrap?: boolean;
  grow?: number;
};
export const Row = ({ gap = 8, align = "center", justify, wrap, grow, style, className, ...p }: FlexProps) => (
  <div
    className={cx("row", className)}
    style={{ gap, alignItems: align, justifyContent: justify, flexWrap: wrap ? "wrap" : undefined, flex: grow ? `${grow} 1 0` : undefined, ...style }}
    {...p}
  />
);
export const Col = ({ gap = 8, align, justify, grow, style, className, ...p }: Omit<FlexProps, "wrap">) => (
  <div
    className={cx("col", className)}
    style={{ gap, alignItems: align, justifyContent: justify, flex: grow ? `${grow} 1 0` : undefined, minWidth: 0, minHeight: 0, ...style }}
    {...p}
  />
);

// ---- size of the space a map or chart gets
export function useSize<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [size, set] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const f = () => set((p) => (p[0] === e.clientWidth && p[1] === e.clientHeight ? p : [e.clientWidth, e.clientHeight]));
    const o = new ResizeObserver(f);
    o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, size[0], size[1]] as const;
}
/** Gives its children the room that is left on the page. */
export function Fit({ children, style, className }: { children: (w: number, h: number) => ReactNode; style?: CSSProperties; className?: string }) {
  const [ref, w, h] = useSize();
  return (
    <div ref={ref} className={className} style={{ flex: "1 1 0", minWidth: 0, minHeight: 0, position: "relative", ...style }}>
      <div style={{ position: "absolute", inset: 0 }}>{w > 4 && h > 4 && children(w, h)}</div>
    </div>
  );
}

/** Drag anywhere on an element: gives the position as a share of its width and height. */
export function useDrag(on: (x: number, y: number, kind: "down" | "move") => void) {
  const give = (e: PointerEvent<Element>, kind: "down" | "move") => {
    const b = e.currentTarget.getBoundingClientRect();
    on(clamp((e.clientX - b.left) / b.width, 0, 1), clamp((e.clientY - b.top) / b.height, 0, 1), kind);
  };
  return {
    onPointerDown: (e: PointerEvent<Element>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      give(e, "down");
    },
    onPointerMove: (e: PointerEvent<Element>) => {
      if (e.buttons & 1) give(e, "move");
    },
  };
}

// ---- playing a round
export function usePlay(max: number, start = 0, speed = 4) {
  const [t, setT] = useState(start);
  const [on, setOn] = useState(false);
  const [rate, setRate] = useState(speed);
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const d = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT((x) => Math.min(max, x + d * rate));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [on, max, rate]);
  const done = t >= max - 0.05;
  const playing = on && !done;
  const set = useCallback((x: number) => setT(x), []);
  const stop = useCallback(() => setOn(false), []);
  return {
    t,
    set,
    stop,
    on: playing,
    rate,
    setRate,
    toggle: () => {
      if (!playing && done) setT(0);
      setOn(!playing);
    },
  };
}
export type Player = ReturnType<typeof usePlay>;
export const PlayButton = ({ p, size = 32 }: { p: Player; size?: number }) => (
  <button className="play" style={{ width: size, height: size }} onClick={p.toggle} aria-label={p.on ? "Pause" : "Play"}>
    <svg width={size * 0.4} height={size * 0.4} viewBox="0 0 10 10">
      <path d={p.on ? "M1.5 0h2.4v10H1.5zM6.1 0h2.4v10H6.1z" : "M1.5 0L10 5L1.5 10z"} fill="currentColor" />
    </svg>
  </button>
);
export const Slider = ({
  value,
  on,
  max,
  min = 0,
  step = 0.5,
  label = "Time",
  style,
}: {
  value: number;
  on: (x: number) => void;
  max: number;
  min?: number;
  step?: number;
  label?: string;
  style?: CSSProperties;
}) => (
  <input
    type="range"
    aria-label={label}
    className="rng"
    min={min}
    max={max}
    step={step}
    value={value}
    onChange={(e) => on(+e.target.value)}
    style={{ "--p": `${((value - min) / (max - min || 1)) * 100}%`, ...style } as CSSProperties}
  />
);

// ---- choices
export type Option<T> = readonly [T, ReactNode, (string | number)?];
export function Seg<T extends string | number | boolean | null>({
  value,
  on,
  options,
  label,
  tips,
}: {
  value: T;
  on: (v: T) => void;
  options: readonly (readonly [T, ReactNode])[];
  label?: string;
  tips?: string[];
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, text], i) => (
        <button key={String(k)} aria-pressed={k === value} className={k === value ? "on" : ""} onClick={() => on(k)} data-tip={tips?.[i]}>
          {text}
        </button>
      ))}
    </div>
  );
}
export function Pick<T extends string | number>({
  value,
  on,
  options,
  label,
  big,
}: {
  value: T;
  on: (v: T) => void;
  options: readonly Option<T>[];
  label?: string;
  big?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const cur = options.find((x) => x[0] === value);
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
  return (
    <span className={cx("pick-list", big && "big", open && "open")} ref={ref}>
      <button aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {label && <em>{label}</em>}
        <b>{cur ? cur[1] : String(value)}</b>
        <Chevron />
      </button>
      {open && (
        <div role="listbox">
          {options.map(([k, text, note]) => (
            <button
              role="option"
              aria-selected={k === value}
              key={k}
              className={k === value ? "on" : ""}
              onClick={() => {
                on(k);
                setOpen(false);
              }}
            >
              <span>{text}</span>
              {note != null && <i>{note}</i>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
export const Chevron = ({ className }: { className?: string }) => (
  <svg width="10" height="7" className={className}>
    <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

/** Text the staff can change. Suggestions stay marked until someone edits or approves them. */
export function Edit({
  value,
  on,
  className,
  label,
  tag: Tag = "span",
}: {
  value: string;
  on: (v: string) => void;
  className?: string;
  label: string;
  tag?: "span" | "div" | "p";
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.textContent !== value) ref.current.textContent = value;
  }, [value]);
  return (
    <Tag
      ref={ref as never}
      className={cx("edit", className)}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      spellCheck={false}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? "").trim();
        if (next && next !== value) on(next);
        else if (!next) e.currentTarget.textContent = value;
      }}
    />
  );
}

// ---- icons
export function Ability({
  a,
  size = 22,
  color,
  on,
  onClick,
  tip,
}: {
  a: string;
  size?: number;
  color?: string;
  on?: boolean;
  onClick?: () => void;
  tip?: string;
}) {
  const { ability } = useIcons();
  const src = ability(a)?.src;
  return (
    <span
      className={cx("ab", on && "on")}
      onClick={onClick}
      style={{ width: size, height: size, borderColor: color, cursor: onClick && "pointer" }}
      data-tip={tip ?? abilityName(a)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} width={size * 0.76} height={size * 0.76} alt={abilityName(a)} /> : abilityName(a)[0]}
    </span>
  );
}
export function Agent({ a, size = 28, color, tip, dim }: { a: string; size?: number; color?: string; tip?: string; dim?: boolean }) {
  const { agent } = useIcons();
  const src = agent(a);
  const style = { width: size, height: size, borderColor: color ?? "transparent", opacity: dim ? 0.35 : 1 };
  if (!src) return <span className="ag none" style={style} data-tip={tip ?? agentName(a)} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="ag" src={src} width={size} height={size} alt={agentName(a)} data-tip={tip ?? agentName(a)} style={style} />;
}
export const Eye = ({ size = 18, color = INK, shut }: { size?: number; color?: string; shut?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke={color} strokeWidth="1.8">
    <path d="M1.5 10S4.6 4.5 10 4.5 18.5 10 18.5 10 15.4 15.5 10 15.5 1.5 10 1.5 10z" opacity={shut ? 0.55 : 1} />
    {shut ? <path d="M3.5 17L16.5 3" /> : <circle cx="10" cy="10" r="2.6" fill={color} />}
  </svg>
);
export const Skull = ({ size = 16, color = OPP }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 16 16">
    <path d="M8 1C4.2 1 1.5 3.7 1.5 7c0 2 1 3.5 2.5 4.4V14c0 .6.4 1 1 1h6c.6 0 1-.4 1-1v-2.6C13.5 10.5 14.5 9 14.5 7 14.5 3.7 11.8 1 8 1z" fill={color} />
    <circle cx="5.5" cy="7.2" r="1.5" fill="#070B12" />
    <circle cx="10.5" cy="7.2" r="1.5" fill="#070B12" />
  </svg>
);
export function Known({ k }: { k: Know }) {
  return (
    <span className={`known k${k}`} data-tip={`${KNOW_NAME[k]}|${KNOW_TEXT[k]}`}>
      {k === 0 ? (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="1.5" y="3" width="13" height="10" rx="1" />
          <path d="M4.5 3v10M11.5 3v10M1.5 8h3M11.5 8h3" />
        </svg>
      ) : k === 1 ? (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="6.7" cy="6.7" r="4.7" />
          <path d="M10.2 10.2L14.5 14.5" />
        </svg>
      ) : k === 2 ? (
        <Eye size={15} color="currentColor" />
      ) : k === 3 ? (
        <Skull size={13} color="currentColor" />
      ) : null}
      {KNOW_NAME[k]}
    </span>
  );
}

// ---- small charts. Every one of them carries its counts.
const siteColor = (z: string, read: string) => (z === read ? OPP : z === "no" ? "#1E2C44" : STEEL);

/** Where rounds ended, always with every count. Bright: the read. Gray: the rest. Dark: never planted. */
export function Ends({
  mix,
  read = "",
  h = 22,
  onPick,
  width,
  fs = 13,
  color = siteColor,
}: {
  mix: Mix;
  read?: string;
  h?: number;
  onPick?: (z: string) => void;
  width?: number;
  fs?: number;
  color?: (z: string, read: string) => string;
}) {
  const parts: [string, number][] = [...Object.entries(mix.by), ["no", mix.no]];
  // widths are the counts; only a sliver too thin to read is widened
  const min = width ? Math.min(25, width / 4.5) : 25;
  return (
    <div className="ends" style={{ height: h, width }} role="group" aria-label={parts.map(([z, n]) => `${z === "no" ? "no plant" : z} ${n}`).join(", ")}>
      {parts.map(([z, n]) => {
        const small = ((width ?? 260) * n) / Math.max(1, mix.n) < (z === "no" ? 58 : 34);
        const props = {
          className: cx("eb", !n && "zero"),
          style: {
            flex: `${n} 1 0`,
            minWidth: min,
            background: n ? color(z, read) : "transparent",
            fontSize: small ? Math.min(fs, 12) : fs,
            color: z === read && n ? "#1A0308" : "#fff",
          },
          "data-tip": `${z === "no" ? "No plant" : `Plants ${z}`}|${n} of ${mix.n} rounds (${pct(n, mix.n)}%)`,
        };
        const text = (
          <span>
            {z === "no" ? (
              <>
                <s className="nw">none </s>
                {n}
              </>
            ) : (
              <>
                {z}
                <s className="sp"> </s>
                {n}
              </>
            )}
          </span>
        );
        return onPick ? (
          <button
            key={z}
            {...props}
            onClick={(e) => {
              e.stopPropagation();
              if (n) onPick(z);
            }}
          >
            {text}
          </button>
        ) : (
          <span key={z} {...props}>
            {text}
          </span>
        );
      })}
    </div>
  );
}

/** One dot per round, so a small group looks small. */
export function Dots({
  rs,
  hit = (r) => !!r.w,
  color = OPP,
  size = 8,
  max = 40,
  on,
}: {
  rs: Round[];
  hit?: (r: Round) => boolean;
  color?: string;
  size?: number;
  max?: number;
  on?: (r: Round) => void;
}) {
  const { M } = usePlaycall();
  return (
    <span className="dots" style={{ gap: size * 0.35 }}>
      {rs.slice(0, max).map((r) => (
        <i
          key={r.id}
          data-tip={`${M.roundName(r)}|${r.site ? `planted ${r.site}` : "no plant"}, ${r.T.name} ${r.w ? "won" : "lost"}`}
          onClick={
            on &&
            ((e) => {
              e.stopPropagation();
              on(r);
            })
          }
          style={{ width: size, height: size, background: hit(r) ? color : "transparent", borderColor: hit(r) ? color : "#5A7096", cursor: on && "pointer" }}
        />
      ))}
    </span>
  );
}

export function VerdictMark({ v, size = 11, word = true }: { v: Verdict; size?: number; word?: boolean }) {
  const { Q } = usePlaycall();
  const sure = v === "held" || v === "lean";
  return (
    <span className={cx("verd", v)} data-tip={`${Q.verdictName(v)}|${Q.verdictText(v)}`}>
      <svg width={size} height={size} viewBox="0 0 12 12">
        <circle
          cx="6"
          cy="6"
          r="4.7"
          fill={v === "held" ? "var(--ink)" : "none"}
          stroke={sure ? "var(--ink)" : "var(--ink3)"}
          strokeWidth="1.6"
          strokeDasharray={v === "few" || v === "old" ? "2 1.7" : undefined}
        />
        {v === "lean" && <path d="M6 1.3a4.7 4.7 0 0 1 0 9.4z" fill="var(--ink)" />}
        {(v === "gone" || v === "none") && <path d="M3 9L9 3" stroke="var(--ink3)" strokeWidth="1.6" />}
      </svg>
      {word && Q.verdictName(v)}
    </span>
  );
}

/** A rate with its 90% range, against the normal rate. */
export function Range({
  k,
  n,
  base,
  width = 160,
  h = 20,
  color = OPP,
  next,
}: {
  k: number;
  n: number;
  base?: number | null;
  width?: number;
  h?: number;
  color?: string;
  next?: number | null;
}) {
  const [lo, hi] = interval(k, n);
  const x = (t: number) => clamp(t, 0, 1) * (width - 10) + 5;
  const y = h / 2;
  return (
    <svg
      width={width}
      height={h}
      style={{ display: "block" }}
      data-tip={`${k} of ${n} (${pct(k, n)}%)|Could be anywhere from ${Math.round(lo * 100)} to ${Math.round(hi * 100)}%${base != null ? `. Normal is ${Math.round(base * 100)}%` : ""}`}
    >
      <line x1="5" x2={width - 5} y1={y} y2={y} stroke={RAIL} strokeWidth="1.5" />
      <line x1={x(lo)} x2={x(hi)} y1={y} y2={y} stroke={color} strokeWidth="6" opacity=".32" strokeLinecap="round" />
      {base != null && <line x1={x(base)} x2={x(base)} y1={y - 7} y2={y + 7} stroke={INK2} strokeWidth="1.6" />}
      {next != null && <circle cx={x(next)} cy={y} r="4" fill="none" stroke={INK} strokeWidth="1.5" />}
      <circle cx={x(k / Math.max(1, n))} cy={y} r="4.6" fill={color} stroke="#070C15" />
    </svg>
  );
}

/** Match by match: height is rounds, the filled part is hits, the dashed line is the lineup change. */
export function ByMatch({
  judge,
  team,
  width = 120,
  height: h = 24,
  color = OPP,
  on,
}: {
  judge: Judgement;
  team?: Team;
  width?: number;
  height?: number;
  color?: string;
  on?: (g: number) => void;
}) {
  const { M } = usePlaycall();
  const T = team ?? M.them;
  const bar = width / Math.max(1, T.games.length);
  const max = Math.max(1, ...[...judge.games.values()].map((x) => x[1]));
  return (
    <svg width={width} height={h} style={{ display: "block" }}>
      {T.games.map((g, i) => {
        const [k, n] = judge.games.get(i) ?? [0, 0];
        return (
          <g
            key={g.gid}
            data-tip={`${g.opp}, ${day(g.date)}|${n ? `${k} of ${n}` : "did not come up"}`}
            onClick={on && (() => on(i))}
            style={on && { cursor: "pointer" }}
          >
            <rect x={i * bar} width={bar} height={h} fill="transparent" />
            <rect x={i * bar + 1} y={h - 2 - ((h - 4) * n) / max} width={Math.max(1, bar - 2)} height={((h - 4) * n) / max} fill="#33476A" />
            <rect x={i * bar + 1} y={h - 2 - ((h - 4) * k) / max} width={Math.max(1, bar - 2)} height={((h - 4) * k) / max} fill={color} />
            <rect x={i * bar + 1} y={h - 1} width={Math.max(1, bar - 2)} height="1" fill="#33476A" />
          </g>
        );
      })}
      {T.since && <line x1={T.since.from * bar} x2={T.since.from * bar} y1="0" y2={h} stroke={INK} strokeWidth="1" strokeDasharray="2 2" />}
    </svg>
  );
}

export const Bar = ({ value, text, color, base }: { value: number; text: string; color: string; base?: number }) => (
  <div className="bar">
    <div>
      <i style={{ width: `${value * 100}%`, background: color }} />
      {base != null && <u style={{ left: `${base * 100}%` }} data-tip={`Normal ${Math.round(base * 100)}%`} />}
    </div>
    <span>{text}</span>
  </div>
);

/** Chance to win over one round, for the team it belongs to. */
export function WinLine({ r, w, h, t, max }: { r: Round; w: number; h: number; t?: number; max?: number }) {
  const { M } = usePlaycall();
  const id = useId();
  const M0 = max ?? r.dur;
  const points = useMemo(() => {
    const o: Point[] = [];
    for (let s = 0; s <= r.dur; s += 0.5) o.push([s, M.chance(r, s)]);
    o.push([r.dur, r.w]);
    return o.map(([s, p]): Point => [(s / M0) * w, (1 - p) * h]);
  }, [r, M, M0, w, h]);
  const [up, down] = r.team === "them" ? [OPP, OUR] : [OUR, OPP];
  const area = `${polyline([[0, h / 2], ...points, [points[points.length - 1][0], h / 2]])}z`;
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <clipPath id={`${id}a`}>
        <rect width={w} height={h / 2} />
      </clipPath>
      <clipPath id={`${id}b`}>
        <rect y={h / 2} width={w} height={h / 2} />
      </clipPath>
      <path d={area} fill={up} opacity=".32" clipPath={`url(#${id}a)`} />
      <path d={area} fill={down} opacity=".32" clipPath={`url(#${id}b)`} />
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#3A4D6B" strokeDasharray="3 4" />
      <path d={polyline(points)} fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      {t != null && <line x1={(t / M0) * w} x2={(t / M0) * w} y1="0" y2={h} stroke="#fff" strokeWidth="1.5" />}
    </svg>
  );
}

/** One tooltip for the whole app: any element with data-tip="title|body". */
export function Tip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let last = "";
    const show = (e: Event) => {
      const el = ref.current;
      if (!el) return;
      const { clientX, clientY } = e as globalThis.PointerEvent;
      const text = (e.target as Element | null)?.closest?.("[data-tip]")?.getAttribute("data-tip");
      if (!text) {
        el.style.opacity = "0";
        return;
      }
      if (last !== text) {
        last = text;
        el.replaceChildren(
          ...text.split("|").map((x, i) => {
            const d = document.createElement(i ? "span" : "b");
            d.textContent = x;
            return d;
          }),
        );
      }
      el.style.opacity = "1";
      el.style.left = `${Math.min(innerWidth - el.offsetWidth - 8, Math.max(8, clientX + 14))}px`;
      el.style.top = `${clientY + 18 + el.offsetHeight > innerHeight ? clientY - el.offsetHeight - 12 : clientY + 18}px`;
    };
    window.addEventListener("pointermove", show);
    window.addEventListener("pointerdown", show);
    // a click often puts something else in place of what the words were about
    const done = (e: MouseEvent) => {
      if ((e as globalThis.PointerEvent).pointerType !== "touch" && ref.current) ref.current.style.opacity = "0";
    };
    window.addEventListener("click", done);
    return () => {
      window.removeEventListener("pointermove", show);
      window.removeEventListener("pointerdown", show);
      window.removeEventListener("click", done);
    };
  }, []);
  return <div ref={ref} className="pc-tip" role="presentation" />;
}

// ---- parts of a read, the same on every page
/** The rounds behind a read. */
export function evidenceOf(x: Read, d: ReadData): EvidenceRequest {
  return { title: x.name, sub: x.want, rs: d.rs, hit: x.isHit, base: d.judge.base, t: d.fixed ? d.t : d.at };
}
export const endsAt = (z: string) => (r: Round) => (z === "no" ? !r.site : r.site === z);
export const endsText = (z: string) => (z === "no" ? "No plant" : `Plants ${z}`);
/** The site to color: only when the read is clear. */
export const readSite = (x: Read, d: ReadData) => (noRead(d) ? "" : x.z);

/** "6 of 13 since June" */
export function useSince() {
  const { M } = usePlaycall();
  const s = M.them.since;
  return {
    since: s,
    line: (j: Judgement) => (s ? (j.now[1] ? `${j.now[0]} of ${j.now[1]} ${s.text}` : `none ${s.text}`) : null),
  };
}

export function PlanButton({ id }: { id: string }) {
  const { plan, toggle } = usePlaycall();
  const on = plan.includes(id);
  return (
    <button
      className={cx("add", on && "on")}
      aria-pressed={on}
      aria-label={on ? "Take it out of the plan" : "Add to the plan"}
      data-tip={on ? "In the plan. Click to take it out" : "Add to the plan"}
      onClick={(e) => {
        e.stopPropagation();
        toggle(id);
      }}
    >
      {on ? "✓" : "+"}
    </button>
  );
}

/** The icons of a cue, in the order you would notice them. */
export function CueIcons({ x, size = 28 }: { x: { side: "att" | "def"; cue: CuePart[] }; size?: number }) {
  const { M } = usePlaycall();
  if (x.side === "def") {
    return (
      <Row gap={5}>
        {M.us.lineup.slice(0, 3).map((p) => (
          <Agent key={p} a={M.agentNow(M.us, p)} size={size} color={OUR} tip={p} />
        ))}
      </Row>
    );
  }
  return (
    <Row gap={5}>
      {x.cue.map((p, i) => {
        if (p.k === "cast")
          return (
            <Row key={i} gap={5}>
              <Agent a={M.abilityAgent(p.a)} size={size} color={OPP} />
              <Ability a={p.a} size={size} />
            </Row>
          );
        if (p.k === "man") return <Agent key={i} a={M.agentNow(M.them, p.p)} size={size} color={OPP} tip={p.p} />;
        const mark =
          p.k === "fight" ? (
            <Skull size={size * 0.62} color={p.won ? OUR : OPP} />
          ) : p.k === "unseen" || p.k === "empty" || p.k === "none" ? (
            <Eye size={size * 0.72} shut />
          ) : p.k === "spot" || p.k === "seen" ? (
            <Eye size={size * 0.72} />
          ) : p.k === "near" ? (
            Array.from({ length: p.n }, (_, k) => <i key={k} />)
          ) : null;
        return (
          <span key={i} className="cue" style={{ height: size }}>
            {mark}
            <b>{"c" in p && p.c ? p.c[0] : "z" in p && p.z ? p.z : "b" in p ? ["Pistol", "Eco", "Half buy", "Full buy"][p.b] : ""}</b>
          </span>
        );
      })}
    </Row>
  );
}
