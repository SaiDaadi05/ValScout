import type { Engine } from "@/lib/playcall/engine";
import type { Round } from "@/lib/playcall/model";
import { sum } from "@/lib/playcall/math";

export type End = string; // a site letter, "no", "win" or "lose"
export const isEnd = (k: End) => (r: Round) => (k === "win" ? !!r.w : k === "lose" ? !r.w : k === "no" ? !r.site : r.site === k);

const STEPS = Array.from({ length: 19 }, (_, i) => i * 2.5); // 1:40 to 0:55

export function createEndings(E: Engine) {
  const { M, V } = E;
  const spots = [...M.zones, ...M.sites.filter((s) => !M.zones.includes(s))];
  const FIVE = [0, 1, 2, 3, 4];
  const shape = (r: Round, t: number) => spots.map((z) => FIVE.filter((j) => M.zoneOf(r, t, j) === z).length);

  /**
   * When two groups of rounds start to stand differently. For each moment: how many of the five stand elsewhere on average, and
   * how much of that a random split of the same rounds would give (19 of 20 random splits stay under it).
   */
  function part(a: Round[], b: Round[], runs = 120) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const points = STEPS.map((t) => {
      const A = a.filter((r) => M.live(r, t));
      const B = b.filter((r) => M.live(r, t));
      if (A.length < 4 || B.length < 4) return { t, gap: 0, luck: 0, a: null, b: null, n: [A.length, B.length] as const };
      const all = [...A, ...B].map((r) => shape(r, t));
      const avg = (L: number[][]) => spots.map((_, i) => sum(L.map((x) => x[i])) / L.length);
      const dist = (x: number[], y: number[]) => sum(x.map((v, i) => Math.abs(v - y[i]))) / 2;
      const [ma, mb] = [avg(all.slice(0, A.length)), avg(all.slice(A.length))];
      const gaps: number[] = [];
      for (let i = 0; i < runs; i++) {
        const mix = [...all];
        for (let k = mix.length - 1; k > 0; k--) {
          const q = Math.floor(rnd() * (k + 1));
          [mix[k], mix[q]] = [mix[q], mix[k]];
        }
        gaps.push(dist(avg(mix.slice(0, A.length)), avg(mix.slice(A.length))));
      }
      gaps.sort((x, y) => x - y);
      return { t, gap: dist(ma, mb), luck: gaps[Math.floor(runs * 0.95)], a: ma, b: mb, n: [A.length, B.length] as const };
    });
    // the first moment that is clear and stays clear at the next one
    const i = points.findIndex((p, k) => p.a && p.gap > p.luck && (points[k + 1]?.gap ?? 0) > (points[k + 1]?.luck ?? 0));
    return { points, zones: spots, at: i < 0 ? null : points[i].t };
  }

  const held = new Map<string, number[][]>();
  /** Players per area every 2.5 s, from the barrier drop to 0:40. */
  function track(r: Round): number[][] {
    let x = held.get(r.id);
    if (!x) {
      x = [];
      for (let t = 0; t <= 60 && t < r.dur; t += 2.5) x.push(shape(r, t));
      held.set(r.id, x);
    }
    return x;
  }
  /** Players who stand in another area, 0 to 5. */
  const apart = (x: number[], y: number[]) => sum(x.map((v, i) => Math.abs(v - y[i]))) / 2;

  /** The second two rounds stop looking alike: two or more of the five stand in another area, and still do 2.5 s later. Null when that never happens before 0:40. */
  function split(a: Round, b: Round): number | null {
    const [x, y] = [track(a), track(b)];
    const n = Math.min(x.length, y.length);
    for (let i = 0; i < n; i++) if (apart(x[i], y[i]) >= 2 && (i + 1 >= n || apart(x[i + 1], y[i + 1]) >= 2)) return i * 2.5;
    return null;
  }

  /**
   * Pairs of recorded rounds that stay alike the longest and then end differently, best first. `at` is the second they part, `same` how alike
   * they are until then (1 is the same areas all the time). A round appears once.
   */
  function twins(rs: Round[], isA: (r: Round) => boolean, isB: (r: Round) => boolean, n = 8) {
    const used = new Set<string>();
    const [A, B] = [rs.filter(isA), rs.filter(isB)];
    const all: { a: Round; b: Round; at: number; same: number; score: number }[] = [];
    for (const a of A)
      for (const b of B) {
        if (a.id === b.id) continue;
        const at = split(a, b);
        if (at === null || at < 10) continue;
        const [x, y] = [track(a), track(b)];
        const k = Math.max(1, Math.round(at / 2.5));
        let off = 0;
        for (let i = 0; i < k; i++) off += apart(x[i], y[i]);
        const same = 1 - off / k / 5;
        all.push({ a, b, at, same, score: Math.min(at, 35) / 35 + same * 1.4 + (V.recorded(a) + V.recorded(b)) * 0.2 });
      }
    return all
      .sort((x, y) => y.score - x.score)
      .filter((x) => !used.has(x.a.id) && !used.has(x.b.id) && used.add(x.a.id) && used.add(x.b.id))
      .slice(0, n);
  }

  /** The two endings worth opening with: the two sites planted most, or one site and no plant. Same rule as today's page. */
  function start(rs: Round[]): [End, End] {
    const { by, no } = M.mix(rs);
    const [a, b] = [...M.sites].sort((x, y) => by[y] - by[x]);
    if (!b || (by[b] < 3 && no > by[b])) return [a, "no"];
    return a < b ? [a, b] : [b, a];
  }
  const name = (k: End, team: string) => (k === "win" ? `${team} win` : k === "lose" ? `${team} lose` : k === "no" ? "No plant" : `Plant at ${k}`);

  return { part, split, apart, track, twins, start, name, shape, zones: spots, all: [...M.sites, "no", "win", "lose"] as End[] };
}
export type Endings = ReturnType<typeof createEndings>;
