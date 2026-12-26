import { test } from "node:test";
import assert from "node:assert/strict";
import { createEngine, EVERY_ROUND } from "../src/lib/playcall/engine.ts";
import { zoneOfCallout } from "../src/lib/playcall/server/floor.ts";
import { createOperator, EVERY_OP } from "../src/lib/operator/engine.ts";
import { adjust, contrast, expected, fisher, levelOfRounds, share, type Trial } from "../src/lib/operator/evidence.ts";
import { gameOf, type OwnershipFile } from "../src/lib/operator/server/load.ts";
import { ANN, dice, matchOf, type Planted } from "./operatorFixture.ts";

/** k of n rounds that fit, dealt out evenly over m matches. */
const trials = (k: number, n: number, m: number): Trial[] => {
  // the rounds that fit are spread over the list, so no match gets all of them
  const list = Array.from({ length: n }, (_, i) => Math.floor(((i + 1) * k) / n) > Math.floor((i * k) / n));
  return list.map((hit, i) => ({ g: Math.floor((i * m) / n), hit }));
};
const open = (rounds: Planted[]) => {
  const { data, op } = matchOf(rounds);
  return createOperator(createEngine(data), op);
};
const defense = (rounds: Planted[], f = EVERY_OP) => open(rounds).brief(1, EVERY_ROUND, f);

// ---- evidence

test("a share is only as strong as its rounds and matches, never as its percentage", () => {
  assert.equal(share(trials(2, 2, 2)).level, "thin");
  assert.equal(share(trials(7, 8, 2)).level, "emerging");
  assert.equal(share(trials(12, 15, 4)).level, "moderate");
  assert.equal(share(trials(18, 24, 6)).level, "strong");
  // many rounds of one match are still one match
  assert.equal(share(trials(18, 24, 1)).level, "thin");
  assert.equal(levelOfRounds([]), "thin");
});

test("a share that rests on one match does not count as strong", () => {
  const one: Trial[] = Array.from({ length: 10 }, () => ({ g: 0, hit: true }));
  const rest = trials(4, 14, 4).map((x) => ({ ...x, g: x.g + 1 }));
  const s = share([...one, ...rest]);
  assert.equal(s.k, 14);
  assert.equal(s.n, 24);
  assert.ok(s.without[0] < 0.3);
  assert.equal(s.level, "emerging");
});

test("Fisher's exact test gives the textbook values", () => {
  assert.ok(Math.abs(fisher(3, 4, 1, 4) - 0.4857) < 1e-3);
  assert.ok(Math.abs(fisher(1, 10, 11, 14) - 0.002759) < 1e-5);
  assert.equal(fisher(0, 5, 0, 9), 1);
  assert.equal(fisher(2, 0, 3, 5), 1);
});

test("chances are adjusted for everything that was tried", () => {
  const q = adjust([0.01, 0.04, 0.03, 0.005]);
  assert.deepEqual(q.map((x) => Math.round(x * 1000) / 1000), [0.02, 0.04, 0.04, 0.02]);
  assert.deepEqual(adjust([]), []);
});

test("a difference needs rounds on both sides and has to hold without any one match", () => {
  const c = contrast(trials(18, 22, 5), trials(6, 40, 5));
  assert.equal(c.level, "strong");
  assert.ok(c.lo > 0.3 && c.hi < 1 && c.holds);
  assert.equal(contrast(trials(5, 5, 3), trials(0, 5, 3)).level, "thin");
  // the whole gap comes from one match
  const lucky = [...Array.from({ length: 9 }, () => ({ g: 0, hit: true })), ...trials(1, 12, 4).map((x) => ({ ...x, g: x.g + 1 }))];
  assert.equal(contrast(lucky, trials(3, 30, 5)).holds, false);
});

test("an estimate from few rounds stays close to normal", () => {
  assert.equal(expected(0, 0, 0.3), 0.3);
  assert.ok(expected(2, 2, 0.3) < 0.5);
  assert.ok(expected(80, 100, 0.3) > 0.7);
});

// ---- map and files

test("callouts keep the site of the letter the pipeline drops", () => {
  const sites = [{ name: "A", u: 0.9, v: 0.4 }, { name: "B", u: 0.5, v: 0.4 }, { name: "C", u: 0.1, v: 0.4 }];
  assert.equal(zoneOfCallout("Cubby", 0.4, 0.6, sites), "C");
  assert.equal(zoneOfCallout("A Link", 0.5, 0.5, sites), "A");
  assert.equal(zoneOfCallout("Attacker Side Spawn", 0.5, 0.9, sites), "Spawn");
  assert.equal(zoneOfCallout("Mid Courtyard", 0.5, 0.5, sites), "Mid");
  assert.equal(zoneOfCallout("Defender Side Spawn", 0.5, 0.1, sites), "Spawn");
});

