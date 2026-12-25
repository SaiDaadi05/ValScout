import { clock, gap, interval, mean, median, quantile } from "./math.ts";
import type { Model, Round, RoundSide } from "./model.ts";
import { abilityName, BUYS, inZone, kindOf } from "./names.ts";
import { stepOf } from "./floor.ts";

/** One condition on a round, with the second (t) by which it is known. Two or more parts make a cue. */
export type CuePart =
  | { k: "near"; z: string; n: number; t: number }
  | { k: "none"; z: string; t: number }
  | { k: "seen"; z: string; n: number; t: number }
  | { k: "unseen"; z: string; t: number }
  | { k: "cast"; a: string; z?: string; t: number }
  | { k: "fight"; z: string; won?: 0 | 1 }
  | { k: "man"; p: string; z?: string; c?: string[]; t: number }
  | { k: "spot"; c: string[]; t: number; n?: number }
  | { k: "empty"; c: string[]; t: number }
  | { k: "buy"; b: number }
  | { k: "era"; now: boolean }
  | { k: "play"; o: string };

export type Verdict = "held" | "lean" | "few" | "none" | "gone" | "old";
/** Who can know a cue during the round: 0 the recording only, 1 someone has to look, 2 a defender had a clear line, 3 the kill feed, 4 we decide it. */
export type Know = 0 | 1 | 2 | 3 | 4;
export const KNOW_NAME = ["Recording only", "Needs a look", "In view", "Kill feed", "We decide it"];
export const KNOW_TEXT = [
  "Only the recording shows this. Your players will not have it in the round, so it is for prep.",
  "Somebody has to go and look. Taking that look can also change what they do.",
  "A defender had a clear line to it in these rounds. Smokes, height and where people look are not in the data, so players will often know less.",
  "Everyone sees this in the kill feed.",
  "This is our own choice, not something we read.",
];

export interface Judgement {
  /** rounds that ended the way the cue says, of all rounds with the cue */
  k: number;
  n: number;
  rate: number;
  lo: number;
  hi: number;
  /** their normal rate over the same rounds */
  base: number;
  /** [hits, rounds] per match */
  games: Map<number, [number, number]>;
  /** lowest and highest rate with any one match left out */
  without: [number, number] | null;
  old: [number, number];
  now: [number, number];
  /** their normal rate since the lineup change */
  baseNow: number;
  verdict: Verdict;
  /** what to expect next time, pulled toward normal when rounds are few */
  next: number;
}

/** How many rounds of normal behaviour are mixed into an estimate, fitted so that the first months best predict the later ones. */
const PRIOR = 14;
export const shrink = (k: number, n: number, base: number) => (k + PRIOR * base) / (n + PRIOR);

export const VERDICT_ORDER: Record<Verdict, number> = { held: 0, lean: 1, few: 2, old: 3, gone: 4, none: 5 };

export type SiteOrNone = string;

export interface Tell {
  cue: CuePart[];
  rs: Round[];
  mix: ReturnType<Model["mix"]>;
  /** the site this read is about */
  z: string;
  /** second at which the cue is known, the median when it differs by round */
  t: number;
  fixed: boolean;
  at: (r: Round) => number;
  judge: Judgement;
  /** counted only on rounds where the positions behind the cue are recorded, not estimated */
  firm: [number, number] | null;
  know: Know;
  hits: Round[];
  miss: Round[];
  /** seconds from the cue to the plant: quarter, half, three quarters */
  lag: (number | null)[];
  plant: number | null;
  full: [number, number];
}

