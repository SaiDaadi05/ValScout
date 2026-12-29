import type { Engine } from "@/lib/playcall/engine";
import type { Verdict } from "@/lib/playcall/cues";
import type { Round } from "@/lib/playcall/model";
import { interval, lower } from "@/lib/playcall/math";
import { atZone } from "@/lib/playcall/names";
import { noRead } from "@/lib/playcall/reads";
import type { PageKey } from "../names";
import type { League, TeamProfile } from "@/lib/types";
import { SITUATIONS, type Economy, type EcoRound } from "./economy";
import type { Fights } from "./fights";
import type { People } from "./players";

/** What kind of statement it is. Pages must keep the four apart. */
export type Grade = "seen" | "worked" | "weak" | "idea";

/** One thing worth knowing about the opponent, with the rounds behind it. */
export interface Fact {
  id: string;
  kind: "habit" | "player" | "money" | "fight" | "retake" | "strength" | "weakness" | "change";
  grade: Grade;
  /** which of our halves it matters in: when they attack we defend */
  side: "att" | "def" | "both";
  /** a full sentence, for a headline: "Somebody in C Lobby means C." */
  head: string;
  /** one more line: what it is counted on */
  line: string;
  k: number;
  n: number;
  /** what is normal, 0 to 1 */
  base: number | null;
  verdict: Verdict | null;
  /** 0 to 1: how far from normal, how often it comes up, and how sure, multiplied */
  weight: number;
  parts: { far: number; often: number; sure: number };
  /** rounds on this map, when it is counted there */
  rs: Round[];
  hit?: (r: Round) => boolean;
  t: number | null;
  /** rounds of the money file, for facts about buys on every map */
  eco?: EcoRound[];
  /** what we could do, always a suggestion */
  answer: string | null;
  /** read in the call sheet that goes with it */
  read?: string;
  player?: string;
  site?: string;
  /** page with the details */
  page: PageKey;
  params: Record<string, string | undefined>;
}

