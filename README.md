# ValC9Scout

VALORANT match prep for coaches. Pick your team, the opponent and a map at the top left, then go from what they do to what we answer. The Operator has its own place beside it. The first three sections open on one page, with everything that goes deeper under **More**.

Each of the three draws the real rounds, one dot for one round, filled when they won it. Pick a group and its dots take their color, the map shows where those rounds went, and *Split these again* asks the next question about only them. The path along the top says which rounds you are looking at. Any dot opens its round.

- **Opponent Overview**: who they are on this map, and how they like to play it.
  - The rounds, split by where they finish, how they start, the first fight, what either team buys, the lineup or the match. Pick a player to see where that player stands.
  - **Next to other teams**: where they stand out in the league, and both teams side by side. *Every metric* lists all of them.
  - **Map veto**: a predicted Bo3 veto with recommended bans and picks, the map pool and recent maps.
  - **Player stats**: who each of them is, what stands out about them and how to prepare, with fights, guns, abilities and a comparison of two players. **Economy**: what they buy next after every kind of round, with which guns, and how to use it.
- **Early-Round Signs**: what you can notice in the first 30 seconds, and what usually follows.
  - Pick a sign, a spot or an ability, and the rounds fall into two piles, with it and without it. *Add to the plan* puts the sign on the call sheet.
  - **One ability** and **Abilities together**: what one ability says about the round, and which ability follows which. **Abilities in the league** compares them with the rest.
  - **Every pattern in words**: one long list of what clearly differs, with the rounds, the 90% range and the comparison behind each line.
- **Mid-Round Decisions**: what they do once the first fight is over, and where the round ends.
  - The rounds as a tree, one question at a time: who wins the first fight, where, where they finish, who wins.
  - **Same start, two endings**: rounds that start alike and end at different sites, moment by moment.
  - **Map video**: any round played on the map, moment by moment, filtered by map, side and buy, next to another round, and sent to the Board.
  - **Fights**: where they fight, who starts it, and what happens after.
- **Answer**: what we do about it. The first page follows every finding from the War room to the counter, the call, the Board and the brief, and marks the next step.
  - **War room**: what deserves attention first, one at a time, or set what you see and read what usually follows.
  - **Counters**: one moment splits their rounds into a few paths, each with our response. What they do, what has worked against them and what is only our idea stay apart.
  - **Call sheet**: the map in the middle and every call next to the place it is about, or all of them as a list. Rewrite, assign and approve them there.
  - **Board**: plans on a clock. Both fives with real walking times and utility at its real size, drawing tools, their usual spots and real rounds on top, a check of the plan, side by side with a recorded round, and export as picture, PDF, video or file ([docs/board.md](docs/board.md)).
  - **Match brief**: a poster of their five with what to remember, our calls, and one card for each of our players. *Print* puts each on a sheet.
- **Operator**: their Operator, from the whole season down to one round ([docs/operator.md](docs/operator.md)).
  - **Map**: every Operator round as one network. Click from the team to a map, a side and a position, then on a round to watch it. The panel beside it says what stands out there, what gives it away and how to beat it.
  - **Report**: who has it and when, where it opens, what the team throws and where the others stand with it, the signs that give it away, where it goes next, how to beat it, and every round behind that. *Present* turns the picked findings into a brief for the players.
- **Present** shows the plan full screen, one call at a time. **Ask AI** opens a side panel that sees the page and the filters.

Sky blue is our team, rose is the opponent; green and red only mean won and lost.

### How sure is a read?

Every number opens the rounds behind it. A sign counts only when the rounds with it differ clearly from the rounds without it (90% ranges), and it says whether that still holds with the lineup the team plays now. With too few rounds the page says so, shows the rounds themselves and suggests nothing. Suggestions are marked *suggested* until staff edit or approve them. A gap shows what happened together, not that one caused the other.

ValC9Scout reviews the past matches supplied for the event, the 2025 season for the VCT teams and 2025 to 2026 for Game Changers, and in use it would be pointed at current matches. The round count on the dark pages says which months and year its rounds come from.

### Filters

