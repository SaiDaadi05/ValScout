import type { League, TeamProfile } from "./types";
import { fmtMetric, pct, smoothWr, title } from "./format";

export interface Deviation {
  key: string;
  label: string;
  group: string;
  kind: "pct" | "sec" | "num";
  value: number;
  mean: number;
  sd: number;
  z: number;
  rank: number; // 1 = highest in league
  of: number;
  us: number | null;
}

export function deviations(them: TeamProfile, league: League | undefined, us?: TeamProfile): Deviation[] {
  if (!league) return [];
  const out: Deviation[] = [];
  for (const [key, info] of Object.entries(them.metricInfo)) {
    const v = them.metrics[key];
    const base = league.metrics[key];
    if (v === null || v === undefined || !base || !base.sd) continue;
    const vals = Object.values(base.values).sort((a, b) => b - a);
    out.push({
      key, label: info[0], kind: info[1], group: info[2], value: v, mean: base.mean, sd: base.sd,
      z: (v - base.mean) / base.sd, rank: vals.findIndex((x) => x <= v) + 1 || vals.length, of: vals.length,
      us: us?.metrics[key] ?? null,
    });
  }
  return out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
}

/** What a coach should do about an unusual tendency. Keyed by metric and direction. */
const ADVICE: Record<string, { hi: string; lo: string }> = {
  atk_rw: { hi: "Their attack is the threat. Invest in retake setups and info util.", lo: "Their attack struggles. Play standard holds and make them force it." },
  def_rw: { hi: "Hard to crack on defense. Expect stacked sites; use slow defaults.", lo: "Their defense leaks. Fast hits should pay off." },
  pistol_wr: { hi: "Strong pistol team. Prep a pistol strat you haven't shown.", lo: "Pistols are a weakness. Be aggressive with pistol utility." },
  conv_after_pistol: { hi: "They convert pistol wins. Expect a full save on our side, not a force.", lo: "They throw bonus rounds. Force buy after losing pistol." },
  break_after_pistol_loss: { hi: "They often break our bonus round. Buy armor on round 2.", lo: "They rarely break bonuses. A light buy on round 2 is safe." },
  eco_wr: { hi: "Dangerous on ecos. Don't over-peek; respect stacks and rushes.", lo: "Ecos are free rounds. Trade them out efficiently." },
  half_wr: { hi: "Their half buys win often. Don't drop guard on their light rounds.", lo: "Their half buys rarely win." },
  full_wr: { hi: "Excellent gun-round team. Win the economy war.", lo: "Beatable in gun rounds." },
  anti_eco_wr: { hi: "Rarely lose to ecos.", lo: "They drop rounds to ecos. Hero-eco with stacked rushes." },
  force_after_pistol_loss: { hi: "Usually force after losing pistol. Buy armor for round 2.", lo: "Usually save after losing pistol. Round 2 can be light." },
  fk_share: { hi: "They win the opening duel. Avoid dry peeks; use util to take first contact.", lo: "They lose openings. Take early fights." },
  fk_atk: { hi: "Aggressive entries on attack. Play off-angles and retake.", lo: "Passive on attack. Push for early info." },
  fk_def: { hi: "Aggressive defense: expect early peeks and OP picks. Clear angles with util first.", lo: "Passive defense. Take map control early." },
  fk_conv: { hi: "They close out man-advantage rounds well.", lo: "They throw man advantages. Keep playing for the retake." },
  fd_recover: { hi: "They recover from a first death. Don't relax after an opening kill.", lo: "Once down a player they fold. Push the advantage fast." },
  plant_rate: { hi: "They plant a lot. Prepare retake utility.", lo: "They struggle to plant. Hold choke points." },
  post_plant_wr: { hi: "Strong post-plants. Save util for the retake or play for the defuse.", lo: "Weak post-plants. Retakes are worth committing to." },
  retake_wr: { hi: "Strong retakers. Plant for safe post-plant spots.", lo: "Weak retakes. Get the plant down and play post-plant." },
  plant_time: { hi: "Slow plants: they default long. Hold your setups patiently.", lo: "Fast plants: expect rushes. Stack and use early info." },
  first_contact_atk: { hi: "Slow attack tempo. Avoid over-rotating early.", lo: "Fast tempo. Early info utility is key." },
  op_rate_atk: { hi: "Operator on attack. Watch for early mid picks.", lo: "Rarely an Operator on attack." },
  op_rate_def: { hi: "Heavy Operator defense. Flash/smoke the OP angles before peeking.", lo: "Rarely an Operator on defense. Wide swings are safer." },
  op_round_wr: { hi: "The Operator wins them rounds. Target the OP player early.", lo: "Their OP rounds underperform." },
  util_atk: { hi: "Utility-heavy attack. Expect full executes.", lo: "Light utility on attack. Hold aggressive angles." },
  util_def: { hi: "Utility-heavy defense: lots of stall and retake util.", lo: "Light utility on defense." },
  ult_per_map: { hi: "Ultimate-heavy team. Track ult economy every round.", lo: "They hold ultimates. Expect them in key rounds." },
  orbs_per_map: { hi: "They take ult orbs often. Contest them or punish the grab.", lo: "They skip ult orbs." },
  ability_dmg_share: { hi: "Lots of damage from abilities. Don't hold choke points blindly.", lo: "Ability damage is rare." },
  clutch_wr: { hi: "Strong clutchers. Trade in pairs in late rounds.", lo: "Weak in clutches." },
  hs_pct: { hi: "Sharp aim. Avoid long duels without utility.", lo: "Lower headshot rate." },
  trade_rate: { hi: "They trade quickly. Isolate fights.", lo: "They're slow to trade. Punish isolated players." },
  map_wr: { hi: "Strong overall.", lo: "Weak overall." },
};

