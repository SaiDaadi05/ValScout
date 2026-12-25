import { type AbilitySpec, type Figure, type Status, type Zone } from "../abilityData.ts";

/** Where a figure comes from, in a word or two. */
export const SOURCE: Record<Status, string> = {
  "game-files": "Game files",
  "patch-notes": "Patch notes",
  "in-game": "Measured in game",
  estimated: "Wiki estimate",
  community: "Community figure",
  derived: "Worked out",
  unverified: "Our guess",
};
export const isSure = (f: Figure) => f.s === "game-files" || f.s === "patch-notes" || f.s === "in-game";

export interface Fact {
  what: string;
  value: string;
  /** null: nobody publishes it */
  f: Figure | null;
}
const m = (f: Figure | null | undefined) => (f ? `${+f.v.toFixed(2)} m` : "not published");
const s = (f: Figure) => `${+f.v.toFixed(2)} s`;

const ROLE: Record<Zone["role"], string> = { area: "", inner: "inner ", detect: "trigger ", vision: "sight ", leash: "keep within ", travel: "travel ", secondary: "outer " };
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

/** The figures behind an ability's drawing, main ones first. */
export function factsOf(a: AbilitySpec): Fact[] {
  const out: Fact[] = [];
  const add = (what: string, f: Figure | null | undefined, value: string) => {
    if (f !== undefined) out.push({ what: cap(what), f, value });
  };
  for (const z of a.zones) {
    const g = z.geo;
    const r = ROLE[z.role];
    switch (g.type) {
      case "circle":
        add(`${r}radius`, g.r, m(g.r));
        break;
      case "sight":
        if (g.r) add(`${r}radius`, g.r, m(g.r));
        break;
      case "cone":
        if (g.r) add(`${r}reach`, g.r, m(g.r));
        add(`${r}angle`, g.angle, g.angle ? `${g.angle.v}°` : "not published");
        break;
      case "rect":
        add(`${r}length`, g.length, m(g.length));
        add(`${r}width`, g.width, m(g.width));
        if (g.start) add("starts", g.start, `${g.start.v} m ahead`);
        break;
      case "wall":
        add(g.wire ? "wire" : "length", g.length, m(g.length));
        break;
      case "lanes":
        add("length", g.front, `${g.front.v + g.back.v} m`);
        add("lane width", g.gap, m(g.gap));
        break;
      case "cross":
        add("orb to orb", g.span, m(g.span));
        break;
      case "path":
        add(`${r}length`, g.length, m(g.length));
        break;
      default:
        break;
    }
  }
  if (a.cast.range) add("cast range", a.cast.range, m(a.cast.range));
  if (a.cast.fixed) add("lands", a.cast.fixed, `${a.cast.fixed.v} m ahead`);
  if (a.cast.maxTravel) add("flies", a.cast.maxTravel, `${a.cast.maxTravel.v} m`);
  if (a.cast.leash) add("works within", a.cast.leash, m(a.cast.leash));
  const T = a.timing;
  if (T.windup || T.activation) {
    const f = T.windup ?? T.activation!;
    out.push({ what: "Takes to come up", f, value: s({ ...f, v: (T.windup?.v ?? 0) + (T.activation?.v ?? 0) }) });
  }
  if (T.duration) add("lasts", T.duration, s(T.duration));
  else if (T.persists) out.push({ what: "Lasts", f: null, value: "until it is broken" });
  return out.filter((x, i) => out.findIndex((y) => y.what === x.what && y.value === x.value) === i);
}
/** The weakest source among the figures its area is drawn from. */
export function sizeSource(a: AbilitySpec): Figure | null {
  const z = a.zones.find((q) => q.role === "area") ?? a.zones[0];
  if (!z) return null;
  const g = z.geo;
  const all = "r" in g ? [g.r] : g.type === "rect" ? [g.length, g.width] : g.type === "wall" ? [g.length] : g.type === "path" ? [g.length] : g.type === "cross" ? [g.span] : g.type === "lanes" ? [g.front] : [];
  const f = all.filter((x): x is Figure => !!x);
  return f.find((x) => !isSure(x)) ?? f[0] ?? null;
}
