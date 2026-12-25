"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { abilitySpec } from "@/lib/abilityData";
import { resolveCast } from "@/lib/abilityGeometry";
import type { Armed as Armed3 } from "@/lib/board";
import { useIcons } from "@/lib/icons";
import { pageToBoard } from "@/lib/plan/bridge";
import { lifeOf, stageAt } from "@/lib/plan/clock";
import { nudge } from "@/lib/plan/edit";
import type { Obj } from "@/lib/plan/types";
import { useMapMeta } from "@/lib/useData";
import { type Armed, desk } from "./desk";
import { colorOf } from "./marks";
import { useStore } from "./store";

const Board3D = dynamic(() => import("../board/Board3D"), { ssr: false, loading: () => <div className="b2-wait">Loading the 3D view</div> });

const armedOf = (a: Armed3): Armed => ({ kind: a.kind, team: a.team, agent: a.agent, ability: a.ability });
/** The open page in 3D: same plan, same clock, same undo. */
export function View3D({ map }: { map: string }) {
  const doc = useStore(desk.doc, (d) => d);
  const ui = useStore(desk.ui, (u) => u);
  const t = useStore(desk.clock, (c) => Math.round(c.t * 20) / 20);
  const turn = useStore(desk.view, (v) => v.turn);
  const icons = useIcons();
  const { data: meta, error } = useMapMeta(map);
  const plan = doc?.hist.now;
  const page = plan && (plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0]);
  const m = doc?.m;
  const state = useMemo(() => {
    if (!plan || !page || !m) return null;
    const shown = (o: Obj) => {
      if (o.kind === "agent") return ui.show.agents && (o.out === undefined || t < o.out);
      if (o.kind !== "ability") return ui.show.drawings;
      // of a recorded throw only the thrower's spot is known: a full area there would be wrong
      if (!ui.show.utility || o.thrown) return false;
      const stage = stageAt(lifeOf(o, abilitySpec(o.ability)), t);
      return ui.show.all || ui.sel.has(o.id) || stage === "on" || stage === "forming";
    };
    return pageToBoard(plan, page, m, t, shown, ui.show.cones);
  }, [plan, page, m, t, ui.show, ui.sel]);
  if (!plan || !page || !m || !state) return null;
  if (!meta) return <div className="b2-wait">{error ? "3D needs the map files from the data build" : "Loading the 3D view"}</div>;
  const caster = (a: { team: "atk" | "def"; agent: string }) => state.items.find((i) => i.kind === "agent" && i.team === a.team && i.agent === a.agent) ?? null;
  return (
    <div className="b2-3d" data-testid="board-3d">
      <div>
        <Board3D
          map={map}
          tf={m.tf}
          meta={meta}
          state={state}
          selected={ui.sel.size === 1 ? [...ui.sel][0] : null}
          armed={ui.armed && { kind: ui.armed.kind, team: ui.armed.team, agent: ui.armed.agent, ability: ui.armed.ability }}
          tool={ui.tool === "pen" ? "pen" : ui.tool === "eye" ? "sight" : "move"}
          hold={ui.held}
          penColor={ui.pen.color}
          mapTurn={turn}
          colorOf={(team) => colorOf(team, plan)}
          agentIcon={(a) => icons.agent(a)}
          abilityIcon={(a) => icons.ability(a)?.src ?? null}
          resolve={(a, at) => {
            const spec = a.kind === "ability" ? abilitySpec(a.ability) : null;
            const by = caster(a);
            return spec ? resolveCast(spec, by ? { x: by.x, y: by.y, yaw: by.yaw } : null, at, desk.facing(a.team)).place : { x: at[0], y: at[1], yaw: desk.facing(a.team) };
          }}
          casterFor={caster}
          onSelect={(id) => (id === null ? desk.drop() : desk.pick([id]))}
          onPlace={(a, at, lift, yaw) => desk.put1(armedOf(a), at, false, { lift, yaw })}
          onMove={(id, at, lift, yaw) => desk.set([id], (o) => (o.kind === "agent" ? nudge(o, m, desk.t, at, lift) : o.kind === "ability" ? { ...o, x: at[0], y: at[1], lift, yaw: yaw ?? o.yaw } : o), `move3${id}`)}
          onYaw={(id, yaw) => desk.set([id], (o) => ("yaw" in o ? { ...o, yaw } : o), `yaw3${id}`)}
          onStrokeStart={(at) => desk.add((id) => ({ kind: "line", id, made: "pen", pts: [at], color: ui.pen.color, width: ui.pen.width, dash: ui.pen.dash, alpha: ui.pen.alpha }), { pick: false })}
          onStrokeAdd={(at) => {
            const last = desk.objs.findLast((o) => o.kind === "line" && o.made === "pen");
            if (last) desk.set([last.id], (o) => (o.kind === "line" ? { ...o, pts: [...o.pts, at] } : o), `ink${last.id}`);
          }}
          onDisarm={() => desk.arm(null)}
          onUnavailable={(why) => {
            desk.ui.patch({ view3d: false, no3d: why, tool: "select" });
            desk.say(why);
          }}
        />
      </div>
    </div>
  );
}
