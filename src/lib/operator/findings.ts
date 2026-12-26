import { clock, count, pct } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import { abilityName, inZone } from "../playcall/names.ts";
import type { Counter, Observed } from "./counterplay.ts";
import type { Economy, EcoPattern } from "./economy.ts";
import { contrast, LEVEL_ORDER, share, type Level } from "./evidence.ts";
import type { Entry } from "./ledger.ts";
import type { Movement, Outcome } from "./movement.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Setup } from "./setups.ts";
import type { Tell } from "./tells.ts";
import type { Utility, UtilityRow } from "./utility.ts";

/** What the map shows for a finding. */
export type Show =
  | { k: "open"; callout: number }
  | { k: "casts"; row: UtilityRow; z: string }
  | { k: "tell"; tell: Tell }
  | { k: "move"; outcome: Outcome }
  | { k: "counter"; counter: Counter }
  | { k: "setup"; setup: Setup }
  | { k: "money"; pattern: EcoPattern }
  | { k: "none" };

export type View = "overview" | "positions" | "utility" | "tells" | "rotations" | "economy" | "counterplay" | "rounds";

/** One thing worth telling the team, with everything needed to check it. */
export interface Finding {
  key: string;
  topic: "spot" | "tell" | "help" | "move" | "money" | "weak";
  /** the sentence, without the number */
  text: string;
  k: number;
  n: number;
  /** what it is compared with, in words, and as a share for the mark on the bar */
  against: string;
  base: number | null;
  level: Level;
  right: OpRound[];
  wrong: OpRound[];
  view: View;
  show: Show;
  /** short line for players */
  brief: string;
  score: number;
}