test("a match file is read from the side of the team that asks", () => {
  const inv = (w: string | null) => [900, 100, w] as [number, number, string | null];
  const f: OwnershipFile = {
    v: 2, gid: "x", date: "2026-01-01", event: "Cup", map: "haven", patch: "12.00",
    teams: [["10", "Home"], ["20", "Away"]],
    players: Array.from({ length: 10 }, (_, i) => [`p${i}`, `P${i}`, "jett", i % 2]),
    rounds: {
      3: {
        d: 1, w: 0, y: [2, 3], a: Array.from({ length: 10 }, () => inv(null)), b: Array.from({ length: 10 }, (_, i) => inv(i === 3 ? "operator" : null)),
        s: [[3, 0, 421, "given", 5, "died", 1, null, [500, 250], 0], [4, 500, null, "enemy", 3, "kept", 0, [510, 250], null, 0]],
        h: [[120, 3, 4, 150, 1, 500, 250, 400, 300]], o: 1,
      },
    },
  };
  const away = gameOf(f, "20")!;
  assert.deepEqual(away.players.slice(0, 5), ["P1", "P3", "P5", "P7", "P9"]);
  const [r] = away.rounds;
  assert.equal(r.s, 1);
  assert.equal(r.w, 0);
  assert.equal(r.b, 3);
  assert.equal(r.timeout, true);
  assert.deepEqual(r.carries[0], { j: 1, from: 0, to: 42.1, how: "given", by: 2, end: "died", seen: true, got: null, lost: [0.5, 0.25], late: false });
  // the other side picked it up: slot 5 and up, taken from our slot 1
  assert.deepEqual([r.carries[1].j, r.carries[1].how, r.carries[1].by, r.carries[1].from], [7, "enemy", 1, 50]);
  assert.deepEqual([r.shots[0].t, r.shots[0].j, r.shots[0].at, r.shots[0].killed], [12, 1, 7, true]);
  assert.equal(gameOf(f, "30"), null);
});

// ---- the engine on made-up rounds with planted habits

/** Six matches: an Operator at A with a smoke around A first, one at B without, and rounds with none. */
const planted: Planted[] = Array.from({ length: 66 }, (_, i) =>
  i % 3 === 0 ? { op: "A", cast: { z: "A", t: 8 }, kill: i % 2 ? 20 : undefined } : i % 3 === 1 ? { op: "B", kill: 25 } : { op: null, money: 1500 },
);

test("rounds with an Operator are counted once, also when two carry one", () => {
  const B = defense(planted.map((x, i) => ({ ...x, two: i % 4 === 0 })));
  assert.equal(B.all.length, 66);
  assert.equal(B.op.length, 44);
  assert.equal(new Set(B.op.map((o) => o.id)).size, 44);
  // the usual player is the one the round is counted under
  assert.ok(B.op.every((o) => o.lead?.j === ANN));
});

test("a round without inventories is unknown, not a round without an Operator", () => {
  const O = open(planted.map((x, i) => (i < 10 ? { ...x, blank: true } : x)));
  const B = O.brief(1, EVERY_ROUND);
  assert.equal(B.unknown, 10);
  assert.equal(B.op.length, planted.slice(10).filter((x) => x.op).length);
  const t = B.tells.tells.find((x) => x.target.key === "has");
  if (t) assert.ok(t.c.a.n + t.c.b.n <= 56);
});

test("a planted tell comes out with its exact counts, and in both directions", () => {
  const B = defense(planted);
  const t = B.tells.tells.find((x) => x.target.key === "at.A" && x.cue.key.startsWith("cast."));
  assert.ok(t, "the smoke around A is found");
  assert.deepEqual([t.c.a.k, t.c.a.n, t.c.b.k, t.c.b.n], [22, 22, 0, 22]);
  assert.deepEqual([t.back.k, t.back.n, t.back.k0, t.back.n0], [22, 22, 0, 22]);
  assert.equal(t.base, 0.5);
  assert.equal(t.c.level, "strong");
  assert.equal(t.right.length, 22);
  assert.equal(t.wrong.length, 0);
  assert.ok(t.right.every((o) => o.r.C.length === 1));
});

test("a sign that comes after the Operator has shown itself is no tell", () => {
  // the smoke goes out at 15 s, the first kill with the Operator was at 12
  const B = defense(planted.map((x) => (x.op === "A" ? { ...x, cast: { z: "A", t: 15 }, kill: 12 } : x)));
  assert.equal(B.tells.tells.find((x) => x.target.kind === "location" && x.cue.key.startsWith("cast.")), undefined);
});

test("rounds without a habit give almost no tells", () => {
  let kept = 0;
  let tried = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const roll = dice(seed * 7919);
    const B = defense(
      Array.from({ length: 88 }, (): Planted => {
        const op = roll() < 0.5 ? (roll() < 0.5 ? "A" : "B") : null;
        return { op, money: 3000 + Math.round(roll() * 60) * 100, won: roll() < 0.5, ...(roll() < 0.4 && { cast: { z: roll() < 0.5 ? "A" : "B", t: 8 } }) };
      }),
    );
    kept += B.tells.tells.filter((t) => ["strong", "moderate"].includes(t.c.level)).length;
    tried += B.tells.tried;
  }
  assert.ok(tried > 300, `${tried} tried`);
  assert.ok(kept <= 2, `${kept} kept by luck`);
});

