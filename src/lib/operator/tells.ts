import { clock, count, median } from "../playcall/math.ts";
import type { CastRow, Model } from "../playcall/model.ts";
import { abilityName, agentName, atZone, inZone, IN_THE_OPEN } from "../playcall/names.ts";
import { contrast, LEVEL_ORDER, levelOf, settle, share, type Contrast } from "./evidence.ts";
import type { History } from "./history.ts";
import { isNew, type Holders, type OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Structure } from "./structure.ts";
import type { Movement } from "./movement.ts";

export type TellKind = "presence" | "location" | "support" | "rotation" | "reposition" | "economy";
export const KINDS: { key: TellKind; label: string; ask: string }[] = [
  { key: "location", label: "Where it is", ask: "Which part of the map is the Operator on?" },
  { key: "presence", label: "Is there one", ask: "Do they have an Operator this round?" },
  { key: "support", label: "Is it supported", ask: "Is a teammate close enough to help the Operator?" },
  { key: "rotation", label: "Has it rotated", ask: "Has the Operator left the area it opened in?" },
  { key: "reposition", label: "Does it move after contact", ask: "Is the Operator still at the same spot after the first contact?" },
  { key: "economy", label: "Will they buy one", ask: "Will they buy a new Operator this round?" },
];

/** Who can know a cue during the round. */
export type Sight = "live" | "sometimes" | "record";
export const SIGHT_NAME: Record<Sight, string> = { live: "Players can notice it", sometimes: "Only sometimes noticed", record: "Recording only" };
export const SIGHT_TEXT: Record<Sight, string> = {
  live: "In most of these rounds it was in the kill feed, on the scoreboard, a smoke in the open, or somebody on the other side had a clear line to it or stood within 35 m.",
  sometimes: "In less than half of these rounds was anybody on the other side near it or in line with it.",
  record: "Only the recording shows it. Use it to prepare, not as a call.",
};

export type CueIcon = { k: "ability"; a: string; agent: string } | { k: "player"; agent: string } | { k: "fight" } | { k: "money" } | { k: "history" };
export interface Cue {
  key: string;
  label: string;
  /** what to look or listen for, in one short line */
  watch: string;
  icons: CueIcon[];
  /** zone it happens in, when it has one */
  z: string | null;
  /** second by which it is known, 0 for things known before the round */
  t: number;
  /** null: the round cannot say, for example because the agent does not play */
  holds: (o: OpRound) => boolean | null;
  /** did the other side have a chance to notice it in this round */
  noticed: (o: OpRound) => boolean;
  /** throws behind the cue, to draw them */
  casts?: (o: OpRound) => CastRow[];
  /** cues of one family are variations of the same thing */
  family: string;
}

/** One question with a yes or no answer per round. */
export interface Target {
  key: string;
  kind: TellKind;
  /** "The Operator is around C" */
  label: string;
  /** short form for lists: "around C" */
  short: string;
  z: string | null;
  truth: (o: OpRound) => boolean | null;
}

export interface Tell {
  key: string;
  cue: Cue;
  target: Target;
  /** with the cue against without it, among rounds that can say both */
  c: Contrast;
  /** how often the answer is yes without looking at anything */
  base: number;
  right: OpRound[];
  wrong: OpRound[];
  /** rounds without the cue in which the answer was yes, and in which it was no */
  missed: OpRound[];
  quiet: OpRound[];
  /** the other question: when the answer is yes, how often is the cue there, and when it is no */
  back: { k: number; n: number; k0: number; n0: number };
  /** location tells: every round with the cue, also those without an Operator */
  open: { k: number; n: number } | null;
  sight: Sight;
  noticed: number;
  /** right and all rounds with the cue since the lineup changed, null when it did not */
  now: [number, number] | null;
  /** what to do with it. A suggestion, never a finding */
  response: string;
  score: number;
}

const HEAR = 35;
const OPERATOR = 4700;