export function createFindings(M: Model, H: Holders, P: Positions, U: Utility, V: Movement, E: Economy) {
  const level = (l: Level) => 3 - LEVEL_ORDER[l];
  const reach = (n: number) => Math.min(1, n / 30);

  // ---- other parts of the analysis as findings, for the brief
  const ofTell = (t: Tell): Omit<Finding, "score"> => ({
    key: `tell.${t.key}`,
    topic: "tell",
    text: t.target.kind === "location" ? `${t.cue.label}: the Operator is ${t.target.short}` : `${t.cue.label}: ${t.target.short}`,
    k: t.c.a.k,
    n: t.c.a.n,
    against: t.target.kind === "location" ? `${Math.round(t.base * 100)}% of all Operator rounds` : `${Math.round(t.base * 100)}% of all rounds`,
    base: t.base,
    level: t.c.level,
    right: t.right,
    wrong: t.wrong,
    view: "tells",
    show: { k: "tell", tell: t },
    brief:
      t.target.kind === "location"
        ? `${t.cue.watch}${t.cue.t ? ` by ${clock(t.cue.t)}` : ""}: think Operator ${t.target.short}.`
        : `${t.cue.watch}${t.cue.t ? ` by ${clock(t.cue.t)}` : ""}: ${t.c.a.rate >= 0.5 ? `expect that ${t.target.short}` : `${t.target.short} more often than usual`}. ${t.response}`,
  });
  const rest = (o: Observed) => o.among.filter((x) => !o.rounds.includes(x));
  const ofCounter = (c: Counter): Omit<Finding, "score"> => ({
    key: `counter.${c.key}`,
    topic: "weak",
    text: `${c.aim}: ${c.threat}`,
    k: c.observed[0].k,
    n: c.observed[0].n,
    against: c.observed[0].text.replace(/^./, (x) => x.toLowerCase()),
    base: null,
    level: c.level,
    right: c.observed[0].rounds,
    wrong: rest(c.observed[0]),
    view: "counterplay",
    show: { k: "counter", counter: c },
    brief: `${c.answers[0].text}.`,
  });
  const ofSetup = (x: Setup): Omit<Finding, "score"> => ({
    key: `setup.${x.name}`,
    topic: "spot",
    text: x.name,
    k: x.rounds.length,
    n: x.of,
    against: `they won ${x.won.length} of ${x.rounds.length}`,
    base: null,
    level: x.level,
    right: x.rounds,
    wrong: x.among.filter((o) => !x.rounds.includes(o)),
    view: "utility",
    show: { k: "setup", setup: x },
    brief: x.weakness ? `They lose it when ${x.weakness.text}.` : `${x.marks[0] ?? x.name}.`,
  });
  /** What a saved key stands for under today's filters, or null when these rounds no longer show it. */
  function resolve(key: string, from: { findings: Finding[]; tells: Tell[]; counters: Counter[]; setups: Setup[] }): Finding | null {
    const had = from.findings.find((f) => f.key === key);
    if (had) return had;
    const cut = key.indexOf(".");
    const [kind, id] = [key.slice(0, cut), key.slice(cut + 1)];
    const t = kind === "tell" && from.tells.find((x) => x.key === id);
    const c = kind === "counter" && from.counters.find((x) => x.key === id);
    const s = kind === "setup" && from.setups.find((x) => x.name === id);
    const f = t ? ofTell(t) : c ? ofCounter(c) : s ? ofSetup(s) : null;
    return f && { ...f, score: 0 };
  }

  function build(os: OpRound[], ctx: { tells: Tell[]; counters: Counter[]; entries: Entry[]; roundsOf: (list: Entry[]) => OpRound[] }): Finding[] {
    const op = os.filter((o) => o.start.length);
    const out: Finding[] = [];
    const add = (f: Omit<Finding, "score">, worth: number) => out.push({ ...f, score: level(f.level) * 1.1 + worth + reach(f.n) });
    if (!op.length) return out;

    // ---- where it opens, against where the same player stands without it
    const spots = P.areas(op.flatMap((o) => (o.lead && P.opening(o, o.lead) ? [P.opening(o, o.lead)!] : [])));
    const read = spots.reduce((s, x) => s + x.n, 0);
    const top = spots[0];
    if (top && read && top.n / read < 0.34) {
      // no single spot stands out, so the part of the map says more
      const by = count(
        op.flatMap((o) => (o.lead && P.openingZone(o, o.lead) ? [{ o, z: P.openingZone(o, o.lead)! }] : [])),
        (x) => x.z,
      );
      const z = by[0][0];
      const right = op.filter((o) => o.lead && P.openingZone(o, o.lead) === z);
      const wrong = op.filter((o) => o.lead && P.openingZone(o, o.lead) && !right.includes(o));
      const s = share([...right, ...wrong].map((o) => ({ g: o.g, hit: right.includes(o) })));
      const best = spots.filter((x) => M.map.reg[x.callout] === z).slice(0, 2);
      add(
        {
          key: "open",
          topic: "spot",
          text: `The Operator opens ${inZone(z)}`,
          k: s.k,
          n: s.n,
          against: `most at ${best.map((x) => `${H.place(x.callout)} ${x.n}`).join(", ")}${by[1] ? `. ${by[1][0] === "Mid" ? "Mid" : by[1][0]} ${by[1][1]}` : ""}`,
          base: null,
          level: s.level,
          right,
          wrong,
          view: "positions",
          show: { k: "open", callout: best[0].callout },
          brief: `It moves around, most ${inZone(z)}: ${best.map((x) => H.place(x.callout)).join(" or ")}.`,
        },
        0.9,
      );
    } else if (top && read) {
      const right = top.marks.map((m) => m.o);
      const wrong = spots.slice(1).flatMap((s) => s.marks.map((m) => m.o));
      const s = share([...right, ...wrong].map((o) => ({ g: o.g, hit: right.includes(o) })));
      const who = count(right, (o) => H.name(o, o.lead!))[0];
      const spot = H.place(top.callout);
      const plain = os.filter((o) => o.row && !o.start.length && o.r.pn.indexOf(who[0]) >= 0 && o.r.pn.indexOf(who[0]) < 5 && o.r.dur > 12.5);
      const there = plain.filter((o) => M.calloutOf(o.r, 12.5, o.r.pn.indexOf(who[0])) === top.callout).length;
      const second = spots[1];
      add(
        {
          key: "open",
          topic: "spot",
          text: `The Operator opens at ${spot}`,
          k: right.length,
          n: read,
          against: plain.length >= 8 ? `${who[0]} is there in ${pct(there, plain.length)}% of rounds without it` : second ? `next is ${H.place(second.callout)}, ${second.n} of ${read}` : "",
          base: plain.length >= 8 ? there / plain.length : null,
          level: s.level,
          right,
          wrong,
          view: "positions",
          show: { k: "open", callout: top.callout },
          brief: `Expect the Operator at ${spot}${second && second.n / read >= 0.2 ? ` first, then ${H.place(second.callout)}` : ""}.`,
        },
        1.6,
      );
    }

    // ---- the best tells players can use: where it is, and whether there is one
    const usable = ctx.tells.filter((t) => t.sight !== "record" && LEVEL_ORDER[t.c.level] <= 2 && (!t.now || t.now[1] > 0));
    const where = usable.filter((t) => t.target.kind === "location");
    for (const t of where.slice(0, 2)) {
      add(
        ofTell(t),
        1.7 * t.c.d + (t.sight === "live" ? 0.6 : 0.2),
      );
    }

    // ---- help that depends on where it is
    const zones = count(
      op.flatMap((o) => P.zones(o) ?? []),
      (z) => z,
    ).filter(([z, n]) => z !== "Spawn" && n >= 5);
    const rows = zones.slice(0, 2).flatMap(([z]) => {
      const { A, B } = U.pair(os, `at:${z}`, `else:${z}`);
      return A.length >= 5 && B.length >= 5 ? U.compare(A, B, 0, 20).map((row) => ({ z, row, A })) : [];
    });
    const help = rows.filter((x) => x.row.c.d > 0 && LEVEL_ORDER[x.row.c.level] <= 2 && !where.slice(0, 2).some((t) => t.cue.family === `cast.${x.row.a}`)).sort((a, b) => a.row.c.p - b.row.c.p)[0];
    if (help) {
      const { row, z, A } = help;
      const ids = new Set(row.castsA.map((q) => q.r.id));
      const list = A.filter((o) => U.has(o, row.agent));
      add(
        {
          key: `help.${row.key}`,
          topic: "help",
          text: `With it ${inZone(z)}, ${row.who[0]?.[0]} throws ${abilityName(row.a)}${row.z ? ` ${inZone(row.z)}` : ""} by 1:20`,
          k: row.c.a.k,
          n: row.c.a.n,
          against: `${Math.round(row.c.b.rate * 100)}% with it elsewhere`,
          base: row.c.b.rate,
          level: row.c.level,
          right: list.filter((o) => ids.has(o.id)),
          wrong: list.filter((o) => !ids.has(o.id)),
          view: "utility",
          show: { k: "casts", row, z },
          brief: `Operator ${inZone(z)} comes with ${abilityName(row.a)} from ${row.who[0]?.[0]}.`,
        },
        1.1 * row.c.d,
      );
    }

    // ---- what it does after the first contact
    const reactions = V.reactions(op, "contact").filter((x) => x.move !== "dies" && x.move !== "drops");
    if (reactions.length >= 6) {
      const outs = V.outcomes(reactions);
      const stay = outs.filter((x) => x.move === "stays" || x.move === "repeeks");
      const still = stay.flatMap((x) => x.list);
      const move = outs.find((x) => x.move === "back" || x.move === "rotates");
      const same = still.length >= (move?.list.length ?? 0);
      const L = same ? still : move!.list;
      const best = same ? stay[0] : move!;
      const s = share(reactions.map((x) => ({ g: x.o.g, hit: L.includes(x) })));
      // a way it goes a few times, or in a third of the rounds, is no habit
      if (s.k >= 5 && s.rate >= 0.35) add(
        {
          key: "after",
          topic: "move",
          text: same ? "After the first contact it is on the same spot again" : `After the first contact it ${best.label[0].toLowerCase()}${best.label.slice(1)}`,
          k: s.k,
          n: s.n,
          against: same ? (move ? `next: ${move.label.toLowerCase().replace(/^goes/, "it goes")}, ${move.list.length}` : "") : `on the same spot in ${still.length}`,
          base: null,
          level: s.level,
          right: L.map((x) => x.o),
          wrong: reactions.filter((x) => !L.includes(x)).map((x) => x.o),
          view: "rotations",
          show: { k: "move", outcome: best },
          brief: same ? "It re-peeks: do not swing the same angle again alone." : `Clear ${best.callout !== null ? H.place(best.callout) : "the fallback"} next, the first spot is likely empty.`,
        },
        s.rate * 0.9,
      );
    }

    // ---- when to expect one
    const buys = E.patterns(ctx.entries, "has").filter((p) => p.c.d > 0 && !["def", "second"].includes(p.key));
    // "expect one" needs one in about every second round, however much more than usual the rest is
    const buy = buys.find((p) => p.c.a.rate >= 0.45);
    if (buy && LEVEL_ORDER[buy.c.level] <= 2) {
      add(
        {
          key: `money.${buy.key}`,
          topic: "money",
          text: `They have an Operator ${buy.when}`,
          k: buy.c.a.k,
          n: buy.c.a.n,
          against: `${Math.round(buy.base * 100)}% of all rounds after the pistol`,
          base: buy.base,
          level: buy.c.level,
          right: ctx.roundsOf(buy.entries.filter((e) => e.op.length)),
          wrong: ctx.roundsOf(buy.entries.filter((e) => !e.op.length)),
          view: "economy",
          show: { k: "money", pattern: buy },
          brief: `Expect an Operator ${buy.when}.`,
        },
        0.9 * buy.c.d,
      );
    }

    // ---- how it has been beaten
    const weak = ctx.counters.find((c) => c.answers.some((a) => a.basis === "seen")) ?? ctx.counters.find((c) => c.key === "opposite");
    if (weak) {
      const seen = weak.answers.find((a) => a.basis === "seen");
      const proof = seen?.proof;
      const o = weak.observed[0];
      const right = proof ? proof.rounds.filter((x) => !x.r.w) : o.rounds;
      add(
        {
          key: `weak.${weak.key}`,
          topic: "weak",
          text: proof ? `${seen!.text}: attackers win`.replace("attackers", op[0].r.s === 1 ? "attackers" : "defenders") : weak.threat,
          k: proof ? proof.c.a.k : o.k,
          n: proof ? proof.c.a.n : o.n,
          against: proof ? `${proof.c.b.k} of ${proof.c.b.n} without it` : "",
          base: proof ? proof.c.b.rate : null,
          level: proof ? proof.c.level : weak.level,
          right,
          wrong: proof ? proof.rounds.filter((x) => x.r.w) : rest(o),
          view: "counterplay",
          show: { k: "counter", counter: weak },
          brief: `${weak.answers[0].text}.`,
        },
        1.2,
      );
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** The findings of the Overview: the best of every topic, then what is left, never two that say the same. */
  function pick(all: Finding[], n = 5): Finding[] {
    const ok = all.filter((f) => f.level !== "thin");
    const first = [...new Map(ok.map((f) => [f.topic, f] as const).reverse()).values()].sort((a, b) => b.score - a.score);
    const rest = ok.filter((f) => !first.includes(f));
    return [...first, ...rest].slice(0, n).sort((a, b) => b.score - a.score);
  }

  /** Two groups as a contrast, for pages that make their own statement. */
  const versus = (A: OpRound[], B: OpRound[], f: (o: OpRound) => boolean) =>
    contrast(
      A.map((o) => ({ g: o.g, hit: f(o) })),
      B.map((o) => ({ g: o.g, hit: f(o) })),
    );

  return { build, pick, versus, resolve };
}
export type Findings = ReturnType<typeof createFindings>;
