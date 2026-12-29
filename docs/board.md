# Tactics board

The Board page (`/coach`) holds plans. A plan has pages, a page has a clock with phases, and everything on it (players, utility, drawings, the plant) has a place in world units and, where it matters, a second. The map is seen from above, and that one view is the whole board: accuracy on the plane is the requirement, height is not modelled anywhere.

## Files

| Piece | File | What it does |
|---|---|---|
| Plan types | `src/lib/plan/types.ts` | Plan, page, phase, player, run, utility, drawings. |
| Maps | `src/lib/plan/maps.ts`, `maps/*.json` | Floor, walls, boxes and callouts of all 13 maps as vectors, traced from the official minimaps, with the walk grid. |
| Window | `src/lib/plan/view.ts` | Zoom, slide and turn as one transform. Everything on the map goes through it. |
| Clock | `src/lib/plan/clock.ts` | Where everyone is at a second, when utility is up, the round and spike clock. |
| Routes | `src/lib/route.ts`, `geo.ts` | Shortest way on foot around walls, lines of sight, vision cones. |
| Utility | `src/lib/plan/place.ts` | Shapes from `abilityData.ts` in metres, where a cast can land, what blocks sight. |
| Editing | `src/lib/plan/edit.ts` | Every change as a pure function, undo history, versions. |
| Check | `src/lib/plan/check.ts` | Who sees the spike, trades, crossfires, rotation times, overlapping smokes, what doesn't add up. |
| Scouting | `src/lib/plan/scout.ts`, `fromRound.ts`, `compare.ts` | Usual spots with their counts, a recorded round as a plan, two rounds side by side. |
| Storage | `src/lib/plan/persist.ts` | `localStorage` per map, files, boards from before plans. |
| Exports | `src/lib/plan/pdf.ts`, `webm.ts` | PDF and video files without a library. |
| Page | `src/components/board/` | `desk.ts` holds the open plan, `Canvas.tsx` the pointer, `Scene.tsx` draws a page at a second, the rest are panels. |

`desk.ts` is the only place that changes a plan. The scene is a function of the plan, the second and the window, so the same component draws the board, the side by side view, the presentation and every export.

## What is measured and what is not

| | Basis |
|---|---|
| Positions and distances | World units, exact both ways. See [coordinates.md](coordinates.md). |
| Floor, walls, boxes | Traced from the official minimap pictures: good to about 0.3 m. The map is flat, so height is not in any line of sight. |
| Callouts | Official names. 127 points that sat in the wrong place were moved to the area the game shows for that name. |
| Running, walking | 5.4 m/s with a rifle, 6.75 m/s with a knife, 3.62 m/s walking, on the shortest way around walls. |
| Utility | Sizes, ranges and times from [ability-data.md](ability-data.md), each with its source in the side panel. Unpublished sizes are drawn dashed and called unknown. |
| Trades | "Within 15 m with a clear line" is a working number, not a published one. |

Where something comes from always shows: solid ring for a spot placed by staff or recorded, dashed for one worked out between two records, a count such as *9 of 31* on a usual spot.

## Recorded rounds

A recorded round opens as a plan (`fromRound.ts`): ten players with their runs within 1.5 m of the recorded positions, kills, utility and the plant. The match data has no look directions and no landing spots, so neither is drawn: utility sits where it was thrown from, marked with a dashed frame. *Make it our plan* gives our side to our five, *Keep only* the opponent leaves their half to answer.

Counts on the board (usual spots, utility, first fights, sites, help) only use positions recorded close to that second and show how many rounds they rest on.

## Saved plans

Plans are kept per map under `scout.plans.<map>` in the browser, saved half a second after every change, with up to 20 versions each. A board from before plans existed (`scout.board.<map>`) is turned into a plan the first time and left where it is. *Save as file* writes one plan as JSON to open elsewhere. Unknown or broken parts of a file are dropped, never guessed, and a height saved by an earlier version is ignored.

## Tests

`tests/plan.test.ts` and `tests/planTools.test.ts` cover the transforms at five window sizes, every ability on every map, routes, the clock, editing and undo, storage, the check, the comparison and the export files. `?debug=scale` draws a metre grid over the map.
