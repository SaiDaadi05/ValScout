# Ability data

`src/lib/abilityData.ts` is the only place ability sizes, ranges and timings live. The planning board, the round replay, the timeline and the accuracy report all read it. The old `abilityShapes.ts` and `abilityFx.ts` tables are gone; they disagreed with each other (Sky Smoke 4.6 vs 4.15 m, Cyber Cage 3.3 vs 3.72 m, Ruse and Cloudburst) and with the game.

## Every number carries its source

A figure is `{ v, s, ref?, note? }`: value in meters, seconds or degrees, a source status and the patch or note it came from.

| Status `s` | Meaning | Tier shown |
|---|---|---|
| `game-files` | wiki says "Game files" | verified |
| `patch-notes` | a Riot patch note gives the number | verified |
| `in-game` | shown in the game itself | verified |
| `estimated` | wiki "estimated (manually tested)" | community-tested |
| `community` | another named community measurement | community-tested |
| `derived` | worked out from verified figures, with the working in `note` | derived |
| `unverified` | carried over, no source this pass | unverified |

A size nobody has published is `null`, never a guess. The board draws it as a dashed **size unknown** marker and the report lists it as missing.

## Shape of an ability

`AbilitySpec` holds the agent and slot, `category`, a `cast` (mode: thrown, fired, map-target, placed, fixed-forward, self, ally, corpse, global; range, fixed distance, minimum range, speed, max travel, bounces, surface, max height, leash), `timing` (windup, activation, duration, persists, destroyed on death) and one or more `zones`. Each zone has a role (area, inner, detect, vision, leash, travel, secondary) and a geometry: circle, rect (length, width, start), cone (radius, angle, line of sight), sight (radius, line of sight), wall (length, thickness, height, across or along the aim, segments, stops at terrain), lanes (Fast Lane), cross (Annihilation), path, mapLine (Cosmic Divide) or global.

So a molly has an area zone and, where the game has one, a separate inner zone; Fast Lane is two lanes 3.5 m apart; Turret has a 100° view cone and a separate 20 m near-damage zone and a 40 m leash; Viper's Pit grows over its expansion time. `flatRecord()` turns a spec into the flat schema from the brief (radiusMeters, castRangeMeters, durationSeconds, confidence, ...); `docs/abilities.json` is that export.

**Cast range is not coverage.** The board shows the cast range ring from the caster while you aim, the landing footprint as a ghost under the cursor, and the coverage once placed. A placement beyond range, beyond a leash or off the floor is drawn red with the reason in the side panel.

`behaviour` says how faithfully an ability is drawn: `drawn` (to scale), `approximate` (shape known but simplified, e.g. bounces, curved paths) or `marker-only` (no meaningful footprint, e.g. heals, global ultimates without area, unknown sizes).

## Sources used

- [VALORANT wiki](https://wiki.playvalorant.com/en-us/) ability pages, patch 13.11, read 2026-12-20. Each spec's `page` links its page.
- Riot patch notes, for the patch tags.
- The starter dataset from the brief (`tests/starter_abilities.json`); a test checks we agree with it or document why not.
- ValoReview's `abilityfacts.py` and other community sheets were used only to cross-check. They have no license, so nothing is copied from them.

## Checking against ValoPlant

`tests/valoplant_reference.json` holds every ability size measured on ValoPlant's board (83 measurements, method in `docs/valoplant-comparison.md`). `npm test` checks that each one maps to a figure here, that a verified figure is never replaced by ValoPlant's, and that every unverified figure that disagrees with ValoPlant by more than 5% carries a reason. `npm run report:valoplant` regenerates the comparison table; CI fails if it is out of date. After a patch, re-measure only the abilities that changed and update their entries.

## Updating after a patch

1. Read the patch notes for ability changes. For each one, open the spec in `abilityData.ts` (search the ability name).
2. Change the figure's `v`, set `s: "patch-notes"` and `ref: "vX.YY"`. If the wiki has updated with a better source (game files), use that.
3. New agent: add an entry with all four abilities. Unknown numbers stay `null` and go in `missing`.
4. Bump `DATA_PATCH` and `DATA_READ_ON`.
5. Run `npm test` (checks every agent has four abilities, no zeros, every figure has a source, aliases resolve) and `npm run report:abilities`, and commit the regenerated report. CI fails if the report is out of date.
6. If GRID or valorant-api renamed an ability, add the old name to `aliases`.

## Known limitations

- The minimap is flat. Height (Sky Smoke reaching high ground, Viper's wall height, jumps, ledges) is not modelled; line of sight uses the walkable floor of the minimap, not real wall heights.
- Bounces, curved throws (Killjoy and Raze grenades, Sova bolt bounces, Skye's Trailblazer path) are not simulated; landing points are where you place them.
- Line-of-sight cones end at walls found on the floor mask, which can be wrong where the minimap draws doorways or boxes differently from the game.
- 39 abilities have no area to draw (flashes that reach anything in sight, heals, movement, global ultimates). They are shown as markers. No ability with an area is left without a size: the two the wiki gives no radius for, Slow Orb (6.3 m) and Displacement (5 m), use the size ValoPlant draws and are marked community-tested.
- Every ability page was read on 2026-12-20, including the six the first pass missed (Gravity Well, ZERO/point, Blindside, Gatecrash, Crosscut, Dimensional Drift).
- Replay timings are lifetimes from the table, not from the feed; the feed has no expiry events.
- `OpStarts` and `DuelOverlay` still use the default run speed rather than the per-map meters-per-second speed.
- The per-map transforms were checked against the live valorant-api.com on 2026-12-20, and independently by overlaying each official minimap on ValoPlant's drawing of the same map (docs/valoplant-comparison.md).
