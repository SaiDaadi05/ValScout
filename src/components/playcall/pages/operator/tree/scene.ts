import { hierarchy, tree } from "d3";
import type { Node } from "@/lib/operator/tree/nodes";
import { plural } from "@/lib/playcall/math";
import type { Show } from "./Canvas";
import { turn } from "./dial";
import type { Item, Link, Scene } from "./director";
import { boxOf, clamp, outward, spotOf, spread, TAU, wrap } from "./layout";
import { spotIn } from "./live";
import type { State } from "./store";

/**
 * What the Operator map looks like at every level. The team sits in the middle of a d3.tree in polar form, one branch a map, one bud a round.
 * Opening a map turns the network around it: the map grows into the middle, and everything below it branches out of the
 * spots on that map where it happened.
 */
const R1 = 236;
const discOf = (n: number) => clamp(21 + 4.3 * Math.sqrt(n), 31, 52);

/** Directions of the maps around the team: d3.tree over the rounds, so a map with many rounds gets a wider sector. */
function branches(s: State) {
  type Leaf = { id: string; node: Node | null; children?: Leaf[] };
  // big and small ones take turns, and the order does not depend on the filters
  const maps = [...s.team.maps].map((m) => ({ m, n: m.sides[0].rounds.length + m.sides[1].rounds.length })).sort((a, b) => b.n - a.n);
  const order: typeof maps = [];
  for (let i = 0, j = maps.length - 1; i <= j; i++, j--) {
    order.push(maps[i]);
    if (i < j) order.push(maps[j]);
  }
  const root: Leaf = {
    id: "t",
    node: s.tree,
    children: order.map(({ m, n }) => {
      const node = s.byId.get(`t/${m.map}`) ?? null;
      const leaves: Leaf[] = [];
      for (const side of node?.children ?? []) {
        // longest life in the middle: each side becomes one petal
        const l = side.children.flatMap((p) => p.children).sort((a, b) => life(b) - life(a));
        const petal: Node[] = [];
        l.forEach((r, i) => (i % 2 ? petal.push(r) : petal.unshift(r)));
        leaves.push(...petal.map((r) => ({ id: r.id, node: r })), { id: `${side.id}#`, node: null });
      }
      // a map with few rounds still needs room for its own disc
      const least = Math.max(15, n * 0.6);
      for (let i = 0; leaves.length < least; i++) {
        const room = { id: `${m.map}${i}`, node: null };
        if (i % 2) leaves.push(room);
        else leaves.unshift(room);
      }
      return { id: `t/${m.map}`, node, children: leaves };
    }),
  };
  const laid = tree<Leaf>()
    .size([TAU, 1])
    .separation((a, b) => (a.parent === b.parent ? 1 : 2))(hierarchy(root));
  const out = new Map<string, number>();
  const turnBy = -Math.PI / 2 - (laid.children?.[0]?.x ?? 0) + 0.35;
  laid.each((d) => void out.set(d.data.id, wrap(d.x + turnBy)));
  return out;
}
const life = (r: Node) => (r.round!.lost ?? r.round!.dur) / turn(r.round!);