export function adviceFor(d: Deviation) {
  const a = ADVICE[d.key];
  if (!a) return "";
  return d.z >= 0 ? a.hi : a.lo;
}

export interface Insight {
  kind: "Map" | "Player" | "Economy" | "Operator" | "Utility" | "Tempo" | "Duels" | "Rounds";
  color: string;
  tint: string;
  big: string;
  label: string;
  text: string;
  action: string;
  href: string;
}

const PLAIN: [string, string] = ["#94A3B8", "#1A2438"];
const KIND_STYLE: Record<string, [string, string]> = {
  Map: PLAIN, Player: PLAIN, Economy: PLAIN, Operator: PLAIN, Utility: PLAIN, Tempo: PLAIN, Duels: PLAIN, Rounds: PLAIN,
};

const GROUP_HREF: Record<string, string> = {
  Economy: "/economy", Operator: "/operator", Utility: "/utility/league", Tempo: "/fights", Duels: "/opponent/metrics", Rounds: "/opponent/metrics",
};

export function threeThings(them: TeamProfile, league: League | undefined, us: TeamProfile | undefined): Insight[] {
  const out: Insight[] = [];
  const name = them.team.name;
  // 1) Comfort map
  const maps = Object.entries(them.pool)
    .filter(([, p]) => p.w + p.l >= 3)
    .sort((a, b) => smoothWr(b[1].w, b[1].l) - smoothWr(a[1].w, a[1].l));
  if (maps.length) {
    const [m, p] = maps[0];
    const ours = us?.pool[m];
    out.push({
      kind: "Map", color: KIND_STYLE.Map[0], tint: KIND_STYLE.Map[1], big: `${p.w}–${p.l}`, label: title(m),
      text: `Their best map${p.picked ? `, picked ${p.picked} time${p.picked > 1 ? "s" : ""}` : ""}. ${pct((p.atkW + p.defW) / Math.max(1, p.atkW + p.atkL + p.defW + p.defL))} rounds won.`,
      action: ours ? `Ban it early. We are ${ours.w}–${ours.l} on ${title(m)}.` : `Ban it early. We have no recent maps on ${title(m)}.`,
      href: "/veto#veto",
    });
  }
  // 2) Star player
  const star = [...them.players].sort((a, b) => b.fk + b.k * 0.3 - (a.fk + a.k * 0.3))[0];
  if (star) {
    const opNote = star.op.rounds >= 20 ? ` Holds the Operator in ${pct(star.op.rate)} of rounds (${star.op.kills} OP kills).` : "";
    out.push({
      kind: "Player", color: KIND_STYLE.Player[0], tint: KIND_STYLE.Player[1], big: star.name, label: `${star.fk} first kills`,
      text: `First kills, the most on the team, with ${star.kpr.toFixed(2)} kills per round on ${title(star.agents[0]?.agent)}.${opNote}`,
      action: star.op.rounds >= 20 ? "Plan util to clear their OP angles before peeking." : "Don't take their opening duel dry. Trade in pairs.",
      href: "/players/stats",
    });
  }
  // 3) Biggest deviation from the league
  const dev = deviations(them, league, us).filter((d) => !["map_wr", "atk_rw", "def_rw"].includes(d.key));
  const top = dev[0];
  if (top) {
    const style = KIND_STYLE[top.group] ?? KIND_STYLE.Rounds;
    out.push({
      kind: (top.group as Insight["kind"]) ?? "Rounds", color: style[0], tint: style[1],
      big: fmtMetric(top.value, top.kind), label: top.label,
      text: `${name} rank ${top.rank} of ${top.of} in the league (average ${fmtMetric(top.mean, top.kind)}).`,
      action: adviceFor(top), href: GROUP_HREF[top.group] ?? "/opponent/metrics",
    });
  }
  return out;
}
