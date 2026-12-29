import type { Engine } from "@/lib/playcall/engine";
import type { Round } from "@/lib/playcall/model";

/** What our players know at one moment of a round. Same rules as today's War room. */
export interface Seen {
  /** second of the round */
  t: number;
  /** at least this many around a zone; 0 means nobody */
  near: Record<string, number | undefined>;
  fight: "none" | "won" | "lost" | null;
}
/** Under this many rounds, show the rounds and give no read. */
export const ENOUGH = 8;

export function createSituation(E: Engine) {
  const { M, Q } = E;
  /** view: count only players a defender had a clear line to by then, instead of everyone recorded. */
  function fits(r: Round, s: Seen, view: boolean) {
    const number = view ? M.inView : M.near;
    if (!M.live(r, s.t)) return false;
    if (!M.zones.every((z) => s.near[z] === undefined || (s.near[z] ? number(r, s.t, z) >= s.near[z]! : number(r, s.t, z) === 0))) return false;
    if (!s.fight) return true;
    const x = M.fight(r);
    return s.fight === "none" ? !x || x.t > s.t : !!x && x.t <= s.t && !!x.won === (s.fight === "won");
  }
  const match = (pool: Round[], s: Seen, view: boolean) => pool.filter((r) => fits(r, s, view));

  /** Where those rounds go, judged against their normal rate. */
  function answer(pool: Round[], rs: Round[]) {
    const mix = M.mix(rs);
    const z = M.topSite(mix);
    const judge = Q.judge(rs, (r) => r.site === z, Q.share(pool, z), pool);
    const none = judge.verdict === "none" || judge.verdict === "gone";
    return { n: rs.length, mix, z, judge, enough: rs.length >= ENOUGH, none, plant: M.median(rs.map((r) => r.pt)) };
  }

  /** With too few rounds: the one thing whose leaving out brings back the most. */
  function loosen(pool: Round[], s: Seen, view: boolean) {
    const drop = M.zones.filter((z) => s.near[z] !== undefined).map((z) => ({ what: z, s: { ...s, near: { ...s.near, [z]: undefined } } as Seen }));
    if (s.fight) drop.push({ what: "the first fight", s: { ...s, fight: null } });
    return drop.map((d) => ({ ...d, n: match(pool, d.s, view).length })).sort((a, b) => b.n - a.n)[0] ?? null;
  }

  /** Situations to start from. */
  function presets(pool: Round[], att: boolean): { name: string; s: Seen }[] {
    const by = M.mix(pool).by;
    const [a, b] = M.zones.filter((z) => z !== "Mid").sort((x, y) => (by[y] ?? 0) - (by[x] ?? 0));
    const mid = M.zones.includes("Mid");
    return att
      ? [
          mid ? { name: `Two at ${a}, Mid quiet`, s: { near: { [a]: 2, Mid: 0 }, t: 20, fight: null } } : { name: `Two at ${a}`, s: { near: { [a]: 2 }, t: 20, fight: null } },
          { name: `Somebody at ${b}`, s: { near: { [b]: 1 }, t: 25, fight: null } },
          { name: "Nobody seen yet", s: { near: Object.fromEntries(M.zones.map((z) => [z, 0])), t: 15, fight: null } },
          { name: `We lost one at ${a}`, s: { near: { [a]: 2 }, t: 25, fight: "won" } },
        ]
      : [
          { name: `Three at ${a}`, s: { near: { [a]: 3 }, t: 15, fight: null } },
          { name: `Two at ${b}`, s: { near: { [b]: 2 }, t: 15, fight: null } },
          ...(mid ? [{ name: "Two in Mid", s: { near: { Mid: 2 }, t: 15, fight: null } as Seen }] : []),
          { name: "First kill is ours", s: { near: {}, t: 25, fight: "lost" } as Seen },
        ];
  }
  return { fits, match, answer, loosen, presets, zones: M.zones, times: [10, 15, 20, 25, 30] };
}
export type Situations = ReturnType<typeof createSituation>;
