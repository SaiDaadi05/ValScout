"use client";

import { useMemo, useState } from "react";
import { onlyThem, planOfRound, takeOver } from "@/lib/plan/fromRound";
import { loadMap } from "@/lib/plan/maps";
import type { Plan } from "@/lib/plan/types";
import type { Model, Round } from "@/lib/playcall/model";
import { clock } from "@/lib/playcall/math";
import { cx } from "../playcall/kit";
import { useFrame } from "../playcall/PlaycallContext";
import { desk } from "./desk";

/** How a round went, in one line. */
export const resultOf = (M: Model, r: Round) => {
  const foe = r.T.games[r.g].opp;
  const winner = r.w ? r.T.name : foe;
  const plant = r.site && r.pt !== null ? `, spike down on ${r.site} at ${clock(r.pt)}` : ", no plant";
  void M;
  return `${winner} won${plant}`;
};

/** Puts a recorded round on the board as a plan of its own. */
export async function openRound(M: Model, r: Round, rival?: { id: string; name: string }, t?: number) {
  const m = await loadMap(desk.doc.get()?.map ?? "");
  const had = desk.plans().find((p) => p.round === r.id && p.from === planOfRound(M, m, r, rival).from);
  if (had) desk.openPlan(had.id);
  else desk.addPlan(planOfRound(M, m, r, rival));
  desk.ui.patch({ over: null, tab: "clock" });
  if (t !== undefined) desk.seek(t);
}

/** Says that a plan is a recorded round and offers the ways to use it. */
export function RoundCard({ plan }: { plan: Plan }) {
  const { engine, map } = useFrame();
  const doc = desk.doc.get();
  if (!plan.round) return null;
  const M = engine && map === doc?.map ? engine.M : null;
  const r = M?.byId(plan.round);
  // ids count rounds of the loaded match data, so check it is still the same round
  const same = r && M && `${r.T.name} v ${M.roundName(r)}` === plan.from ? r : null;
  const them = plan.against?.name ?? "them";
  return (
    <div className="b2-card b2-round" data-testid="round-card">
      <div className="b2-title">
        <span>
          <b>{plan.from}</b>
          <em>{same && M ? resultOf(M, same) : "From a recorded round"}</em>
        </span>
      </div>
      <div className="b2-acts">
        {plan.guest && (
          <button className="b2-btn" data-tip={`Our five play ${plan.guest}'s side of this round`} onClick={() => { desk.keep("The round as it was"); desk.plan((p) => ({ ...takeOver(p, desk.fives.us), name: `Like ${plan.guest}`, round: undefined })); desk.say(`This is our plan now. ${plan.guest}'s side is ours`, true); }}>
            Make it our plan
          </button>
        )}
        <button className={cx("b2-btn", plan.guest && "b2-lite")} data-tip={`Takes everyone else off the map, so you can build the answer`} onClick={() => { desk.keep("The round as it was"); desk.plan((p) => ({ ...onlyThem(p, desk.fives.us), name: `Against ${them}, ${p.name}`, round: undefined })); desk.say(`Only ${them} are left. Put your five in`, true); }}>
          Keep only {them}
        </button>
      </div>
      <p className="b2-fine">Dashed ring: spot worked out between two records. Utility sits where it was thrown from, because the data has no landing spots.</p>
    </div>
  );
}

/** All recorded rounds of the opponent on this map, to pick one for the board. */
export function useRoundList() {
  const { engine, map } = useFrame();
  const [side, setSide] = useState<0 | 1>(desk.doc.get()?.hist.now.us === "atk" ? 1 : 0);
  const [site, setSite] = useState<string>("all");
  const [game, setGame] = useState<string>("all");
  const M = engine && map === desk.doc.get()?.map ? engine.M : null;
  const rs = useMemo(() => {
    if (!M) return [];
    return M.them.r.filter((r) => r.s === side && (site === "all" || (site === "none" ? !r.site : r.site === site)) && (game === "all" || r.g === +game)).reverse();
  }, [M, side, site, game]);
  return { M, rs, side, setSide, site, setSite, game, setGame };
}