The three opening pages have their matches at the top left, and everything else is a split. On the other pages the bar at the bottom shows the filters: map pages have matches, their buy and the opponent, and the Operator map has matches, the player, how they got it and the result. The detailed pages carry these over from page to page, with the rest under **All filters**.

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

You need **Node.js 22.18 or newer in the 22 line, or 24 and up** (the tests and report scripts run TypeScript files directly with `node`) and **Python 3.13 or 3.14**. CI runs Node 22 and Python 3.13. The Python packages are pinned in `pipeline/requirements.txt`.

The GRID data is licensed for the hackathon only and is **never committed** here. `data/` is gitignored.

```bash
# 1. Data, next to this repo
git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter

# 2. Build scouting data (about 6 minutes for all 857 series)
pip install -r pipeline/requirements.txt
npm install
npm run pipeline            # STL_EVENTS="VCT Americas,VALORANT Masters" for pro play only
npm run positions           # recorded positions of all ten players and who carries an Operator, for the map pages
                            # npm run pipeline also runs npm run loadouts: guns, armor, credits, and agent and weapon art

# 3. App
npm run dev                 # http://localhost:3000
```

Set `STL_DATA_DIR` if the data repo lives elsewhere. Without `npm run positions` the map pages still work, but rest on estimated positions, and they say so.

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
- `pipeline/patterns.py` turns each team's rounds into plain-language patterns per map (`patterns/{team}.json`): where they win and lose opening duels and who takes them, where they plant after winning or losing the opener, defense setups and who anchors where, how many defenders rotate after first contact, utility before contact and which abilities swing rounds, retakes, and how they react (site switch after a failed hit, setup after being hit, play into an enemy Operator). Each finding has the rounds behind it, its 90% range and what it is compared with: the team's own other rounds, or the other teams of its circuit on the same map and side (who takes the opening duels is compared with an even share of five). It follows the rule above: a finding is written only with 8 rounds or more and a range that leaves out the comparison. *Every pattern in words*, under Early-Round Signs, and Ask AI show the same findings and refuse files built before this rule (`src/lib/patterns.ts`). After pulling this version, build them again with `npm run pipeline`, or only this step with `python3 pipeline/patterns.py`. Positions come from sparse event samples, so setups and rotations are estimates.
- `pipeline/positions.py` adds the moments at which the feed records all ten players at once (`positions/{game}.json`). It only adds files of its own.
- `pipeline/ownership.py` follows every Operator through every round (`operator/{game}.json`): who has it, how they got it, what they hit with it and where it goes. `npm run positions` writes these files too; `npm run operator` writes only them. The Operator section (`src/lib/operator/`) counts everything it says from them, with sample sizes and evidence levels: [docs/operator.md](docs/operator.md).
- `pipeline/loadouts.py` writes what all ten players hold, wear and have left in every round (`loadouts/{team}.json`), and how each gun got into their hands; what the feed does not explain stays unknown. `pipeline/art.py` downloads the large agent and weapon art from valorant-api.com into `data/generated/art/`. `npm run loadouts` runs only these two, which is all an existing copy needs after pulling this version.
- The Next.js app (`src/`) reads those files through `/api/data/...`.
- The map pages count rounds in the browser. `src/app/api/playcall` puts the rounds of two teams on one map together, `src/lib/playcall/` holds the counting (model, cues, reads, moves, plans) and `src/components/playcall/` the drawing. The dark pages (stats, economy, fights, map video, two endings and everything under Answer except the Board) live in `src/components/film/`: `analysis/` counts, `pages/` draws, and `FilmStage.tsx` scales a page into the room between the bars. Recorded positions have a solid ring, estimated ones a dashed ring.
- Ask AI (`src/app/api/coach/route.ts`, `src/lib/coach/`) gives Gemini tools over those same aggregates only (team overview, round stats with every filter, opening duel to site, players, utility, Operator, economy, league comparison, head to head, team patterns, map callouts, draw a plan). Raw GRID data never leaves the machine except as the small summaries a tool returns. Drawn plans open on the tactics board.

Buy types use team loadout value at barrier drop: eco under 6,000, half buy under 18,500, full buy above.
