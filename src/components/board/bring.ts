"use client";

import { useMatch } from "../MatchContext";
import { onPage, newPlan, setPhases } from "@/lib/plan/edit";
import { planOfRound } from "@/lib/plan/fromRound";
import { loadMap } from "@/lib/plan/maps";
import { other, putUsual, usualAt } from "@/lib/plan/scout";
import type { AgentObj, Slot } from "@/lib/plan/types";
import type { Round } from "@/lib/playcall/model";
import type { AttDef } from "@/lib/playcall/reads";
import { useFrame } from "../playcall/PlaycallContext";
import { desk } from "./desk";

/** From any page onto the board: a recorded round, or a suggested answer to look at and change. */
export function useBring() {
  const { engine, map, side, go } = useFrame();
  const { them } = useMatch();
  const M = engine?.M;
  return {
    round: async (r: Round, t: number) => {
      if (!M || !map) return;
      const m = await loadMap(map);
      desk.bring({ map, plan: planOfRound(M, m, r, them ? { id: them.team.id, name: M.them.name } : undefined), t });
      go("/coach");
    },
    /** Our five at the suggested spots, theirs where they usually are in these rounds, the steps as notes. */
    answer: async (a: { name: string; rs: readonly Round[]; at: (name: string) => { u: number; v: number } | undefined; steps: readonly (readonly [number, string])[]; theirs?: AttDef }) => {
      if (!M || !map) return;
      const m = await loadMap(map);
      const us = (a.theirs ?? side) === "att" ? "def" : "atk";
      const five = (T: typeof M.us): Slot[] => T.lineup.map((name) => ({ name, agent: M.agentNow(T, name) })).filter((s) => s.agent);
      const ours = five(M.us);
      let p = newPlan(map, a.name, { us, from: "Counters", ...(them ? { against: { id: them.team.id, name: M.them.name } } : {}), rosters: us === "def" ? { def: ours, atk: five(M.them) } : { atk: ours, def: five(M.them) } });
      p = putUsual(p, p.pages[0].id, m, other(us), usualAt(M, m, a.rs, 20, M.them.lineup));
      let id = 100;
      const men = ours.flatMap((s): AgentObj[] => {
        const q = a.at(s.name!);
        if (!q) return [];
        const [x, y] = m.tf.boxToWorld([q.u * 1000, q.v * 1000]);
        return [{ kind: "agent", id: id++, team: us, agent: s.agent, name: s.name, x, y, yaw: m.tf.mapHeadingToYaw(us === "def" ? 180 : 0), moves: [], looks: [], basis: "placed" }];
      });
      p = onPage(p, p.pages[0].id, (g) =>
        setPhases(
          { ...g, objs: [...g.objs, ...men] },
          g.phases.map((f, i) => {
            const end = g.phases[i + 1]?.t ?? Infinity;
            const note = a.steps.filter(([t]) => t >= f.t && t < end).map(([, text]) => text);
            return note.length ? { ...f, note: note.join("\n") } : f;
          }),
        ),
      );
      desk.bring({ map, plan: p, t: 20 });
      go("/coach");
    },
  };
}
