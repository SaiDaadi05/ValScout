import { clock, count, lower, median, pct } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import { inZone } from "../playcall/names.ts";
import { contrast, share, type Contrast, type Level } from "./evidence.ts";
import type { Movement } from "./movement.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Setup, Setups } from "./setups.ts";
import type { Structure } from "./structure.ts";
import type { Tell } from "./tells.ts";
import { purposeOf, type Use } from "./utility.ts";

/** What an answer rests on. Never more than it says. */
export type Basis = "seen" | "habit" | "general";
export const BASIS_NAME: Record<Basis, string> = { seen: "Seen working", habit: "From their habits", general: "General principle" };
export const BASIS_TEXT: Record<Basis, string> = {
  seen: "Other teams did this against this Operator and won clearly more of those rounds than of the rest. Good teams also win more, so it is a sign, not proof.",
  habit: "Follows from what they usually do. Nobody has shown in these rounds that it works.",
  general: "Common practice against an Operator. These rounds say nothing for or against it.",
};

export interface Observed {
  text: string;
  k: number;
  n: number;
  rounds: OpRound[];
  /** all n rounds it was looked for in, those without it too */
  among: OpRound[];
}
export interface Answer {
  text: string;
  basis: Basis;
  /** the numbers behind a "seen" answer: attackers' wins with it and without it */
  proof?: { c: Contrast; rounds: OpRound[] };
}
export interface Counter {
  key: string;
  aim: string;
  /** what they do */
  threat: string;
  recognise: Observed[];
  tell: Tell | null;
  observed: Observed[];
  /** why it can be beaten */
  why: string;
  answers: Answer[];
  /** what they usually do next, and what to have ready */
  next: Observed | null;
  /** rounds that went the way of the other side, and rounds that did not */
  beat: OpRound[];
  held: OpRound[];
  setup: Setup | null;
  callout: number;
  /** what our five could use for it */
  uses: Use[];
  level: Level;
}