export function createCues(M: Model) {
  const isRecent = (r: Round) => r.recent;
  const verdictName = (v: Verdict, r?: Round) => {
    const s = (r?.T ?? M.them).since;
    return { held: s ? `Holds ${s.text}` : "Holds", lean: "Leaning", few: "Few rounds", none: "No read", gone: "Stopped working", old: "Old lineup only" }[v];
  };
  const verdictText = (v: Verdict) => {
    const s = M.them.since;
    const now = s?.text ?? "";
    return {
      held: `Clear of their normal rate over the season, with any one match left out, and again on the rounds ${now} alone.`,
      lean: s
        ? `Above normal over the season. The rounds ${now} point the same way but are too few to stand alone.`
        : "Clear of their normal rate over these rounds. There are too few matches to test it twice.",
      few: "Fewer than 8 rounds. Shown, not trusted.",
      none: "Cannot be told apart from what they normally do.",
      gone: `Looked real before and is not true ${now}.`,
      old: "Only seen with the lineup they no longer play.",
    }[v];
  };

  function castAt(r: Round, p: { a: string; z?: string; t: number }) {
    return r.C.find(
      (c) => c[1] < 5 && M.abilityOf(c) === p.a && c[0] >= 0 && c[0] <= p.t && (r.pt === null || c[0] < r.pt) && (!p.z || M.floor.zoneAt(c[3], c[4]) === p.z),
    )?.[0];
  }
  const manIn = (r: Round, p: { p: string; z?: string; c?: string[]; t: number }) => {
    const j = r.pn.indexOf(p.p);
    if (j < 0 || j > 4 || !M.live(r, p.t)) return false;
    return p.c ? p.c.includes(M.spotOf(r, p.t, j) ?? "") : M.zoneOf(r, p.t, j) === p.z;
  };
  const standing = (r: Round, c: string[], t: number) => M.attackers(r).filter((j) => c.includes(M.spotOf(r, t, j) ?? ""));

  /** Is this part true in this round? */
  function has(r: Round, p: CuePart): boolean {
    switch (p.k) {
      case "near":
        return M.live(r, p.t) && M.near(r, p.t, p.z) >= p.n;
      case "none":
        return M.live(r, p.t) && M.near(r, p.t, p.z) === 0;
      case "seen":
        return M.live(r, p.t) && M.inView(r, p.t, p.z) >= p.n;
      case "unseen":
        return M.live(r, p.t) && M.inView(r, p.t, p.z) === 0;
      case "cast":
        return castAt(r, p) !== undefined;
      case "fight": {
        const f = M.fight(r);
        return !!f && f.zone === p.z && (p.won === undefined || f.won === p.won);
      }
      case "man":
        return manIn(r, p);
      case "spot":
        return M.live(r, p.t) && standing(r, p.c, p.t).length >= (p.n ?? 1);
      case "empty":
        return M.live(r, p.t) && standing(r, p.c, p.t).length === 0;
      case "buy":
        return r.b === p.b;
      case "era":
        return r.recent === p.now;
      case "play":
        return r.opening === p.o;
    }
  }
  const holds = (r: Round, cue: CuePart[]) => cue.every((p) => has(r, p));

  function label(p: CuePart): string {
    switch (p.k) {
      case "near":
        return `${p.n} or more ${inZone(p.z)} at ${clock(p.t)}`;
      case "none":
        return `Nobody ${inZone(p.z)} at ${clock(p.t)}`;
      case "seen":
        return `${p.n === 1 ? "Anyone" : `${p.n} or more`} in view ${inZone(p.z)} by ${clock(p.t)}`;
      case "unseen":
        return `Nobody in view through ${p.z} by ${clock(p.t)}`;
      case "cast":
        return `${abilityName(p.a)}${p.z ? ` from ${p.z}` : ""} by ${clock(p.t)}`;
      case "fight":
        return `They ${p.won === undefined ? "take" : p.won ? "win" : "lose"} the first fight ${inZone(p.z)}`;
      case "man":
        return `${p.p} ${p.c ? `at ${p.c.join(" or ")}` : inZone(p.z ?? "")} at ${clock(p.t)}`;
      case "spot":
        return `${(p.n ?? 1) > 1 ? `${p.n} or more` : "Anyone"} at ${p.c.join(" or ")} at ${clock(p.t)}`;
      case "empty":
        return `${p.c.join(" and ")} empty at ${clock(p.t)}`;
      case "buy":
        return BUYS[p.b];
      case "era":
        return p.now ? (M.them.since?.label ?? "All year") : (M.them.since?.before ?? "Before");
      case "play":
        return M.openingName(p.o);
    }
  }
  function short(p: CuePart): string {
    switch (p.k) {
      case "near":
        return `${p.n}+ ${inZone(p.z)}`;
      case "none":
        return `Nobody ${p.z === "Mid" ? "in Mid" : `at ${p.z}`}`;
      case "seen":
        return `${p.n}+ in view, ${p.z}`;
      case "unseen":
        return `${p.z} quiet`;
      case "cast":
        return `${abilityName(p.a)}${p.z ? ` ${p.z}` : ""}`;
      case "fight":
        return `${p.won === undefined ? "Fight" : p.won ? "Won" : "Lost"} ${p.z}`;
      case "man":
        return `${p.p} ${p.c ? p.c[0] : p.z}`;
      case "spot":
        return p.c[0];
      case "empty":
        return `${p.c[0]} empty`;
      default:
        return label(p);
    }
  }
  function knowOf(p: CuePart): Know {
    switch (p.k) {
      case "seen":
      case "unseen":
        return 2;
      case "cast":
        return kindOf(p.a) === "smoke" ? 2 : 0;
      case "fight":
      case "buy":
      case "era":
        return 3;
      case "spot":
      case "empty":
        return 1;
      default:
        return 0;
    }
  }
  const secondOf = (p: CuePart) => ("t" in p ? p.t : 0);
  /** Second at which the last part of the cue is known. */
  const ready = (cue: CuePart[]) => Math.max(0, ...cue.map(secondOf));
  /** The second a cue comes true in one round. A first fight has no fixed second, so each round brings its own. */
  const cueAt = (cue: CuePart[]) => (r: Round) =>
    Math.max(0, ...cue.map((p) => (p.k === "fight" ? (M.fight(r)?.t ?? 0) : p.k === "cast" ? (castAt(r, p) ?? p.t) : secondOf(p))));
  const cueClock = (cue: CuePart[]) =>
    cue.some((p) => p.k === "fight")
      ? "any time"
      : cue.some((p) => p.k === "cast" || p.k === "seen" || p.k === "unseen")
        ? `by ${clock(ready(cue))}`
        : `at ${clock(ready(cue))}`;

  /**
   * The same cue, but counting only players whose spot at that second rests on a record. When a cue says "nobody",
   * four of the living five must be recorded elsewhere.
   */
  function firm(r: Round, cue: CuePart[]) {
    return cue.every((p) => {
      const known = (j: number, t: number) => (M.cell(r, stepOf(t), j)?.q ?? 2) < 2;
      switch (p.k) {
        case "none":
        case "empty": {
          const alive = M.attackers(r).filter((j) => M.aliveAt(r, j, p.t));
          return alive.filter((j) => known(j, p.t)).length >= Math.min(4, alive.length);
        }
        case "near":
          return M.attackers(r).filter((j) => M.zoneOf(r, p.t, j) === p.z && known(j, p.t)).length >= p.n;
        case "spot":
          return standing(r, p.c, p.t).filter((j) => known(j, p.t)).length >= (p.n ?? 1);
        case "man":
          return known(r.pn.indexOf(p.p), p.t);
        default:
          return true;
      }
    });
  }

  /** One judgement for every read, so no two pages disagree about how sure to be. all: the rounds that the normal rate comes from. */
  function judge(rs: Round[], isHit: (r: Round) => boolean, base: number, all: Round[] = []): Judgement {
    const k = rs.filter(isHit).length;
    const n = rs.length;
    const games = new Map<number, [number, number]>();
    for (const r of rs) {
      const g = games.get(r.g) ?? [0, 0];
      g[1]++;
      if (isHit(r)) g[0]++;
      games.set(r.g, g);
    }
    const left = games.size > 1 ? [...games.values()].filter((g) => n > g[1]).map((g) => (k - g[0]) / (n - g[1])) : [];
    const without: [number, number] | null = left.length ? [Math.min(...left), Math.max(...left)] : null;
    const [lo, hi] = interval(k, n);
    const rate = n ? k / n : 0;
    const now = rs.filter(isRecent);
    const old = rs.filter((r) => !r.recent);
    const kNow = now.filter(isHit).length;
    const kOld = old.filter(isHit).length;
    const up = rate > base;
    const allNow = all.filter(isRecent);
    const baseNow = allNow.length ? allNow.filter(isHit).length / allNow.length : base;
    const [nlo, nhi] = interval(kNow, now.length);
    const split = !!(rs[0]?.T ?? M.them).since;
    // two hits are never a read, however rare the site is
    let verdict: Verdict = n < 8 || (up && k < 3) ? "few" : (up ? lo > base : hi < base) ? "lean" : "none";
    if (verdict === "lean" && split) {
      // held: clear over the season, survives dropping any match, and clear again on the recent rounds alone
      if (games.size >= 5 && without && (up ? without[0] > base : without[1] < base) && now.length >= 8 && (up ? nlo > baseNow : nhi < baseNow))
        verdict = "held";
      else if (now.length >= 5 && (up ? kNow / now.length <= baseNow : kNow / now.length >= baseNow)) verdict = "gone";
      else if (!now.length) verdict = "old";
    }
    return { k, n, rate, lo, hi, base, games, without, old: [kOld, old.length], now: [kNow, now.length], baseNow, verdict, next: shrink(k, n, base) };
  }

  /** Share of rounds that end on a site, or "no" for no plant. */
  const share = (rs: Round[], z: SiteOrNone) => rs.filter((r) => (z === "no" ? !r.site : r.site === z)).length / Math.max(1, rs.length);

  /** Everything the pages need to know about a cue on the attack. */
  function tell(cue: CuePart[], from: Round[], want?: string): Tell {
    const rs = from.filter((r) => holds(r, cue));
    const mix = M.mix(rs);
    const at = cueAt(cue);
    const fixed = !cue.some((p) => p.k === "fight" || p.k === "cast");
    const t = fixed ? ready(cue) : Math.round(median(rs.map(at)) ?? 20);
    const z = want ?? M.topSite(mix);
    const isHit = (r: Round) => r.site === z;
    const hits = rs.filter(isHit);
    const sure = rs.filter((r) => firm(r, cue));
    const full = rs.filter((r) => r.b === 3);
    return {
      cue,
      rs,
      mix,
      z,
      t,
      fixed,
      at,
      hits,
      miss: rs.filter((r) => !isHit(r)),
      judge: judge(rs, isHit, share(from, z), from),
      firm: fixed && cue.some((p) => ["near", "none", "man", "spot", "empty"].includes(p.k)) ? [sure.filter(isHit).length, sure.length] : null,
      know: Math.min(...cue.map(knowOf), 4) as Know,
      lag: [0.25, 0.5, 0.75].map((q) =>
        quantile(
          hits.map((r) => r.pt! - at(r)),
          q,
        ),
      ),
      plant: median(hits.map((r) => r.pt)),
      full: [full.filter(isHit).length, full.length],
    };
  }

  /**
   * How early can two endings be told apart? Every round is judged by a simple model that never saw its match.
   * "see" uses what a defender could have had in view, "look" adds one look at the best early callout, "tape" uses every recorded position.
   */
  function features(r: Round, t: number, kind: "see" | "look" | "tape", look?: { c: string; t: number }) {
    const top = (n: number, m: number) => Math.min(n, m);
    if (kind === "tape") {
      // an estimated spot lies on the way to a later record, so it would tell the test what comes next
      const spots = M.attackers(r).flatMap((j) => {
        const x = M.cell(r, stepOf(t), j);
        return x && x.q < 2 ? [x.c] : [];
      });
      return [...M.names.map((_, i) => (spots.includes(i) ? 1 : 0)), ...M.zones.map((z) => top(spots.filter((c) => M.map.reg[c] === z).length, 3))];
    }
    const f = M.zones.map((z) => top(M.inView(r, t, z), 2));
    if (kind === "look" && look) f.push(t >= look.t && standing(r, [look.c], look.t).length ? 1 : 0);
    return f;
  }
  function recognise(rs: Round[], isA: (r: Round) => boolean, isB: (r: Round) => boolean, kind: "see" | "look" | "tape", look?: { c: string; t: number }) {
    const X = rs.filter((r) => isA(r) || isB(r));
    const out: { t: number; ok: number; n: number; guess: number; okNow: number; nNow: number; guessNow: number }[] = [];
    for (let t = 0; t <= 45; t += 2.5) {
      const L = X.filter((r) => M.live(r, t)).map((r) => ({ r, y: isA(r) ? 1 : 0, x: features(r, t, kind, look) }));
      const p = { t, ok: 0, n: 0, guess: 0, okNow: 0, nNow: 0, guessNow: 0 };
      for (const g of new Set(L.map((q) => q.r.g))) {
        const train = L.filter((q) => q.r.g !== g);
        const ones = train.filter((q) => q.y).length;
        const zeros = train.length - ones;
        if (!ones || !zeros) continue;
        const seen = new Map<string, number>();
        for (const q of train) q.x.forEach((v, i) => seen.set(`${q.y}|${i}|${v}`, (seen.get(`${q.y}|${i}|${v}`) ?? 0) + 1));
        for (const q of L.filter((x) => x.r.g === g)) {
          let s = Math.log(ones / zeros);
          q.x.forEach((v, i) => (s += Math.log(((seen.get(`1|${i}|${v}`) ?? 0) + 1) / (ones + 3) / (((seen.get(`0|${i}|${v}`) ?? 0) + 1) / (zeros + 3)))));
          const right = (s > 0 ? 1 : 0) === q.y ? 1 : 0;
          const guess = (ones >= zeros ? 1 : 0) === q.y ? 1 : 0;
          p.n++;
          p.ok += right;
          p.guess += guess;
          if (q.r.recent) {
            p.nNow++;
            p.okNow += right;
            p.guessNow += guess;
          }
        }
      }
      if (p.n >= 8) out.push(p);
    }
    return out;
  }
  /** First second from which the reading beats a guess, and keeps beating it at most later moments too. */
  function beats<T extends { ok: number; n: number; guess: number }>(o: T[]): T | undefined {
    const clear = o.map((p) => interval(p.ok, p.n)[0] > p.guess / p.n);
    return o.find((_, i) => {
      const rest = clear.slice(i, i + 12);
      return clear[i] && rest.filter(Boolean).length >= 0.7 * rest.length;
    });
  }

  /** What tells two endings apart by second T. Ranked by the weaker half of the season, so a sign has to work before and after the lineup change. */
  function giveaways(rs: Round[], isA: (r: Round) => boolean, isB: (r: Round) => boolean, T: number, top = 5) {
    const A = rs.filter(isA);
    const B = rs.filter(isB);
    type Row = {
      label: string;
      t: number;
      know: Know;
      f: (r: Round) => boolean;
      key: string;
      a: [number, number];
      b: [number, number];
      aNow: [number, number];
      bNow: [number, number];
      d: number;
      strength: number;
      clear: boolean;
      both: boolean;
    };
    const rows: Row[] = [];
    const add = (text: string, t: number, know: Know, f: (r: Round) => boolean, key: string) => {
      const c = (q: Round[]): [number, number] => {
        const L = q.filter((r) => M.live(r, t));
        return [L.filter(f).length, L.length];
      };
      const [a, b, aOld, aNow, bOld, bNow] = [
        c(A),
        c(B),
        c(A.filter((r) => !r.recent)),
        c(A.filter(isRecent)),
        c(B.filter((r) => !r.recent)),
        c(B.filter(isRecent)),
      ];
      const R = (x: [number, number]) => (x[1] ? x[0] / x[1] : 0);
      const d = R(a) - R(b);
      const [d1, d2] = [R(aOld) - R(bOld), R(aNow) - R(bNow)];
      const both = Math.min(aOld[1], bOld[1]) >= 6 && Math.min(aNow[1], bNow[1]) >= 5;
      const strength = both ? (Math.sign(d1) === Math.sign(d2) ? Math.min(Math.abs(d1), Math.abs(d2)) : 0) : Math.abs(d) * 0.5;
      rows.push({ label: text, t, know, f, key, a, b, aNow, bNow, d, strength, clear: gap(...a, ...b).clear, both });
    };
    for (let t = 5; t <= Math.min(40, T); t += 5) {
      M.names.forEach((n) => n !== "Attacker Spawn" && add(`Someone at ${n}`, t, 1, (r) => standing(r, [n], t).length > 0, n));
      for (const z of M.zones) {
        add(`Anyone in view ${inZone(z)}`, t, 2, (r) => M.inView(r, t, z) >= 1, z);
        add(`Three or more ${inZone(z)}`, t, 0, (r) => M.near(r, t, z) >= 3, z);
        for (const n of M.them.roster) add(`${n} ${inZone(z)}`, t, 0, (r) => manIn(r, { p: n, z, t }), z);
      }
    }
    const once = <X>(list: X[], key: (x: X) => string, max = 1) => {
      const seen = new Map<string, number>();
      return list.filter((x) => {
        const n = (seen.get(key(x)) ?? 0) + 1;
        seen.set(key(x), n);
        return n <= max;
      });
    };
    const R = (x: [number, number]) => x[0] / Math.max(1, x[1]);
    const ranked = once(
      [...rows].sort((x, y) => y.strength - x.strength),
      (x) => x.label,
    );
    return {
      best: once(
        ranked.filter((x) => x.strength > 0.12 && x.clear),
        (x) => `${x.know ? 1 : 0}${x.key}`,
      ).slice(0, top),
      same: once(
        rows.filter((x) => R(x.a) > 0.35 && R(x.b) > 0.35 && Math.abs(x.d) < 0.06 && !x.label.startsWith("Three")).sort((x, y) => y.a[0] - x.a[0]),
        (x) => x.label,
      ).slice(0, 3),
    };
  }

  /** What to look at next: how much one look at each callout would sharpen the read. Only looks with 6 or more rounds on each side count. */
  function nextLook(rs: Round[], times: number[], min = 0.11) {
    const best = (L: Round[]) => {
      const mix = M.mix(L);
      const z = M.topSite(mix);
      return { z, k: mix.by[z], n: L.length, mix };
    };
    if (rs.length < 14) return [];
    const now = best(rs);
    const out: { callout: string; t: number; yes: ReturnType<typeof best>; no: ReturnType<typeof best>; gain: number }[] = [];
    for (const t of times) {
      const L = rs.filter((r) => M.live(r, t));
      for (const callout of M.names) {
        if (callout.endsWith("Spawn")) continue;
        const yes = L.filter((r) => standing(r, [callout], t).length > 0);
        const no = L.filter((r) => !yes.includes(r));
        if (yes.length < 6 || no.length < 6) continue;
        const a = best(yes);
        const b = best(no);
        out.push({ callout, t, yes: a, no: b, gain: (a.k + b.k) / L.length - now.k / rs.length });
      }
    }
    const used = new Set<string>();
    return out.sort((a, b) => b.gain - a.gain).filter((q) => q.gain >= min && !used.has(q.callout) && used.add(q.callout));
  }

  /** Seconds after a cast, next to the same seconds of rounds in which the same agent was alive and held the ability. */
  function castStudy(rs: Round[], a: string, zone = "all", span = 12) {
    const ai = M.abilities.findIndex((x) => x[0] === a);
    const agent = M.abilityAgent(a);
    const used = new Set<string>();
    const cs = M.casts(
      rs,
      (c) => c.own && c.a === a && c.t >= 2 && c.t <= 60 && (c.r.pt === null || c.t < c.r.pt) && (zone === "all" || M.floor.zoneAt(c.u, c.v) === zone),
    ).filter((c) => !used.has(c.r.id) && used.add(c.r.id));
    const next = {
      killFor: (r: Round, t: number) => r.K.find((k) => k[0] > t && k[1] < 5)?.[0],
      killAgainst: (r: Round, t: number) => r.K.find((k) => k[0] > t && k[2] < 5)?.[0],
      entry: (r: Round, t: number) => {
        const h = M.firstHit(r);
        return h && h.t > t ? h.t : undefined;
      },
      plant: (r: Round, t: number) => (r.pt !== null && r.pt > t ? r.pt : undefined),
    };
    const held = cs.map((c) =>
      rs.filter(
        (r) =>
          r !== c.r &&
          M.live(r, c.t) &&
          r.ag.slice(0, 5).some((g, j) => g === agent && M.aliveAt(r, j, c.t)) &&
          !r.C.some((q) => q[1] < 5 && q[2] === ai && q[0] > c.t - 10 && q[0] <= c.t),
      ),
    );
    const seconds = Array.from({ length: span + 1 }, (_, i) => i);
    const curve = (f: (r: Round, t: number) => number | undefined) => {
      const after = (r: Round, t: number) => (f(r, t) ?? Infinity) - t;
      const hit = cs.map((c) => after(c.r, c.t));
      const rest = cs.map((c, i) => held[i].map((r) => after(r, c.t))).filter((x) => x.length);
      const withIt = seconds.map((s) => hit.filter((x) => x <= s).length / Math.max(1, hit.length));
      const without = seconds.map((s) => mean(rest.map((L) => L.filter((x) => x <= s).length / L.length)));
      const n = hit.filter((x) => x <= span).length;
      const [lo, hi] = interval(n, hit.length);
      return { withIt, without, n, clear: hit.length >= 15 && (lo > without[span] || hi < without[span]) };
    };
    return {
      cs,
      n: cs.length,
      span,
      rounds: cs.map((c) => c.r),
      killFor: curve(next.killFor),
      killAgainst: curve(next.killAgainst),
      entry: curve(next.entry),
      plant: curve(next.plant),
    };
  }

  const pool = (T: typeof M.them, s: RoundSide) => T.r.filter((r) => r.s === s);
  return {
    has,
    holds,
    label,
    short,
    knowOf,
    ready,
    cueAt,
    cueClock,
    firm,
    judge,
    share,
    tell,
    recognise,
    beats,
    giveaways,
    nextLook,
    castStudy,
    castAt,
    manIn,
    standing,
    verdictName,
    verdictText,
    pool,
  };
}
export type Cues = ReturnType<typeof createCues>;
