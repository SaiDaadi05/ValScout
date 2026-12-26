import { count, mean, median } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import { abilityName, inZone } from "../playcall/names.ts";
import { contrast, levelOfRounds, share, type Contrast, type Level, type Share } from "./evidence.ts";
import type { Movement, Outcome } from "./movement.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Structure } from "./structure.ts";
import type { Utility } from "./utility.ts";

/** A way of playing the Operator that keeps coming back: the same spot, the same people around it, the same help. */
export interface Setup {
  key: string;
  name: string;
  /** what makes it this set-up, from the rounds themselves */
  marks: string[];
  rounds: OpRound[];
  /** all rounds it could have come up in */
  of: number;
  /** those rounds */
  among: OpRound[];
  callout: number;
  z: string;
  /** the round closest to all the others */
  typical: OpRound;
  players: [string, number][];
  share: Share;
  level: Level;
  /** rounds in which the Operator was in the first fight, got the first kill, had any contact */
  contact: OpRound[];
  opener: OpRound[];
  firstKill: OpRound[];
  survived: OpRound[];
  won: OpRound[];
  lost: OpRound[];
  /** where it goes after the first contact, without staying or dying */
  fallback: Outcome | null;
  /** what was different in the rounds they lost, or null when nothing stands out */
  weakness: Weakness | null;
  mates: [string, number][];
  alone: number;
  known: number;
}
export interface Weakness {
  text: string;
  /** they lose with it against without it */
  c: Contrast;
  rounds: OpRound[];
}

/** Second at which the other four are read. */
const AT = 15;
/** Rounds further apart than this never share a set-up. */
const CUT = 0.42;