test("findings never rest on too few rounds, and every one leads to its rounds", () => {
  const O = open(planted);
  const B = O.brief(1, EVERY_ROUND);
  const from = { findings: B.findings, tells: B.tells.tells, counters: B.counters, setups: B.setups.setups };
  const picked = [...from.tells.map((t) => `tell.${t.key}`), ...from.counters.map((c) => `counter.${c.key}`), ...from.setups.map((s) => `setup.${s.name}`)].map((k) => O.F.resolve(k, from)!);
  assert.ok(picked.length > 6 && picked.every(Boolean));
  for (const f of [...B.findings, ...picked]) {
    assert.ok(f.n >= 6, f.text);
    assert.ok(f.k <= f.n && f.k > 0, f.text);
    assert.equal(f.right.length, f.k, f.text);
    assert.equal(f.right.length + f.wrong.length, f.n, f.text);
  }
  const few = open(planted.slice(0, 6)).brief(1, EVERY_ROUND);
  assert.equal(few.findings.filter((f) => f.level === "strong" || f.level === "moderate").length, 0);
});

test("a team without an Operator gives an empty brief instead of an error", () => {
  const O = open(Array.from({ length: 30 }, () => ({ op: null })));
  const B = O.brief(1, EVERY_ROUND);
  assert.equal(B.op.length, 0);
  assert.deepEqual(B.findings, []);
  assert.deepEqual(B.setups.setups, []);
  assert.equal(B.tells.tells.length, 0);
  assert.equal(O.brief(0, EVERY_ROUND).all.length, 0);
});

test("filters about the Operator leave the rounds without one in the count", () => {
  const O = open(planted);
  const A = O.brief(1, EVERY_ROUND, { ...EVERY_OP, zone: "A" });
  assert.equal(A.op.length, 22);
  assert.equal(A.rounds.length, 44);
  assert.equal(O.brief(1, EVERY_ROUND, { ...EVERY_OP, player: "Ben" }).op.length, 0);
  // the same question is only worked out once
  assert.equal(O.brief(1, EVERY_ROUND), O.brief(1, EVERY_ROUND));
});

test("money is judged on what they had before buying", () => {
  const O = open(planted.map((x) => ({ ...x, money: x.op ? 5200 : 1500 })));
  const E = O.E.entries({ map: "test", side: 1 });
  const pay = O.E.canPay(E);
  assert.deepEqual([pay.yes.k, pay.yes.n], [44, 44]);
  assert.deepEqual([pay.short.k, pay.short.n], [0, 22]);
  // a carried Operator is not a purchase
  const kept = open(planted.map((x) => ({ ...x, how: "kept" as const })));
  assert.equal(kept.E.canPay(kept.E.entries({ map: "test", side: 1 })).yes.k, 0);
});

test("after a kill the Operator that stays is read as staying", () => {
  const O = open(planted);
  const B = O.brief(1, EVERY_ROUND);
  const moves = O.V.reactions(B.op, "contact");
  assert.equal(moves.length, B.op.filter((o) => o.shots.length).length);
  assert.ok(moves.every((x) => x.move === "stays" || x.move === "repeeks"));
});

test("a picked finding is found again, or is gone when the rounds no longer show it", () => {
  const O = open(planted);
  const B = O.brief(1, EVERY_ROUND);
  const from = { findings: B.findings, tells: B.tells.tells, counters: B.counters, setups: B.setups.setups };
  const t = B.tells.tells[0];
  assert.equal(O.F.resolve(`tell.${t.key}`, from)?.k, t.c.a.k);
  assert.equal(O.F.resolve(B.findings[0].key, from), B.findings[0]);
  assert.equal(O.F.resolve("tell.nothing", from), null);
  assert.equal(O.F.resolve("", from), null);
});

test("tells are checked on later matches that had no part in finding them", () => {
  const first = (yes: Planted[]) => {
    const O = open(yes);
    return O.T.validate(O.brief(1, EVERY_ROUND).rounds);
  };
  // where it stands is up to the dice, so the smoke is the only sign there can be
  const roll = dice(11);
  const mixed = Array.from({ length: 77 }, (): Planted => ({ op: roll() < 0.5 ? "A" : "B" }));
  const signed = (x: Planted, on: "A" | "B"): Planted => ({ ...x, cast: x.op === on ? { z: "A", t: 8 } : undefined });
  // a habit that goes on holds up
  const goes = first(mixed.map((x) => signed(x, "A")));
  assert.ok(goes && goes.found > 0 && goes.k === goes.n);
  // one that starts late cannot be found in the early matches
  const late = first(mixed.map((x, i) => (i < 44 ? x : signed(x, "A"))));
  assert.ok(!late || late.found === 0);
  // one that turns around fails the check
  const turned = first(mixed.map((x, i) => signed(x, i < 44 ? "A" : "B")));
  assert.ok(turned && turned.found > 0 && turned.held < turned.found);
});
