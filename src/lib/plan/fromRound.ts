/**
 * A recorded round as a page of a plan. Movement is copied from the recorded positions, so a player
 * is where they were to within a couple of metres at every second; stretches nobody recorded are
 * marked and drawn dashed. The match data has no look directions and no landing spots of utility, so
 * neither is made up: utility sits where it was thrown from.
 */
import { abilitySpec } from "../abilityData.ts";
import type { Model, Round } from "../playcall/model.ts";
import { leadOf } from "./clock.ts";
import { newPlan, setPhases, uid } from "./edit.ts";
import { type P, along, dist, len, simplify } from "./geo.ts";
import type { PlanMap } from "./maps.ts";
import type { AbilityObj, AgentObj, Move, Page, Phase, Plan, Slot, Team } from "./types.ts";
import { PLANT_TIME } from "./types.ts";

const STEP = 0.5;
/** A copied player may be this far off the recorded spot, in metres. */
export const TOLERANCE_M = 1.5;
const r1 = (x: number) => Math.round(x * 10) / 10;

export interface Sample {
  t: number;
  p: P;
  /** worked out, not recorded */
  est: boolean;
}
/** Where a player was every half second, and at the seconds in `also`, until they died or the round ended. */
export function samplesOf(M: Model, r: Round, j: number, also: readonly number[] = []): Sample[] {
  const out: Sample[] = [];
  const times = [...also.filter((t) => t % STEP > 1e-6)];
  for (let t = 0; t <= r.dur + 1e-6; t += STEP) times.push(t);
  for (const t of times.sort((a, b) => a - b)) {
    const p = M.at(r, j, t);
    if (!p) break;
    out.push({ t, p: [p.u * 1000, p.v * 1000], est: p.q === 2 });
  }
  return out;
}
/**
 * The spike's spot and the second it is down are recorded, and whoever plants stands on it for the four
 * seconds before. That counts as two more records of theirs, so they arrive in time and not halfway there. A death before that didn't last: an ultimate or
 * Sage brought them back.
 */
export function withPlant(r: Round): Round {
  const [j, down, at] = [r.by, r.pt, r.puv];
  if (j === null || down === null || !at) return r;
  const from = Math.max(0, down - PLANT_TIME);
  const before: number[] = [];
  const after: number[] = [];
  for (let i = 0; i < r.S[j].length; i += 3) {
    const x = r.S[j].slice(i, i + 3);
    if (x[0] < from) before.push(...x);
    else if (x[0] > down) after.push(...x);
  }
  const S = [...r.S];
  S[j] = [...before, from, at[0], at[1], down, at[0], at[1], ...after];
  // a few rounds are cut short in the data, before their own plant
  return { ...r, id: `${r.id}+plant`, dur: Math.max(r.dur, down), S, K: r.K.filter((k) => k[2] !== j || k[0] >= down) };
}
/** A copied player who only shuffles about stays put until they are this far away, in metres. */
const STILL_M = 1;
/**
 * Turns samples into runs of even speed, a new one whenever the old one would be off by more than the
 * tolerance. Each run starts where the copy stands, so small steps nobody sees can't add up.
 */
export function runsFrom(s: readonly Sample[], unit: number): { t: number; dur: number; pts: P[] }[] {
  const tol = TOLERANCE_M * unit;
  const step = 0.25 * unit;
  const out: { t: number; dur: number; pts: P[] }[] = [];
  if (!s.length) return out;
  let at = s[0].p;
  const off = (i: number, k: number) => {
    const line = [at, ...s.slice(i + 1, k + 1).map((x) => x.p)];
    const L = len(line);
    let worst = 0;
    for (let n = i + 1; n < k; n++) worst = Math.max(worst, dist(s[n].p, along(line, (L * (s[n].t - s[i].t)) / (s[k].t - s[i].t)).p));
    return worst;
  };
  let i = 0;
  while (i < s.length - 1) {
    if (dist(at, s[i + 1].p) < STILL_M * unit) {
      i++;
      continue;
    }
    let k = i + 1;
    while (k + 1 < s.length) {
      // two samples in one place: they stopped here
      const stopped = k + 2 < s.length && dist(s[k].p, s[k + 1].p) < step && dist(s[k].p, s[k + 2].p) < step;
      if (stopped || off(i, k + 1) > tol) break;
      k++;
    }
    out.push({ t: s[i].t, dur: s[k].t - s[i].t, pts: simplify([at, ...s.slice(i + 1, k + 1).map((x) => x.p)], step) });
    at = s[k].p;
    i = k;
  }
  return out;
}

