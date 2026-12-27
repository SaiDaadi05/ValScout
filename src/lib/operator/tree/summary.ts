import { count, median } from "../../playcall/math.ts";
import type { Node } from "./nodes.ts";
import type { After, Side, TreeRound } from "./types.ts";

/** Everything the panel says about a set of rounds, counted here and now, so it follows every click and filter. */
export function summarize(n: Node) {
  const L = n.rounds;
  const met = L.filter((r) => r.contact);
  const near = L.filter((r) => r.nearest !== null);
  return {
    players: count(L, (r) => r.player),
    /** rounds with a first fight, and the ones it won */
    met,
    first: met.filter((r) => r.contact!.first),
    when: median(met.map((r) => r.contact!.t)),
    kills: L.reduce((s, r) => s + r.kills, 0),
    died: L.filter((r) => r.died),
    /** rounds that say how far the closest teammate was, and the ones with nobody within 20 m */
    near,
    alone: near.filter((r) => r.nearest! > 20),
    mates: count(
      L.flatMap((r) => r.mates),
      (x) => x,
    ),
    help: count(
      L.flatMap((r) => r.help),
      ([a, p]) => `${a}|${p}`,
    ),
  };
}

export const MOVE: Record<After, string> = {
  stays: "Stays on the spot",
  repeeks: "Leaves and comes back",
  back: "Falls back inside the area",
  rotates: "Leaves the area",
  dies: "Dies",
  drops: "Gives the Operator up",
};

/** What it does in the ten seconds after the first contact, most common first. */
export function moves(L: TreeRound[]) {
  const read = L.filter((r) => r.after);
  return {
    of: read.length,
    rows: count(read, (r) => r.after!.move).map(([move]) => ({ move, label: MOVE[move as After], rounds: read.filter((r) => r.after!.move === move) })),
  };
}

/** Where the other four stand at 1:25, average per part of the map: with it here against with it elsewhere. */
export function formation(side: Side, here: TreeRound[]) {
  const zones = count(
    side.rounds.flatMap((r) => Object.keys(r.four ?? {})),
    (z) => z,
  ).flatMap(([z]) => (z === "Spawn" ? [] : z));
  const ids = new Set(here.map((r) => r.i));
  const a = here.filter((r) => r.four);
  const b = side.rounds.filter((r) => !ids.has(r.i) && r.four);
  const mean = (l: TreeRound[], z: string) => (l.length ? l.reduce((s, r) => s + (r.four![z] ?? 0), 0) / l.length : 0);
  return { a: a.length, b: b.length, rows: zones.map((z) => ({ z, here: mean(a, z), else: mean(b, z) })) };
}
