import { test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, AGENT_IDS, abilitySpec, figures, flatRecord, geometryTier, lifetime, mainZone, type Figure } from "../src/lib/abilityData.ts";
import { readFileSync } from "node:fs";

/** Roster on wiki.playvalorant.com, read 2026-12-20 (v13.11). */
const ROSTER = ["astra", "breach", "brimstone", "chamber", "clove", "cypher", "deadlock", "fade", "gekko", "harbor", "hush", "iso", "jett", "kay/o", "killjoy", "miks", "neon", "omen", "phoenix", "raze", "reyna", "sage", "skye", "sova", "tejo", "veto", "viper", "vyse", "waylay", "yoru"];

test("every playable agent is in the table with its four abilities (C, Q, E, X)", () => {
  assert.deepEqual([...AGENT_IDS].sort(), [...ROSTER].sort());
  for (const a of ROSTER) {
    const slots = ABILITIES.filter((x) => x.agentId === a).map((x) => x.slot).sort();
    assert.deepEqual(slots, ["C", "E", "Q", "X"], a);
  }
});

test("ability ids and aliases are unique", () => {
  const seen = new Map<string, string>();
  for (const a of ABILITIES) for (const k of [a.abilityId, ...(a.aliases ?? []).map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ""))]) {
    assert.ok(!seen.has(k) || seen.get(k) === a.name, `${k} used by ${seen.get(k)} and ${a.name}`);
    seen.set(k, a.name);
  }
});

test("names as valorant-api and the match feed spell them resolve", () => {
  for (const [n, want] of [["Nebula / Dissipate", "Nebula"], ["nebuladissipate", "Nebula"], ["FRAG/ment", "FRAG/ment"], ["ZERO/POINT", "ZERO/point"], ["Viper's Pit", "Viper's Pit"], ["Astral Form / Cosmic Divide", "Cosmic Divide"], ["cascade", "Storm Surge"], ["SKY SMOKE", "Sky Smoke"]])
    assert.equal(abilitySpec(n)?.name, want, n);
  assert.equal(abilitySpec("not an ability"), null);
  assert.equal(abilitySpec(null), null);
});

test("no measurement is zero or negative: unknown is null, never 0", () => {
  for (const a of ABILITIES) for (const { what, f } of figures(a)) if (f) assert.ok(f.v > 0, `${a.name} ${what} = ${f.v}`);
});

test("every figure says where it came from", () => {
  for (const a of ABILITIES)
    for (const { what, f } of figures(a)) {
      if (!f) continue;
      if (f.s === "patch-notes") assert.match(f.ref ?? "", /^v\d/, `${a.name} ${what}`);
      if (f.s === "community") assert.ok(f.ref, `${a.name} ${what}`);
      if (f.s === "derived" || f.s === "unverified") assert.ok(f.note, `${a.name} ${what} needs a note saying how`);
    }
});

test("drawn abilities have a zone, marker-only ones say why", () => {
  for (const a of ABILITIES) {
    if (a.behaviour === "marker-only") assert.ok(a.limitations.length || a.missing?.length, a.name);
    else if (a.zones.length === 0) assert.ok(["Shrouded Step", "Resurrection"].includes(a.name), `${a.name} is drawn but has no zone`);
  }
});

test("abilities whose wiki page could not be read say what is missing", () => {
  for (const a of ABILITIES) if (a.pageUnread) assert.ok((a.missing?.length ?? 0) > 0 || a.behaviour === "marker-only", a.name);
  // every page was read on 2026-12-20; Gravity Well's 4.75 m is Riot's v4.04 figure
  assert.deepEqual(ABILITIES.filter((a) => a.pageUnread).map((a) => a.name), []);
  assert.equal(geometryTier(abilitySpec("Gravity Well")!), "verified");
});

test("the starter dataset agrees with the table where the wiki confirms it", () => {
  const starter = JSON.parse(readFileSync(new URL("./starter_abilities.json", import.meta.url), "utf8")) as { ability: string; radius_m: number; max_cast_range_m: number | null }[];
  for (const row of starter) {
    const a = abilitySpec(row.ability)!;
    assert.ok(a, row.ability);
    const z = mainZone(a)!;
    const r = z.geo.type === "circle" ? z.geo.r : null;
    assert.equal(r?.v, row.radius_m, `${row.ability} radius`);
    if (row.max_cast_range_m != null) assert.equal(a.cast.range?.v, row.max_cast_range_m, `${row.ability} cast range`);
  }
});

test("known Riot figures are carried exactly", () => {
  const sky = abilitySpec("Sky Smoke")!;
  const r = (mainZone(sky)!.geo as { r: Figure }).r;
  assert.equal(r.v, 4.15);
  assert.equal(r.s, "patch-notes");
  assert.equal(sky.cast.range?.v, 55);
  assert.equal(abilitySpec("Cyber Cage")!.zones[0].geo.type, "circle");
  assert.equal((abilitySpec("Cyber Cage")!.zones[0].geo as { r: Figure }).r.v, 3.72);
});

test("casting range and effect size are separate fields", () => {
  const sky = flatRecord(abilitySpec("Sky Smoke")!);
  assert.equal(sky.castRangeMeters, 55);
  assert.equal(sky.radiusMeters, 4.15);
  assert.equal(sky.diameterMeters, 8.3);
  const slow = flatRecord(abilitySpec("Slow Orb")!);
  // the wiki publishes no Slow Orb radius; the 6.3 m drawn is ValoPlant's, flagged community-tested
  assert.equal(slow.radiusMeters, 6.3);
  assert.equal(slow.castRangeMeters, null);
  assert.equal(slow.confidence, "community-tested");
});

test("lifetimes come from the table; unknown durations are flagged", () => {
  assert.equal(lifetime(abilitySpec("Sky Smoke")).seconds, 1 + 19.25);
  assert.equal(lifetime(abilitySpec("Turret")).persists, true);
  assert.equal(lifetime(abilitySpec("Poison Cloud")).known, false);
  assert.equal(lifetime(null).known, false);
});
