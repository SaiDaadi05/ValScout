/**
 * Reads a plan the way a coach would: who can see the spike, who can trade, which smokes overlap,
 * what happens too late. All of it is measured on the flat map, so boxes you can see over and height
 * differences are not in here. Nothing in this file guesses what an opponent will do.
 */
import { abilitySpec } from "../abilityData.ts";
import { type Pose, downAt, legsOf, lifeOf, poseAt, stageAt, walkTo } from "./clock.ts";
import { type Blockers, type Disc, type P, dist, heading, len, sees, turnBetween } from "./geo.ts";
import type { PlanMap } from "./maps.ts";
import { blockersAt, casterOf, hides, issuesOf, shapesOf } from "./place.ts";
import { type AbilityObj, type AgentObj, PACE, PLANT_TIME, type Page, type Plan, type Team } from "./types.ts";

export interface Man {
  o: AgentObj;
  q: Pose;
}
export const menAt = (page: Page, m: PlanMap, t: number, team?: Team): Man[] =>
  page.objs
    .filter((o): o is AgentObj => o.kind === "agent" && !o.hide && (!team || o.team === team))
    .map((o) => ({ o, q: poseAt(o, m, t) }))
    .filter((x) => !x.q.dead);
const utilityOf = (page: Page) => page.objs.filter((o): o is AbilityObj => o.kind === "ability" && !o.hide && !o.thrown);

export type Why = "open" | "walls" | "smoke" | "wall";
/** Whether a spot has a line to a target, and what cuts it when it doesn't. */
export function lineTo(from: P, to: P, b: Blockers): Why {
  if (sees(from, to, b)) return "open";
  if (!sees(from, to, { walls: b.walls })) return "walls";
  return sees(from, to, { walls: b.walls, extra: b.extra }) ? "smoke" : "wall";
}

export interface Trade {
  man: Man;
  /** who would trade them: closest teammate with a line, or just the closest one */
  by: Man | null;
  metres: number;
  line: boolean;
}
/** Teammates further than this can't trade in time. A working number, not a published one. */
export const TRADE_M = 15;
export function tradesAt(page: Page, m: PlanMap, t: number, team: Team, b = blockersAt(page, m, t)): Trade[] {
  const men = menAt(page, m, t, team);
  return men.map((man) => {
    const best = men
      .filter((x) => x !== man)
      .map((x) => ({ x, d: dist(man.q.p, x.q.p) / m.unit, line: sees(man.q.p, x.q.p, b) }))
      .sort((p, q) => +q.line - +p.line || p.d - q.d)[0];
    return { man, by: best?.x ?? null, metres: best?.d ?? 0, line: best?.line ?? false };
  });
}

export interface Cross {
  a: Man;
  b: Man;
  /** degrees between the two lines at the target */
  deg: number;
}
/** Two players on one spot from different sides. Under about 45 degrees one look covers both. */
export function crossfireOn(target: P, men: readonly Man[], b: Blockers): Cross[] {
  const see = men.filter((x) => dist(x.q.p, target) > 1 && sees(x.q.p, target, b));
  const out: Cross[] = [];
  for (let i = 0; i < see.length; i++) for (let j = i + 1; j < see.length; j++) out.push({ a: see[i], b: see[j], deg: Math.abs(turnBetween(heading(target, see[i].q.p), heading(target, see[j].q.p))) });
  return out.sort((x, y) => y.deg - x.deg);
}

export interface Run {
  man: Man;
  path: P[];
  metres: number;
  seconds: number;
}
/** How long everyone on a side needs to a spot, shortest way on foot. */
export const runsTo = (men: readonly Man[], target: P, m: PlanMap, pace: number = PACE.run): Run[] =>
  men
    .map((man) => {
      const path = walkTo(m, man.q.p, target);
      const metres = len(path) / m.unit;
      return { man, path, metres, seconds: metres / pace };
    })
    .sort((a, b) => a.seconds - b.seconds);

/** Share of the smaller circle that lies in the other one. */
export function overlap(a: Disc, b: Disc): number {
  const d = dist(a.c, b.c);
  const [r, R] = a.r < b.r ? [a.r, b.r] : [b.r, a.r];
  if (d >= r + R) return 0;
  if (d <= R - r) return 1;
  const x = (d * d + r * r - R * R) / (2 * d);
  const y = (d * d + R * R - r * r) / (2 * d);
  const lens = r * r * Math.acos(x / r) + R * R * Math.acos(y / R) - 0.5 * Math.sqrt((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R));
  return lens / (Math.PI * r * r);
}