export function createTells(M: Model, H: Holders, P: Positions, S: Structure, V: Movement, before: History, main: string | null) {
  const zones = [...M.zones, ...M.sites.filter((s) => !M.zones.includes(s))];
  const FOE = [5, 6, 7, 8, 9];

  /** The second at which the Operator gave itself away: the first hit with it, or the death of a carrier. */
  const revealed = (o: OpRound) => Math.min(...o.own.map((c) => H.contact(o, c)?.t ?? Infinity), Infinity);

  /** Could somebody on the other side have noticed this throw? */
  const heard = (o: OpRound, q: CastRow) => {
    if (q.t < 0) return false;
    if (IN_THE_OPEN.has(q.a)) return true;
    return (
      M.castSeen(q) ||
      FOE.some((j) => {
        const p = M.at(o.r, j, q.t);
        return !!p && p.q <= 1 && M.meters(p, q) <= HEAR;
      })
    );
  };
  /** Players of the team, without the carriers, that somebody on the other side had a clear line to around a zone by second t. */
  const views = new Map<string, { j: number; z: string; t: number }[]>();
  function seen(o: OpRound) {
    let out = views.get(o.id);
    if (out) return out;
    out = [];
    const holders = o.start.map((c) => c.j);
    for (let t = 2.5; t <= 20 && t < o.r.dur; t += 2.5) {
      const foes = FOE.flatMap((j) => M.at(o.r, j, t) ?? []).filter((p) => p.q <= 1);
      for (let j = 0; j < 5; j++) {
        if (holders.includes(j)) continue;
        const p = M.at(o.r, j, t);
        if (!p || p.q > 1) continue;
        const z = H.zone(p);
        if (out.some((x) => x.j === j && x.z === z)) continue;
        if (foes.some((q) => M.meters(p, q) <= 50 && M.floor.clearLine(p.u, p.v, q.u, q.v))) out.push({ j, z, t });
      }
    }
    views.set(o.id, out);
    return out;
  }

  const agentOf = (os: OpRound[], player: string) =>
    count(os, (o) => {
      const j = o.r.pn.indexOf(player);
      return j >= 0 && j < 5 ? o.r.ag[j] : null;
    })[0]?.[0] ?? "";

  const throws = new Map<string, CastRow[]>();
  /** The team's throws up to 1:20. */
  function early(o: OpRound) {
    let l = throws.get(o.id);
    if (!l) throws.set(o.id, (l = M.casts([o.r], (q) => q.own && q.t <= 20)));
    return l;
  }

  /** Everything the other side could look out for by second t. */
  function cuesOf(os: OpRound[]): Cue[] {
    const out: Cue[] = [];
    const abilities = new Map<string, string>();
    for (const o of os) for (const q of early(o)) abilities.set(q.a, q.r.ag[q.j]);
    const windows: [number, number, string][] = [
      [-45, 0, "before the barriers drop"],
      [0, 10, "by 1:30"],
      [0, 20, "by 1:20"],
    ];
    for (const [a, agent] of abilities) {
      const has = (o: OpRound) => o.r.ag.slice(0, 5).includes(agent);
      for (const [from, to, when] of windows) {
        for (const z of [null, ...zones]) {
          const of = (o: OpRound) => early(o).filter((q) => q.a === a && q.t >= from && (to === 0 ? q.t < 0 : q.t <= to) && (!z || M.floor.zoneAt(q.u, q.v) === z));
          const total = os.filter((o) => has(o) && of(o).length).length;
          if (total < 4) continue;
          out.push({
            key: `cast.${a}.${z ?? ""}.${from}.${to}`,
            label: `${abilityName(a)}${z ? ` ${inZone(z)}` : ""} ${when}`,
            watch: `${agentName(agent)} throws ${abilityName(a)}${z ? ` from ${z === "Mid" ? "Mid" : z === "Spawn" ? "spawn" : `around ${z}`}` : ""}`,
            icons: [{ k: "ability", a, agent }],
            z,
            t: to,
            holds: (o) => (has(o) ? of(o).length > 0 : null),
            noticed: (o) => of(o).some((q) => heard(o, q)),
            casts: of,
            family: `cast.${a}`,
          });
          if (z) continue;
          // the same throw missing
          out.push({
            key: `no.${a}.${from}.${to}`,
            label: `No ${abilityName(a)} ${when}`,
            watch: `${agentName(agent)} has not used ${abilityName(a)}`,
            icons: [{ k: "ability", a, agent }],
            z: null,
            t: to,
            holds: (o) => (has(o) ? of(o).length === 0 : null),
            // a smoke that is not there can be missed by nobody, the rest may just not have been noticed
            noticed: () => to > 0 && IN_THE_OPEN.has(a),
            family: `cast.${a}`,
          });
        }
      }
    }
    const regulars = count(
      os.flatMap((o) => o.r.pn.slice(0, 5)),
      (n) => n,
    )
      .filter(([, n]) => n >= 6)
      .map(([n]) => n);
    for (const player of regulars) {
      // the agent they play now, which is the one to look out for
      const agent = M.agentNow(M.them, player);
      const named = agent === agentOf(os, player) ? `${player} (${agentName(agent)})` : player;
      const slot = (o: OpRound) => {
        const j = o.r.pn.indexOf(player);
        return j >= 0 && j < 5 && !o.start.some((c) => c.j === j) ? j : -1;
      };
      for (const z of zones) {
        out.push({
          key: `seen.${player}.${z}`,
          label: `${player} in view ${inZone(z)} by 1:20`,
          watch: `${named} shows ${inZone(z)}`,
          icons: [{ k: "player", agent }],
          z,
          t: 20,
          holds: (o) => (slot(o) < 0 ? null : seen(o).some((x) => x.j === slot(o) && x.z === z)),
          noticed: () => true,
          family: `man.${player}`,
        });
        out.push({
          key: `man.${player}.${z}`,
          label: `${player} ${inZone(z)} at 1:25`,
          watch: `${named} sets up ${inZone(z)}`,
          icons: [{ k: "player", agent }],
          z,
          t: 15,
          holds: (o) => {
            const j = slot(o);
            const p = j < 0 ? null : M.at(o.r, j, 15);
            return p && p.q <= 1 ? H.zone(p) === z : null;
          },
          noticed: (o) => seen(o).some((x) => x.j === slot(o) && x.z === z && x.t <= 15),
          family: `man.${player}`,
        });
      }
    }
    for (const z of zones) {
      out.push({
        key: `fight.${z}`,
        label: `First kill ${atZone(z)} by 1:15, not by the Operator`,
        watch: `The first kill of the round is ${atZone(z)}`,
        icons: [{ k: "fight" }],
        z,
        t: 25,
        holds: (o) => {
          const f = M.fight(o.r);
          return !!f && f.t <= 25 && f.zone === z;
        },
        noticed: () => true,
        family: "fight",
      });
    }
    return [...out, ...historyCues()];
  }

  /** What is known before the barriers drop: results, credits, where the Operator was last time. */
  function historyCues(): Cue[] {
    const cue = (key: string, label: string, watch: string, holds: Cue["holds"], noticed = true, k: "history" | "money" = "history", family = key): Cue => ({
      key,
      label,
      watch,
      icons: [{ k }],
      z: null,
      t: 0,
      holds,
      noticed: () => noticed,
      family,
    });
    const b = before;
    const money = (n: number) => n.toLocaleString("en-US");
    return [
      cue("won", "They won the last round", "Last round's result", (o) => b(o).won, true, "history", "result"),
      cue(
        "lost",
        "They lost the last round",
        "Last round's result",
        (o) => {
          const w = b(o).won;
          return w === null ? null : !w;
        },
        true,
        "history",
        "result",
      ),
      cue("wins", "They won the last two or more", "Two rounds in a row for them", (o) => (b(o).won === null ? null : b(o).streak >= 2), true, "history", "result"),
      cue("losses", "They lost the last two or more", "Two rounds in a row against them", (o) => (b(o).won === null ? null : b(o).streak <= -2), true, "history", "result"),
      cue("saved", "Their Operator lived through the last round", "Nobody killed the player with the Operator last round", (o) => b(o).saved, true, "history", "saved"),
      cue("gone", "They lost an Operator last round", "The Operator was taken from them last round", (o) => b(o).lost, true, "history", "saved"),
      cue("timeout", "Somebody took a timeout", "A timeout before the round", (o) => b(o).timeout),
      ...(main
        ? [OPERATOR, 6000, 7500].map((n) =>
            cue(`main.${n}`, `${main} starts the buy with ${money(n)} or more`, `${main}'s credits on the scoreboard`, (o) => (b(o).main === null ? null : b(o).main! >= n), true, "money", "money"),
          )
        : []),
      ...[18000, 22000, 26000].map((n) =>
        cue(`team.${n}`, `The five have ${money(n)} credits or more`, "Their credits together on the scoreboard", (o) => (b(o).team === null ? null : b(o).team! >= n), true, "money", "money"),
      ),
      ...zones.map((z) =>
        cue(
          `last.${z}`,
          `The last Operator round opened ${inZone(z)}`,
          "Where it was last time this half",
          (o) => (b(o).last?.zone ? b(o).last!.zone === z : null),
          true,
          "history",
          "last",
        ),
      ),
      cue("lastkill", "It got a kill the last time", "The Operator got a kill in its last round", (o) => (b(o).last ? b(o).last!.kills > 0 : null), true, "history", "lastkill"),
      cue("lastdied", "The carrier died the last time", "The Operator died in its last round", (o) => (b(o).last ? b(o).last!.died : null), true, "history", "lastkill"),
    ];
  }

  /** The questions these rounds are rich enough to answer. */
  function targetsOf(os: OpRound[]): Target[] {
    const known = os.filter((o) => o.row && !before(o).pistol);
    const op = known.filter((o) => o.start.length);
    const out: Target[] = [];
    if (op.length >= 6) {
      out.push({
        key: "presence",
        kind: "presence",
        label: "They have an Operator",
        short: "there is one",
        z: null,
        truth: (o) => (o.row && !before(o).pistol ? o.start.length > 0 : null),
      });
      out.push({
        key: "economy",
        kind: "economy",
        label: "They buy a new Operator",
        short: "they buy one",
        z: null,
        // a round in which one is already there cannot tell whether they would have bought
        truth: (o) => (!o.row?.start || before(o).pistol || o.row.start.some((p) => p?.[2] === "operator") ? null : o.start.some(isNew)),
      });
    }
    for (const z of zones) {
      const n = op.filter((o) => P.zones(o)?.includes(z)).length;
      if (n < 5 || op.length - n < 5) continue;
      out.push({
        key: `at.${z}`,
        kind: "location",
        label: `The Operator is ${inZone(z)}`,
        short: inZone(z),
        z,
        truth: (o) => {
          if (!o.start.length) return null;
          const at = P.zones(o);
          return at ? at.includes(z) : null;
        },
      });
    }
    out.push({
      key: "support",
      kind: "support",
      label: "A teammate is within 20 m of the Operator at 1:25",
      short: "it has company",
      z: null,
      truth: (o) => {
        const l = S.company(o, 15);
        return l ? l[0].d <= 20 : null;
      },
    });
    const moved = (o: OpRound): boolean | null => {
      const c = o.lead;
      if (!c || o.r.dur < 45 || H.endOf(o, c) < 45) return null;
      const [a, z] = [P.openingZone(o, c), P.zoneAt(o, c, 45)];
      return a && z ? a !== z : null;
    };
    out.push({ key: "rotated", kind: "rotation", label: "The Operator has left the area it opened in by 0:55", short: "it has moved by 0:55", z: null, truth: moved });
    const shifts = (o: OpRound): boolean | null => {
      const x = o.lead && V.react(o, o.lead, "contact", 10);
      return !x || x.move === "dies" || x.move === "drops" ? null : x.move !== "stays" && x.move !== "repeeks";
    };
    out.push({ key: "shifts", kind: "reposition", label: "The Operator moves off within 10 s of the first contact", short: "it moves off", z: null, truth: shifts });
    out.push({
      key: "holds",
      kind: "reposition",
      label: "The Operator is at the same spot 10 s after the first contact",
      short: "it stays or comes back",
      z: null,
      truth: (o) => {
        const x = shifts(o);
        return x === null ? null : !x;
      },
    });
    return out;
  }

  /** Cues for what the Operator does after its first contact. The contact itself is in the kill feed or on a health bar. */
  function contactCues(os: OpRound[]): Cue[] {
    const x = (o: OpRound) => (o.lead ? H.contact(o, o.lead) : null);
    const where = count(
      os.flatMap((o) => {
        const p = x(o);
        return p ? [M.floor.zoneAt(p.u, p.v)] : [];
      }),
      (z) => z,
    )
      .filter(([, n]) => n >= 5)
      .map(([z]) => z);
    const make = (key: string, label: string, holds: Cue["holds"], z: string | null = null, family = key, noticed = true): Cue => ({
      key: `contact.${key}`,
      label,
      watch: "The first hit with or on the Operator",
      icons: [{ k: "fight" }],
      z,
      t: 0,
      holds,
      noticed: () => noticed,
      family: `contact.${family}`,
    });
    return [
      make("kill", "The first contact is a kill for the Operator", (o) => {
        const c = o.lead;
        const p = x(o);
        return !c || !p ? null : p.won && !!H.shotsOf(o, c)[0]?.killed;
      }),
      make("nokill", "The first contact is not a kill for the Operator", (o) => {
        const c = o.lead;
        const p = x(o);
        return !c || !p ? null : !(p.won && !!H.shotsOf(o, c)[0]?.killed);
      }, null, "kill"),
      make("early", "The first contact is before 1:20", (o) => (x(o) ? x(o)!.t <= 20 : null), null, "time"),
      make("late", "The first contact is after 1:20", (o) => (x(o) ? x(o)!.t > 20 : null), null, "time"),
      ...where.map((z) => make(`at.${z}`, `The first contact is ${atZone(z)}`, (o) => (x(o) ? M.floor.zoneAt(x(o)!.u, x(o)!.v) === z : null), z, "zone")),
    ];
  }
  /** Cues for a rotation: what has happened on the map by the time it would move. */
  function lateCues(): Cue[] {
    const make = (key: string, label: string, holds: Cue["holds"], family = key): Cue => ({
      key: `late.${key}`,
      label,
      watch: "Kill feed",
      icons: [{ k: "fight" }],
      z: null,
      t: 30,
      holds,
      noticed: () => true,
      family: `late.${family}`,
    });
    const op = (o: OpRound) => (o.lead ? P.openingZone(o, o.lead) : null);
    const contact = (o: OpRound) => (o.lead ? H.contact(o, o.lead) : null);
    return [
      make("shot", "The Operator had contact by 1:10", (o) => (o.lead ? (contact(o)?.t ?? 999) <= 30 : null), "shot"),
      make("noshot", "No contact with the Operator by 1:10", (o) => (o.lead ? (contact(o)?.t ?? 999) > 30 : null), "shot"),
      make(
        "elsewhere",
        "First kill away from the Operator by 1:10",
        (o) => {
          const f = M.fight(o.r);
          const z = op(o);
          return z ? !!f && f.t <= 30 && f.zone !== z : null;
        },
        "fight",
      ),
      make("quiet", "No kill at all by 1:10", (o) => (o.r.K[0]?.[0] ?? 999) > 30, "fight"),
      make("down", "They are a player down at 1:10", (o) => o.r.K.filter((k) => k[0] <= 30 && k[2] < 5).length > o.r.K.filter((k) => k[0] <= 30 && k[2] > 4).length, "count"),
      make("up", "They are a player up at 1:10", (o) => o.r.K.filter((k) => k[0] <= 30 && k[2] < 5).length < o.r.K.filter((k) => k[0] <= 30 && k[2] > 4).length, "count"),
    ];
  }

  /** The rounds in which a cue can speak about a question. Rounds in which the Operator had already shown itself are out. */
  function test(os: OpRound[], cue: Cue, target: Target) {
    const hidden = target.kind === "presence" || target.kind === "location" || target.kind === "support" || target.kind === "economy";
    const with_: { o: OpRound; hit: boolean }[] = [];
    const without: { o: OpRound; hit: boolean }[] = [];
    for (const o of os) {
      if (!o.row || (cue.t > 0 && o.r.dur < cue.t)) continue;
      if (hidden && cue.t > 0 && revealed(o) <= cue.t) continue;
      const yes = target.truth(o);
      if (yes === null) continue;
      const on = cue.holds(o);
      if (on === null) continue;
      (on ? with_ : without).push({ o, hit: yes });
    }
    return { with_, without };
  }

  const fits = (cue: Cue, target: Target) => {
    const history = cue.t === 0 && !cue.key.startsWith("cast") && !cue.key.startsWith("no.") && !cue.key.startsWith("contact");
    switch (target.kind) {
      case "economy":
        return history && !cue.key.startsWith("last") && cue.key !== "saved";
      case "presence":
        return !cue.key.startsWith("contact") && !cue.key.startsWith("late") && !cue.key.startsWith("last.") && cue.key !== "gone";
      case "location":
        // a zone's own fight says where the carrier fights, and the carrier is not in the cue
        return !cue.key.startsWith("contact") && !cue.key.startsWith("late") && cue.icons[0].k !== "money";
      case "support":
        return cue.key.startsWith("cast") || cue.key.startsWith("no.");
      case "rotation":
        return cue.key.startsWith("late");
      case "reposition":
        return cue.key.startsWith("contact");
    }
  };

  const NAMES = new Intl.ListFormat("en", { type: "disjunction" });
  /** A suggestion that follows from the answer. It is general practice, marked as such wherever it is shown. */
  function respond(target: Target, list: OpRound[], sure: boolean): string {
    const spots = count(
      list.flatMap((o) => o.start.map((c) => P.openingCallout(o, c)).filter((c) => c >= 0 && (!target.z || M.map.reg[c] === target.z))),
      (c) => H.place(c),
    )
      .slice(0, 2)
      .map(([n]) => n);
    const at = spots.length ? NAMES.format(spots) : target.z ? inZone(target.z) : "their usual spot";
    switch (target.kind) {
      case "location":
        return `No dry peek at ${at}. Clear it with utility, or start on the other side of the map.`;
      case "presence":
        return sure ? `Play the first 20 seconds as if somebody holds ${at}.` : `Check ${at} with utility before anybody peeks.`;
      case "economy":
        return `Go into the round ready for an Operator at ${at}, and keep a flash for it.`;
      case "support":
        return target.key === "support" ? "Expect a trade: go in twos, or pull the helper away first." : "Push it together.";
      case "rotation":
        return "Do not count on the area it left being held, and expect the angle on the way.";
      case "reposition":
        return target.key === "shifts" ? "Clear the fallback next. The first spot is likely empty." : "Do not swing the same angle again alone.";
    }
  }

  function build(os: OpRound[], cue: Cue, target: Target): Tell | null {
    const { with_, without } = test(os, cue, target);
    if (with_.length < 5 || without.length < 5) return null;
    const c = contrast(
      with_.map((x) => ({ g: x.o.g, hit: x.hit })),
      without.map((x) => ({ g: x.o.g, hit: x.hit })),
    );
    if (c.d <= 0 || c.a.k < 3) return null;
    const pick = (l: typeof with_, hit: boolean) => l.filter((x) => x.hit === hit).map((x) => x.o);
    const [right, wrong, missed, quiet] = [pick(with_, true), pick(with_, false), pick(without, true), pick(without, false)];
    const noticed = with_.filter((x) => cue.noticed(x.o)).length / with_.length;
    let open: Tell["open"] = null;
    if (target.kind === "location") {
      const all = os.filter((o) => o.row && o.r.dur >= cue.t && (cue.t === 0 || revealed(o) > cue.t) && cue.holds(o) === true);
      open = { n: all.length, k: all.filter((o) => target.truth(o) === true).length };
    }
    return {
      key: `${target.key}<${cue.key}`,
      cue,
      target,
      c,
      base: (right.length + missed.length) / (with_.length + without.length),
      right,
      wrong,
      missed,
      quiet,
      back: { k: right.length, n: right.length + missed.length, k0: wrong.length, n0: wrong.length + quiet.length },
      open,
      sight: noticed >= 0.6 ? "live" : noticed >= 0.25 ? "sometimes" : "record",
      noticed,
      now: M.them.since ? [right.filter((o) => o.r.recent).length, with_.filter((x) => x.o.r.recent).length] : null,
      response: respond(target, [...right, ...missed], c.a.rate >= 0.5),
      score: 0,
    };
  }

  const both = (a: Cue, b: Cue): Cue => ({
    key: `${a.key}+${b.key}`,
    label: `${a.label}, and ${b.label[0].toLowerCase()}${b.label.slice(1)}`,
    watch: `${a.watch}, and ${b.watch[0].toLowerCase()}${b.watch.slice(1)}`,
    icons: [...a.icons, ...b.icons],
    z: a.z ?? b.z,
    t: Math.max(a.t, b.t),
    holds: (o) => {
      const [x, y] = [a.holds(o), b.holds(o)];
      return x === null || y === null ? null : x && y;
    },
    noticed: (o) => a.noticed(o) && b.noticed(o),
    casts: (o) => [...(a.casts?.(o) ?? []), ...(b.casts?.(o) ?? [])],
    family: `${a.family}+${b.family}`,
  });

  /**
   * Tries every cue on every question, allows for the number of tries, and keeps the best of each family. `tried` says how
   * many were tested, so nobody mistakes what is left for all there was.
   */
  function search(os: OpRound[], kinds: TellKind[] = KINDS.map((k) => k.key)): { tells: Tell[]; tried: number } {
    const rounds = os.filter((o) => o.row && !before(o).pistol);
    const targets = targetsOf(rounds).filter((t) => kinds.includes(t.kind));
    const cues = [...cuesOf(rounds), ...contactCues(rounds), ...lateCues()];
    const out: Tell[] = [];
    let tried = 0;
    for (const kind of kinds) {
      const all: Tell[] = [];
      const singles = new Map<string, Tell[]>();
      let tests = 0;
      for (const target of targets.filter((t) => t.kind === kind)) {
        for (const cue of cues) {
          if (!fits(cue, target)) continue;
          const x = build(rounds, cue, target);
          tests++;
          if (!x) continue;
          all.push(x);
          singles.set(target.key, [...(singles.get(target.key) ?? []), x]);
        }
      }
      if (kind === "location" || kind === "presence") {
        for (const [key, list] of singles) {
          const top = [...list].filter((x) => x.c.p <= 0.15 && x.sight !== "record").sort((a, b) => a.c.p - b.c.p).slice(0, 9);
          for (let i = 0; i < top.length; i++) {
            for (let k = i + 1; k < top.length; k++) {
              const [a, b] = [top[i], top[k]];
              if (a.cue.family === b.cue.family) continue;
              tests++;
              const x = build(rounds, both(a.cue, b.cue), targets.find((t) => t.key === key)!);
              // two cues are harder to spot than one, so they have to say clearly more
              if (x && x.c.a.rate >= Math.max(a.c.a.rate, b.c.a.rate) + 0.08) all.push(x);
            }
          }
        }
      }
      settle(all);
      // the tests that came to nothing count too
      const rest = Math.max(0, tests - all.length);
      for (const x of all) {
        x.c.q = Math.min(1, (x.c.q * (all.length + rest)) / Math.max(1, all.length));
        x.c.level = levelOf(x.c);
      }
      tried += tests;
      out.push(...distinct(all));
    }
    return { tells: out.sort((a, b) => b.score - a.score), tried };
  }

  /** Keeps one tell where several say the same thing about the same rounds. */
  function distinct(list: Tell[]): Tell[] {
    for (const x of list) {
      const seen = x.sight === "live" ? 1 : x.sight === "sometimes" ? 0.7 : 0.45;
      x.score = (3 - LEVEL_ORDER[x.c.level]) * 1.2 + seen * (1.4 * x.c.d + 0.8 * x.c.a.rate) + Math.min(0.5, x.c.a.n / 60) - (x.cue.icons.length > 1 ? 0.25 : 0) - x.c.q * 0.6 - (x.now && !x.now[1] ? 1.5 : 0);
    }
    const kept: Tell[] = [];
    for (const x of [...list].sort((a, b) => b.score - a.score)) {
      if (x.c.level === "thin" || x.c.a.rate < 0.35 || x.c.d < 0.12) continue;
      const rounds = new Set([...x.right, ...x.wrong].map((o) => o.id));
      const same = kept.some((y) => {
        if (y.target.key !== x.target.key) return false;
        if (y.cue.family === x.cue.family) return true;
        const other = [...y.right, ...y.wrong];
        const shared = other.filter((o) => rounds.has(o.id)).length;
        return shared / (rounds.size + other.length - shared) > 0.6 || (x.cue.family.includes("+") && x.cue.family.split("+").some((f) => y.cue.family.split("+").includes(f)));
      });
      if (!same) kept.push(x);
    }
    return kept;
  }

  /**
   * The honest test: looks for tells in the earlier matches only, then counts how often they are right in the later ones.
   * A guess that always gives the more common answer is what they have to beat.
   */
  function validate(os: OpRound[], kinds: TellKind[] = ["location"]): { found: number; held: number; k: number; n: number; base: number; from: number } | null {
    const games = [...new Set(os.map((o) => o.g))].sort((a, b) => a - b);
    if (games.length < 5) return null;
    const cut = games[Math.ceil(games.length * 0.55)];
    const [first, later] = [os.filter((o) => o.g < cut), os.filter((o) => o.g >= cut)];
    const { tells } = search(first, kinds);
    const out = { found: 0, held: 0, k: 0, n: 0, base: 0, from: cut };
    for (const x of tells) {
      const { with_, without } = test(later, x.cue, x.target);
      if (with_.length < 2 || without.length < 2) continue;
      out.found++;
      const k = with_.filter((q) => q.hit).length;
      const all = [...with_, ...without];
      const base = all.filter((q) => q.hit).length / all.length;
      out.k += k;
      out.n += with_.length;
      out.base += base * with_.length;
      if (k / with_.length > base) out.held++;
    }
    if (!out.n) return null;
    return { ...out, base: out.base / out.n };
  }

  /** The seconds at which a cue is usually there, for the clock on the page. */
  const when = (x: Tell) => {
    const t = median([...x.right, ...x.wrong].map((o) => x.cue.casts?.(o)[0]?.t ?? null));
    return t === null ? (x.cue.t ? `by ${clock(x.cue.t)}` : "before the round") : t < 0 ? "in the buy phase" : `about ${clock(t)}`;
  };

  return { search, validate, test, targetsOf, cuesOf, when, revealed, heard, seen, share };
}
export type Tells = ReturnType<typeof createTells>;
