import type { TeamProfile } from "./types";
import { smoothWr } from "./format";

export type VetoAction = "ban" | "pick" | "decider";

export interface VetoSlot {
  step: number;
  who: "us" | "them" | "decider";
  action: VetoAction;
  map: string;
  confidence: number; // 0..1, share of the team's history for this choice among remaining maps
  why: string;
  alternatives: { map: string; p: number }[];
}

/** Maps in the current pool: every map seen in either team's three most recent veto series. */
export function activePool(us: TeamProfile, them: TeamProfile): string[] {
  const seen = new Set<string>();
  for (const t of [us, them]) {
    for (const v of t.veto.history.slice(0, 3)) for (const s of v.steps) seen.add(s.map);
  }
  if (seen.size >= 7) return [...seen].slice(0, 7 + Math.max(0, seen.size - 7));
  // Fall back to the most played maps across both teams
  const counts = new Map<string, number>();
  for (const t of [us, them]) for (const g of t.games) counts.set(g.map, (counts.get(g.map) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([m]) => m);
}

function strength(t: TeamProfile, map: string) {
  const p = t.pool[map];
  return p ? smoothWr(p.w, p.l) : 0.4;
}

function record(t: TeamProfile, map: string) {
  const p = t.pool[map];
  return p ? `${p.w}–${p.l}` : "0–0";
}

/** Rank maps by how likely this team is to ban (or pick) it, using its veto history and results. */
function preference(t: TeamProfile, remaining: string[], action: "ban" | "pick", nth: number) {
  const hist = action === "ban" ? (nth === 0 ? t.veto.firstBan : t.veto.secondBan) : t.veto.firstPick;
  const all = action === "ban" ? t.veto.bans : t.veto.picks;
  const scores = remaining.map((m) => {
    const h = (hist[m] ?? 0) * 2 + (all[m] ?? 0);
    const wr = strength(t, m);
    const prior = action === "ban" ? 1 - wr : wr;
    return { map: m, s: h + prior * 1.5 + 0.1 };
  });
  const total = scores.reduce((a, b) => a + b.s, 0);
  return scores.map((x) => ({ map: x.map, p: x.s / total })).sort((a, b) => b.p - a.p);
}

export function predictVeto(us: TeamProfile, them: TeamProfile, weStart = true, pool?: string[]): VetoSlot[] {
  let remaining = pool && pool.length >= 3 ? [...pool] : activePool(us, them);
  const order: ("us" | "them")[] = weStart ? ["us", "them"] : ["them", "us"];
  const plan: { who: "us" | "them"; action: "ban" | "pick"; nth: number }[] = [
    { who: order[0], action: "ban", nth: 0 },
    { who: order[1], action: "ban", nth: 0 },
    { who: order[0], action: "pick", nth: 0 },
    { who: order[1], action: "pick", nth: 0 },
    { who: order[0], action: "ban", nth: 1 },
    { who: order[1], action: "ban", nth: 1 },
  ];
  const out: VetoSlot[] = [];
  plan.forEach((s, i) => {
    if (!remaining.length) return;
    if (s.who === "us") {
      // Our recommendation: ban where they are strongest relative to us, pick where we are.
      const ranked = remaining
        .map((m) => ({ map: m, edge: strength(us, m) - strength(them, m) }))
        .sort((a, b) => (s.action === "ban" ? a.edge - b.edge : b.edge - a.edge));
      const m = ranked[0].map;
      const why =
        s.action === "ban"
          ? `${them.team.name} ${record(them, m)} here, us ${record(us, m)}.`
          : `We are ${record(us, m)}, ${them.team.name} ${record(them, m)}.`;
      out.push({ step: i + 1, who: "us", action: s.action, map: m, confidence: 1, why, alternatives: ranked.slice(1, 3).map((r) => ({ map: r.map, p: 0 })) });
      remaining = remaining.filter((x) => x !== m);
    } else {
      const ranked = preference(them, remaining, s.action, s.nth);
      const m = ranked[0].map;
      const hist = s.action === "ban" ? them.veto.bans[m] ?? 0 : them.veto.picks[m] ?? 0;
      const why =
        hist > 0
          ? `${s.action === "ban" ? "Banned" : "Picked"} in ${hist} of ${them.veto.series} recorded vetoes. ${record(them, m)} on it.`
          : `Fits their results: ${record(them, m)} on it.`;
      out.push({ step: i + 1, who: "them", action: s.action, map: m, confidence: ranked[0].p, why, alternatives: ranked.slice(1, 3) });
      remaining = remaining.filter((x) => x !== m);
    }
  });
  if (remaining.length) {
    const m = remaining[0];
    out.push({
      step: 7, who: "decider", action: "decider", map: m, confidence: 1 / remaining.length,
      why: `Us ${record(us, m)}, ${them.team.name} ${record(them, m)}.`, alternatives: remaining.slice(1).map((x) => ({ map: x, p: 0 })),
    });
  }
  return out;
}
