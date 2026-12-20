/**
 * Writes docs/ability-accuracy-report.md (and docs/abilities.json, the flat records) from the
 * ability table, so the report can never drift from the data the app draws.
 *
 *   npm run report:abilities
 */
import { writeFileSync } from "node:fs";
import { ABILITIES, DATA_PATCH, DATA_READ_ON, figures, flatRecord, geometryTier, mainZone, tierOf, wikiUrl, type Figure } from "../src/lib/abilityData.ts";

const fmt = (f: Figure | null | undefined) => (f === undefined ? "" : f === null ? "unknown" : `${f.v} (${f.s}${f.ref ? ` ${f.ref}` : ""})`);
const yes = (b: boolean) => (b ? "yes" : "no");
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

const rows = ABILITIES.map((a) => {
  const z = mainZone(a);
  const tier = geometryTier(a);
  const range = a.cast.range;
  const rangeOk = range === undefined ? "n/a" : range === null ? "unknown" : tierOf(range);
  return { a, z, tier, rangeOk };
});

const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
const lines: string[] = [];
lines.push("# Ability accuracy report", "");
lines.push(`Generated from \`src/lib/abilityData.ts\` by \`npm run report:abilities\`. Data checked against patch ${DATA_PATCH}, read on ${DATA_READ_ON}. Do not edit by hand.`, "");
lines.push("Tiers: **verified** = game files, patch notes or in-game figure quoted on the wiki; **community-tested** = wiki \"estimated (manually tested)\" or a named community measurement; **derived** = worked out from verified figures; **unverified** = carried over without a source this pass; **unknown** = no figure, drawn as a dashed \"size unknown\" marker.", "");
lines.push("## Summary", "");
lines.push(`- Abilities: ${rows.length} across ${new Set(rows.map((r) => r.a.agentId)).size} agents`);
for (const t of ["verified", "community-tested", "derived", "unverified", "unknown"]) lines.push(`- Main shape ${t}: ${count((r) => r.tier === t)}`);
lines.push(`- Drawn to scale: ${count((r) => r.a.behaviour === "drawn")}, approximate: ${count((r) => r.a.behaviour === "approximate")}, marker only: ${count((r) => r.a.behaviour === "marker-only")}`);
lines.push(`- Wiki page not read this pass: ${count((r) => !!r.a.pageUnread)}`, "");
lines.push("## Per ability", "");
lines.push("| Agent | Ability | Shape | Shape tier | Cast range | Behaviour | Missing / notes | Source |");
lines.push("|---|---|---|---|---|---|---|---|");
for (const { a, z, tier, rangeOk } of rows) {
  const notes = [...(a.missing ?? []), ...(a.conflicts ?? []).map((c) => `conflict: ${c}`), ...(a.pageUnread ? ["page not read"] : [])].join("; ");
  lines.push(`| ${a.agentName} | ${a.slot} ${a.name} | ${z?.geo.type ?? "none"} | ${tier} | ${rangeOk === "n/a" ? "n/a" : `${fmt(a.cast.range)}`} | ${a.behaviour} | ${cell(notes)} | [wiki](${wikiUrl(a)}) |`);
}
lines.push("", "## Every figure", "");
for (const { a } of rows) {
  lines.push(`### ${a.agentName}: ${a.name} (${a.slot})`, "");
  const fs = figures(a);
  if (!fs.length) lines.push("No figures.");
  for (const { what, f } of fs) lines.push(`- ${what}: ${fmt(f)}${f?.note ? `, ${f.note}` : ""}`);
  lines.push(`- line of sight needed: ${a.requiresLineOfSight ?? "unknown"}, goes through walls: ${a.penetratesWalls ?? "unknown"}`);
  if (a.limitations.length) lines.push(`- drawing limits: ${a.limitations.join("; ")}`);
  lines.push(`- drawn: ${yes(a.behaviour === "drawn")}`, "");
}
writeFileSync(new URL("../docs/ability-accuracy-report.md", import.meta.url), lines.join("\n") + "\n");
writeFileSync(new URL("../docs/abilities.json", import.meta.url), JSON.stringify(ABILITIES.map(flatRecord), null, 2) + "\n");
console.log(`wrote ${rows.length} abilities`);
