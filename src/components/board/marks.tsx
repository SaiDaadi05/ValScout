"use client";

import { memo, type ReactNode } from "react";
import { type AbilitySpec, abilitySpec } from "@/lib/abilityData";
import { type Blockers, type P, cut, curved, heading, len, path, rounded, view } from "@/lib/plan/geo";
import type { Side } from "@/lib/plan/labels";
import type { PlanMap } from "@/lib/plan/maps";
import { type Shape, shapesOf } from "@/lib/plan/place";
import type { AbilityObj, Basis, Dash, Plan } from "@/lib/plan/types";
import { DEEP, INK, OPP, OUR } from "../playcall/colors";
import { NS, floorClip, pin, pinTurned } from "./MapArt";

export const GOLD = "#FACC15";
/** the recorded team that is neither ours nor the opponent */
export const THIRD = "#D3DEEE";
const CASE = "#060A12";

/** Words on the map, readable over anything. */
export const Txt = ({ p, children, color = INK, size = 11.5, dx = 0, dy = 0, anchor = "middle", weight = 650 }: { p: P; children: ReactNode; color?: string; size?: number; dx?: number; dy?: number; anchor?: "middle" | "start" | "end"; weight?: number }) => (
  <text style={pin(p)} x={dx} y={dy} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={color} stroke={CASE} strokeWidth={3.4} paintOrder="stroke" strokeLinejoin="round" pointerEvents="none">
    {children}
  </text>
);

export const SpikeIcon = ({ r = 12, op = 1 }: { r?: number; op?: number }) => (
  <g opacity={op}>
    <circle r={r} fill={GOLD} stroke={DEEP} strokeWidth={r / 6} />
    <path d="M0-7L4.2-2L2.5 6.5h-5L-4.2-2Z" transform={`scale(${r / 12})`} fill={DEEP} />
  </g>
);

const POS: Record<Side, [number, number, "middle" | "start" | "end"]> = { b: [0, 14, "middle"], t: [0, -8, "middle"], l: [-8, 4, "end"], r: [8, 4, "start"] };
export interface TokenProps {
  x: number;
  y: number;
  /** heading on the map; null hides the notch */
  h?: number | null;
  src: string | null;
  color: string;
  r?: number;
  name?: string | null;
  tag?: string | null;
  at?: Side;
  /** solid: placed or recorded. Dashed: estimated or a guess */
  dash?: boolean;
  /** ring fills with how often they stand there */
  share?: number | null;
  picked?: boolean;
  dim?: number;
  spike?: boolean;
  lock?: boolean;
  dead?: boolean;
}
/** A player. The ring says whose side they are on and how we know the spot. */
export const Token = memo(function Token({ x, y, h, src, color, r = 15, name, tag, at = "b", dash, share, picked, dim = 1, spike, lock, dead }: TokenProps) {
  const R = r + 1.6;
  const round = 2 * Math.PI * R;
  const [px, py, anchor] = POS[at];
  const p: P = [x, y];
  return (
    <g opacity={dead ? 0.35 * dim : dim}>
      {h != null && !dead && (
        <g style={pinTurned(p, h)}>
          <path d={`M-6 ${-r - 2.5}L0 ${-r - 11}L6 ${-r - 2.5}Z`} fill={picked ? "#fff" : color} stroke={CASE} strokeWidth={0.8} />
        </g>
      )}
      <g style={pin(p)}>
        {picked && <circle r={r + 6} fill="none" stroke="#fff" strokeWidth={1.8} />}
        <circle r={R} fill={DEEP} stroke={share != null ? "#3F2F3C" : color} strokeWidth={share != null ? 3.6 : 2.6} strokeDasharray={dash ? "4.4 3.4" : undefined} />
        {share != null && <circle r={R} fill="none" stroke={color} strokeWidth={3.6} strokeDasharray={`${round * share} ${round}`} transform="rotate(-90)" />}
        {src ? <image href={src} x={-r} y={-r} width={2 * r} height={2 * r} style={{ clipPath: "circle(50%)" }} opacity={dash ? 0.72 : 1} /> : (
          <>
            <circle r={r - 2} fill="#22324A" />
            <text y={r * 0.27} textAnchor="middle" fontSize={Math.max(r * 0.75, 11.2)} fontWeight={700} fill={INK}>
              {name?.slice(0, 2)}
            </text>
          </>
        )}
        {spike && (
          <g transform={`translate(${r * 0.8} ${-r * 0.8})`}>
            <SpikeIcon r={7.5} />
          </g>
        )}
        {lock && (
          <g transform={`translate(${-r * 0.8} ${-r * 0.8})`}>
            <circle r={7} fill={INK} stroke={DEEP} strokeWidth={1.5} />
            <path d="M-2.6-.5h5.2v3.7h-5.2zM-1.7-.5v-1.2a1.7 1.7 0 013.4 0v1.2" fill="none" stroke={DEEP} strokeWidth={1.3} />
          </g>
        )}
        {dead && <path d={`M${-r * 0.55} ${-r * 0.55}L${r * 0.55} ${r * 0.55}M${r * 0.55} ${-r * 0.55}L${-r * 0.55} ${r * 0.55}`} stroke={color} strokeWidth={3} strokeLinecap="round" />}
        {name && (
          <text x={px + (at === "l" ? -r : at === "r" ? r : 0)} y={py + (at === "b" ? r : at === "t" ? -r : 0)} textAnchor={anchor} fontSize={11.5} fontWeight={650} fill={INK} stroke={CASE} strokeWidth={3.4} paintOrder="stroke" strokeLinejoin="round">
            {name}
            {tag && (
              <tspan fill={color} fontWeight={700}>
                {" "}
                {tag}
              </tspan>
            )}
          </text>
        )}
      </g>
    </g>
  );
});

