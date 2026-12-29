"use client";

import { type CSSProperties, type ReactNode, useId, useMemo } from "react";
import type { P } from "@/lib/plan/geo";
import type { PlanMap } from "@/lib/plan/maps";
import type { Page, Plan } from "@/lib/plan/types";
import { type Inset, type View, fit, matrix } from "@/lib/plan/view";
import type { Shown } from "./desk";
import { Callouts, MapBase, MapLines, SiteNames } from "./MapArt";
import { PlanScene } from "./Scene";

export const STILL: Shown = { callouts: false, names: true, cones: false, ranges: true, runs: true, agents: true, utility: true, drawings: true, usual: false, all: false };
const HOME: Omit<View, "w" | "h"> = { x: 500, y: 500, z: 1, turn: 0, whole: true };
export const fitted = (m: PlanMap, w: number, h: number, pad: Inset, turn = 0, pts?: P[]): View => fit({ ...HOME, w, h, turn }, pts ?? m.floor.flat(), pad);

/** The same drawing as on the board, without anything to touch: for lists, comparing, presenting and pictures. */
export function Still({ m, plan, page, t, view, show = STILL, r = 15, names = true, callouts = false, plan2, under, over, style, label, strength, light = 1, walls = 1, text = 1 }: { m: PlanMap; plan: Plan; page: Page; t: number; view: View; show?: Shown; r?: number; names?: boolean; callouts?: boolean; /** a second plan on the same map */ plan2?: { plan: Plan; page: Page; t: number; dim: number }; under?: ReactNode; over?: ReactNode; style?: CSSProperties; label?: string; strength?: number; light?: number; walls?: number; text?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = useMemo(() => ({ transform: matrix(view), style: { "--k": 1 / view.z, "--r": `${-view.turn}deg` } as CSSProperties }), [view]);
  return (
    <svg width={view.w} height={view.h} viewBox={`0 0 ${view.w} ${view.h}`} role="img" aria-label={label ?? `${plan.name} on ${plan.map}`} style={{ display: "block", overflow: "hidden", ...style }}>
      <g {...g}>
        <MapBase m={m} id={id} light={light} />
        {under}
        <MapLines m={m} marks={r > 9} walls={walls} />
        <SiteNames m={m} size={(r < 10 ? 0.75 : 1) * text} />
        {callouts && <Callouts m={m} zoom={view.z} size={text} />}
        {plan2 && <PlanScene plan={plan2.plan} page={plan2.page} m={m} t={plan2.t} zoom={view.z} turn={view.turn} show={show} names={names} r={r} id={id} dim={plan2.dim} />}
        <PlanScene plan={plan} page={page} m={m} t={t} zoom={view.z} turn={view.turn} show={show} names={names} r={r} id={id} strength={strength} />
        {over}
      </g>
    </svg>
  );
}

/** The second that says most about a page: the spike going down, else the busiest phase. */
export function bestTime(page: Page): number {
  if (page.plant) return page.plant.t;
  const times = [...page.objs.flatMap((o) => (o.kind === "ability" ? [o.t + 0.5] : [])), ...page.phases.map((p) => p.t)].filter((t) => t >= page.start && t <= page.end);
  let best = page.start;
  let most = -1;
  for (const t of times) {
    const n = page.objs.reduce((s, o) => s + (o.kind === "ability" && Math.abs(o.t - t) < 8 ? 1 : o.kind === "agent" && o.moves.some((v) => Math.abs(v.t - t) < 6) ? 0.5 : 0), 0);
    if (n > most) [most, best] = [n, t];
  }
  return best;
}
