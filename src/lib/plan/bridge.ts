/** From the flat list that Ask AI draws and older saves hold to a plan. */
import type { BoardState } from "../board.ts";
import { newPage, newPlan } from "./edit.ts";
import type { LineObj, Obj, Plan } from "./types.ts";

export function boardToPlan(b: BoardState, map: string, name: string): Plan {
  let id = b.items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
  const agents = b.items.filter((i) => i.kind === "agent");
  const objs: Obj[] = [
    ...b.strokes.filter((s) => s.pts.length > 1).map((s): LineObj => ({ kind: "line", id: id++, made: "pen", pts: s.pts, color: s.c, width: 3, dash: 0, alpha: 1 })),
    ...b.items.flatMap((i): Obj[] =>
      i.kind === "agent"
        ? [{ kind: "agent", id: i.id, team: i.team, agent: i.agent, x: i.x, y: i.y, yaw: i.yaw, cone: i.vision || undefined, moves: [], looks: [], basis: "placed" }]
        : i.ability
          ? [{ kind: "ability", id: i.id, team: i.team, agent: i.agent, ability: i.ability, x: i.x, y: i.y, yaw: i.yaw, t: 0, dur: null, by: agents.find((a) => a.team === i.team && a.agent === i.agent)?.id, basis: "placed" }]
          : [],
    ),
  ];
  return newPlan(map, name, {
    us: b.us,
    rosters: { atk: b.rosters.atk.map((agent) => ({ agent })), def: b.rosters.def.map((agent) => ({ agent })) },
    pages: [newPage("Plan", { objs })],
  });
}