export function createCounterplay(M: Model, H: Holders, P: Positions, S: Structure, V: Movement, X: Setups) {
  const lost = (o: OpRound) => o.r.w === 0;
  const trials = (os: OpRound[]) => os.map((o) => ({ g: o.g, hit: lost(o) }));
  const ADVICE: Record<string, string> = {
    flash: "Flash or stun it right before the first peek",
    info: "Send recon in first, then peek",
    pair: "Swing it with two at once",
    late: "Leave it alone early and make it wait",
    away: "Go to another site",
    down: "Trade for the Operator: once it is gone the round opens",
  };
  /** What other teams tried against these rounds, the clearest first. */
  function tried(os: OpRound[]) {
    return X.pressures
      .filter((p) => p.key !== "down")
      .flatMap((p) => {
        const on = os.filter((o) => p.f(o) === true);
        const off = os.filter((o) => p.f(o) === false);
        if (on.length < 4 || off.length < 4) return [];
        return [{ key: p.key, text: ADVICE[p.key], c: contrast(trials(on), trials(off)), on, off }];
      })
      .sort((a, b) => a.c.p - b.c.p);
  }
  /** "Seen working" needs more than a lucky pair of rounds. */
  const works = (c: Contrast) => c.d >= 0.2 && c.a.k >= 4 && c.a.matches >= 2 && c.p <= 0.2;

  function answersFor(os: OpRound[], habits: Answer[], general: string): Answer[] {
    const seen = tried(os)
      .filter((x) => works(x.c))
      .slice(0, 2)
      .map((x): Answer => ({ text: x.text, basis: "seen", proof: { c: x.c, rounds: x.on } }));
    const out = [...seen, ...habits];
    if (out.length < 2) out.push({ text: general, basis: "general" });
    return out.slice(0, 3);
  }
  const observed = (text: string, rounds: OpRound[], among: OpRound[]): Observed => ({ text, k: rounds.length, n: among.length, rounds, among });

  function afterContact(os: OpRound[]) {
    const all = V.reactions(os, "contact");
    const alive = all.filter((x) => x.move !== "dies" && x.move !== "drops");
    const outs = V.outcomes(all);
    const move = outs.find((x) => x.move === "back" || x.move === "rotates") ?? null;
    const stay = alive.filter((x) => x.move === "stays" || x.move === "repeeks");
    return { all, alive, move, stay, ran: all.map((x) => x.o), lived: alive.map((x) => x.o) };
  }

  function build(os: OpRound[], setups: Setup[], tells: Tell[]): Counter[] {
    const op = os.filter((o) => o.lead);
    if (op.length < 6) return [];
    const side = op[0].r.s;
    const out: Counter[] = [];
    const locate = (z: string) => tells.find((t) => t.target.kind === "location" && t.target.z === z && t.sight !== "record") ?? null;

    // ---- the set-ups that come up most, each with its own answer
    for (const s of setups.slice(0, 4)) {
      const spot = H.place(s.callout);
      const forward = X.forwardOf(s.callout, side);
      const a = afterContact(s.rounds);
      const t = X.when(s.rounds);
      const alone = s.known > 0 && s.alone / s.known >= 0.6;
      const habits: Answer[] = [];
      if (a.move && a.alive.length >= 4 && a.move.list.length >= 3)
        habits.push({ text: `Keep a second piece of utility for ${a.move.callout !== null ? H.place(a.move.callout) : "the way out"}: that is where it goes next`, basis: "habit" });
      if (alone) habits.push({ text: `It stands alone. Two players on ${spot} can trade it`, basis: "habit" });
      else if (s.mates[0] && s.mates[0][1] >= 3 && s.mates[0][1] >= s.rounds.length / 2) habits.push({ text: `Pull ${s.mates[0][0]} away first, ${s.mates[0][1]} of ${s.rounds.length} times the closest help`, basis: "habit" });
      const early = s.contact.filter((o) => (H.contact(o, o.lead!)?.t ?? 99) <= 20);
      out.push({
        key: `setup.${s.key}`,
        aim: forward ? "Deny it the early angle" : alone ? "Cut it off from help" : "Force it off the angle",
        threat: s.name,
        recognise: s.marks.length ? [observed(s.marks[0], s.rounds, s.among)] : [],
        tell: locate(s.z),
        observed: [
          observed(`Opens at ${spot}`, s.rounds, s.among),
          ...(early.length * 2 >= s.rounds.length
            ? [observed(`First contact by 1:20${t !== null ? `, usually around ${clock(t)}` : ""}`, early, s.rounds)]
            : [observed("No contact by 1:20, so it waits", s.rounds.filter((o) => !early.includes(o)), s.rounds)]),
          observed("Lives", s.survived, s.rounds),
        ],
        why: s.weakness ? `They lose ${s.weakness.c.a.k} of ${s.weakness.c.a.n} when ${s.weakness.text}, ${s.weakness.c.b.k} of ${s.weakness.c.b.n} otherwise.` : `They lost ${s.lost.length} of these ${s.rounds.length} rounds.`,
        answers: answersFor(s.rounds, habits, `Clear ${spot} with utility before anybody peeks, and never dry`),
        next: a.move && a.move.list.length >= 3 ? observed(`${a.move.label} after the first contact`, a.move.list.map((x) => x.o), a.ran) : null,
        beat: s.lost,
        held: s.won,
        setup: s,
        callout: s.callout,
        uses: forward ? ["flash", "recon", "vision"] : ["vision", "recon", "flash"],
        level: s.level,
      });
    }

    // ---- the other side of the map
    if (side === 1) {
      const zones = [...new Set(op.flatMap((o) => P.zones(o) ?? []))].filter((z) => z !== "Spawn");
      const best = zones
        .map((z) => ({ z, at: op.filter((o) => P.zones(o)?.includes(z)), not: op.filter((o) => P.zones(o) && !P.zones(o)!.includes(z)) }))
        .filter((x) => x.at.length >= 6 && x.not.length >= 6)
        .flatMap((x) => S.compare(x.at, x.not, 15).filter((s) => s.z !== x.z && s.z !== "Spawn" && (s.key.endsWith(".none") || s.key.endsWith(".one"))).map((s) => ({ ...x, s })))
        .sort((a, b) => a.s.c.p - b.s.c.p)[0];
      if (best && best.s.c.p <= 0.15) {
        const hits = best.at.flatMap((o) => {
          const h = M.firstHit(o.r);
          return h ? [{ o, z: h.z }] : [];
        });
        const there = hits.filter((x) => x.z === best.s.z).map((x) => x.o);
        const into = hits.filter((x) => x.z === best.z).map((x) => x.o);
        const c = contrast(trials(there), trials(into));
        const seen = best.at.filter((o) => S.readable(o, 15));
        const thin = seen.filter((o) => (best.s.key.endsWith(".none") ? S.around(o, 15, best.s.z) === 0 : S.around(o, 15, best.s.z) <= 1));
        out.push({
          key: "opposite",
          aim: "Attack where it is not",
          threat: `Operator ${inZone(best.z)}, ${lower(best.s.text)}`,
          recognise: [observed(`${best.s.text} at 1:25`, thin, seen)],
          tell: locate(best.z),
          observed: [observed(`${best.s.text}, against ${best.s.c.b.k} of ${best.s.c.b.n} with the Operator elsewhere`, thin, seen)],
          why: `Fewer players ${inZone(best.s.z)} when the Operator commits ${inZone(best.z)}.`,
          answers: [
            there.length >= 4 && into.length >= 4 && works(c)
              ? { text: `Show ${best.z}, then go ${best.s.z}`, basis: "seen" as const, proof: { c, rounds: there } }
              : { text: `Show ${best.z}, then go ${best.s.z}`, basis: "habit" as const },
            { text: "Keep one player on the Operator's side, so it cannot leave for free", basis: "general" as const },
          ],
          next: null,
          beat: there.filter(lost),
          held: there.filter((o) => !lost(o)),
          setup: null,
          callout: M.names.indexOf(`${best.s.z} Site`),
          uses: ["vision", "move"],
          level: best.s.c.level,
        });
      }
    }

    // ---- the same angle again, or the usual way out
    const a = afterContact(op);
    if (a.alive.length >= 8 && a.stay.length / a.alive.length >= 0.5) {
      const again = a.stay.map((x) => x.o);
      out.push({
        key: "again",
        aim: "Punish the same angle",
        threat: "It stays, or comes back to the same spot",
        recognise: [observed("Still there 10 s after the first contact", again, a.lived)],
        tell: null,
        observed: [observed("Same spot 10 s after the first contact, when it lives", again, a.lived)],
        why: "The next peek comes from a place you already know.",
        answers: answersFor(again, [{ text: "Hold your flash until it has fired, then use it on the same spot", basis: "habit" }], "Pre-aim the spot and swing with two"),
        next: null,
        beat: again.filter(lost),
        held: again.filter((o) => !lost(o)),
        setup: null,
        callout: +(count(a.stay, (x) => String(x.fromCallout))[0]?.[0] ?? -1),
        uses: ["flash", "stun", "suppress"],
        level: share(a.alive.map((x) => ({ g: x.o.g, hit: a.stay.includes(x) }))).level,
      });
    } else if (a.move && a.move.list.length >= 5 && a.move.callout !== null) {
      const L = a.move.list.map((x) => x.o);
      const t = a.move.time[1];
      out.push({
        key: "fallback",
        aim: "Cut off the way out",
        threat: `It falls back to ${H.place(a.move.callout)}`,
        recognise: [observed(`Off the spot${t !== null ? ` after about ${Math.round(t)} s` : ""}`, L, a.ran)],
        tell: null,
        observed: [observed(`Goes to ${H.place(a.move.callout)} within 10 s of the first contact`, L, a.ran)],
        why: "The way out is known before the fight starts.",
        answers: answersFor(L, [{ text: `Save area denial for ${H.place(a.move.callout)} and use it as soon as the Operator has fired`, basis: "habit" }], "Push the space it leaves right away, with two"),
        next: null,
        beat: L.filter(lost),
        held: L.filter((o) => !lost(o)),
        setup: null,
        callout: a.move.callout,
        uses: ["deny", "damage", "stun"],
        level: share(a.all.map((x) => ({ g: x.o.g, hit: a.move!.list.includes(x) }))).level,
      });
    }

    // ---- once it is down: do they get it back?
    const downs = op.flatMap((o) => o.own.filter((c) => c.end === "died").slice(0, 1).map((c) => ({ o, c })));
    if (downs.length >= 6) {
      const back = downs.filter(({ o, c }) => o.own.some((x) => x.from >= (c.to ?? 0) && x !== c && (x.how === "team" || x.how === "own")));
      const share_ = share(downs.map((x) => ({ g: x.o.g, hit: back.includes(x) })));
      const comes = share_.rate >= 0.35;
      const down = downs.map((x) => x.o);
      out.push({
        key: "recovery",
        aim: comes ? "Keep it on the ground" : "Move on once it is down",
        threat: comes ? "They pick the Operator up again" : "They leave a dropped Operator",
        recognise: [observed("The carrier dies", down, op)],
        tell: null,
        observed: [observed("A teammate picks it up after the carrier dies", back.map((x) => x.o), down)],
        why: `An Operator costs them 4,700 credits. They got it back in ${back.length} of ${downs.length}.`,
        answers: [
          { text: comes ? "Watch the drop, or take it yourself: somebody comes for it" : "They rarely come back for it, so move on with the extra player", basis: "habit" },
          { text: comes ? "Smoke or hold the drop before you leave the area" : "Pick it up yourself when it is on the way", basis: "general" },
        ],
        next: back.length >= 3
          ? observed(
              `Picked up after about ${Math.round(median(back.map(({ o, c }) => o.own.find((x) => x.from >= (c.to ?? 0) && x !== c)!.from - (c.to ?? 0))) ?? 0)} s`,
              back.map((x) => x.o),
              down,
            )
          : null,
        beat: down.filter(lost),
        held: down.filter((o) => !lost(o)),
        setup: null,
        callout: +(count(downs, (x) => (x.c.lost ? String(M.floor.calloutAt(...x.c.lost)) : null))[0]?.[0] ?? -1),
        uses: ["vision", "deny"],
        level: share_.level,
      });
    }

    // ---- a passive Operator can be given nothing
    const late = op.filter((o) => (H.contact(o, o.lead!)?.t ?? 999) > 25);
    if (side === 1 && op.length >= 10 && late.length / op.length >= 0.55) {
      const quick = op.filter((o) => !late.includes(o));
      const c = quick.length >= 4 ? contrast(trials(late), trials(quick)) : null;
      out.push({
        key: "passive",
        aim: "Punish a passive Operator",
        threat: "It waits instead of fighting early",
        recognise: [observed("No contact with the Operator by 1:15", late, op)],
        tell: null,
        observed: [observed("No contact by 1:15", late, op)],
        why: "An Operator that waits gives up the ground in front of it.",
        answers: [
          { text: "Take the space it leaves free and make it guess, then hit late with utility", basis: c && works(c) ? "seen" : "habit", ...(c && works(c) ? { proof: { c, rounds: late } } : {}) },
          { text: "Do not rush the angle it is waiting on", basis: "general" },
        ],
        next: null,
        beat: late.filter(lost),
        held: late.filter((o) => !lost(o)),
        setup: null,
        callout: +(count(late, (o) => String(P.openingCallout(o, o.lead!)))[0]?.[0] ?? -1),
        uses: ["vision", "recon"],
        level: share(op.map((o) => ({ g: o.g, hit: late.includes(o) }))).level,
      });
    }

    // ---- two Operators
    const two = op.filter((o) => o.start.length > 1);
    if (two.length >= 3) {
      const apart = two.filter((o) => (P.zones(o)?.length ?? 0) > 1);
      out.push({
        key: "two",
        aim: "Answer two Operators",
        threat: "Two Operators in one round",
        recognise: [observed("Two at the barrier drop", two, op)],
        tell: null,
        observed: [observed("On two parts of the map", apart, two)],
        why: "Two Operators are 9,400 credits and two players who do not want to fight up close.",
        answers: answersFor(two, [], "Fight close and fast, on the site with one of them, never through the long angles"),
        next: null,
        beat: two.filter(lost),
        held: two.filter((o) => !lost(o)),
        setup: null,
        callout: P.openingCallout(two[0], two[0].start[0]),
        uses: ["vision", "move"],
        level: share(op.map((o) => ({ g: o.g, hit: two.includes(o) }))).level,
      });
    }
    return out;
  }

  /** Abilities of our five that fit an answer, in the order the answer asks for them. */
  function tools(uses: Use[]): { player: string; agent: string; ability: string; use: Use }[] {
    const five = M.us.lineup.map((n) => ({ player: n, agent: M.agentNow(M.us, n) }));
    const own = five.flatMap(({ player, agent }) =>
      M.abilities.flatMap(([ability, slot, g]) => (g === agent && slot !== "ULTIMATE" ? [{ player, agent, ability, use: purposeOf(ability) }] : [])),
    );
    return uses.flatMap((u) => own.filter((x) => x.use === u)).slice(0, 5);
  }

  const says = (o: Observed) => `${o.k} of ${o.n} (${pct(o.k, o.n)}%)`;
  return { build, tried, tools, works, says };
}
export type Counterplay = ReturnType<typeof createCounterplay>;
