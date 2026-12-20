# ValC9Scout

VALORANT match prep for coaches. Pick your team and the opponent in the left panel, then move between the sections on the rail. Pages inside a section are tabs along the top.

- **Overview**
  - **Game plan**: three things to know, a predicted Bo3 veto with recommended bans and picks, the map pool matchup and recent maps.
  - **What's unusual**: every team metric against the league range and average, with our team alongside.
  - **Brief**: printable summary (Save as PDF).
- **Maps**
  - **War room**: one map view at a time (opening duels, kills and deaths, utility, plants, Operator) with a legend and a round-phase picker, quick answers, and two advanced views you can switch on or off: movement across rounds (every filtered round stacked on the map at a chosen moment, per-player zones, composition filter) and a round replay that animates players from barrier drop with abilities shown while they are active.
  - **Utility**: every ability of every agent: casts per round (vs the league on all rounds), attack and defense split, share before the first kill, timing, win % when used, hot zones, cast positions with aim arrows, an ultimate tracker and who carries the utility.
  - **Operator**: who holds it, where each Operator came from (bought, kept, or picked up: pickups are inferred because the feed has no pickup events), how often by map, side and buy, kills per round, opening kills, deaths holding it, win % with and without it, when and where it kills, and how to play against it.
- **Economy**: buy types and win % by side, buy-vs-buy matrix, what they do after pistols, and a round-by-round economy flow.
- **Players**: a short scout card per player (K/D, kills, damage, first kills, KAST and one note), plus the full table.
- **Board**: a tactic board to draw on, in 2D or 3D (same plan in both; see [docs/board-3d.md](docs/board-3d.md)).
- **Ask AI**: a side panel (bottom of the rail, closed by default) that sees the page and filters; the live assistant comes next.

The look is one accent color (sky blue) on dark gray. Rose marks the opponent only where their numbers sit next to ours. Explanations sit behind the small (i) icons instead of on the page.

### Filters

The left panel shows the filters that apply to the open tab, and they carry over as you move between tabs. Map, side and round type are always shown; the rest sit under **More filters**.

| Filter | Options |
| --- | --- |
| Map | one map, or all maps where the tab allows it |
| Side | attack, defense, both |
| Round type (their buy) | pistol, eco, half buy (includes forces), full buy (any mix) |
| Opponent's buy | same four |
| Situation | bonus round, round after a pistol loss, after a won or lost round |
| Round result | won, lost |
| Half | first, second, overtime |
| Matches | last 5 / 10 / 20 / 40 maps, one event |
| Player | one player (map dots, utility, Operator) |

League comparisons stay on full-season numbers, so they hide while a filter narrows the rounds.

## Running it

The GRID data is licensed for the hackathon only and is **never committed** here. `data/` is gitignored.

```bash
# 1. Data, next to this repo
git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter

# 2. Build scouting data (about 6 minutes for all 857 series)
pip install -r pipeline/requirements.txt
npm install
npm run pipeline            # STL_EVENTS="VCT Americas,VALORANT Masters" for pro play only

# 3. App
npm run dev                 # http://localhost:3000
```

Set `STL_DATA_DIR` if the data repo lives elsewhere.

### Ask AI

The Ask AI panel calls Google Gemini (`gemini-4-hydrogen`, free tier) from the app's own server. Get a free key at [Google AI Studio](https://aistudio.google.com/apikey), save it once, then restart `npm run dev`:

```bash
echo "GEMINI_API_KEY=..." > .env.local
```

The free tier needs no billing account. When the free limit runs out the panel says so and waits; it never charges. Optional: `COACH_MODEL`, `COACH_FALLBACK_MODEL` (default `gemini-3.8-flash,gemini-3.5-flash-lite`, tried in order when a model is out of quota or overloaded) and `COACH_THINKING` (`low`, `medium` default, `high`).

If the page looks unstyled or panels overlap after a `git pull`, stop the dev server, run `rm -rf .next`, and start it again.

## How it works

- `pipeline/extract.py` streams each series feed and its ability supplement into a compact extract.
- `pipeline/assets.py` downloads the official minimaps (with their in-game to minimap transform and named callouts) and agent and ability icons from [valorant-api.com](https://valorant-api.com) into the gitignored `data/generated/`. GRID positions use the same in-game coordinates, so kills, casts and plants land on the real map, and zones use the real callout names.
- `pipeline/geometry.py` uses those minimaps, turned so attackers spawn at the bottom and defenders at the top; if they could not be downloaded it falls back to drawing every map from player positions (there are no map images in the data), rotates it the same way and finds bomb sites by clustering plant positions. Site letters are inferred left to right; override them in `pipeline/common.py` (`SITE_ORDER`).
- `pipeline/aggregate.py` builds per-team profiles, league baselines and round replays in `data/generated/`. Every map point, cast and per-player round line carries its round index, so the app can recount everything under any filter. It also writes player movement per round (`tracks/{team}-{map}.json` and inside each replay). The feed has no continuous movement stream: positions come from game events and from the frames around ability casts, so the app fills the gaps along walkable paths and marks estimated positions. Ability sizes, ranges and durations come from one table, `src/lib/abilityData.ts`, with a source and confidence for every figure ([docs/ability-data.md](docs/ability-data.md), [accuracy report](docs/ability-accuracy-report.md)); positions go through `src/lib/mapTransform.ts` ([docs/coordinates.md](docs/coordinates.md)). Rebuild the data after pulling this version (`npm run pipeline`).
- `pipeline/patterns.py` turns each team's rounds into plain-language patterns per map (`patterns/{team}.json`): where they win and lose opening duels and who takes them, where they plant after winning or losing the opener, defense setups and who anchors where, how many defenders rotate after first contact, utility before contact and which abilities swing rounds, retakes, and how they react (site switch after a failed hit, setup after being hit, play into an enemy Operator). Each finding has the rounds behind it and a strong / moderate / weak label. The Patterns tab under Maps shows them, and `src/lib/patterns.ts` (`queryPatterns`) serves them to Ask AI. Positions come from sparse event samples, so setups and rotations are estimates.
- The Next.js app (`src/`) reads those files through `/api/data/...`.
- Ask AI (`src/app/api/coach/route.ts`, `src/lib/coach/`) gives Gemini tools over those same aggregates only (team overview, round stats with every filter, opening duel to site, players, utility, Operator, economy, league comparison, head to head, team patterns, map callouts, draw a plan). Raw GRID data never leaves the machine except as the small summaries a tool returns. Drawn plans open on the tactics board.

Buy types use team loadout value at barrier drop: eco under 6,000, half buy under 18,500, full buy above.
