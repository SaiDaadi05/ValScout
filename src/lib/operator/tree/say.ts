import { clock, plural } from "../../playcall/math.ts";
import type { How } from "../types.ts";
import { eligible, type Filters, type Node } from "./nodes.ts";
import { summarize } from "./summary.ts";
import type { Team, TreeRound } from "./types.ts";

/** The one sentence a node is worth. It is written from the rounds that pass the filters, and says so when they do not show a habit. */
export function headline(n: Node, team: Team, f: Filters): string {
  const S = summarize(n);
  const of = eligible(n, team, f);
  if (!n.n) return "No Operator round passes these filters.";
  if (n.kind === "team") {
    const [who, k] = S.players[0];
    const top = n.children.slice(0, 2).map((m) => m.name);
    return `${team.name} have an Operator in ${n.n} of ${of} rounds, most of them on ${top.join(" and ")}. ${who} carries it in ${k}.`;
  }
  if (n.kind === "map") {
    const all = [1, 0].map((s) => ({ s, x: n.children.find((c) => c.side!.s === s), of: eligible({ ...n, kind: "side", side: n.part!.sides[s] }, team, f) }));
    const rate = (x: (typeof all)[number]) => (x.of ? (x.x?.n ?? 0) / x.of : 0);
    const [a, b] = rate(all[0]) >= rate(all[1]) ? all : [all[1], all[0]];
    const name = (s: number) => (s ? "defense" : "attack");
    if (rate(a) < rate(b) * 1.6 + 0.03) return `On ${n.name} the Operator comes out on both sides: ${b.x?.n ?? 0} of ${b.of} on ${name(b.s)}, ${a.x?.n ?? 0} of ${a.of} on ${name(a.s)}.`;
    return `On ${n.name} it is a weapon for ${name(a.s)}: ${a.x?.n ?? 0} of ${a.of} rounds there, ${b.x?.n ?? 0} of ${b.of} on ${name(b.s)}.`;
  }
  if (n.kind === "side") {
    const named = n.children.filter((c) => c.pos!.key !== "other").sort((a, b) => b.n - a.n);
    const [a, b] = named;
    if (n.n < 6) return `Only ${plural(n.n, "round")} with an Operator here. That is too few to call anything a habit.`;
    if (!a) return `${plural(n.n, "round")}, and a different spot nearly every time. There is no home position to prepare for.`;
    if (a.n / n.n >= 0.4) return `${a.name} is the home position: the Operator opens there in ${a.n} of ${n.n} rounds.`;
    return `It moves around. ${a.name} is the most common start with ${a.n} of ${n.n} rounds${b ? `, then ${b.name} with ${b.n}` : ""}.`;
  }
  if (n.kind === "pos") {
    const [who, k] = S.players[0];
    const where = n.pos!.key === "other" ? "These rounds open on spots used only once" : `${k === n.n ? who : `${who} (${k} of ${n.n})`} opens on ${n.name} in ${n.n} of ${n.parent!.n} rounds`;
    const met = S.met.length;
    return `${where}. ${met ? `The first fight comes at ${clock(S.when!)}, and it wins ${S.first.length} of ${met}.` : "It never meets anybody in these rounds."}`;
  }
  return roundLine(n.round!, n.part!.games[n.round!.g].opp);
}
export const HOW: Record<How, string> = {
  bought: "bought it this round",
  kept: "kept it from the round before",
  handed: "got it from a teammate who kept it",
  given: "got it bought by a teammate",
  own: "had it at the start",
  team: "picked it up from a teammate",
  enemy: "picked it up from the other side",
  unknown: "had it, the feed does not say from where",
};
export function roundLine(r: TreeRound, opp: string) {
  const fight = r.contact ? (r.contact.first ? `wins the first fight at ${clock(r.contact.t, r.plant)}` : `is hit first at ${clock(r.contact.t, r.plant)}`) : "never meets anybody";
  const end = r.lost === null ? "and keeps the Operator to the end" : r.died ? `and dies at ${clock(r.lost, r.plant)}` : `and gives it up at ${clock(r.lost, r.plant)}`;
  return `${r.player} ${fight}, gets ${r.kills ? plural(r.kills, "kill") : "no kill"} with it ${end}. ${r.won ? `The round is won against ${opp}.` : `${opp} win the round.`}`;
}
