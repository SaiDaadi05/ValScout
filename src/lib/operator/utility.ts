import { count, median, quantile } from "../playcall/math.ts";
import type { CastRow, Model } from "../playcall/model.ts";
import { kindOf } from "../playcall/names.ts";
import { contrast, settle, type Contrast, type Trial } from "./evidence.ts";
import type { Holders, OpRound } from "./ownership.ts";
import { isCarried, isNew } from "./ownership.ts";
import type { Positions } from "./positions.ts";

/** What an ability is for, as a coach would sort it. */
export type Use = "vision" | "recon" | "watch" | "flash" | "stun" | "suppress" | "damage" | "deny" | "move" | "other";
export const USE_NAME: Record<Use, string> = {
  vision: "Vision denial",
  recon: "Recon",
  watch: "Watching an area",
  flash: "Flash",
  stun: "Stun",
  suppress: "Suppression",
  damage: "Damage",
  deny: "Area denial",
  move: "Movement",
  other: "Healing and ultimates",
};
export const USE_ORDER: Use[] = ["vision", "recon", "watch", "flash", "stun", "suppress", "damage", "deny", "move", "other"];
const USES: Partial<Record<Use, string[]>> = {
  watch: ["trapwire", "alarmbot", "spycam", "trademark", "sonic-sensor", "turret", "interceptor"],
  stun: ["fault-line", "relay-bolt", "special-delivery", "wingman", "rolling-thunder", "nova-pulse", "seekers"],
  suppress: ["zero-point", "null-cmd", "chokehold"],
  deny: ["snake-bite", "nanoswarm", "incendiary", "hot-hands", "mosh-pit", "gravnet", "barrier-mesh", "barrier-orb", "slow-orb", "storm-surge", "razorvine", "shear", "gravity-well", "blaze", "crosscut", "aftershock"],
  move: ["tailwind", "updraft", "high-gear", "gatecrash", "rendezvous", "blast-pack", "shrouded-step", "refract", "light-speed", "convergent-paths", "dimensional-drift", "from-the-shadows", "fast-lane", "reckoning"],
};
const USE_OF = new Map(Object.entries(USES).flatMap(([u, list]) => list.map((a) => [a, u as Use] as const)));
export function purposeOf(ability: string): Use {
  const own = USE_OF.get(ability);
  if (own) return own;
  const k = kindOf(ability);
  return k === "smoke" ? "vision" : k === "flash" ? "flash" : k === "info" ? "recon" : k === "damage" ? "damage" : "other";
}

/** How a cast stands to the Operator. Only "support" claims more than being close. */
export type Relation = "own" | "support" | "near" | "away";
export const RELATION_TEXT: Record<Relation, string> = {
  own: "Thrown by the Operator player",
  support: "Likely support: thrown within 20 m of the Operator, in the 6 seconds before the first contact or toward it",
  near: "Near the Operator: thrown within 20 m, with nothing that ties it to the fight",
  away: "Elsewhere on the map",
};
const NEAR = 20;

/** Which rounds a comparison looks at. "at:C": an Operator opens around C. "else:C": they have one, none around C. */
export type Condition = "any" | "op" | "none" | "one" | "two" | "new" | "carried" | `at:${string}` | `else:${string}` | `by:${string}`;

/** One ability in two groups of rounds. */
export interface UtilityRow {
  key: string;
  a: string;
  agent: string;
  use: Use;
  /** where the thrower stood, when the row is about one part of the map */
  z: string | null;
  c: Contrast;
  castsA: CastRow[];
  castsB: CastRow[];
  /** seconds of the first throw: quarter, half, three quarters */
  whenA: (number | null)[];
  whenB: (number | null)[];
  who: [string, number][];
}

export interface Moment {
  kind: "spot" | "cast" | "contact" | "leave";
  t: number;
  early: number;
  late: number;
  n: number;
  of: number;
  a?: string;
  who?: string;
  z?: string;
  relation?: Relation;
  casts?: CastRow[];
}

