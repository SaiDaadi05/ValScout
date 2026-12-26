import { gap, interval } from "../playcall/math.ts";

/**
 * How far a number can be trusted. The rules are the same on every Operator view:
 *
 *   strong     20 rounds or more from 4 matches or more. It stands with any one match left out, and the later half of the
 *              matches shows it again. For a difference: at most 5% false finds among everything tried (Benjamini-Hochberg).
 *   moderate   12 rounds or more from 3 matches or more, and it stands with any one match left out. For a difference: at most 10%.
 *   emerging   6 rounds or more from 2 matches or more. For a difference: at most 25%, so one in four of these is luck.
 *   thin       anything less. Shown when asked for, never as a finding.
 *
 * A high percentage alone never raises the level: 2 of 2 is thin.
 */
export type Level = "strong" | "moderate" | "emerging" | "thin";
export const LEVEL_ORDER: Record<Level, number> = { strong: 0, moderate: 1, emerging: 2, thin: 3 };
export const LEVEL_NAME: Record<Level, string> = { strong: "Strong evidence", moderate: "Moderate evidence", emerging: "Emerging", thin: "Not enough rounds" };
export const LEVEL_TEXT: Record<Level, string> = {
  strong: "20 rounds or more from at least 4 matches. It holds with any one match left out, and again in the later half of the matches.",
  moderate: "12 rounds or more from at least 3 matches. It holds with any one match left out.",
  emerging: "6 rounds or more from at least 2 matches. Watch for it, do not build on it alone.",
  thin: "Too few rounds or matches, or it could be chance.",
};

/** One round as evidence needs it: which match it belongs to and whether it fits. */
export interface Trial {
  /** position of the match in the season, oldest first */
  g: number;
  hit: boolean;
}

export interface Share {
  k: number;
  n: number;
  rate: number;
  lo: number;
  hi: number;
  /** matches with at least one of these rounds */
  matches: number;
  /** the same share in the earlier and the later half of the matches */
  early: [number, number];
  late: [number, number];
  /** lowest and highest share with any one match left out */
  without: [number, number];
  level: Level;
}

const byMatch = (list: Trial[]) => {
  const m = new Map<number, [number, number]>();
  for (const x of list) {
    const c = m.get(x.g) ?? [0, 0];
    c[1]++;
    if (x.hit) c[0]++;
    m.set(x.g, c);
  }
  return m;
};
const add = (cs: Iterable<[number, number]>): [number, number] => {
  let k = 0;
  let n = 0;
  for (const c of cs) {
    k += c[0];
    n += c[1];
  }
  return [k, n];
};
const rate = ([k, n]: readonly [number, number]) => (n ? k / n : 0);

/** The match at which half of the rounds have been played. */
function halfway(list: Trial[]) {
  const g = list.map((x) => x.g).sort((a, b) => a - b);
  return g.length ? g[Math.floor(g.length / 2)] : 0;
}

/** How far a group of rounds carries on its own, by size and matches alone. */
export const levelOfRounds = (list: { g: number }[]): Level => {
  const [n, m] = [list.length, new Set(list.map((x) => x.g)).size];
  return n >= 20 && m >= 4 ? "strong" : n >= 12 && m >= 3 ? "moderate" : n >= 6 && m >= 2 ? "emerging" : "thin";
};

/** A share with everything needed to judge it. One trial per round, so nothing counts twice. */
export function share(list: Trial[]): Share {
  const m = byMatch(list);
  const [k, n] = add(m.values());
  const [lo, hi] = interval(k, n);
  const mid = halfway(list);
  const part = (f: (g: number) => boolean) => add([...m].filter(([g]) => f(g)).map(([, c]) => c));
  const early = part((g) => g < mid);
  const late = part((g) => g >= mid);
  const p = rate([k, n]);
  let without: [number, number] = [p, p];
  if (m.size > 1) {
    const left = [...m.values()].map((c) => (n - c[1] ? (k - c[0]) / (n - c[1]) : p));
    without = [Math.min(...left), Math.max(...left)];
  }
  const swing = Math.max(p - without[0], without[1] - p);
  const same = !early[1] || !late[1] || !gap(early[0], early[1], late[0], late[1]).clear;
  let level: Level = "thin";
  if (n >= 6 && m.size >= 2) level = "emerging";
  if (n >= 12 && m.size >= 3 && swing <= 0.15) level = "moderate";
  if (n >= 20 && m.size >= 4 && swing <= 0.1 && same && early[1] >= 6 && late[1] >= 6) level = "strong";
  return { k, n, rate: p, lo, hi, matches: m.size, early, late, without, level };
}

// ---- a difference between two groups of rounds