export function createFacts(E: Engine, them: TeamProfile, league: League, eco: Economy, F: Fights, people: People) {
  const { M, R } = E;
  const [ATT, DEF] = [R.ATT, R.DEF];
  const out: Fact[] = [];
  const SURE: Record<Verdict, number> = { held: 1, lean: 0.75, few: 0.45, old: 0.3, gone: 0.1, none: 0.1 };
  const push = (f: Omit<Fact, "weight" | "parts">, all: number) => {
    const rate = f.k / Math.max(1, f.n);
    const [lo, hi] = interval(f.k, f.n);
    const base = f.base ?? 0.5;
    const far = Math.min(1, Math.abs(rate - base) * 2);
    const often = Math.min(1, (f.n / Math.max(1, all)) * 1.5);
    const sure = f.verdict ? SURE[f.verdict] : lo > base || hi < base ? 1 : 0.4;
    out.push({ ...f, parts: { far, often, sure }, weight: Math.cbrt(far * often * sure) });
  };

  // ---- what they do on this map, from the same reads as the call sheet
  for (const x of R.reads) {
    const d = x.data(ATT, DEF);
    // the first kill and the retake have their own entries below
    if (!d.judge.n || noRead(d) || x.id === "first" || x.id === "hold") continue;
    const att = x.side === "att";
    push(
      {
        id: `read-${x.id}`, kind: "habit", grade: att || x.id.startsWith("show") ? "seen" : "worked", side: x.side,
        head: att ? `${x.name}: they plant ${x.z}.` : `${x.name}: ${lower(x.want)}.`,
        line: `${d.judge.k} of ${d.judge.n} rounds, ${att ? "normally" : "otherwise"} ${Math.round(d.judge.base * 100)}%`,
        k: d.judge.k, n: d.judge.n, base: d.judge.base, verdict: d.judge.verdict, rs: d.rs, hit: x.isHit, t: d.t, answer: /review|Stay in the default/.test(x.act) ? null : `${x.act}.`.replace("..", "."),
        read: x.id, site: x.z, page: "CS", params: { read: x.id },
      },
      att ? ATT.length : DEF.length,
    );
  }

  // ---- the first kill
  for (const [side, L] of [["att", ATT], ["def", DEF]] as const) {
    const a = F.aftermath(L);
    if (a.won.n < 8 || a.lost.n < 8) continue;
    push(
      {
        id: `first-${side}`, kind: "fight", grade: "seen", side,
        head: side === "att" ? `Without the first kill their attack wins ${a.lost.w} of ${a.lost.n}.` : `Without the first kill their defense wins ${a.lost.w} of ${a.lost.n}.`,
        line: `With it they win ${a.won.w} of ${a.won.n}`, k: a.lost.w, n: a.lost.n, base: a.won.w / a.won.n, verdict: null, rs: a.lost.rs, hit: (r) => !!r.w, t: null,
        answer: side === "att" ? "Play the first fight in pairs, so it can be traded." : "Look for one fight we can trade before we hit.", page: "FT", params: {},
      },
      L.length,
    );
    const by = F.group(F.openings(L), (d) => d.zone).filter((z) => z.n >= 8 && z.key !== "Spawn");
    const all = F.tally(F.openings(L));
    for (const z of by) {
      const [lo, hi] = interval(z.k, z.n);
      const base = all.k / all.n;
      if (lo <= base && hi >= base) continue;
      push(
        {
          id: `zone-${side}-${z.key}`, kind: "fight", grade: z.k / z.n < base ? "weak" : "seen", side, head: `They ${z.k / z.n < base ? "lose" : "win"} the first fight ${atZone(z.key)}.`,
          line: `Won ${z.k} of ${z.n}, everywhere ${all.k} of ${all.n}`, k: z.k, n: z.n, base, verdict: null, rs: z.duels.map((d) => d.r), hit: (r) => !!M.fight(r)?.won, t: null,
          answer: z.k / z.n < base ? `Take the first fight ${atZone(z.key)}.` : `Do not take the first fight ${atZone(z.key)} alone.`, page: "FT", params: { zone: z.key },
        },
        L.length,
      );
    }
  }

  // ---- after our plant
  for (const z of M.sites) {
    const L = DEF.filter((r) => r.site === z);
    const all = DEF.filter((r) => r.site);
    if (L.length < 6) continue;
    const k = L.filter((r) => r.w).length;
    const base = all.filter((r) => r.w).length / all.length;
    const [lo, hi] = interval(k, L.length);
    if (lo <= base && hi >= base) continue;
    push(
      {
        id: `retake-${z}`, kind: "retake", grade: "seen", side: "def", head: `They take ${z} back ${k / L.length > base ? "more" : "less"} than the other sites.`, line: `Won ${k} of ${L.length} rounds after a plant at ${z}, all sites ${Math.round(base * 100)}%`,
        k, n: L.length, base, verdict: null, rs: L, hit: (r) => !!r.w, t: null, answer: k / L.length > base ? `Plan the plant at ${z} with two who stay alive.` : `Plant ${z} when we can choose.`, site: z, page: "CT", params: { site: z },
      },
      DEF.length,
    );
  }

  // ---- players
  for (const [side, L] of [["att", ATT], ["def", DEF]] as const)
    for (const n of M.them.lineup)
      for (const x of people.traits(n, L).slice(0, 1)) {
        if (x.weight < 0.25) continue;
        const head = x.key === "utility" ? `${n} opens with ${x.head.replace(/ early$/, "")}.` : `${n} ${lower(x.head)}.`;
        const parts = { far: Math.min(1, x.weight * 1.3), often: Math.min(1, x.n / L.length), sure: x.k >= 12 ? 1 : 0.7 };
        out.push({
          id: `player-${side}-${n}`, kind: "player", grade: "seen", side, head, line: x.line, k: x.k, n: x.n, base: x.team ? x.team.k / Math.max(1, x.team.n) : null, verdict: null, rs: x.rs, t: x.t,
          answer: people.prepare(n, L)[0]?.text ?? null, player: n, page: "PS", params: { player: n }, parts, weight: Math.cbrt(parts.far * parts.often * parts.sure),
        });
      }

  // ---- money, on every map they played
  for (const s of SITUATIONS)
    for (const side of [0, 1] as const) {
      const own = eco.pick({ s: side });
      const q = eco.next(own, s);
      // a choice that is not simply "buy what you can afford"
      const c = q.by.find((x) => (x.choice === "force" || x.choice === "save") && x.n >= 5 && x.share >= 0.35);
      if (!c || q.n < 12) continue;
      const usual = own.filter((r) => r.choice === c.choice).length / own.length;
      if (interval(c.n, q.n)[0] <= usual) continue;
      const split = c.share < 0.65;
      push(
        {
          id: `money-${s.key}-${side}`, kind: "money", grade: "seen", side: side ? "def" : "att",
          head: `${s.after} on ${side ? "defense" : "attack"} they ${c.choice}${split ? (c.share > 0.45 && c.share < 0.55 ? " half the time" : ` in ${c.n} of ${q.n}`) : ""}.`,
          line: `${c.n} of ${q.n} rounds on every map, won ${c.w} of those`, k: c.n, n: q.n, base: usual, verdict: null, rs: [], eco: c.rs, t: null,
          answer: c.choice === "save" ? "Buy armor, keep your distance and give no gun away." : "Expect short-range guns. Hold long angles.",
          page: "EC", params: { situation: s.key, side: side ? "def" : "att" },
        },
        own.length / 4,
      );
    }

  // ---- next to the league, whole season
  const better: Record<string, string> = {
    atk_rw: "on attack", def_rw: "on defense", pistol_wr: "in pistol rounds", retake_wr: "in retakes", post_plant_wr: "after their plant", fk_conv: "once they have the first kill", fd_recover: "after losing the first player", eco_wr: "in eco rounds", half_wr: "on half buys", anti_eco_wr: "against ecos", trade_rate: "at trading", clutch_wr: "in clutches",
  };
  for (const [key, text] of Object.entries(better)) {
    const L = league.metrics[key];
    const v = them.metrics[key];
    if (!L || v == null || L.n < 6) continue;
    const place = Object.values(L.values).filter((x) => x > v).length + 1;
    const z = (v - L.mean) / (L.sd || 1);
    if (Math.abs(z) < 0.9) continue;
    out.push({
      id: `league-${key}`, kind: z > 0 ? "strength" : "weakness", grade: "seen", side: "both", head: `${z > 0 ? "Strong" : "Weak"} ${text}.`,
      line: `${Math.round(v * 100)}%, place ${place} of ${L.n} teams, league average ${Math.round(L.mean * 100)}%`, k: place, n: L.n, base: null, verdict: null,
      weight: Math.min(0.8, Math.abs(z) / 3), parts: { far: Math.min(1, Math.abs(z) / 2), often: 1, sure: 0.8 }, rs: [], t: null, answer: null, page: "MB", params: {},
    });
  }

  // ---- what changed
  const since = M.them.since;
  if (since) {
    const now = M.them.lineup;
    const before = [...new Set(M.them.r.filter((r) => !r.recent).flatMap((r) => r.pn.slice(0, 5)))];
    const fresh = now.filter((n) => !before.includes(n));
    const five = (L: Round[]) => (L.length ? [...L[L.length - 1].ag.slice(0, 5)] : []);
    const [oldFive, newFive] = [five(M.them.r.filter((r) => !r.recent)), five(M.them.r)];
    const inn = newFive.filter((a) => !oldFive.includes(a));
    const L = M.them.r.filter((r) => r.recent);
    if (inn.length || fresh.length)
      out.push({
        id: "since", kind: "change", grade: "seen", side: "both", head: `Another lineup ${since.text}.`,
        line: [inn.length ? `New on this map: ${inn.map((a) => a[0].toUpperCase() + a.slice(1)).join(", ")}` : "", fresh.length ? `new player: ${fresh.join(", ")}` : ""].filter(Boolean).join("; "),
        k: L.length, n: M.them.r.length, base: null, verdict: null, weight: 0.6, parts: { far: 0.6, often: L.length / M.them.r.length, sure: 1 }, rs: L, t: null, answer: null, page: "MB", params: {},
      });
  }

  const seen = new Set<string>();
  const list = out.filter((f) => !seen.has(f.id) && seen.add(f.id)).sort((a, b) => b.weight - a.weight);
  return {
    list,
    byId: new Map(list.map((f) => [f.id, f])),
    /** the strongest facts, at most `each` of one kind, so a brief does not say one thing five times */
    top: (n: number, side?: "att" | "def", each = 2) => {
      const c = new Map<string, number>();
      return list.filter((f) => (!side || f.side === side || f.side === "both") && (c.get(f.kind) ?? 0) < each && c.set(f.kind, (c.get(f.kind) ?? 0) + 1)).slice(0, n);
    },
    about: (name: string) => list.filter((f) => f.player === name),
  };
}
export type Facts = ReturnType<typeof createFacts>;
