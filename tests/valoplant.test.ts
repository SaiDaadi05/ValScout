import { test } from "node:test";
import assert from "node:assert/strict";
import { ABILITIES, mainZone } from "../src/lib/abilityData.ts";
import { MapTransform, UU_PER_METER } from "../src/lib/mapTransform.ts";
import { agrees, compare, loadReference, mapScaleCheck } from "../scripts/valoplant.ts";

const ref = loadReference();
const rows = compare(ref);

test("every ValoPlant measurement maps to one of our abilities and a figure we draw", () => {
  assert.ok(ref.entries.length >= 80);
  for (const r of rows) assert.ok(r.now, `${r.e.agent} ${r.e.ability} ${r.e.field}: we have no figure for what ValoPlant draws`);
});

test("where ValoPlant is the only source, we use its size", () => {
  for (const r of rows.filter((x) => x.now?.ref?.startsWith("ValoPlant"))) assert.ok(agrees(r.e.valoplant, r.now!.v), `${r.e.ability}: ${r.now!.v} vs ValoPlant ${r.e.valoplant}`);
});

test("every size that disagrees with ValoPlant and is not verified says why we keep it", () => {
  for (const r of rows) {
    if (r.verdict !== "kept: ours better sourced") continue;
    assert.ok(r.e.note && r.e.note.length > 20, `${r.e.agent} ${r.e.ability} ${r.e.field}: ours ${r.now?.v} (${r.now?.s}) vs ValoPlant ${r.e.valoplant} needs a reason`);
  }
});

test("a verified size is never overridden by ValoPlant", () => {
  for (const r of rows) if (r.tier === "verified") assert.notEqual(r.verdict, "adopted ValoPlant", r.e.ability);
});

test("abilities ValoPlant draws with an area all have a size here now", () => {
  const areaWithoutSize = ABILITIES.filter((a) => {
    const g = mainZone(a)?.geo;
    return g && g.type === "circle" && g.r === null;
  }).map((a) => a.name);
  const measured = new Set(ref.entries.map((e) => e.ability));
  assert.deepEqual(areaWithoutSize.filter((n) => measured.has(n)), []);
});

test("ValoPlant's own scale: Bind calibration reproduces Sky Smoke's 4.15 m", () => {
  const sky = ref.entries.find((e) => e.ability === "Sky Smoke")!;
  assert.ok(Math.abs(sky.valoplant - 4.15) < 0.1, `${sky.valoplant}`);
});

test("our per-map scale follows the official minimap exactly, where ValoPlant's hand-set factors drift", () => {
  const bind = ref.maps.find((m) => m.map === "bind")!;
  for (const m of ref.maps) {
    // uncropped official meta for both maps
    const tf = MapTransform.fromMeta({ rot: 0, lo: [0, 0], span: 1, api: { xm: m.officialXMultiplier, ym: -m.officialXMultiplier, xa: 0.5, ya: 0.5 } });
    const tb = MapTransform.fromMeta({ rot: 0, lo: [0, 0], span: 1, api: { xm: bind.officialXMultiplier, ym: -bind.officialXMultiplier, xa: 0.5, ya: 0.5 } });
    // a 4.15 m smoke covers exactly 415 uu x xMultiplier of the minimap, whatever the map
    assert.ok(Math.abs(tf.metersToMap(4.15) - 4.15 * UU_PER_METER * m.officialXMultiplier) < 1e-12, m.map);
    assert.ok(Math.abs(tf.metersToMap(1) / tb.metersToMap(1) - m.officialXMultiplier / bind.officialXMultiplier) < 1e-9, m.map);
  }
  const checked = mapScaleCheck(ref).filter((m) => m.errorPct !== null);
  assert.ok(checked.length >= 7);
  // documents the drift found on 2026-12-20: ValoPlant is within 4% everywhere it was measured
  for (const m of checked) assert.ok(Math.abs(m.errorPct!) <= 4, `${m.map} ${m.errorPct}%`);
});
