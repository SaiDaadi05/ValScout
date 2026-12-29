import type { Engine } from "@/lib/playcall/engine";
import { KNOW_NAME, KNOW_TEXT, type Know, type Verdict } from "../../../lib/playcall/cues.ts";
import { clock, count, interval, lower, median, plural } from "../../../lib/playcall/math.ts";
import type { Round } from "@/lib/playcall/model";
import { inZone } from "../../../lib/playcall/names.ts";
import { inAt, noRead, type AttDef, type Read } from "../../../lib/playcall/reads.ts";
import type { Fact } from "./facts";

export type Spots = Record<string, { u: number; v: number }>;
export type Tried = ReturnType<Engine["P"]["tried"]>[number];

/** One thing they can do, how to know it, and what we do then. The numbers are counted, what we do is a suggestion. */
export interface Path {
  key: string;
  side: AttDef;
  /** what our players notice, a few words */
  see: string;
  /** when it is known */
  when: string;
  /** what follows, with the count in it */
  what: string;
  k: number;
  n: number;
  /** the count is clearly away from normal */
  sure: boolean;
  /** what is normal, in words */
  normal: string | null;
  rs: Round[];
  hit: (r: Round) => boolean;
  at: (r: Round) => number;
  t: number;
  know: Know | null;
  /** the site it is about */
  site: string | null;
  say: string;
  act: string;
  /** who would call it */
  to: string | null;
  /** the call of the call sheet that goes with it */
  read?: string;
  fact?: string;
  spots: Spots;
  steps: [number, string][];
  ids: string[];
}
export interface Topic {
  key: string;
  name: string;
  side: AttDef;
  /** the question or the moment where the paths split */
  head: string;
  sub: string;
  /** what is done before the paths split, and by whom */
  first: { who: string | null; text: string };
  paths: Path[];
}
/** Fewer rounds than this are shown one by one instead of as a count. */
export const FEW = 8;