export function createUtility(M: Model, H: Holders, P: Positions) {
  /** Which rounds of a list a condition keeps. Rounds without inventories never count, on either side. */
  function group(os: OpRound[], cond: Condition): OpRound[] {
    const known = os.filter((o) => o.row);
    if (cond === "any") return known;
    if (cond === "none") return known.filter((o) => !o.start.length);
    const op = known.filter((o) => o.start.length);
    if (cond === "op") return op;
    if (cond === "one") return op.filter((o) => o.start.length === 1);
    if (cond === "two") return op.filter((o) => o.start.length > 1);
    if (cond === "new") return op.filter((o) => o.start.some(isNew));
    if (cond === "carried") return op.filter((o) => o.start.every(isCarried));
    const [kind, z] = [cond.slice(0, cond.indexOf(":")), cond.slice(cond.indexOf(":") + 1)];
    if (kind === "by") return op.filter((o) => o.start.some((c) => H.name(o, c) === z));
    return op.filter((o) => {
      const at = P.zones(o);
      return !!at && (kind === "at" ? at.includes(z) : !at.includes(z));
    });
  }
  /**
   * Two groups that can be compared: no round in both, and against rounds without an Operator only full buys count,
   * so that money does not pose as a habit.
   */
  function pair(os: OpRound[], a: Condition, b: Condition) {
    let A = group(os, a);
    let B = group(os, b);
    const fair = a === "none" || b === "none";
    if (fair) {
      A = A.filter((o) => o.r.b === 3);
      B = B.filter((o) => o.r.b === 3);
    }
    const both = new Set(A.filter((o) => B.includes(o)).map((o) => o.id));
    return { A: A.filter((o) => !both.has(o.id)), B: B.filter((o) => !both.has(o.id)), fair, both: both.size };
  }

  const relations = new Map<string, Relation>();
  function relation(o: OpRound, q: CastRow): Relation {
    const key = `${o.id}|${q.j}|${q.t}|${q.a}`;
    const had = relations.get(key);
    if (had) return had;
    let best: Relation = "away";
    for (const c of o.start) {
      if (q.j === c.j) {
        best = "own";
        break;
      }
      if (!H.holds(o, c, Math.max(0, q.t))) continue;
      const me = H.spot(o, c, Math.max(0, q.t));
      if (!me || M.meters(me, q) > NEAR) continue;
      const x = H.contact(o, c);
      const soon = !!x && q.t <= x.t + 0.5 && x.t - q.t <= 6;
      let toward = false;
      if (x?.to && q.deg !== null && q.t <= x.t) {
        const dir = (Math.atan2(x.to[1] - q.v, x.to[0] - q.u) * 180) / Math.PI;
        const off = Math.abs(((q.deg - dir + 540) % 360) - 180);
        toward = off <= 25 && x.t - q.t <= 15;
      }
      if (soon || toward) best = "support";
      else if (best === "away") best = "near";
    }
    relations.set(key, best);
    return best;
  }

  const has = (o: OpRound, agent: string) => o.r.ag.slice(0, 5).includes(agent);
  const trials = (os: OpRound[], hit: (o: OpRound) => boolean): Trial[] => os.map((o) => ({ g: o.g, hit: hit(o) }));

  /**
   * Every ability of the team in two groups of rounds: in how many it was thrown, when and by whom. An ability only counts
   * in rounds where its agent plays, so a change of lineup does not look like a change of habit.
   */
  function compare(A: OpRound[], B: OpRound[], from: number, to: number, keep: (q: CastRow, o: OpRound) => boolean = () => true): UtilityRow[] {
    const all = new Map<OpRound, CastRow[]>();
    for (const o of [...A, ...B]) {
      // before the barriers drop everything counts as set-up, so a span from 0 includes it
      all.set(o, M.casts([o.r], (q) => q.own && q.t >= (from <= 0 ? -45 : from) && q.t <= to && keep(q, o)));
    }
    const used = new Map<string, string>();
    for (const list of all.values()) for (const q of list) used.set(q.a, q.r.ag[q.j]);
    const rows: UtilityRow[] = [];
    for (const [a, agent] of used) {
      const [ea, eb] = [A.filter((o) => has(o, agent)), B.filter((o) => has(o, agent))];
      if (ea.length < 4 || eb.length < 4) continue;
      const of = (os: OpRound[], z: string | null) => os.flatMap((o) => all.get(o)!.filter((q) => q.a === a && (!z || M.floor.zoneAt(q.u, q.v) === z)));
      const make = (z: string | null): UtilityRow => {
        const [ca, cb] = [of(ea, z), of(eb, z)];
        const [ra, rb] = [new Set(ca.map((q) => q.r.id)), new Set(cb.map((q) => q.r.id))];
        const first = (cs: CastRow[]) => {
          const t = new Map<string, number>();
          for (const q of cs) t.set(q.r.id, Math.min(t.get(q.r.id) ?? Infinity, Math.max(0, q.t)));
          return [0.25, 0.5, 0.75].map((x) => quantile([...t.values()], x));
        };
        return {
          key: `${a}|${z ?? ""}`,
          a,
          agent,
          use: purposeOf(a),
          z,
          c: contrast(
            trials(ea, (o) => ra.has(o.id)),
            trials(eb, (o) => rb.has(o.id)),
          ),
          castsA: ca,
          castsB: cb,
          whenA: first(ca),
          whenB: first(cb),
          who: count(ca.length ? ca : cb, (q) => q.player),
        };
      };
      rows.push(make(null));
      for (const z of [...M.zones, ...M.sites.filter((s) => !M.zones.includes(s))]) {
        const row = make(z);
        if (row.castsA.length + row.castsB.length >= 4) rows.push(row);
      }
    }
    settle(rows);
    // one row per ability: the whole map, or the part of it that tells the groups apart better
    const best = new Map<string, UtilityRow>();
    for (const r of [...rows].sort((x, y) => x.c.p - y.c.p || (x.z ? 1 : 0) - (y.z ? 1 : 0))) if (!best.has(r.a)) best.set(r.a, r);
    return [...best.values()];
  }

  /** What usually happens in these rounds and when: the spot, the utility, the first contact, the move away. */
  function timeline(os: OpRound[], { to = 40, least = 0.35, max = 9 } = {}): Moment[] {
    const out: Moment[] = [];
    const push = (kind: Moment["kind"], ts: number[], of: number, more: Partial<Moment> = {}) => {
      if (!ts.length) return;
      out.push({ kind, t: median(ts)!, early: quantile(ts, 0.25)!, late: quantile(ts, 0.75)!, n: ts.length, of, ...more });
    };
    const lead = os.filter((o) => o.lead);
    const contacts = lead.flatMap((o) => {
      const x = H.contact(o, o.lead!);
      return x ? [{ o, x }] : [];
    });
    const settled = lead.flatMap((o) => {
      const end = P.opening(o, o.lead!);
      if (!end) return [];
      for (let t = 0; t <= end.t; t++) {
        const p = H.spot(o, o.lead!, t);
        if (p && M.meters(p, end) <= 5) return [t];
      }
      return [];
    });
    push("spot", settled, lead.length);
    push(
      "contact",
      contacts.map((q) => q.x.t),
      lead.length,
    );
    const left = lead.flatMap((o) => {
      const from = P.opening(o, o.lead!);
      if (!from) return [];
      const end = Math.min(H.endOf(o, o.lead!), 90);
      for (let t = Math.ceil(from.t); t <= end; t++) {
        const p = H.spot(o, o.lead!, t);
        const later = H.spot(o, o.lead!, Math.min(end, t + 3));
        if (p && later && M.meters(p, from) > 10 && M.meters(later, from) > 10) return [t];
      }
      return [];
    });
    push("leave", left, lead.length);
    const casts = M.casts(
      os.map((o) => o.r),
      (q) => q.own && q.t <= to,
    );
    const byRound = new Map(os.map((o) => [o.id, o]));
    for (const [a] of count(casts, (q) => q.a)) {
      const agent = M.abilityAgent(a);
      const own = os.filter((o) => has(o, agent));
      const first = new Map<string, CastRow>();
      for (const q of casts) if (q.a === a && (!first.has(q.r.id) || q.t < first.get(q.r.id)!.t)) first.set(q.r.id, q);
      const list = [...first.values()];
      if (list.length < Math.max(2, least * own.length)) continue;
      push(
        "cast",
        list.map((q) => Math.max(0, q.t)),
        own.length,
        {
          a,
          who: count(list, (q) => q.player)[0][0],
          z: count(list, (q) => M.floor.zoneAt(q.u, q.v))[0][0],
          relation: count(list, (q) => relation(byRound.get(q.r.id)!, q))[0][0] as Relation,
          casts: list,
        },
      );
    }
    const keep = out.filter((m) => m.kind !== "cast");
    const cast = out
      .filter((m) => m.kind === "cast")
      .sort((x, y) => (y.relation === "support" ? 0.3 : 0) + y.n / y.of - (x.relation === "support" ? 0.3 : 0) - x.n / x.of)
      .slice(0, Math.max(0, max - keep.length));
    return [...keep, ...cast].sort((x, y) => x.t - y.t);
  }

  /** Two abilities of two players that keep following each other near the Operator, with how often luck would do it. */
  function chains(os: OpRound[], { to = 40, within = 5 } = {}) {
    const byRound = new Map(os.map((o) => [o.id, o]));
    const first = new Map<string, Map<string, CastRow>>();
    for (const q of M.casts(
      os.map((o) => o.r),
      (x) => x.own && x.t >= 0 && x.t <= to && relation(byRound.get(x.r.id)!, x) !== "away",
    )) {
      const m = first.get(q.a) ?? new Map<string, CastRow>();
      if (!m.has(q.r.id)) m.set(q.r.id, q);
      first.set(q.a, m);
    }
    const out: { a: string; b: string; rounds: OpRound[]; of: number; gap: number; luck: number }[] = [];
    for (const [a, A] of first) {
      for (const [b, B] of first) {
        if (a === b) continue;
        const hits = [...A].filter(([id, q]) => {
          const x = B.get(id);
          return x && x.j !== q.j && x.t >= q.t && x.t - q.t <= within;
        });
        if (hits.length < 4) continue;
        // the same throws, dealt out over the other rounds
        let pairs = 0;
        let met = 0;
        for (const [i, q] of A) {
          for (const [k, x] of B) {
            if (i === k) continue;
            pairs++;
            if (x.t >= q.t && x.t - q.t <= within) met++;
          }
        }
        const luck = pairs ? (met / pairs) * [...A.keys()].filter((id) => B.has(id)).length : 0;
        if (hits.length <= 1.5 * luck) continue;
        out.push({ a, b, rounds: hits.map(([id]) => byRound.get(id)!), of: os.length, gap: median(hits.map(([id, q]) => B.get(id)!.t - q.t)) ?? 0, luck });
      }
    }
    return out.sort((x, y) => y.rounds.length - y.luck - (x.rounds.length - x.luck));
  }

  return { group, pair, relation, compare, timeline, chains, has, purposeOf };
}
export type Utility = ReturnType<typeof createUtility>;
