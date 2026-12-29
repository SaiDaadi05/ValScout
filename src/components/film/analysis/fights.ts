import type { Engine } from "@/lib/playcall/engine";
import type { CastRow, Round } from "@/lib/playcall/model";
import { count, mean, median } from "@/lib/playcall/math";

/** A trade: the killer dies within this many seconds, the same window the app's numbers use. */
export const TRADE = 5;
/** A teammate counts as close within this many metres, as on the app's other pages. */
export const CLOSE = 20;

export type Range = "close" | "mid" | "long";
export const RANGE_NAME: Record<Range, string> = { close: "Under 12 m", mid: "12 to 25 m", long: "Over 25 m" };
export const rangeOf = (d: number): Range => (d < 12 ? "close" : d < 25 ? "mid" : "long");

/** One kill, seen from the scouted team. me is always their player, foe the other one, whoever died. */
export interface Duel {
  id: string;
  r: Round;
  /** place in the round's list of kills */
  i: number;
  t: number;
  /** their player got the kill */
  won: boolean;
  me: number;
  foe: number;
  player: string;
  rival: string;
  agent: string;
  rivalAgent: string;
  /** what the killer used */
  weapon: string;
  /** what each of the two held at the barrier drop. They may have changed it since */
  held: string;
  rivalHeld: string;
  /** metres between the two */
  dist: number;
  /** where their player stood, and the other one */
  from: { u: number; v: number };
  to: { u: number; v: number };
  /** halfway, for areas */
  u: number;
  v: number;
  zone: string;
  callout: string;
  /** callout their player stood on */
  spot: string;
  /** first kill of the round, before the plant */
  opening: boolean;
  afterPlant: boolean;
  /** players alive before it, theirs first */
  alive: [number, number];
  /** the kill that answered this one within 5 s, and the one this kill answered */
  answer: Duel | null;
  answers: Duel | null;
  /** nearest living teammate of their player at that moment, when both places are known */
  mate: { name: string; d: number } | null;
  /** abilities used in the 6 s before, within 20 m of the fight. An ability's place is where its user stood */
  before: { own: CastRow[]; foe: CastRow[] };
  /** they won the round */
  round: boolean;
}

/** Kills that follow each other within 5 s and 30 m. */
export interface Chain {
  id: string;
  r: Round;
  t: number;
  end: number;
  duels: Duel[];
  /** kills by them minus kills against them */
  net: number;
  zone: string;
}

export interface Record2 {
  k: number;
  n: number;
}
const tally = (L: Duel[]): Record2 => ({ k: L.filter((d) => d.won).length, n: L.length });

