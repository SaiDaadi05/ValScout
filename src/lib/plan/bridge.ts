/** Between a page of a plan and the flat list the 3D view, Ask AI and older saves use. */
import type { BoardState, Item, Stroke } from "../board.ts";
import { worldAt } from "./clock.ts";
import { newPage, newPlan } from "./edit.ts";
import type { PlanMap } from "./maps.ts";
import type { LineObj, Obj, Page, Plan } from "./types.ts";

export function boardToPlan(b: BoardState, map: string, name: string): Plan {
  let id = b.items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
  const agents = b.items.filter((i) => i.kind === "agent");
  const objs: Obj[] = [
    ...b.strokes.filter((s) => s.pts.length > 1).map((s): LineObj => ({ kind: "line", id: id++, made: "pen", pts: s.pts, color: s.c, width: 3, dash: 0, alpha: 1 })),
    ...b.items.flatMap((i): Obj[] =>
      i.kind === "agent"
        ? [{ kind: "agent", id: i.id, team: i.team, agent: i.agent, x: i.x, y: i.y, yaw: i.yaw, lift: i.lift, cone: i.vision || undefined, moves: [], looks: [], basis: "placed" }]
        : i.ability
          ? [{ kind: "ability", id: i.id, team: i.team, agent: i.agent, ability: i.ability, x: i.x, y: i.y, yaw: i.yaw, lift: i.lift, t: 0, dur: null, by: agents.find((a) => a.team === i.team && a.agent === i.agent)?.id, basis: "placed" }]
          : [],
    ),
  ];
  return newPlan(map, name, {
    us: b.us,
    rosters: { atk: b.rosters.atk.map((agent) => ({ agent })), def: b.rosters.def.map((agent) => ({ agent })) },
    pages: [newPage("Plan", { objs })],
  });
}

/** The page at a second, as the 3D view draws it: everyone at their spot, utility that is up. */
export function pageToBoard(p: Plan, g: Page, m: PlanMap, t: number, shown: (o: Obj) => boolean, cones = false): BoardState {
  const items: Item[] = [];
  const strokes: Stroke[] = [];
  for (const o of g.objs) {
    if (o.hide || !shown(o)) continue;
    if (o.kind === "agent") {
      const w = worldAt(o, m, t);
      const moved = Math.hypot(w.x - o.x, w.y - o.y) > 1;
      items.push({ id: o.id, kind: "agent", team: o.team, agent: o.agent, ...w, vision: !!o.cone || (cones && o.team === p.us), ...(o.lift && !moved ? { lift: o.lift } : {}) });
    } else if (o.kind === "ability") items.push({ id: o.id, kind: "ability", team: o.team, agent: o.agent, ability: o.ability, x: o.x, y: o.y, yaw: o.yaw, vision: true, ...(o.lift ? { lift: o.lift } : {}) });
    else if (o.kind === "line") strokes.push({ c: o.color, pts: o.closed ? [...o.pts, o.pts[0]] : o.pts });
  }
  return { v: 2, items, strokes, rosters: { atk: p.rosters.atk.map((s) => s.agent), def: p.rosters.def.map((s) => s.agent) }, us: p.us };
}