export interface Cut {
  from: string;
  to: string;
  metres: number;
}
/**
 * Lines between callouts that this smoke or wall closes: open on the bare map, shut with only this
 * up. Lines into a site come first, then short ones.
 */
export function cutsOf(o: AbilityObj, m: PlanMap, max = 5): Cut[] {
  const spec = abilitySpec(o.ability);
  if (!spec || !hides(spec)) return [];
  const only: Blockers = { walls: m.walls, smokes: [], extra: [] };
  const discs: Disc[] = [];
  const extra: Blockers["walls"][number][] = [];
  for (const s of shapesOf(spec, o, m)) {
    if (s.role !== "area") continue;
    if (s.type === "disc") discs.push({ c: s.c, r: s.r });
    if (s.type === "wall") for (let i = 1; i < s.line.length; i++) extra.push([s.line[i - 1][0], s.line[i - 1][1], s.line[i][0], s.line[i][1]]);
  }
  only.smokes = discs;
  only.extra = extra;
  const spots = m.file.callouts.map((c) => ({ name: c.name, p: [c.u * 1000, c.v * 1000] as P }));
  const out: (Cut & { rank: number })[] = [];
  for (let i = 0; i < spots.length; i++)
    for (let j = i + 1; j < spots.length; j++) {
      const [a, b] = [spots[i], spots[j]];
      const d = dist(a.p, b.p) / m.unit;
      if (d < 6 || d > 60 || !sees(a.p, b.p, { walls: m.walls }) || sees(a.p, b.p, only)) continue;
      const site = /Site$/.test(a.name) || /Site$/.test(b.name);
      out.push({ from: site && /Site$/.test(a.name) ? b.name : a.name, to: site && /Site$/.test(a.name) ? a.name : b.name, metres: d, rank: (site ? 0 : 100) + d });
    }
  return out.sort((a, b) => a.rank - b.rank).slice(0, max);
}

export interface Flag {
  /** objects it is about, to select them */
  ids: number[];
  /** second it is about */
  t: number;
  text: string;
  /** true when the plan can't work as drawn; otherwise something to look at */
  bad: boolean;
}
const s1 = (x: number) => `${x.toFixed(1)} s`;