export function createFights(E: Engine) {
  const { M } = E;
  const memo = new Map<string, Duel[]>();

  /** Every kill of one of their rounds, in order. */
  function of(r: Round): Duel[] {
    const had = memo.get(r.id);
    if (had) return had;
    const first = M.fight(r);
    const casts = M.casts([r]);
    let own = 5;
    let foe = 5;
    const out: Duel[] = [];
    r.K.forEach((k, i) => {
      const won = k[1] < 5;
      // a player who kills a teammate or falls is no fight
      if (k[1] < 5 === k[2] < 5) {
        if (k[2] < 5) own--;
        else foe--;
        return;
      }
      const [me, other] = won ? [k[1], k[2]] : [k[2], k[1]];
      const [a, b] = [
        { u: k[4], v: k[5] },
        { u: k[6], v: k[7] },
      ];
      const [from, to] = won ? [a, b] : [b, a];
      const [u, v] = [(a.u + b.u) / 2, (a.v + b.v) / 2];
      const c = M.floor.calloutAt(u, v);
      let mate: Duel["mate"] = null;
      for (let j = 0; j < 5; j++) {
        if (j === me || !M.aliveAt(r, j, k[0] - 0.05)) continue;
        const p = M.at(r, j, k[0] - 0.05);
        if (!p || p.q > 1) continue;
        const d = M.meters(p, from);
        if (!mate || d < mate.d) mate = { name: r.pn[j], d };
      }
      const near = casts.filter((x) => x.t <= k[0] && x.t > k[0] - 6 && Math.min(M.meters(x, from), M.meters(x, to)) <= CLOSE);
      out.push({
        id: `${r.id}.${i}`, r, i, t: k[0], won, me, foe: other, player: r.pn[me], rival: r.pn[other], agent: r.ag[me], rivalAgent: r.ag[other],
        weapon: M.weapons[k[3]] ?? "", held: M.weapons[r.wp[me]] ?? "", rivalHeld: M.weapons[r.wp[other]] ?? "",
        dist: M.meters(a, b), from, to, u, v, zone: M.map.reg[c], callout: M.names[c], spot: M.names[M.floor.calloutAt(from.u, from.v)],
        opening: !!first && i === 0, afterPlant: r.pt !== null && k[0] >= r.pt, alive: [own, foe],
        answer: null, answers: null, mate, before: { own: near.filter((x) => x.own), foe: near.filter((x) => !x.own) }, round: !!r.w,
      });
      if (k[2] < 5) own--;
      else foe--;
    });
    for (const d of out) {
      // the killer of d dies within the window
      const x = out.find((q) => q.t > d.t && q.t - d.t <= TRADE && q.won !== d.won && (d.won ? q.me === d.me : q.foe === d.foe));
      if (x) {
        d.answer = x;
        x.answers = d;
      }
    }
    memo.set(r.id, out);
    return out;
  }

  const list = (rs: Round[]) => rs.flatMap(of);
  /** First kills of these rounds, one per round at most. */
  const openings = (rs: Round[]) => list(rs).filter((d) => d.opening);

  function chains(rs: Round[], gap = TRADE, reach = 30): Chain[] {
    return rs.flatMap((r) => {
      const out: Duel[][] = [];
      for (const d of of(r)) {
        const last = out[out.length - 1];
        const p = last?.[last.length - 1];
        if (p && d.t - p.t <= gap && M.meters(p, d) <= reach) last.push(d);
        else out.push([d]);
      }
      return out.map((duels, i) => ({
        id: `${r.id}~${i}`, r, t: duels[0].t, end: duels[duels.length - 1].t, duels, zone: duels[0].zone,
        net: duels.reduce((s, d) => s + (d.won ? 1 : -1), 0),
      }));
    });
  }

  /** Groups of duels with how many their players won, most fought first. */
  function group(L: Duel[], key: (d: Duel) => string | null | undefined): (Record2 & { key: string; duels: Duel[] })[] {
    const all = new Map<string, Duel[]>();
    for (const d of L) {
      const k = key(d);
      if (k) all.set(k, [...(all.get(k) ?? []), d]);
    }
    return [...all].map(([k, duels]) => ({ key: k, duels, ...tally(duels) })).sort((a, b) => b.n - a.n);
  }

  /** How often a death of theirs is answered, and how often a kill of theirs is. */
  function trades(L: Duel[]) {
    const deaths = L.filter((d) => !d.won);
    const kills = L.filter((d) => d.won);
    return {
      /** their deaths answered within 5 s */
      answered: { k: deaths.filter((d) => d.answer).length, n: deaths.length },
      /** their kills answered by the other side */
      punished: { k: kills.filter((d) => d.answer).length, n: kills.length },
      /** who answers for whom: [dead, avenger, times] */
      pairs: count(deaths.filter((d) => d.answer), (d) => `${d.player}|${d.answer!.player}`).map(([k, n]) => [...k.split("|"), n] as unknown as [string, string, number]),
      /** seconds to the answer */
      after: median(deaths.filter((d) => d.answer).map((d) => d.answer!.t - d.t)),
    };
  }

  /** Rounds in which one player got two or more kills. */
  function multi(rs: Round[], least = 2) {
    return rs.flatMap((r) => {
      const by = new Map<string, Duel[]>();
      for (const d of of(r)) if (d.won) by.set(d.player, [...(by.get(d.player) ?? []), d]);
      return [...by].filter(([, L]) => L.length >= least).map(([player, L]) => ({ player, r, duels: L, n: L.length }));
    });
  }

  /** What a round looks like after its first kill, by who got it. */
  function aftermath(rs: Round[]) {
    const side = (won: boolean) => {
      const L = openings(rs).filter((d) => d.won === won);
      const R = L.map((d) => d.r);
      const next = L.map((d) => of(d.r).find((q) => q.i > d.i)).filter((q): q is Duel => !!q);
      return {
        duels: L, rs: R, n: R.length, w: R.filter((r) => r.w).length, mix: M.mix(R),
        /** the next kill is theirs, and how long it takes */
        next: tally(next), wait: median(L.flatMap((d) => { const q = of(d.r).find((x) => x.i > d.i); return q ? [q.t - d.t] : []; })),
        plant: median(R.map((r) => r.pt)),
      };
    };
    const openers = openings(rs);
    return { won: side(true), lost: side(false), none: rs.length - openers.length };
  }

  /** Two players of theirs who fight within 5 s and 20 m of each other, and how those moments go. */
  function together(rs: Round[]) {
    const all = new Map<string, { a: string; b: string; rs: Set<Round>; k: number; n: number }>();
    for (const c of chains(rs, TRADE, CLOSE)) {
      const names = [...new Set(c.duels.map((d) => d.player))].sort();
      for (let i = 0; i < names.length; i++)
        for (let j = i + 1; j < names.length; j++) {
          const key = `${names[i]}|${names[j]}`;
          const x = all.get(key) ?? { a: names[i], b: names[j], rs: new Set<Round>(), k: 0, n: 0 };
          x.rs.add(c.r);
          x.n++;
          if (c.net > 0) x.k++;
          all.set(key, x);
        }
    }
    return [...all.values()].map((x) => ({ ...x, rs: [...x.rs] })).sort((p, q) => q.n - p.n);
  }

  /** Did the other three weapons classes matter: record by the weapon in the killer's hands. */
  const byWeapon = (L: Duel[]) => group(L, (d) => d.weapon || null);

  /** Shares that need several matches to mean something. */
  const summary = (L: Duel[]) => ({
    ...tally(L),
    dist: median(L.map((d) => d.dist)),
    alone: L.filter((d) => d.mate && d.mate.d > CLOSE).length,
    known: L.filter((d) => d.mate).length,
    helped: mean(L.map((d) => d.before.own.length)),
  });

  return { of, list, openings, chains, group, trades, multi, aftermath, together, byWeapon, summary, tally };
}
export type Fights = ReturnType<typeof createFights>;