/** An ability's icon where it was put. */
export const UtilIcon = memo(function UtilIcon({ x, y, src, color, r = 10, picked, dim = 1, dx = 0, dy = 0, lock, bad, dash, tag }: { x: number; y: number; src: string | null; color: string; r?: number; picked?: boolean; dim?: number; dx?: number; dy?: number; lock?: boolean; bad?: boolean; dash?: boolean; tag?: string | null }) {
  return (
    <g style={pin([x, y])} opacity={dim}>
      <g transform={dx || dy ? `translate(${dx} ${dy})` : undefined}>
        {picked && <rect x={-r - 4} y={-r - 4} width={2 * r + 8} height={2 * r + 8} rx={5} fill="none" stroke="#fff" strokeWidth={1.8} />}
        <rect x={-r} y={-r} width={2 * r} height={2 * r} rx={3} fill={DEEP} stroke={bad ? "#F87171" : color} strokeWidth={1.8} strokeDasharray={dash ? "3.4 2.6" : undefined} />
        {src && <image href={src} x={-r * 0.74} y={-r * 0.74} width={r * 1.48} height={r * 1.48} />}
        {!src && <circle r={r * 0.3} fill={INK} />}
        {lock && <circle cx={-r} cy={-r} r={4} fill={INK} stroke={DEEP} strokeWidth={1.2} />}
        {bad && <path d={`M${r - 1} ${-r - 6}l6 10h-12z`} fill="#F87171" stroke={DEEP} strokeWidth={1} strokeLinejoin="round" />}
        {tag && (
          <text y={r + 12} textAnchor="middle" fontSize={11.2} fontWeight={650} fill={INK} stroke={CASE} strokeWidth={3.4} paintOrder="stroke">
            {tag}
          </text>
        )}
      </g>
    </g>
  );
});