const LOG: number[] = [0];
const logFact = (n: number) => {
  for (let i = LOG.length; i <= n; i++) LOG[i] = LOG[i - 1] + Math.log(i);
  return LOG[n];
};
const choose = (n: number, k: number) => logFact(n) - logFact(k) - logFact(n - k);

/** Fisher's exact test, two-sided: how likely a gap this big is when the two groups do not differ. */
export function fisher(k1: number, n1: number, k2: number, n2: number): number {
  const K = k1 + k2;
  const N = n1 + n2;
  if (!n1 || !n2 || !K || K === N) return 1;
  const p = (k: number) => Math.exp(choose(n1, k) + choose(n2, K - k) - choose(N, K));
  const seen = p(k1);
  let sum = 0;
  for (let k = Math.max(0, K - n2); k <= Math.min(n1, K); k++) {
    const q = p(k);
    if (q <= seen * (1 + 1e-9)) sum += q;
  }
  return Math.min(1, sum);
}

/** Benjamini-Hochberg: turns the chances of many tests into the share of false finds one accepts by taking each. */
export function adjust(p: number[]): number[] {
  const order = p.map((x, i) => [x, i] as const).sort((a, b) => b[0] - a[0]);
  const out = new Array<number>(p.length);
  let min = 1;
  order.forEach(([x, i], k) => {
    min = Math.min(min, (x * p.length) / (p.length - k));
    out[i] = min;
  });
  return out;
}

export interface Contrast {
  /** with the condition */
  a: Share;
  /** without it, or whatever it is compared with */
  b: Share;
  /** difference in share, and its 90% range */
  d: number;
  lo: number;
  hi: number;
  /** chance of a gap like this by luck alone */
  p: number;
  /** the same after allowing for everything else that was tried. Equal to p until settle() has run */
  q: number;
  /** the gap keeps its direction and at least 40% of its size with any one match left out */
  holds: boolean;
  /** the gap in the later half of the matches, when both sides have three rounds or more there */
  later: number | null;
  level: Level;
}

/** Two groups of rounds side by side. Groups must not share rounds. */
export function contrast(A: Trial[], B: Trial[]): Contrast {
  const a = share(A);
  const b = share(B);
  const { d, lo, hi } = gap(a.k, a.n, b.k, b.n);
  const ma = byMatch(A);
  const mb = byMatch(B);
  const holds = [...new Set([...ma.keys(), ...mb.keys()])].every((g) => {
    const [k1, n1] = ma.get(g) ?? [0, 0];
    const [k2, n2] = mb.get(g) ?? [0, 0];
    if (a.n === n1 || b.n === n2) return false;
    const left = (a.k - k1) / (a.n - n1) - (b.k - k2) / (b.n - n2);
    return d > 0 ? left >= 0.4 * d : left <= 0.4 * d;
  });
  const mid = halfway([...A, ...B]);
  const late = (m: Map<number, [number, number]>) => add([...m].filter(([g]) => g >= mid).map(([, c]) => c));
  const [la, lb] = [late(ma), late(mb)];
  const p = fisher(a.k, a.n, b.k, b.n);
  const c: Contrast = { a, b, d, lo, hi, p, q: p, holds, later: la[1] >= 3 && lb[1] >= 3 ? rate(la) - rate(lb) : null, level: "thin" };
  c.level = levelOf(c);
  return c;
}

/** The level of a difference by the rules at the top. */
export function levelOf(c: Contrast): Level {
  const n = Math.min(c.a.n, c.b.n);
  const again = c.later !== null && c.later * c.d > 0 && Math.abs(c.later) >= 0.4 * Math.abs(c.d);
  // the group with the condition may be the smaller one, but the comparison needs rounds on both sides
  if (c.a.n >= 20 && n >= 12 && c.a.matches >= 4 && c.q <= 0.05 && c.holds && again) return "strong";
  if (c.a.n >= 12 && n >= 8 && c.a.matches >= 3 && c.q <= 0.1 && c.holds) return "moderate";
  if (c.a.n >= 6 && n >= 6 && c.a.matches >= 2 && c.q <= 0.25) return "emerging";
  return "thin";
}

/** Allows for the number of things tried together, and sets every level again. */
export function settle<T extends { c: Contrast }>(list: T[]): T[] {
  const q = adjust(list.map((x) => x.c.p));
  list.forEach((x, i) => {
    x.c.q = q[i];
    x.c.level = levelOf(x.c);
  });
  return list;
}

/** What to expect next time: pulled toward normal when rounds are few. */
export const expected = (k: number, n: number, base: number, prior = 8) => (k + prior * base) / (n + prior);
