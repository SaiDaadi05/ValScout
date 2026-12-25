/** Two pages next to each other: the same clock for both, and what differs in numbers. */
import { abilitySpec } from "../abilityData.ts";
import { downAt, poseAt } from "./clock.ts";
import { type P, dist } from "./geo.ts";
import type { PlanMap } from "./maps.ts";
import { hides } from "./place.ts";
import type { AbilityObj, AgentObj, Page, Team } from "./types.ts";

export type Align = "plant" | "clock";
/** Seconds to add to the first page's clock to get the second's. */
export function shiftTo(a: Page, b: Page, by: Align): number {
  const [x, y] = [downAt(a), downAt(b)];
  return by === "plant" && x !== null && y !== null ? y - x : 0;
}

export interface Side2 {
  /** seconds after the barriers, null without a plant */
  down: number | null;
  /** attackers' utility in the 20 s before the spike is down */
  before: number;
  /** seconds from their first smoke or wall in that time to the spike */
  smoke: number | null;
  /** attackers and defenders close to the plant when it starts */
  atkNear: number | null;
  defNear: number | null;
  /** every piece of utility, each side */
  used: Record<Team, number>;
  /** first player out */
  first: { t: number; out: AgentObj; by: AgentObj | null } | null;
}
export const NEAR_M = 25;
const agents = (g: Page) => g.objs.filter((o): o is AgentObj => o.kind === "agent" && !o.hide);
export const usesOf = (g: Page) => g.objs.filter((o): o is AbilityObj => o.kind === "ability" && !o.hide).sort((a, b) => a.t - b.t);

export function numbersOf(g: Page, m: PlanMap): Side2 {
  const down = downAt(g);
  const uses = usesOf(g);
  const men = agents(g);
  const spot: P | null = g.plant ? m.tf.worldToBox([g.plant.x, g.plant.y]) : null;
  const before = down === null ? [] : uses.filter((o) => o.team === "atk" && o.t >= down - 20 && o.t < down);
  const cover = before.find((o) => {
    const s = abilitySpec(o.ability);
    return !!s && (hides(s) || s.category === "wall");
  });
  const near = (team: Team) => {
    if (!spot) return null;
    return men.filter((o) => {
      if (o.team !== team) return false;
      const q = poseAt(o, m, g.plant!.t);
      return !q.dead && dist(q.p, spot) / m.unit <= NEAR_M;
    }).length;
  };
  const out = men.filter((o) => o.out !== undefined).sort((a, b) => a.out! - b.out!)[0];
  return {
    down,
    before: before.length,
    smoke: cover && down !== null ? down - cover.t : null,
    atkNear: near("atk"),
    defNear: near("def"),
    used: { atk: uses.filter((o) => o.team === "atk").length, def: uses.filter((o) => o.team === "def").length },
    first: out ? { t: out.out!, out, by: men.find((o) => o.id === out.outBy) ?? null } : null,
  };
}

export interface Event2 {
  t: number;
  what: "out" | "use";
  team: Team;
  who: AgentObj | null;
  by: AgentObj | null;
  use?: AbilityObj;
}
/** Kills and utility after a second, in order. */
export function eventsAfter(g: Page, from: number): Event2[] {
  const men = agents(g);
  const id = (i?: number) => men.find((o) => o.id === i) ?? null;
  const out: Event2[] = [];
  for (const o of men) if (o.out !== undefined && o.out >= from) out.push({ t: o.out, what: "out", team: o.team, who: o, by: id(o.outBy) });
  for (const o of usesOf(g)) if (o.t >= from) out.push({ t: o.t, what: "use", team: o.team, who: id(o.by) ?? men.find((x) => x.team === o.team && x.agent === o.agent) ?? null, by: null, use: o });
  return out.sort((a, b) => a.t - b.t);
}

/** Everything from one second on happens earlier or later: phases, runs, utility, the plant. */
export function moveFrom(g: Page, from: number, by: number): Page {
  const s = (t: number) => (t >= from - 0.01 ? Math.round((t + by) * 10) / 10 : t);
  return {
    ...g,
    end: g.plant ? Math.max(g.end, g.end + by) : g.end,
    phases: g.phases.map((p) => ({ ...p, t: s(p.t) })),
    plant: g.plant && { ...g.plant, t: s(g.plant.t) },
    objs: g.objs.map((o) =>
      o.kind === "ability"
        ? { ...o, t: s(o.t) }
        : o.kind === "agent"
          ? { ...o, moves: o.moves.map((v) => ({ ...v, t: s(v.t) })), looks: o.looks.map(([at, yaw]): [number, number] => [s(at), yaw]), ...(o.out !== undefined ? { out: s(o.out) } : {}) }
          : o,
    ),
  };
}
