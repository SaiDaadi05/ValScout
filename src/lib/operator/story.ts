import { title } from "../format.ts";
import type { CastRow, Model } from "../playcall/model.ts";
import { abilityName } from "../playcall/names.ts";
import type { Holders, OpRound } from "./ownership.ts";
import { HOW_NAME } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Relation, Utility } from "./utility.ts";

/** One thing that happened to an Operator in one round. */
export interface Beat {
  t: number;
  kind: "place" | "hit" | "kill" | "hurt" | "dies" | "leaves" | "gets" | "drops" | "plant" | "defuse";
  text: string;
  /** a short word for the jump list */
  label: string;
  /** slot of the player it is about */
  j: number | null;
}

/** One round told by its Operator, for the replay and its clock. */
export function createStory(M: Model, H: Holders, P: Positions, U: Utility) {
  const kept = new Map<string, Beat[]>();
  function beats(o: OpRound): Beat[] {
    const had = kept.get(o.id);
    if (had) return had;
    const r = o.r;
    const out: Beat[] = [];
    const say = (p: { u: number; v: number } | null) => (p ? H.place(H.callout(p)) : "a spot the feed does not show");
    for (const c of o.own) {
      const name = r.pn[c.j];
      const open = P.opening(o, c);
      if (open) {
        out.push({ t: open.t, kind: "place", label: "Opens", text: `${name} opens ${say(open)}`, j: c.j });
        const end = Math.min(H.endOf(o, c), 95);
        for (let t = Math.ceil(open.t) + 1; t <= end; t++) {
          const p = H.spot(o, c, t);
          const later = H.spot(o, c, Math.min(end, t + 3));
          if (!p || !later || M.meters(p, open) <= 10 || M.meters(later, open) <= 10) continue;
          out.push({ t, kind: "leaves", label: "Moves off", text: `${name} leaves ${say(open)}`, j: c.j });
          break;
        }
      }
      if (c.from > 0) out.push({ t: c.from, kind: "gets", label: "Picks it up", text: `${name}: ${HOW_NAME[c.how].toLowerCase()}${c.by !== null && c.by >= 0 ? `, from ${r.pn[c.by]}` : ""}`, j: c.j });
      if (c.to !== null && c.end === "left") out.push({ t: c.to, kind: "drops", label: "Puts it down", text: `${name} no longer has it`, j: c.j });
      if (c.to !== null && c.end === "died") {
        const k = r.K.find((x) => x[2] === c.j);
        out.push({ t: k?.[0] ?? c.to, kind: "dies", label: "Dies", text: `${name} dies${k ? ` to ${r.pn[k[1]]}, ${title(M.weapons[k[3]] ?? "") || "ability"}` : ""}`, j: c.j });
      }
      for (const s of H.shotsOf(o, c)) out.push({ t: s.t, kind: s.killed ? "kill" : "hit", label: s.killed ? "Operator kill" : "Operator hit", text: `${name} ${s.killed ? "kills" : `hits for ${s.damage}`} ${r.pn[s.at]}`, j: c.j });
    }
    for (const c of o.foe) if (c.from > 0 && c.how === "enemy") out.push({ t: c.from, kind: "gets", label: "Lost to them", text: `${r.pn[c.j]} picks up their Operator`, j: c.j });
    if (r.pt !== null) out.push({ t: r.pt, kind: "plant", label: `Plant ${r.site ?? ""}`.trim(), text: "Spike down", j: null });
    if (r.df !== null) out.push({ t: r.df, kind: "defuse", label: "Defuse", text: "Spike defused", j: null });
    out.sort((a, b) => a.t - b.t);
    kept.set(o.id, out);
    return out;
  }

  /** Everything the team threw, with how each throw stands to the Operator. */
  const throws = (o: OpRound, to = 140): { q: CastRow; relation: Relation; tip: string }[] =>
    M.casts([o.r], (q) => q.own && q.t <= to).map((q) => ({ q, relation: U.relation(o, q), tip: `${abilityName(q.a)}, ${q.player}` }));

  return { beats, throws };
}
export type Story = ReturnType<typeof createStory>;