export function sceneOf(s: State, w: number): Scene {
  const focus = s.byId.get(s.focus)!;
  const path: Node[] = [];
  for (let n: Node | null = focus; n; n = n.parent) path.unshift(n);
  const [, map, side, pos, round] = path;
  const dir = branches(s);
  const items: Item[] = [];
  const links: Link[] = [];
  const add = (node: Node | null, i: Omit<Item, "data"> & { data?: Record<string, unknown> }) => {
    const item = { ...i, data: { node, ...i.data } } as Item;
    item.data.item = item;
    items.push(item);
    return item;
  };
  const tight = w < 640;

  // ---- the team and its maps
  if (!map) {
    add(s.tree, { id: "t", type: "team", x: 0, y: 0, r: 82, z: 4, data: { big: true }, hit: false, name: s.team.name });
    for (const m of s.tree.children) {
      const a = dir.get(m.id)!;
      const r = discOf(m.n);
      add(m, { id: m.id, type: "map", x: a, y: R1, polar: true, r, z: 3, parent: "t", data: { mode: "bud", show: null, ways: null, R: r }, name: `${m.name}, ${plural(m.n, "Operator round")}` });
      const [mx, my] = [Math.cos(a) * R1, Math.sin(a) * R1];
      const rounds = m.children.flatMap((x) => x.children).flatMap((p) => p.children);
      const buds = rounds.map((q) => {
        const b = dir.get(q.id)!;
        const out = R1 + 92 + life(q) * 86;
        const [x, y] = [Math.cos(b) * out - mx, Math.sin(b) * out - my];
        // leaves the disc where its thread came in, bends into its own ray
        const off = clamp(wrap(b - a) / 0.42, -1, 1);
        const c = a + off * 1.05;
        const [sx, sy] = [Math.cos(c) * r * 0.98, Math.sin(c) * r * 0.98];
        const mid = R1 + r + 26;
        const [cx, cy] = [Math.cos(b) * mid - mx, Math.sin(b) * mid - my];
        return { id: q.id, x, y, won: q.round!.won, d: `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` };
      });
      add(m, { id: `${m.id}#buds`, type: "canopy", base: m.id, x: 0, y: 0, r: 100, z: 1, parent: m.id, hit: false, data: { buds, solid: false } });
      links.push({ id: `nerve:${m.id}`, type: "nerve", source: "t", target: m.id, data: { n: m.n } });
    }
    const reach = R1 + 184;
    return { key: "t", focus: "t", eye: [0, 0], items, links, frame: { x0: -reach, x1: reach, y0: -reach, y1: reach }, pad: tight ? [8, 4, 30, 4] : [26, 20, 26, 20] };
  }

  // ---- one map in the middle, the team and the other maps small at the end of its branch
  const R = round ? 262 : pos ? 214 : side ? 212 : 226;
  const own = dir.get(map.id)!;
  // the branch swings to the left or right, where a wide screen has room
  const lean = clamp(Math.cos(own) >= 0 ? own : wrap(own - Math.PI), -0.3, 0.3);
  const theta = Math.cos(own) >= 0 ? lean : wrap(lean + Math.PI);
  const back = wrap(theta + Math.PI);
  const deep = !!side;
  const D = deep ? R + (round ? 176 : 156) : R + 236;
  add(s.tree, { id: "t", type: "team", x: 0, y: 0, r: deep ? 27 : 38, z: 4, data: { big: false }, name: `Back to ${s.team.name}` });
  for (const m of s.tree.children) {
    if (m === map || deep) continue;
    const a = dir.get(m.id)!;
    // out of the way of the open branch
    const off = wrap(a - theta);
    const shifted = theta + Math.sign(off || 1) * (0.55 + (Math.abs(off) / Math.PI) * (Math.PI - 0.55));
    add(m, { id: m.id, type: "map", x: shifted, y: 88, polar: true, r: 17, z: 3, parent: "t", data: { mode: "tiny", show: null, ways: null, R: 17 }, name: m.name });
    links.push({ id: `nerve:${m.id}`, type: "stem", source: "t", target: m.id, data: { tone: "faint" } });
  }
  const show: Show | null = round ? { kind: "dial", rounds: [round.round!], abilities: map.part!.abilities } : pos && s.all ? { kind: "ghosts", rounds: pos.rounds, ids: pos.children.map((c) => c.id) } : null;
  add(map, { id: map.id, type: "map", x: theta, y: D, polar: true, r: R, z: 2, parent: "t", hit: deep && !round, data: { mode: "open", show, ways: pos && !round && !s.all ? pos.rounds : null, R }, name: `${map.name}, back to both sides` });

  const sides = map.children;
  // the way to the other side sits on that side of the branch where fewer positions want to be
  const want = (side?.children ?? []).map((p) => {
    const [x, y] = spotIn(map.part!.map, p.pos!.u, p.pos!.v);
    return Math.atan2(y, x);
  });
  const room = (s: 1 | -1) => Math.min(...want.map((a) => Math.abs(wrap(a - back - s * 0.6))));
  const flip = room(1) >= room(-1) ? 1 : -1;
  for (const x of sides) {
    const on = side === x;
    const top = x.side!.s === 1;
    const a = !side ? (top ? -Math.PI / 2 : Math.PI / 2) : on ? back : back + 0.27 * flip;
    const r = !side ? 32 : on ? 24 : 13;
    const all = x.side!.per.reduce((q, p) => q + p.known, 0);
    add(x, {
      id: x.id,
      type: "side",
      base: map.id,
      polar: true,
      x: a,
      y: !side ? R + 52 : (on ? R + 52 : R + 44) + (round ? 22 : 0),
      r,
      z: 4,
      parent: map.id,
      hit: !on || !!pos,
      data: { on, text: !!side && !on },
      name: `${x.name}, ${plural(x.n, "Operator round")}`,
      label: { title: x.name, sub: !side ? `${x.n} of ${all} rounds` : on ? plural(x.n, "round") : undefined, rank: 60, want: !side ? ["right", "left"] : flip * Math.sin(back + (on ? -0.3 : 0.3) * flip) > 0 === (flip > 0) ? ["below", "above"] : ["above", "below"], size: side ? "s" : "m" },
    });
    if (!side) links.push({ id: `side:${x.id}`, type: "threads", source: map.id, target: x.id, z: 3, data: threads(map, x) });
  }
  if (!side) {
    links.push({ id: `nerve:${map.id}`, type: "nerve", source: "t", target: map.id, data: { n: map.n } });
    const f = boxOf(items, (id) => id.startsWith(map.id), 20, 14);
    // the cluster of the other maps stays in the picture where the screen is wide enough
    const all = boxOf(items, () => true, 12, 14);
    return { key: map.id, focus: map.id, eye: spotOf(items, map.id), items, links, frame: tight ? f : all, pad: tight ? [44, 10, 16, 10] : [50, 34, 28, 34] };
  }
  links.push({ id: `nerve:${map.id}`, type: "nerve", source: "t", target: side.id, data: { n: Math.min(side.n, 18) } });
  links.push({ id: `in:${side.id}`, type: "stem", source: side.id, target: map.id, data: { tone: "warm" } });

  // ---- positions around the map, in the direction where they are
  const petal = pos ? pos.n : 0;
  const glyph = round ? 15 : 21;
  const ring = pos ? Math.max(30 + glyph + 12, (petal * (glyph * 2 + 7)) / TAU) : 0;
  const flower = ring + glyph;
  const small = (p: Node) => clamp(11 + 3.9 * Math.sqrt(p.n), 15, 27);
  const gap = round ? 58 : 30;
  const spec = side.children.map((p) => {
    const [x, y] = spotIn(map.part!.map, p.pos!.u, p.pos!.v);
    const on = p === pos;
    const r = pos ? (on ? 27 : 6) : small(p);
    const d = on ? R + gap + flower + 4 : pos ? R + (round ? 46 : 18) : R + 34 + r + 12;
    const a = Math.atan2(y, x);
    // names beside a node take height, names above and below take width
    const wide = Math.abs(Math.cos(a)) < 0.5;
    const half = on ? Math.asin(Math.min(0.95, (flower + 16) / d)) : pos ? 0.09 : ((wide ? 54 : 0) + r + 16) / d;
    return { p, on, r, d, a, half };
  });
  const at = spread(spec, [{ a: back, half: pos ? 0.3 : 0.42 }]);
  spec.forEach(({ p, on, r, d }, i) => {
    if (round && !on) return;
    const a = at[i];
    add(p, {
      id: p.id,
      type: "pos",
      base: map.id,
      polar: true,
      x: a,
      y: d,
      r,
      z: on ? 4 : 3,
      parent: side.id,
      o: pos && !on ? 0.8 : 1,
      hit: !on || !!round,
      data: { R: r, buds: !pos, on },
      name: `${p.name}, ${plural(p.n, "round")}`,
      label: pos ? (on ? undefined : { title: p.name, rank: 10 + p.n, want: outward(a), size: "s", gap: 5 }) : { title: p.name, sub: tight ? undefined : `Won ${p.won} of ${p.n}`, rank: 30 + p.n, want: tight ? [...new Set([...outward(a), "above", "below", "left", "right"] as const)] : outward(a), out: 14, gap: 5 },
    });
    if (!round) links.push({ id: `pos:${p.id}`, type: "threads", source: map.id, target: p.id, z: on ? 4 : 3, o: pos && !on ? 0.35 : 1, data: { ...threads(map, p), quiet: !!pos && !on, dots: !pos } });
    else if (on) links.push({ id: `pos:${p.id}`, type: "stem", source: map.id, target: p.id, data: { tone: "warm" } });
  });
  if (!pos) return { key: side.id, focus: side.id, eye: spotOf(items, map.id), items, links, frame: boxOf(items, (id) => !tight || id !== "t", tight ? 46 : 74, 36), pad: tight ? [44, 4, 10, 4] : [44, 24, 34, 24] };

  // ---- the rounds of one position, oldest at the top and around with the clock
  pos.children.forEach((c, i) => {
    const on = c === round;
    add(c, {
      id: c.id,
      type: "round",
      base: pos.id,
      polar: true,
      x: (i / petal) * TAU - Math.PI / 2,
      y: ring,
      r: glyph,
      z: 5,
      parent: pos.id,
      hit: !on,
      data: { on, text: true },
      name: `Round ${c.round!.rn} against ${map.part!.games[c.round!.g].opp}, ${c.round!.won ? "won" : "lost"}`,
    });
    links.push({ id: `stem:${c.id}`, type: "stem", source: pos.id, target: c.id, data: { tone: "warm" } });
  });
  const f = boxOf(items, (id) => (!tight && id === "t") || id === map.id || id.startsWith(pos.id) || (!round && !tight && id.startsWith(side.id)), 34, round ? 32 : 24);
  return { key: focus.id, focus: focus.id, eye: spotOf(items, round ? map.id : pos.id), items, links, frame: f, pad: tight ? [40, 4, 8, 4] : [44, 20, 74, 20] };
}
const threads = (map: Node, n: Node) => {
  const l = n.kind === "side" ? n.children.flatMap((p) => p.children) : n.children;
  return { map: map.part!.map, rounds: l.map((c) => c.round!), ids: l.map((c) => c.id), dots: true };
};