/** Everyone of a recorded round, both teams, with their runs, utility, deaths and the plant. */
export function pageOfRound(M: Model, m: PlanMap, r: Round): Page {
  const own: Team = r.s === 0 ? "atk" : "def";
  const foe: Team = own === "atk" ? "def" : "atk";
  const world = (p: P) => m.tf.boxToWorld(p);
  const agents: AgentObj[] = [];
  const planted = withPlant(r);
  for (let j = 0; j < 10; j++) {
    const s = samplesOf(M, planted, j, j === r.by && r.pt !== null ? [Math.max(0, r.pt - PLANT_TIME), r.pt] : []);
    if (!s.length) continue;
    const team = j < 5 ? own : foe;
    const [x, y] = world(s[0].p);
    const moves = runsFrom(s, m.unit).map((x): Move => ({ t: r1(x.t), to: x.pts.slice(1).map(world), pace: "run", dur: r1(x.dur), free: true }));
    const soft: [number, number][] = [];
    for (const x of s) {
      const last = soft[soft.length - 1];
      if (!x.est) continue;
      if (last && x.t - last[1] <= STEP + 0.01) last[1] = x.t;
      else soft.push([x.t, x.t]);
    }
    const death = planted.K.find((k) => k[2] === j);
    agents.push({
      kind: "agent",
      id: j + 1,
      team,
      agent: r.ag[j],
      name: r.pn[j],
      x,
      y,
      yaw: m.tf.mapHeadingToYaw(team === "def" ? 180 : 0),
      moves,
      looks: [],
      basis: "recorded",
      soft: soft.length ? soft : undefined,
      out: death ? r1(death[0]) : undefined,
      outBy: death ? death[1] + 1 : undefined,
    });
  }
  const utility = r.C.filter((c) => c[0] >= -30).map((c, i): AbilityObj => {
    const slug = M.abilityOf(c);
    const spec = abilitySpec(slug);
    const [x, y] = world([c[3] * 1000, c[4] * 1000]);
    return { kind: "ability", id: 20 + i, team: c[1] < 5 ? own : foe, agent: r.ag[c[1]], ability: spec?.name ?? slug, x, y, yaw: 0, t: r1(Math.max(0, c[0]) + leadOf(spec)), by: c[1] + 1, basis: "recorded", thrown: true };
  });
  const phases: Phase[] = [{ id: uid(), t: 0, name: "Default" }];
  const put = (t: number | null | undefined, name: string) => {
    if (t != null && t > phases[phases.length - 1].t + 2) phases.push({ id: uid(), t: r1(t), name });
  };
  const hit = M.firstHit(r);
  const kill = r.K[0]?.[0];
  for (const [t, name] of ([[hit && hit.t < (r.pt ?? Infinity) ? hit.t : null, hit ? `On ${hit.z}` : ""], [kill, "First kill"], [r.pt, "Planted"]] as [number | null | undefined, string][]).filter((x) => x[0] != null).sort((a, b) => a[0]! - b[0]!)) put(t, name);
  const at = r.puv && world([r.puv[0] * 1000, r.puv[1] * 1000]);
  const page: Page = {
    id: uid(),
    name: `Round ${r.rn}`,
    start: 0,
    end: Math.max(20, Math.ceil(planted.dur)),
    phases,
    objs: [...agents, ...utility],
    plant: r.pt !== null && at ? { t: r1(Math.max(0, r.pt - PLANT_TIME)), x: at[0], y: at[1], by: r.by === null ? undefined : r.by + 1 } : null,
    notes: "",
  };
  return setPhases(page, phases);
}

/** A recorded round as a plan of its own. `rival` is the opponent the app is set to. */
export function planOfRound(M: Model, m: PlanMap, r: Round, rival?: { id: string; name: string }): Plan {
  const own: Team = r.s === 0 ? "atk" : "def";
  const foe: Team = own === "atk" ? "def" : "atk";
  const g = r.T.games[r.g];
  const page = pageOfRound(M, m, r);
  const slots = (from: number): Slot[] => r.ag.slice(from, from + 5).map((agent, i) => ({ agent, name: r.pn[from + i] }));
  // the app's opponent stays rose; whoever they played is ours only when it was us
  const theirs = r.team === "them";
  const guest = theirs && g.opp !== M.us.name ? g.opp : undefined;
  return {
    ...newPlan(m.key, M.roundTag(r)),
    us: theirs ? foe : own,
    rosters: { [own]: slots(0), [foe]: slots(5) } as Record<Team, Slot[]>,
    pages: [page],
    against: theirs ? rival : { id: g.oppId, name: g.opp },
    from: `${r.T.name} v ${M.roundName(r)}`,
    round: r.id,
    guest,
  };
}

/** Our five take over the side a third team played: same agents keep their runs, others stay without a name until they are swapped. */
export function takeOver(p: Plan, five: readonly Slot[]): Plan {
  const name = (agent: string) => five.find((s) => s.agent === agent)?.name;
  return {
    ...p,
    guest: undefined,
    rosters: { ...p.rosters, [p.us]: p.rosters[p.us].map((s): Slot => ({ agent: s.agent, name: name(s.agent) })) },
    pages: p.pages.map((g) => ({ ...g, objs: g.objs.map((o) => (o.kind === "agent" && o.team === p.us ? { ...o, name: name(o.agent), basis: "placed" as const, soft: undefined } : o)) })),
  };
}
/** Keeps only the opponent's side of a recorded round, to build an answer around it. */
export function onlyThem(p: Plan, five: readonly Slot[]): Plan {
  return {
    ...p,
    guest: undefined,
    rosters: { ...p.rosters, [p.us]: [...five] },
    pages: p.pages.map((g) => {
      const gone = new Set(g.objs.filter((o) => (o.kind === "agent" || o.kind === "ability") && o.team === p.us).map((o) => o.id));
      // whoever they killed or who killed them isn't there any more, so nobody has to die in our plan
      return { ...g, plant: g.plant && g.plant.by !== undefined && gone.has(g.plant.by) ? null : g.plant, objs: g.objs.filter((o) => !gone.has(o.id)).map((o) => (o.kind === "agent" && o.outBy !== undefined && gone.has(o.outBy) ? { ...o, out: undefined, outBy: undefined } : o)) };
    }),
  };
}