/** A line with an arrow head, on a dark edge so it reads over the map. */
export function Arrow({ pts, color = OUR, w = 2.6, dash, opacity = 1, head = true, casing = true, smooth, taper = 7 }: { pts: P[]; color?: string; w?: number; dash?: string; opacity?: number; head?: boolean; casing?: boolean; smooth?: boolean; taper?: number }) {
  if (pts.length < 2) return null;
  const L = len(pts);
  if (L < 1) return null;
  const e = pts[pts.length - 1];
  // the head points along the last stretch, not along a tiny final step
  const back = cut([...pts].reverse(), Math.min(L, 6));
  const h = heading(back[back.length - 1], e);
  const body = head ? cut(pts, Math.max(0.5, L - taper * 0.5)) : pts;
  const d = smooth ? curved(body) : rounded(body);
  return (
    <g opacity={opacity} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {casing && <path d={d} stroke="#070B12" strokeWidth={w + 3} opacity={0.6} style={NS} />}
      <path d={d} stroke={color} strokeWidth={w} strokeDasharray={dash} style={NS} />
      {head && (
        <g style={pinTurned(e, h)}>
          <path d="M0 0L-5.5 10L0 7.5L5.5 10Z" transform={`scale(${0.7 + w * 0.13})`} fill={color} stroke="#070B12" strokeWidth={0.8} />
        </g>
      )}
    </g>
  );
}

/** What someone sees. */
export const Cone = memo(function Cone({ d, color, opacity = 0.13 }: { d: string; color: string; opacity?: number }) {
  return <path d={d} fill={color} fillOpacity={opacity} stroke={color} strokeOpacity={Math.min(1, opacity * 2.4)} strokeWidth={1} style={NS} pointerEvents="none" />;
});
export const seen = (p: P, h: number, fov: number, b: Blockers, max?: number) => path(view(p, h, fov, b, max), true);

const DASHES = ["", "7 6", "1.5 6"];
export const dashOf = (d: Dash, w: number) => (d === 0 ? undefined : DASHES[d].split(" ").map((x) => +x * (0.6 + w * 0.14)).join(" "));

export type Mood = "on" | "ghost" | "forming" | "bad" | "outline";
/** One zone of an ability. `left` is the share of its time still to run, shown as a ring that drains. */
function ShapeArt({ s, color, mood, m, b, strength, i }: { s: Shape; color: string; mood: Mood; m: PlanMap; b: Blockers; strength: number; i: string }) {
  const line = mood === "bad" ? "#F87171" : color;
  const faint = mood === "ghost" || mood === "forming" || mood === "outline";
  const main = s.role === "area";
  const dash = s.role === "detect" ? "6 5" : s.role === "travel" ? "10 6" : s.role === "vision" ? "2 5" : s.role === "secondary" || s.role === "leash" ? "8 5" : faint ? "5 4" : undefined;
  const fill = mood === "outline" ? 0 : (main ? 0.2 : s.role === "inner" ? 0.16 : s.role === "vision" ? 0.08 : s.role === "secondary" ? 0.1 : 0) * strength * (faint ? 0.6 : 1);
  switch (s.type) {
    case "disc":
      return <circle cx={s.c[0]} cy={s.c[1]} r={s.r} fill={color} fillOpacity={fill} stroke={line} strokeWidth={main ? 1.8 : 1.4} strokeOpacity={main ? 1 : 0.75} strokeDasharray={dash} style={NS} />;
    case "strip":
      return <path d={path(s.pts, true)} fill={color} fillOpacity={fill} stroke={line} strokeWidth={1.8} strokeDasharray={dash ?? "9 5"} style={NS} />;
    case "wall": {
      const d = path(s.line);
      return (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={faint ? 0.55 : 1}>
          <path d={d} stroke={line} strokeOpacity={0.5} strokeWidth={1.6} strokeDasharray="3 5" style={NS} />
          <g clipPath={`url(#${floorClip(m.key, i)})`}>
            {s.w ? <path d={d} stroke={line} strokeOpacity={0.3} strokeWidth={s.w} strokeLinecap="butt" /> : <path d={d} stroke={line} strokeOpacity={0.28} strokeWidth={10} style={NS} />}
            <path d={d} stroke={line} strokeWidth={3.2} strokeDasharray={faint ? "6 5" : undefined} style={NS} />
          </g>
        </g>
      );
    }
    case "way":
      return <path d={rounded(s.line)} fill="none" stroke={line} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" opacity={faint ? 0.6 : 1} style={NS} />;
    case "seen": {
      const flash = main && s.r >= 1500;
      return (
        <path
          d={path(view(s.c, s.h, s.fov, b, s.r), true)}
          fill={flash ? "#FDE68A" : color}
          fillOpacity={(s.sure ? (flash ? 0.14 : 0.12) : 0.05) * strength * (faint ? 0.6 : 1)}
          stroke={flash ? "#FDE68A" : line}
          strokeOpacity={0.55}
          strokeWidth={1.2}
          strokeDasharray={s.sure ? undefined : "3 5"}
          style={NS}
        />
      );
    }
    case "all":
    case "unknown":
      return null;
  }
}

