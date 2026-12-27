import type { MapPart, Position, Side, Team, TreeRound } from "./types.ts";

export type Kind = "team" | "map" | "side" | "pos" | "round";

export interface Filters {
  player: string;
  how: "all" | "new" | "carried";
  result: "all" | "won" | "lost";
  /** only their last matches (maps played), 0 for all */
  last: 0 | 10 | 25;
}
export const NO_FILTERS: Filters = { player: "all", how: "all", result: "all", last: 0 };
export const filtered = (f: Filters) => (Object.keys(f) as (keyof Filters)[]).some((k) => f[k] !== NO_FILTERS[k]);

/** One node of Team, Map, Side, Position, Round. */
export interface Node {
  id: string;
  kind: Kind;
  name: string;
  parent: Node | null;
  children: Node[];
  rounds: TreeRound[];
  n: number;
  won: number;
  part: MapPart | null;
  side: Side | null;
  pos: Position | null;
  round: TreeRound | null;
}

const passHow = (r: TreeRound, f: Filters) => f.how === "all" || (f.how === "new" ? r.how === "bought" || r.how === "given" : r.how === "kept" || r.how === "handed");
export const passes = (r: TreeRound, f: Filters) => (f.player === "all" || r.player === f.player) && passHow(r, f) && (f.result === "all" || r.won === (f.result === "won"));

/** Matches that count under the filter, as "map|index". */
export function matchesIn(team: Team, f: Filters): Set<string> {
  const all = team.maps.flatMap((m) => m.games.map((g, i) => ({ key: `${m.map}|${i}`, d: g.date + g.id })));
  all.sort((a, b) => (a.d < b.d ? 1 : -1));
  return new Set((f.last ? all.slice(0, f.last) : all).map((x) => x.key));
}

export function buildTree(team: Team, f: Filters): { tree: Node; byId: Map<string, Node> } {
  const byId = new Map<string, Node>();
  const make = (id: string, kind: Kind, name: string, parent: Node | null, more: Partial<Node>): Node => {
    const n: Node = { id, kind, name, parent, children: [], rounds: [], n: 0, won: 0, part: null, side: null, pos: null, round: null, ...more };
    byId.set(id, n);
    return n;
  };
  const inMatches = matchesIn(team, f);
  const root = make("t", "team", team.name, null, {});
  for (const part of team.maps) {
    const m = make(`t/${part.map}`, "map", part.name, root, { part });
    for (const side of part.sides) {
      const s = make(`${m.id}/${side.s}`, "side", side.s ? "Defense" : "Attack", m, { part, side });
      const kept = side.rounds.filter((r) => passes(r, f) && inMatches.has(`${part.map}|${r.g}`));
      for (const pos of side.positions) {
        const list = kept.filter((r) => r.pos === pos.key);
        if (!list.length) continue;
        const p = make(`${s.id}/${pos.key}`, "pos", pos.name, s, { part, side, pos });
        for (const r of list) p.children.push(make(`${p.id}/${r.i}`, "round", `R${r.rn}`, p, { part, side, pos, round: r, rounds: [r], n: 1, won: +r.won }));
        s.children.push(p);
      }
      if (s.children.length) m.children.push(s);
    }
    if (m.children.length) root.children.push(m);
  }
  const sum = (n: Node) => {
    if (n.kind === "round") return;
    n.children.forEach(sum);
    n.rounds = n.children.flatMap((c) => c.rounds);
    n.n = n.rounds.length;
    n.won = n.rounds.filter((r) => r.won).length;
    if (n.kind === "team") n.children.sort((a, b) => b.n - a.n);
  };
  sum(root);
  return { tree: root, byId };
}

/** Rounds these counts are over: all rounds of a side with inventories in the feed, under the filters about matches and results. */
export function eligible(n: Node, team: Team, f: Filters): number {
  const ok = matchesIn(team, f);
  const sides = n.side && n.kind !== "map" ? [{ m: n.part!, s: n.side }] : (n.part ? [n.part] : team.maps).flatMap((m) => m.sides.map((s) => ({ m, s })));
  return sides.reduce(
    (q, { m, s }) => q + s.per.filter((p) => ok.has(`${m.map}|${p.g}`)).reduce((a, p) => a + (f.result === "won" ? p.won : f.result === "lost" ? p.known - p.won : p.known), 0),
    0,
  );
}

export const roundId = (n: Node, i: number) => {
  const side = n.side!;
  return `t/${n.part!.map}/${side.s}/${side.rounds[i].pos}/${i}`;
};

/** The closest node that still exists, for when a filter takes the open one away. */
export const nearest = (byId: Map<string, Node>, id: string) => {
  let at = id;
  while (!byId.has(at)) at = at.slice(0, at.lastIndexOf("/"));
  return at;
};