export function createPaths(E: Engine, { M, R, P, V, Q }: Engine = E) {
  const T = M.them.name;
  const five = M.us.lineup;
  const strong = (v: Verdict) => v === "held" || v === "lean";
  const point = (callout: string) => {
    const [u, v] = M.map.cen[M.names.indexOf(callout)] ?? [0.5, 0.5];
    return { u, v };
  };
  /** Where our five usually stand on defense, nobody on top of anybody. */
  const home: Spots = {};
  {
    const taken = new Set<string>();
    for (const n of five) {
      const c = P.posts[n].callout;
      const p = point(c);
      home[n] = taken.has(c) ? { u: p.u + 0.05, v: p.v + 0.02 } : p;
      taken.add(c);
    }
  }
  const openingOf = (z: string | null) => (z && M.openings.some((o) => o.key === z) ? z : null);
  const planFor = (z: string | null) => {
    const key = openingOf(z);
    return key ? P.against(key) : null;
  };
  const wins = (rs: Round[]) => rs.filter((r) => r.w).length;
  const lost = (rs: Round[]) => rs.length - wins(rs);
  const ends = (rs: Round[]) => {
    const m = M.mix(rs);
    return [...M.sites.map((z) => [z, m.by[z] ?? 0] as const).filter(([, n]) => n), ...(m.no ? [["no plant", m.no] as const] : [])].map(([z, n]) => `${z} ${n}`).join(", ");
  };
  const DEFAULT: [number, string][] = [
    [20, "Nobody leaves the default"],
    [35, "Rotate on contact, not on noise"],
    [50, "Keep one smoke for a late plant"],
  ];

  /** A read of the call sheet as a path. */
  function ofRead(x: Read, att: Round[], def: Round[]): Path | null {
    const d = x.data(att, def);
    const j = d.judge;
    if (!j.n) return null;
    const none = noRead(d);
    const theirs = x.side === "att";
    const plan = theirs ? (none ? null : planFor(x.z)) : null;
    const at = d.at;
    const fight = x.cue.some((p) => p.k === "fight");
    const steps: [number, string][] = theirs
      ? (plan?.steps ?? [[Math.min(d.t, 20), `Call what you see: ${lower(x.name)}`], ...DEFAULT.map(([t, s], i): [number, string] => [t, i ? s : `${x.act}.`.replace("..", ".")])])
      : P.hit.steps;
    return {
      key: x.id, side: x.side, see: x.name, when: fight ? "First kill" : d.fixed ? clock(d.t) : `about ${clock(d.t)}`,
      what: none && theirs ? `No site stands out: ${ends(d.rs)}.` : `${x.want} in ${j.k} of ${j.n}.`,
      k: j.k, n: j.n, sure: !none, normal: `${theirs ? "Normally" : "Otherwise"} ${d.rest ? `${d.rest[0]} of ${d.rest[1]}` : `${Math.round(j.base * 100)}%`}`,
      rs: d.rs, hit: x.isHit, at, t: d.t, know: theirs ? d.know : 4, site: M.sites.includes(x.z) ? x.z : null,
      say: x.say, act: x.act, to: x.to, read: x.id, spots: theirs ? (plan?.at ?? home) : {}, steps, ids: [x.id],
    };
  }

  function defense(att: Round[], def: Round[]): Topic[] {
    const out: Topic[] = [];
    const reads = (ids: string[]) => ids.flatMap((id) => { const x = R.byId.get(id); const p = x && ofRead(x, att, def); return p ? [p] : []; });
    if (R.look) {
      const { callout, t } = R.look;
      const paths = reads(["look", "clear", "busy"]).map((p) => ({
        ...p, see: p.key === "look" ? "Someone is there" : p.key === "clear" ? (R.byId.has("busy") ? "Empty, and Mid is quiet" : "Nobody is there") : "Empty, but Mid is busy",
      }));
      const who = R.byId.get("look")?.to ?? null;
      if (paths.length > 1)
        out.push({
          key: "look", side: "att", name: `One look at ${clock(t)}`, head: paths.some((p) => p.sure) ? `One look at ${clock(t)} decides where we stand.` : `What one look at ${clock(t)} tells us.`,
          sub: `${plural(att.length, "attack round")} of ${T}, split by what is ${inAt(callout)} ${callout}.`,
          first: { who, text: `${who ?? "Somebody"} looks into ${callout}.` }, paths,
        });
    }
    const starts = M.openings.filter((o) => o.key !== "over").map((o) => ({ o, rs: att.filter((r) => r.opening === o.key) })).filter((x) => x.rs.length).sort((a, b) => b.rs.length - a.rs.length).slice(0, 4);
    if (starts.length)
      out.push({
        key: "starts", side: "att", name: "How they start", head: starts.length > 1 ? `They start in ${["", "", "two", "three", "four"][starts.length]} ways. This is our answer to each.` : "They always start the same way here.",
        sub: `Where the ${T} attackers are at 1:20 in ${plural(att.length, "round")}.`, first: { who: null, text: "Count them at 1:20." },
        paths: starts.map(({ o, rs }): Path => {
          const z = M.topSite(M.mix(rs));
          const k = rs.filter((r) => r.site === z).length;
          const j = Q.judge(rs, (r) => r.site === z, Q.share(att, z), att);
          const sure = strong(j.verdict);
          const plan = P.against(o.key);
          const helper = five.find((n) => plan.at[n].u !== home[n].u && plan.at[n].v !== home[n].v);
          const read = R.byId.get(plan.ids[0] ?? "");
          return {
            key: o.key, side: "att", see: o.name, when: "1:20", what: sure ? `They plant ${z} in ${k} of ${rs.length}.` : `No site stands out: ${ends(rs)}.`, k, n: rs.length, sure,
            normal: `Normally ${att.filter((r) => r.site === z).length} of ${att.length}`, rs, hit: (r) => r.site === z, at: () => 20, t: 20, know: 1, site: sure ? z : null,
            say: `${plan.title}.`, act: plan.steps[1]?.[1] ?? "", to: helper ?? read?.to ?? null, spots: plan.at, steps: plan.steps, ids: plan.ids,
          };
        }),
      });
    const fights = reads(R.reads.filter((x) => /^(won|lost)/.test(x.id) && x.side === "att").map((x) => x.id)).sort((a, b) => Number(b.sure) - Number(a.sure) || b.n - a.n).slice(0, 4);
    if (fights.length > 1)
      out.push({
        key: "fight", side: "att", name: "After the first kill", head: fights.some((p) => p.sure) ? "The first kill tells you where the round goes." : "The first kill says little about where they go.", sub: `${T} attack rounds, by where the first fight was and who won it.`,
        first: { who: null, text: "Read the kill feed." }, paths: fights,
      });
    return out;
  }

  function attack(att: Round[], def: Round[]): Topic[] {
    const out: Topic[] = [];
    const call = (id: string) => R.byId.get(id);
    const base = (over: Partial<Path> & Pick<Path, "key" | "see" | "when" | "rs" | "t" | "at">): Path => {
      const n = over.rs.length;
      const k = lost(over.rs);
      const rest = def.filter((r) => !over.rs.includes(r));
      const all = lost(def) / Math.max(1, def.length);
      const [lo, hi] = interval(k, n);
      return {
        side: "def", what: `Attackers win ${k} of ${n}.`, k, n, sure: n >= FEW && (lo > all || hi < all), normal: rest.length ? `Otherwise ${lost(rest)} of ${rest.length}` : null, hit: (r) => !r.w, know: 4, site: null,
        say: "Keep the plan.", act: "", to: R.flex ?? null, spots: {}, steps: P.hit.steps, ids: P.hit.ids, ...over,
      };
    };
    const first = (r: Round) => M.fight(r);
    const won = def.filter((r) => first(r)?.won === 0);
    const down = def.filter((r) => first(r)?.won === 1);
    const quiet = def.filter((r) => !first(r));
    const firstCall = call("first");
    const [a, b] = [interval(lost(won), won.length), interval(lost(down), down.length)];
    if (won.length && down.length)
      out.push({
        key: "fight", side: "def", name: "After the first kill", head: a[0] > b[1] ? "Our attack is decided by the first kill." : won.length + down.length < 20 ? "What the first kill does to our attack." : "The first kill alone does not decide our attack.", sub: `${plural(def.length, "round")} in which ${T} defended.`, first: { who: firstCall?.to ?? null, text: "Look for one fight we can trade." },
        paths: [
          base({ key: "first", see: "We have the first kill", when: "First kill", rs: won, t: 25, at: (r) => first(r)?.t ?? 25, say: firstCall?.say ?? "Up one, go.", act: firstCall?.act ?? "Trade distance, then plant", to: firstCall?.to ?? null, read: firstCall ? "first" : undefined, ids: P.hit.ids }),
          base({ key: "down", see: "They have the first kill", when: "First kill", rs: down, t: 25, at: (r) => first(r)?.t ?? 25, say: "Down one, slow it down.", act: "Nobody peeks again. Go back together, use what is left on one site", steps: [[5, "Take space in twos, nobody dies alone"], [25, "Down one: come back together, no second duel"], [40, `Put everything on one site${P.hit.go[0] ? `, best ${P.hit.go[0]}` : ""}`], [55, "Plant where two can cover it"]] }),
          ...(quiet.length ? [base({ key: "none", see: "No kill before the plant", when: "At the plant", rs: quiet, t: 40, at: (r) => r.pt ?? Math.min(40, r.dur), say: "Nobody fell, plant and hold.", act: "Two watch the way they come back from, one stays on the spike" })] : []),
        ],
      });
    const hold = call("hold");
    const sites = M.sites.map((z) => ({ z, rs: def.filter((r) => r.site === z) })).filter((x) => x.rs.length);
    if (sites.length > 1)
      out.push({
        key: "plant", side: "def", name: "Where to plant", head: P.hit.avoid ? `Do not plant ${P.hit.avoid} when we can choose.` : `Where ${T} take a site back, and where they do not.`,
        sub: `${sites.reduce((s, x) => s + x.rs.length, 0)} plants against ${T}.`, first: { who: null, text: "We choose the site." },
        paths: sites.map(({ z, rs }) => {
          const avoid = z === P.hit.avoid;
          const from = count(rs.flatMap((r) => M.defenders(r).filter((j) => M.aliveAt(r, j, r.pt! + 8)).map((j) => M.zoneOf(r, Math.min(r.pt! + 8, r.dur), j))), (x) => (x && x !== z && x !== "Spawn" ? x : null))[0]?.[0];
          return base({
            key: `site${z}`, see: `We plant ${z}`, when: "After the plant", site: z, rs, t: 60, at: (r) => Math.min((r.pt ?? 0) + 4, r.dur), what: `${T} take it back in ${wins(rs)} of ${rs.length}.`,
            say: avoid && hold ? hold.say : `${z} is good for us.`, act: avoid && hold ? hold.act : from ? `Watch the way from ${from}. Most of them who are not on ${z} come from there` : "Two stay alive to cover the spike", to: hold?.to ?? null, read: avoid && hold ? "hold" : undefined,
          });
        }).map((p) => (p.key !== `site${P.hit.avoid}` && !(p.k / p.n >= 0.5) ? { ...p, say: `${p.site} is hard to hold.` } : p)),
      });
    const setups = V.children(def, []).filter((x) => x.rs.length).slice(0, 4);
    if (setups.length > 1)
      out.push({
        key: "setup", side: "def", name: "How they set up", head: "What they show at 1:30, and where it opened up.", sub: `Players near each site when ${T} defend, ${plural(def.length, "round")}.`, first: { who: null, text: "Count them at 1:30." },
        paths: setups.map(({ k, rs }) => {
          const best = M.sites.map((z) => { const L = rs.filter((r) => r.site === z); return { z, n: L.length, w: lost(L), p: interval(lost(L), L.length)[0] }; }).filter((x) => x.n >= 4).sort((a, b) => b.p - a.p)[0];
          return base({
            key: `setup.${k}`, see: k === "Other set-ups" ? "Anything else" : k.split(", ").map((x) => { const [n, z] = x.split(" "); return `${n} ${inZone(z)}`; }).join(", "), when: "1:30", rs, t: 10, at: () => 10, know: 1, site: best?.z ?? null,
            say: best ? `Look at ${best.z} first.` : "Keep the plan.", act: best ? `Attackers who planted ${best.z} against this won ${best.w} of ${best.n}` : "Too few plants against it to name a site",
          });
        }),
      });
    const fakes = R.reads.filter((x) => x.id.startsWith("show")).flatMap((x) => { const p = ofRead(x, att, def); return p ? [p] : []; }).slice(0, 4);
    if (fakes.length)
      out.push({ key: "fake", side: "def", name: "Who moves when we show", head: `Show three, and see whether ${T} move.`, sub: "Rounds in which three attackers were at one site by 1:25.", first: { who: null, text: "Three go loud on one site." }, paths: fakes });
    return out;
  }

  /** A finding from the War Room that no path covers. */
  function ofFact(f: Fact, att: Round[], def: Round[], side: AttDef): Path | null {
    const own = f.side === "both" ? side : f.side;
    if (f.read) {
      const x = R.byId.get(f.read);
      return x ? { ...(ofRead(x, att, def) ?? ofRead(x, R.ATT, R.DEF)!), fact: f.id } : null;
    }
    const plan = own === "att" ? planFor(f.site ?? null) : null;
    const at = (r: Round) => Math.min(f.t ?? M.fight(r)?.t ?? 20, r.dur);
    return {
      key: `fact.${f.id}`, fact: f.id, side: own, see: f.head.replace(/\.$/, ""), when: f.t !== null ? clock(f.t) : f.kind === "money" ? "Buy phase" : "First kill", what: f.line.endsWith(".") ? f.line : `${f.line}.`,
      k: f.k, n: f.n, sure: !f.verdict || strong(f.verdict), normal: null, rs: f.rs, hit: f.hit ?? (() => true), at, t: f.t ?? median(f.rs.map(at)) ?? 20, know: null, site: f.site ?? null,
      say: f.answer ?? "Agree on an answer.", act: "", to: R.flex ?? null, spots: own === "att" ? (plan?.at ?? home) : {}, steps: own === "att" ? (plan?.steps ?? DEFAULT) : P.hit.steps, ids: [],
    };
  }

  /** What defenders did that went with fewer wins for them, the clear ones first. A won first fight is luck as much as a plan, so it comes last. */
  function worked(rs: Round[]): Tried[] {
    const fight = (x: Tried) => Number(/first fight/.test(x.label));
    return P.tried(rs).filter((x) => x.d < 0).sort((a, b) => Number(b.clear) - Number(a.clear) || fight(a) - fight(b) || a.d - b.d);
  }

  /** Abilities we used around a site in our own defense rounds here: in how many of them. */
  function ours(z: string | null) {
    const rs = M.us.r.filter((r) => r.s === 1);
    const zone = z ?? null;
    if (!rs.length) return { n: 0, list: [] as { a: string; who: string; n: number }[] };
    return {
      n: rs.length,
      list: V.thrown(rs, 0, 45).map((x) => ({ a: x.a, who: x.who, n: new Set(x.cs.filter((c) => !zone || M.floor.zoneAt(c.u, c.v) === zone).map((c) => c.r.id)).size }))
        .filter((x) => x.n >= 2 && five.includes(x.who)).sort((a, b) => b.n - a.n).slice(0, 5),
    };
  }

  /** Where the call belongs on the map: the place to look at, the fight or the site. */
  function placeOf(x: Read): { name: string; u: number; v: number } {
    const spot = x.cue.find((p) => (p.k === "spot" || p.k === "empty") && p.c.length) as { c: string[] } | undefined;
    // an empty look says where they are not, so the call about Mid or the site it leans to stands elsewhere
    const mid = x.cue.find((p) => (p.k === "seen" || p.k === "unseen") && p.z === "Mid");
    if (spot && !mid) return { name: spot.c[0], ...point(spot.c[0]) };
    const zone = mid && x.id === "busy" ? "Mid" : (x.cue.flatMap((p) => ("z" in p && p.z ? [p.z] : []))[0] ?? x.z);
    const z = x.id === "clear" ? x.z : zone;
    const site = M.map.sites.find((s) => s.name === z);
    if (site) return { name: `${z} Site`, u: site.u, v: site.v };
    const own = M.names.flatMap((_, i) => (M.map.reg[i] === z ? [M.map.cen[i]] : []));
    if (!own.length) return { name: "Mid", u: 0.5, v: 0.5 };
    return { name: z, u: own.reduce((s, c) => s + c[0], 0) / own.length, v: own.reduce((s, c) => s + c[1], 0) / own.length };
  }

  return { home, topics: (side: AttDef, att: Round[], def: Round[]) => (side === "att" ? defense(att, def) : attack(att, def)), ofRead, ofFact, worked, ours, placeOf, ends };
}
export type Paths = ReturnType<typeof createPaths>;
export const knowText = (k: Know) => `${KNOW_NAME[k]}|${KNOW_TEXT[k]}`;
