import { LEVEL_ORDER, type Level } from "../evidence.ts";
import type { Node } from "./nodes.ts";

/** The sides a node covers. */
export const sidesOf = (n: Node): Node[] => (n.kind === "team" ? n.children.flatMap((m) => m.children) : n.kind === "map" ? n.children : n.kind === "side" ? [n] : [sideOf(n)]);
export const sideOf = (n: Node): Node => (n.kind === "side" ? n : sideOf(n.parent!));

/**
 * What the Operator analysis found for a node, the best supported first. A position shows what its own rounds are behind,
 * the team and a map show the best of everything below them.
 */
export function collect<T extends { level: Level }>(n: Node, pick: (s: NonNullable<Node["side"]>) => T[], refs: (x: T) => number[], zone: (x: T) => string | null, most: number): { side: Node; x: T }[] {
  let all = sidesOf(n).flatMap((side) => pick(side.side!).map((x) => ({ side, x })));
  if (n.kind === "pos") {
    const own = new Set(n.children.map((c) => c.round!.i));
    all = all.filter(({ x }) => {
      const z = zone(x);
      if (z) return z === n.pos!.zone;
      const r = refs(x);
      return r.length > 0 && r.filter((i) => own.has(i)).length / r.length >= 0.4;
    });
  }
  if (n.kind === "team" || n.kind === "map") all = all.filter(({ x }) => x.level !== "thin").sort((a, b) => LEVEL_ORDER[a.x.level] - LEVEL_ORDER[b.x.level] || refs(b.x).length - refs(a.x).length);
  // the same sentence for three maps says one thing: take different ones first
  const seen = new Set<string>();
  const say = (x: T) => ("topic" in x ? String(x.topic) : "cue" in x ? String(x.cue) : "aim" in x ? String(x.aim) : JSON.stringify(x));
  const fresh = all.filter(({ x }) => !seen.has(say(x)) && seen.add(say(x)));
  return (n.kind === "team" || n.kind === "map" ? fresh : all).slice(0, most);
}
export const where = (side: Node) => `${side.parent!.name}, ${side.name.toLowerCase()}`;
