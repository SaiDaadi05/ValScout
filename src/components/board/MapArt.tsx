"use client";

import { memo, useMemo, type CSSProperties } from "react";
import { path, type P } from "@/lib/plan/geo";
import { type PlanMap, pairs } from "@/lib/plan/maps";
import type { View } from "@/lib/plan/view";
import { Store, useStore } from "./store";

/** Lines keep their width on screen at any zoom. */
export const NS = { vectorEffect: "non-scaling-stroke" } as const;
/** At a spot on the map, upright and the same size on screen whatever the zoom and turn. --k and --r come from the map layer. */
export const pin = (p: P, extra = ""): CSSProperties => ({ transform: `translate(${p[0]}px, ${p[1]}px) rotate(var(--r)) scale(var(--k))${extra}` });
/** The same, but turning with the map. */
export const pinTurned = (p: P, deg: number, extra = ""): CSSProperties => ({ transform: `translate(${p[0]}px, ${p[1]}px) rotate(${deg}deg) scale(var(--k))${extra}` });

export const INKED = "#C9D7EC";
export const floorClip = (key: string, id = "") => `floor-${key}${id}`;

/** The floor, boxes and sites. */
export const MapBase = memo(function MapBase({ m, light = 1, id = "" }: { m: PlanMap; light?: number; id?: string }) {
  const d = useMemo(() => ({ floor: m.floor.map((p) => path(p, true)).join(""), boxes: m.file.boxes.map((b) => path(pairs(b), true)).join("") }), [m]);
  const clip = `url(#${floorClip(m.key, id)})`;
  return (
    <g style={light === 1 ? undefined : { filter: `brightness(${light})` }}>
      <clipPath id={floorClip(m.key, id)}>
        <path d={d.floor} clipRule="evenodd" />
      </clipPath>
      <path d={d.floor} fill="#13213A" fillRule="evenodd" />
      <g clipPath={clip}>{m.file.sites.map((s) => s.box && <rect key={s.name} x={s.box[0] * 1000} y={s.box[1] * 1000} width={(s.box[2] - s.box[0]) * 1000} height={(s.box[3] - s.box[1]) * 1000} fill="#4C76B8" opacity={0.2} />)}</g>
      <path d={d.boxes} fill="#2A4468" clipPath={clip} />
    </g>
  );
});

/** Walls, ledges, doors and orbs, drawn over the areas so the map stays readable under them. */
export const MapLines = memo(function MapLines({ m, walls = 1, marks = true }: { m: PlanMap; walls?: number; marks?: boolean }) {
  const d = useMemo(
    () => ({
      floor: m.floor.map((p) => path(p, true)).join(""),
      lines: m.file.lines.map((p) => path(pairs(p))).join(""),
      walls: m.file.walls.map((p) => path(pairs(p))).join(""),
      boxes: m.file.boxes.map((b) => path(pairs(b), true)).join(""),
    }),
    [m],
  );
  const spot = (o: { u: number; v: number }): P => [o.u * 1000, o.v * 1000];
  return (
    <g fill="none" strokeLinejoin="round" pointerEvents="none">
      <path d={d.boxes} stroke="#3F5F8C" strokeWidth={walls} style={NS} />
      <path d={d.lines} stroke="#56759F" strokeWidth={walls} style={NS} />
      <path d={d.walls} stroke="#8FAFDA" strokeWidth={1.7 * walls} style={NS} />
      <path d={d.floor} stroke="#8FAFDA" strokeWidth={1.7 * walls} style={NS} />
      {marks &&
        m.file.doors.map((o, i) => (
          <g key={`d${i}`} style={pin(spot(o))}>
            <path d="M0 -4.6L4.6 0L0 4.6L-4.6 0Z" fill="#13213A" stroke="#8FAFDA" strokeWidth={1.2}>
              <title>{o.name}</title>
            </path>
          </g>
        ))}
      {marks &&
        m.file.orbs.map((o, i) => (
          <g key={`o${i}`} style={pin(spot(o))} opacity={0.9}>
            <circle r={5} stroke={INKED} strokeWidth={1.2} />
            <circle r={1.9} fill={INKED} />
          </g>
        ))}
    </g>
  );
});

const short = (n: string) => n.replace(/^Attacker (Side )?Spawn$/, "Attackers").replace(/^Defender (Side )?Spawn$/, "Defenders").replace(/^(Attacker|Defender) Side /, "");
/**
 * Callout names. Where two would overlap at this zoom the less important one waits until there is
 * room, and names make way for players standing on them.
 */
export const Callouts = memo(function Callouts({ m, zoom, size = 1, avoid = "" }: { m: PlanMap; zoom: number; size?: number; avoid?: string }) {
  const shown = useMemo(() => {
    const k = 1 / zoom;
    const busy = avoid ? avoid.split(";").map((s) => s.split(",").map(Number)) : [];
    const list = m.file.callouts
      .filter((c) => !/^[ABC] Site$/.test(c.name))
      .map((c) => ({ name: short(c.name), x: c.u * 1000, y: c.v * 1000, w: (short(c.name).length * 5.9 + 6) * size, main: /Spawn|Main|Link|Lobby|Mid|Garage|Long|Short/.test(c.name) }))
      .sort((a, b) => +b.main - +a.main || a.name.length - b.name.length);
    const out: typeof list = [];
    for (const c of list) {
      if (busy.some(([x, y]) => Math.abs(x - c.x) < (c.w / 2 + 16) * k && y - c.y < 24 * k && c.y - y < 38 * k)) continue;
      if (out.some((o) => Math.abs(o.x - c.x) < ((o.w + c.w) / 2) * k && Math.abs(o.y - c.y) < 15 * size * k)) continue;
      out.push(c);
    }
    return out;
  }, [m, zoom, size, avoid]);
  return (
    <g pointerEvents="none" fontWeight={560} fontSize={10.8 * size} textAnchor="middle" fill="#8FA6C6" stroke="#0C1628" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">
      {shown.map((c) => (
        <text key={`${c.name}${c.x}`} style={pin([c.x, c.y])} dy="0.35em">
          {c.name}
        </text>
      ))}
    </g>
  );
});
export const SiteNames = memo(function SiteNames({ m, size = 1 }: { m: PlanMap; size?: number }) {
  return (
    <g pointerEvents="none" fontWeight={800} fontSize={18 * size} fill={INKED} opacity={0.85} stroke="#13213A" strokeWidth={3} paintOrder="stroke">
      {m.file.sites.map((s) => (
        <text key={s.name} style={pin([(s.box?.[0] ?? s.u - 0.03) * 1000, (s.box?.[1] ?? s.v - 0.03) * 1000])} x={7} y={19}>
          {s.name}
        </text>
      ))}
    </g>
  );
});

/** Zoom in steps, so names are only laid out again when it matters. */
export const useZoomStep = (view: Store<View>) => useStore(view, (v) => 1.12 ** Math.round(Math.log(v.z) / Math.log(1.12)));
