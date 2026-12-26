import { count, mean, median } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import { contrast, settle, type Contrast } from "./evidence.ts";
import type { Holders, OpRound } from "./ownership.ts";

/** Within this distance a teammate can trade. */
export const CLOSE = 20;
export const TRADE = 12;

/** One plain statement about where the other four are, in two groups of rounds. */
export interface Shape {
  key: string;
  text: string;
  z: string;
  c: Contrast;
  /** teammates around the zone per round, without the carrier */
  meanA: number;
  meanB: number;
}

export function createStructure(M: Model, H: Holders) {
  const OWN = [0, 1, 2, 3, 4];
  const zones = [...M.zones, ...M.sites.filter((s) => !M.zones.includes(s))];

  /** Players of the team around a zone at second t. Only rounds in which all living players have a close record count. */
  const around = (o: OpRound, t: number, z: string) => OWN.filter((j) => M.zoneOf(o.r, t, j) === z).length;
  const readable = (o: OpRound, t: number) => o.r.dur > t && OWN.every((j) => !M.aliveAt(o.r, j, t) || (M.cell(o.r, Math.floor(t / 2.5), j)?.q ?? 2) <= 1);

  /** The company of a carrier at second t: teammates by distance, or null when the spots are not recorded. */
  function company(o: OpRound, t: number) {
    const c = o.lead;
    const me = c && H.spot(o, c, t);
    if (!me) return null;
    const mates = OWN.flatMap((j) => {
      const p = j === c.j ? null : M.at(o.r, j, t);
      return p && p.q <= 1 ? [{ j, name: o.r.pn[j], agent: o.r.ag[j], d: M.meters(me, p) }] : [];
    }).sort((a, b) => a.d - b.d);
    return mates.length >= 3 ? mates : null;
  }

  /** How the carriers of these rounds are supported. */
  function support(os: OpRound[], t = 15) {
    const list = os.flatMap((o) => {
      const l = company(o, t);
      return l ? [{ o, l }] : [];
    });
    return {
      of: list.length,
      rounds: list.map((x) => x.o),
      alone: list.filter((x) => x.l[0].d > CLOSE).map((x) => x.o),
      trade: list.filter((x) => x.l[0].d <= TRADE).map((x) => x.o),
      nearest: median(list.map((x) => x.l[0].d)),
      mates: mean(list.map((x) => x.l.filter((q) => q.d <= CLOSE).length)),
      who: count(
        list.flatMap((x) => x.l.filter((q) => q.d <= CLOSE)),
        (q) => q.name,
      ),
    };
  }

  /** How the team stands in one group of rounds against another: statements about how many are around each part of the map. */
  function compare(A: OpRound[], B: OpRound[], t = 15): Shape[] {
    const [a, b] = [A, B].map((os) => os.filter((o) => readable(o, t)));
    if (a.length < 4 || b.length < 4) return [];
    const out: Shape[] = [];
    for (const z of zones) {
      const n = (o: OpRound) => around(o, t, z);
      const [ma, mb] = [mean(a.map(n)), mean(b.map(n))];
      const place = z === "Mid" ? "in Mid" : `around ${z}`;
      for (const [key, text, f] of [
        ["none", `Nobody ${place}`, (o: OpRound) => n(o) === 0],
        ["one", `One or none ${place}`, (o: OpRound) => n(o) <= 1],
        ["two", `Two or more ${place}`, (o: OpRound) => n(o) >= 2],
        ["three", `Three or more ${place}`, (o: OpRound) => n(o) >= 3],
      ] as const) {
        const c = contrast(
          a.map((o) => ({ g: o.g, hit: f(o) })),
          b.map((o) => ({ g: o.g, hit: f(o) })),
        );
        if (c.d <= 0 || c.a.k < 3) continue;
        out.push({ key: `${z}.${key}`, text, z, c, meanA: ma, meanB: mb });
      }
    }
    settle(out);
    // the clearest statement per zone says it all
    const best = new Map<string, Shape>();
    for (const s of [...out].sort((x, y) => x.c.p - y.c.p)) if (!best.has(s.z)) best.set(s.z, s);
    return [...best.values()].sort((x, y) => x.c.p - y.c.p);
  }

  return { around, readable, company, support, compare, zones };
}
export type Structure = ReturnType<typeof createStructure>;