/** Everything an ability covers, at its real size. Smokes are solid, because you can't see through them. */
export const Cover = memo(function Cover({ o, spec, m, b, color, mood, left, strength = 1, ranges = true, id = "" }: { o: Pick<AbilityObj, "id" | "x" | "y" | "yaw" | "path" | "len">; spec: AbilitySpec; m: PlanMap; b: Blockers; color: string; mood: Mood; left: number | null; strength?: number; ranges?: boolean; id?: string }) {
  const shapes = shapesOf(spec, o, m);
  const smoke = spec.category === "smoke";
  return (
    <g pointerEvents="none">
      {shapes.map((s, i) => {
        if (!ranges && s.role !== "area" && s.role !== "inner") return null;
        if (smoke && s.type === "disc" && s.role === "area") {
          const faint = mood !== "on";
          return (
            <g key={i} opacity={mood === "ghost" ? 0.45 : mood === "forming" ? 0.7 : 1}>
              <circle cx={s.c[0]} cy={s.c[1]} r={s.r} fill="#41587C" fillOpacity={Math.min(0.97, 0.93 * strength)} />
              <circle cx={s.c[0]} cy={s.c[1]} r={s.r * 0.72} fill="#5E7699" fillOpacity={0.35 * strength} />
              <circle cx={s.c[0]} cy={s.c[1]} r={s.r} fill="none" stroke={mood === "bad" ? "#F87171" : color} strokeOpacity={mood === "bad" ? 1 : 0.35} strokeWidth={2.2} strokeDasharray={faint ? "5 4" : undefined} style={NS} />
              {mood === "on" && left !== 0 && <path d={arc(s.c, s.r, left ?? 1)} fill="none" stroke={color} strokeWidth={2.6} style={NS} />}
            </g>
          );
        }
        return <ShapeArt key={i} s={s} color={color} mood={mood} m={m} b={b} strength={strength} i={id} />;
      })}
    </g>
  );
});
/** The part of a ring that is left, as an arc: dashes on a line of fixed width would be counted in screen pixels. */
export const arc = (c: P, r: number, k: number): string => {
  if (k >= 0.9995) return `M${c[0]} ${c[1] - r}A${r} ${r} 0 1 1 ${c[0] - 0.01} ${c[1] - r}Z`;
  const a = 2 * Math.PI * k;
  return `M${c[0]} ${c[1] - r}A${r} ${r} 0 ${k > 0.5 ? 1 : 0} 1 ${c[0] + Math.sin(a) * r} ${c[1] - Math.cos(a) * r}`;
};

/** Blue is us and rose is the opponent, everywhere in the app. A third team in a recorded round is neither. */
export const colorOf = (team: "atk" | "def", plan: Pick<Plan, "us" | "guest">) => (team === plan.us ? (plan.guest ? THIRD : OUR) : OPP);
export const unsure = (b?: Basis) => b === "guess" || b === "estimated";
export { abilitySpec };
/** How far a cast can go. */
export function Reach({ m, from, range, fixed }: { m: PlanMap; from: P; range?: number; fixed?: number }) {
  return (
    <g pointerEvents="none" fill="none" stroke={GOLD} strokeOpacity={0.75}>
      {range !== undefined && <circle cx={from[0]} cy={from[1]} r={range * m.unit} strokeWidth={1.4} strokeDasharray="7 6" style={NS} />}
      {fixed !== undefined && <circle cx={from[0]} cy={from[1]} r={fixed * m.unit} strokeWidth={1.4} strokeDasharray="2 5" style={NS} />}
    </g>
  );
}
