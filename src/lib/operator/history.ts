import { ledgerOf, type Before } from "./ledger.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import { halfOf } from "./ledger.ts";

/** The round before, with where the Operator was the last time they had one this half. */
export interface Past extends Before {
  last: { zone: string | null; callout: number; kills: number; died: boolean; won: boolean } | null;
}
const NOTHING: Past = { pistol: false, won: null, streak: 0, saved: null, lost: null, main: null, top: null, team: null, timeout: false, last: null };

/** The history of every round on the map, worked out match by match. */
export function createHistory(H: Holders, P: Positions, main: string | null) {
  const out = new Map<string, Past>();
  const games = new Map<number, OpRound[]>();
  for (const o of H.all) if (o.game) games.set(o.g, [...(games.get(o.g) ?? []), o]);
  for (const [g, list] of games) {
    const past = new Map(ledgerOf(list[0].game!, g, main).map((e) => [e.row.rn, e.before]));
    let last: Past["last"] = null;
    let half = 0;
    for (const o of [...list].sort((a, b) => a.r.rn - b.r.rn)) {
      if (halfOf(o.r.rn) !== half) last = null;
      half = halfOf(o.r.rn);
      out.set(o.id, { ...(past.get(o.r.rn) ?? { ...NOTHING, pistol: o.r.rn === 1 || o.r.rn === 13 }), last });
      if (o.lead)
        last = {
          zone: P.openingZone(o, o.lead),
          callout: P.openingCallout(o, o.lead),
          kills: H.shotsOf(o, o.lead).filter((s) => s.killed).length,
          died: o.lead.end === "died",
          won: o.r.w === 1,
        };
    }
  }
  return (o: OpRound): Past => out.get(o.id) ?? NOTHING;
}
export type History = ReturnType<typeof createHistory>;