export function createSetups(M: Model, H: Holders, P: Positions, U: Utility, S: Structure, V: Movement) {
  const OWN = [0, 1, 2, 3, 4];

  interface Shape {
    o: OpRound;
    at: { u: number; v: number };
    callout: number;
    zones: Record<string, number>;
    mates: string[];
    help: Set<string>;
    two: boolean;
  }
  const shapes = new Map<string, Shape | null>();
  function shape(o: OpRound): Shape | null {
    const had = shapes.get(o.id);
    if (had !== undefined) return had;
    const c = o.lead;
    const p = c && P.opening(o, c);
    let out: Shape | null = null;
    if (c && p) {
      const zones: Record<string, number> = {};
      for (const j of OWN) {
        const z = j === c.j ? null : M.zoneOf(o.r, AT, j);
        if (z) zones[z] = (zones[z] ?? 0) + 1;
      }
      const help = M.casts([o.r], (q) => q.own && q.j !== c.j && q.t <= 20).filter((q) => ["support", "near"].includes(U.relation(o, q)));
      out = {
        o,
        at: p,
        callout: H.callout(p),
        zones,
        mates: (S.company(o, p.t) ?? []).filter((x) => x.d <= 20).map((x) => x.name),
        help: new Set(help.map((q) => q.a)),
        two: o.start.length > 1,
      };
    }
    shapes.set(o.id, out);
    return out;
  }

  const overlap = (a: Iterable<string>, b: Set<string>) => {
    const A = new Set(a);
    if (!A.size && !b.size) return 1;
    let n = 0;
    for (const x of A) if (b.has(x)) n++;
    return n / (A.size + b.size - n);
  };
  /** How unlike two rounds are, 0 to 1: most of it from where the Operator is, the rest from where the others are, who is close and what they throw. */
  function unlike(a: Shape, b: Shape) {
    const far = Math.min(1, M.meters(a.at, b.at) / 18);
    const zones = new Set([...Object.keys(a.zones), ...Object.keys(b.zones)]);
    let moved = 0;
    for (const z of zones) moved += Math.abs((a.zones[z] ?? 0) - (b.zones[z] ?? 0));
    const four = Math.min(1, moved / 6);
    const mates = 1 - overlap(a.mates, new Set(b.mates));
    const help = 1 - overlap(a.help, b.help);
    return 0.62 * far + 0.18 * four + 0.12 * mates + 0.08 * help + (a.two === b.two ? 0 : 0.25);
  }

  /** Joins the two closest groups again and again until the closest two are too far apart. */
  function cluster(list: Shape[]): Shape[][] {
    const n = list.length;
    const d = list.map((a) => list.map((b) => unlike(a, b)));
    const groups = list.map((_, i) => [i]);
    const between = (x: number[], y: number[]) => {
      let s = 0;
      for (const i of x) for (const k of y) s += d[i][k];
      return s / (x.length * y.length);
    };
    while (groups.length > 1) {
      let best = CUT;
      let at: [number, number] | null = null;
      for (let i = 0; i < groups.length; i++) {
        for (let k = i + 1; k < groups.length; k++) {
          const v = between(groups[i], groups[k]);
          if (v < best) {
            best = v;
            at = [i, k];
          }
        }
      }
      if (!at) break;
      groups[at[0]] = [...groups[at[0]], ...groups[at[1]]];
      groups.splice(at[1], 1);
    }
    return n ? groups.map((g) => g.map((i) => list[i])) : [];
  }

  /** How other teams went at it, as yes or no per round. The same list feeds the counterplay. */
  const pressures: { key: string; text: string; f: (o: OpRound) => boolean | null }[] = [
    {
      key: "flash",
      text: "a flash or stun lands near the Operator before the first contact",
      f: (o) => foeThrows(o, ["flash", "stun", "suppress"]),
    },
    { key: "info", text: "recon is thrown near the Operator before the first contact", f: (o) => foeThrows(o, ["recon"]) },
    {
      key: "pair",
      text: "two attackers arrive together at the first contact",
      f: (o) => {
        const x = o.lead && H.contact(o, o.lead);
        if (!x || x.foe === null) return null;
        const me = M.at(o.r, x.foe, Math.max(0, x.t - 0.3));
        if (!me || me.q > 1) return null;
        return [5, 6, 7, 8, 9].some((j) => {
          const p = j === x.foe ? null : M.at(o.r, j, Math.max(0, x.t - 0.3));
          return !!p && p.q <= 1 && M.meters(p, me) <= 10;
        });
      },
    },
    {
      key: "late",
      text: "nobody gives the Operator a fight before 1:15",
      f: (o) => (o.lead ? (H.contact(o, o.lead)?.t ?? 999) > 25 : null),
    },
    {
      key: "away",
      text: "the first two onto a site go to another one",
      f: (o) => {
        const hit = M.firstHit(o.r);
        const z = o.lead && P.openingZone(o, o.lead);
        return hit && z && o.r.s === 1 ? hit.z !== z : null;
      },
    },
    {
      key: "down",
      text: "the Operator is taken out",
      f: (o) => (o.lead ? o.lead.end === "died" : null),
    },
  ];
  function foeThrows(o: OpRound, uses: string[]): boolean | null {
    const c = o.lead;
    const x = c && H.contact(o, c);
    if (!c || !x) return null;
    return M.casts([o.r], (q) => !q.own && q.t >= x.t - 6 && q.t <= x.t + 0.3).some((q) => {
      const me = H.spot(o, c, Math.max(0, q.t));
      if (!me || !uses.includes(purposeOfCast(q.a))) return false;
      const d = M.meters(me, q);
      if (d <= 15) return true;
      if (d > 45 || q.deg === null) return false;
      const dir = (Math.atan2(me.v - q.v, me.u - q.u) * 180) / Math.PI;
      return Math.abs(((q.deg - dir + 540) % 360) - 180) <= 25;
    });
  }
  const purposeOfCast = (a: string) => U.purposeOf(a);

  function describe(list: Shape[], of: OpRound[], ix: number): Setup {
    const rounds = list.map((x) => x.o);
    const callout = +count(list, (x) => String(x.callout))[0][0];
    const z = count(list, (x) => M.map.reg[x.callout])[0][0];
    const most = <T>(f: (x: Shape) => T[], least: number) =>
      count(
        list.flatMap((x) => [...new Set(f(x).map(String))]),
        (k) => k,
      ).filter(([, n]) => n >= least * list.length);
    const mates = most((x) => x.mates, 0.55);
    const help = most((x) => [...x.help], 0.5);
    const support = S.support(rounds, AT);
    const lonely = support.of > 0 && support.alone.length / support.of >= 0.6;
    const forward = forwardOf(callout, rounds[0].r.s);
    const two = list.filter((x) => x.two).length > list.length / 2;
    const typical = [...list].sort((a, b) => mean(list.map((x) => unlike(a, x))) - mean(list.map((x) => unlike(b, x))))[0].o;
    const leads = rounds.filter((o) => o.lead);
    const contact = leads.filter((o) => H.contact(o, o.lead!));
    const opener = leads.filter((o) => o.r.K[0] && (o.r.K[0][1] === o.lead!.j || o.r.K[0][2] === o.lead!.j));
    const firstKill = leads.filter((o) => o.r.K[0]?.[1] === o.lead!.j && H.shotsOf(o, o.lead!).some((s) => s.killed && Math.abs(s.t - o.r.K[0][0]) < 0.6));
    const moves = V.outcomes(V.reactions(rounds, "contact")).filter((x) => x.move === "back" || x.move === "rotates");
    const name = [
      two ? "Two Operators, one" : "",
      H.place(callout),
      two ? "" : lonely ? "alone" : help.length ? `with ${abilityName(help[0][0])}` : mates.length ? `with ${mates[0][0]}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    const marks = [
      forward ? "Forward, on ground attackers usually hold" : "",
      lonely ? `No teammate within 20 m at 1:25 in ${support.alone.length} of ${support.of}` : mates.length ? `${mates.map(([n, k]) => `${n} ${k} of ${list.length}`).join(", ")} within 20 m` : "",
      ...help.slice(0, 2).map(([a, k]) => `${abilityName(a)} near it by 1:20 in ${k} of ${list.length}`),
    ].filter(Boolean);
    return {
      key: `s${ix}`,
      name,
      marks,
      rounds,
      of: of.length,
      among: of,
      callout,
      z,
      typical,
      players: count(leads, (o) => H.name(o, o.lead!)),
      share: share(of.map((o) => ({ g: o.g, hit: rounds.includes(o) }))),
      level: levelOfRounds(rounds),
      contact,
      opener,
      firstKill,
      survived: leads.filter((o) => o.lead!.end !== "died"),
      won: rounds.filter((o) => o.r.w),
      lost: rounds.filter((o) => !o.r.w),
      fallback: moves[0]?.list.length >= 3 ? moves[0] : null,
      weakness: weakness(rounds),
      mates: most((x) => x.mates, 0),
      alone: support.alone.length,
      known: support.of,
    };
  }

  /** Is this ground the other side usually stands on early? Counted over every round of the map. */
  const ground = new Map<string, boolean>();
  function forwardOf(callout: number, side: 0 | 1) {
    const key = `${callout}|${side}`;
    const had = ground.get(key);
    if (had !== undefined) return had;
    let own = 0;
    let foe = 0;
    for (const r of M.them.r) {
      if (r.s !== side) continue;
      for (const t of [15, 20, 25]) {
        for (let j = 0; j < 10; j++) {
          if (M.calloutOf(r, t, j) !== callout) continue;
          if (j < 5) own++;
          else foe++;
        }
      }
    }
    const out = foe >= own && foe >= 5;
    ground.set(key, out);
    return out;
  }

  /** What the rounds they lost have in common that the rounds they won do not. */
  function weakness(rounds: OpRound[]): Weakness | null {
    const list = pressures.flatMap((p) => {
      const read = rounds.flatMap((o) => {
        const x = p.f(o);
        return x === null ? [] : [{ o, on: x }];
      });
      const [a, b] = [read.filter((x) => x.on), read.filter((x) => !x.on)];
      if (a.length < 3 || b.length < 3) return [];
      const c = contrast(
        a.map((x) => ({ g: x.o.g, hit: !x.o.r.w })),
        b.map((x) => ({ g: x.o.g, hit: !x.o.r.w })),
      );
      return c.d >= 0.2 && c.a.k >= 3 ? [{ text: p.text, c, rounds: a.map((x) => x.o) }] : [];
    });
    return list.sort((x, y) => x.c.p - y.c.p)[0] ?? null;
  }

  /** Every set-up with enough rounds, most common first, and the rounds that fit none. */
  function find(os: OpRound[]): { setups: Setup[]; loose: OpRound[]; read: number } {
    const op = os.filter((o) => o.start.length);
    const list = op.flatMap((o) => shape(o) ?? []);
    const least = Math.max(4, Math.round(list.length * 0.05));
    const groups = cluster(list).sort((a, b) => b.length - a.length);
    const good = groups.filter((g) => g.length >= least && new Set(g.map((x) => x.o.g)).size >= 2);
    const setups = good.map((g, i) => describe(g, op, i));
    // two with the same name get their second mark, or the number of rounds in Mid, to tell them apart
    const names = count(setups, (s) => s.name);
    for (const [name, n] of names) {
      if (n < 2) continue;
      setups
        .filter((s) => s.name === name)
        .forEach((s, i) => {
          const with_ = s.mates[0]?.[0];
          const base = H.place(s.callout);
          s.name = i === 0 ? name : with_ && !name.includes(with_) ? `${base} with ${with_}` : `${base}, ${ordinal(i)} way`;
        });
    }
    return { setups, loose: groups.filter((g) => !good.includes(g)).flatMap((g) => g.map((x) => x.o)), read: list.length };
  }
  const ordinal = (i: number) => ["first", "second", "third", "fourth", "fifth"][i] ?? `${i + 1}th`;

  /** Rounds that stand for a set-up going well and going wrong: the clearest of each. */
  function pairOf(s: Setup): { good: OpRound | null; bad: OpRound | null } {
    const worth = (o: OpRound) => (o.lead ? H.shotsOf(o, o.lead).filter((x) => x.killed).length + (o.lead.end !== "died" ? 0.5 : 0) : 0);
    return {
      good: [...s.won].sort((a, b) => worth(b) - worth(a) || b.g - a.g)[0] ?? null,
      bad: [...s.lost].sort((a, b) => worth(a) - worth(b) || b.g - a.g)[0] ?? null,
    };
  }
  const place = (s: Setup) => inZone(s.z);
  const when = (os: OpRound[]) => median(os.flatMap((o) => (o.lead ? [H.contact(o, o.lead)?.t ?? null] : [])));

  return { find, shape, forwardOf, pressures, pairOf, place, when, unlike };
}
export type Setups = ReturnType<typeof createSetups>;