/** Everything on a page that doesn't add up, earliest first. */
export function flagsOf(plan: Plan, page: Page, m: PlanMap, nameOf: (o: { agent: string; name?: string }) => string): Flag[] {
  const out: Flag[] = [];
  const down = downAt(page);
  const utility = utilityOf(page);
  for (const o of utility) {
    const spec = abilitySpec(o.ability);
    const life = lifeOf(o, spec);
    const c = casterOf(page.objs, o);
    if (c && spec) {
      const [x, y] = m.tf.boxToWorld(poseAt(c, m, life.cast).p);
      for (const i of issuesOf(spec, o, { x, y, name: nameOf(c) }, m)) out.push({ ids: [o.id], t: o.t, text: `${o.ability}: ${i}`, bad: true });
      if (c.out !== undefined && c.out < life.cast) out.push({ ids: [o.id], t: o.t, text: `${o.ability}: ${nameOf(c)} is dead by then`, bad: true });
    }
    if (page.start >= 0 && o.t > 0.05 && life.cast < -0.05) out.push({ ids: [o.id], t: o.t, text: `${o.ability} would have to be used before the barriers drop`, bad: false });
  }
  // one player can't use two things in the same moment
  const by = new Map<number, AbilityObj[]>();
  for (const o of utility) {
    const c = casterOf(page.objs, o);
    if (c) by.set(c.id, [...(by.get(c.id) ?? []), o]);
  }
  for (const list of by.values()) {
    const s = list.map((o) => ({ o, at: lifeOf(o).cast })).sort((a, b) => a.at - b.at);
    for (let i = 1; i < s.length; i++) if (s[i].at - s[i - 1].at < 0.3 && s[i].at >= 0 && s[i].o.ability !== s[i - 1].o.ability) out.push({ ids: [s[i - 1].o.id, s[i].o.id], t: s[i].o.t, text: `${s[i - 1].o.ability} and ${s[i].o.ability} need the same hands at the same time`, bad: false });
  }
  // a run that starts before the last one is done is cut short
  for (const o of page.objs) {
    if (o.kind !== "agent" || o.hide) continue;
    const legs = legsOf(o, m);
    for (let i = 1; i < legs.length; i++) {
      const goal = o.moves[legs[i - 1].i];
      const end = m.tf.worldToBox(goal.to[goal.to.length - 1]);
      const p = poseAt(o, m, legs[i].t0).p;
      if (dist(p, end) / m.unit > 1.5) out.push({ ids: [o.id], t: legs[i].t0, text: `${nameOf(o)} sets off again ${(dist(p, end) / m.unit).toFixed(0)} m short of the last spot`, bad: false });
    }
  }
  // smokes on top of each other
  const discs = utility.flatMap((o) => {
    const spec = abilitySpec(o.ability);
    if (!spec || spec.category !== "smoke") return [];
    const s = shapesOf(spec, o, m).find((x) => x.type === "disc" && x.role === "area");
    return s && s.type === "disc" ? [{ o, life: lifeOf(o, spec), d: { c: s.c, r: s.r } }] : [];
  });
  for (let i = 0; i < discs.length; i++)
    for (let j = i + 1; j < discs.length; j++) {
      const [a, b] = [discs[i], discs[j]];
      const from = Math.max(a.life.on, b.life.on);
      if (from >= Math.min(a.life.off, b.life.off)) continue;
      const k = overlap(a.d, b.d);
      if (k > 0.35) out.push({ ids: [a.o.id, b.o.id], t: from, text: `Two smokes cover the same spot, ${Math.round(k * 100)}% of one`, bad: false });
    }
  if (page.plant && down !== null) {
    const at = m.tf.worldToBox([page.plant.x, page.plant.y]);
    const planter = page.objs.find((o) => o.id === page.plant!.by);
    if (planter?.kind === "agent") {
      const p = poseAt(planter, m, page.plant.t);
      const d = dist(p.p, at) / m.unit;
      if (p.dead) out.push({ ids: [planter.id], t: page.plant.t, text: `${nameOf(planter)} is dead before the plant`, bad: true });
      else if (d > 2.5) out.push({ ids: [planter.id], t: page.plant.t, text: `${nameOf(planter)} is still ${d.toFixed(0)} m from the spike when the plant starts`, bad: true });
      const during = legsOf(planter, m).some((l) => l.t0 < down - 0.05 && l.t1 > page.plant!.t + 0.05 && l.m > 0.5);
      if (during && d <= 2.5) out.push({ ids: [planter.id], t: page.plant.t, text: `${nameOf(planter)} moves during the ${PLANT_TIME} s plant`, bad: true });
    }
    for (const o of utility) {
      if (o.team !== plan.us || !hides(abilitySpec(o.ability))) continue;
      const l = lifeOf(o);
      if (l.on < page.plant.t && l.off > page.plant.t && l.off < down) out.push({ ids: [o.id], t: l.off, text: `${o.ability} runs out ${s1(down - l.off)} before the spike is down`, bad: false });
    }
  }
  return out.sort((a, b) => +b.bad - +a.bad || a.t - b.t);
}

/** Our smokes and walls around the plant: seconds they last past the spike going down. */
export function coverPast(plan: Plan, page: Page): { o: AbilityObj; from: number; to: number; past: number }[] {
  const down = downAt(page);
  if (down === null) return [];
  return utilityOf(page)
    .filter((o) => o.team === plan.us && hides(abilitySpec(o.ability)))
    .map((o) => {
      const l = lifeOf(o);
      return { o, from: l.on, to: l.off, past: l.off - down };
    })
    .filter((x) => x.to > (page.plant?.t ?? 0) - 12 && x.from < down + 10)
    .sort((a, b) => a.from - b.from);
}

/** Callouts with a line to a spot that nobody on our side looks at. */
export function unwatched(page: Page, m: PlanMap, t: number, team: Team, target: P, fov: number): { name: string; p: P; metres: number }[] {
  const b = blockersAt(page, m, t);
  const men = menAt(page, m, t, team);
  return m.file.callouts
    .map((c) => ({ name: c.name, p: [c.u * 1000, c.v * 1000] as P }))
    .filter((c) => !/Site$/.test(c.name) && dist(c.p, target) / m.unit > 5 && dist(c.p, target) / m.unit < 45 && sees(c.p, target, b))
    .filter((c) => !men.some((x) => dist(x.q.p, c.p) / m.unit < 4 || (Math.abs(turnBetween(x.q.h, heading(x.q.p, c.p))) <= fov / 2 && sees(x.q.p, c.p, b))))
    .map((c) => ({ ...c, metres: dist(c.p, target) / m.unit }))
    .sort((a, b2) => a.metres - b2.metres);
}
export const upNow = (o: AbilityObj, t: number) => stageAt(lifeOf(o), t) === "on";
