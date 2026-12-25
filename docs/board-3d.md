# 3D tactics board

The Board page (`/coach`) has a **2D / 3D** switch above the map. Both views edit the same plan:
the plan lives in `src/components/board2d/desk.ts` (types and storage in `src/lib/plan/`, see
[board-2d.md](board-2d.md)), and the 3D view only reads it and sends edits back. Switching never copies, resets or duplicates anything.

## How it fits together

| Piece | File | What it does |
|---|---|---|
| Shared state | `src/lib/plan/bridge.ts` | Turns the open page of a plan, at the time on the clock, into the 3D view's `BoardState` (`src/lib/board.ts`) and its edits back into the plan. `Item.lift` (optional) is height above the floor for items standing on a box. |
| Switch + lazy load | `src/components/board2d/View3D.tsx` | `next/dynamic(..., { ssr: false })`: three.js loads only when 3D is opened. 2D stays the default on every page load. |
| Coordinates | `src/lib/board3d/coordinates.ts` | World units (cm) and yaw <-> scene meters and `rotation.y`. |
| Map model | `src/lib/board3d/geometry.ts` | Builds the 3D map from the minimap picture + `mapRegistry.ts`. |
| Map settings | `src/lib/board3d/mapRegistry.ts` | Per-map colours, estimated heights, notes, missing references. |
| Collision | `src/lib/board3d/collision.ts` | Floor height, standable spots, snapping, line of sight, rays. |
| Visibility | `src/lib/board3d/visibility.ts` | Viewshed (what a spot can see) over the height field. |
| Renderer | `src/components/board/Board3D.tsx` | Canvas, lights, picking, dragging, drawing, sightline tool, fallback. |
| Pieces | `src/components/board/*` | `MapEnvironment`, `Agent3D` (markers), `Ability3D` (footprints, cast guides), `Drawing3D` (strokes, vision), `CameraRig`, `Board3DToolbar`, `meshes.ts` (geometry builders), `sprites.ts` (icon and label textures). |

## Coordinates

The 3D scene is laid out like the 2D board, so the **Top** camera shows the 2D picture:

```
scene X = u * side    scene Z = v * side    scene Y = height (m)
```

`u, v` are the 2D map units from `MapTransform` (see `coordinates.md`) and `side` is the map image's
width in meters (`mapSideMeters()`). Every valorant-api map is a rotation plus one uniform scale, so
one scene unit is one meter in every direction. Facing: `rotation.y = -heading` (heading = degrees
clockwise from up on the 2D map). `tests/board3d.test.ts` checks 2D -> 3D -> 2D round trips, meters
in every direction and facing round trips on every rotation the pipeline can produce.

Camera moves never touch the plan: the camera is not part of the board state.

## How a map is built

From the same minimap picture the 2D board draws (`/api/data/maps/<map>.png`), at 0.25 m per cell:

1. Transparent pixels joined to the image edge are outside the map. Enclosed transparent areas are solid blocks (buildings).
2. Bright lines next to a solid are walls. Small outlined squares inside the floor are boxes (cover). Other free-standing lines are ledges, steps or rails.
3. Floor height per area comes from `mapRegistry.ts` (keyed by the callout names the 2D board shows), blended into ramps where areas meet.
4. Walls get flat roofs per building; boxes and ledges get one height each.

Everything is merged into a few meshes (floor, walls, boxes, ledges, outlines), so a map is a handful of draw calls.

### Accuracy

| What | Status |
|---|---|
| Layout, floor shape, wall positions, box positions | **From the official minimap**, so identical to the 2D board. Thin details below ~0.25 m may be lost. |
| Wall height (5 m), box height (1.8 m), ledge height (1 m) | **Estimated.** Not measured in game. |
| Floor heights | **Estimated on Haven only** (A Sewer lower; A Tower, C Garage, Defender Spawn and Mid Window raised). **Missing on every other map** (flat). |
| Stacked floors (tunnels, bridges), doors, windows | **Not modelled.** One floor per spot; a wall either blocks or isn't there. |
| Ability footprints on the ground | **Exact table sizes** (`abilityData.ts`), the same as 2D. |
| Ability shapes | **As the game wiki describes them.** Cyber Cage is an open-topped cylinder; Lockdown and M-pulse are see-through spheres; Aftershock, Undercut, Paranoia, Annihilation and Hunter's Fury are lying cylinders; Trapwire is one line between two solids (red when it can't reach both). |
| Smoke domes, ability wall heights | **Illustrative.** Smokes are drawn as a dome whose base is the true footprint; ability walls use the table's height where it has one, else 4 m. Cage (4 m), Sage's wall (2 m) and the default wire height (0.5 m) are not published. |
| Line of sight | Exact over the model above, with an estimated 1.6 m eye and 1.5 m target height. Not accurate where the model isn't (doors, windows, heights). |

The **Accuracy** button in the 3D view says the same thing for the map you are on.

### Missing reference material (every map)

No screenshots, measurements or models were supplied. To make a map accurate we would need, per map:
in-game screenshots of each area, floor heights per callout, wall and box heights, door and window
openings, and where floors stack (Haven's sewer, Bind's teleporters, Lotus's drop, Abyss's edges).

## Refining a map

1. Open `src/lib/board3d/mapRegistry.ts`.
2. Add or edit the map under `ELEVATIONS`: `{ "Callout Name": meters, ... }`. Names are the ones the 2D board shows (A Long, Mid Courtyard, ...). Areas you leave out sit at 0.
3. Change `PALETTES` for its colours. Add notes explaining what is measured and what is a guess.
4. Run `npm test`, then open the map in 3D and check it from the **Top** and **Iso** cameras.

A map with no entry still works: it gets the default colours and flat floors.

## Controls

Left click selects, places and draws. Things that go on a wall in game (`mount` in `abilityData.ts`: Spycam, Trapwire,
Sonic Sensor, Shear, Aftershock) snap to the wall you click, at the height you click (Shear stands on the ground), and
turn to face out of it; clicking a wall top puts them at its top edge, clicking the floor uses the closest wall
(a Trapwire is strung across the clicked spot, wall to wall). Drag a token to move it, drag the white ball in front of a
selected one to turn it. The map controls are the same in 2D and 3D and work
with every tool: drag empty map to turn (3D also tilts), right drag or swipe with two fingers to slide, wheel
or pinch to zoom toward the cursor. While drawing or placing, hold Space to turn the map or move things, or
start the drag off the map; a middle drag always turns. The view opens from the
side the 2D map is turned to.
F focuses the selection, R resets the camera, T looks straight down, Esc deselects. Camera buttons:
Top, Iso, 3/4, each site, Focus and Eye view (from the selected item at eye height). **Layers**
toggles map labels, agent names, vision, ability coverage, a 5 m grid, cutaway walls, wall opacity
and quality (Low turns off shadows and high-DPI rendering for integrated graphics; machines with
4 or fewer cores start on Low). The **Sightline** tool checks whether two spots or agents can see
each other and where the line is blocked.

## Performance and fallback

- three.js and the 3D code are a separate chunk loaded only when 3D is opened.
- Renders on demand (only when something changes), not every frame.
- Only the selected map is built (~0.3 s), cached for the current and previous map.
- Geometries and textures are disposed on map switch and when leaving 3D.
- No WebGL, or a map that fails to build: the board switches back to 2D with a message.

## Hybrid look (reconstructed maps)

The default 3D look ("Reconstructed" under Layers > Look; "Classic blocks" keeps the first version).

- `src/lib/board3d/vector.ts` turns the 0.25 m cell grid into clean outlines (boundary tracing plus
  Douglas-Peucker), grouped by floor and top height: one prism per wall, box, ledge and floor level.
- `src/components/board/HybridEnvironment.tsx` draws them in the slate palette: walls cut at 2.6 m
  with a hatched core (poché), outlines, sky-blue edges where a raised floor drops, ghost roofs, an
  x-ray fade for walls between the camera and the middle of the view, level isolation, and map
  mechanics (doors, panels, glass, ropes, teleporters) in amber.
- Hand-placed detail per map lives in `src/lib/board3d/maps/<map>.ts` (`MapRecon`): per-callout floor
  heights plus platforms, stepped stairs, walls with doorways and windows, crates (rotated, stacked),
  roofs, doors and props, each with a confidence tag. `detail.ts` stamps it into the collision grid,
  so sight lines and snapping match what is drawn. Door state (Layers > Doors) rebuilds the grid.
- Only Ascent has hand-placed detail so far (B site benchmark: Boathouse divider with two open arched
  doorways and three windows, the open-fronted switch shed on its raised floor, the B crates, the B
  door platform, A site platform, Rafters, Catwalk). Haven keeps its per-callout estimates.

## Map data review (Dec 21)

- Every map's data was re-checked against the reference screenshots by independent reviewers; their findings
  (with the evidence for each item) are merged into `src/lib/board3d/maps/<map>.ts`. Each item carries a
  confidence and, where it came from a review, a `note` that starts with "Review:".
- **Height blending**: neighbouring areas still blend into ~4 m ramps, but an area 2 m or more above or below
  the base (a heaven, tower or pit) keeps a hard edge (`HARD_RISE` in geometry.ts). Raised areas blend only with
  raised areas, sunken only with sunken. Gentle ramps are drawn as a smooth surface (`slopeCells` in vector.ts),
  not as 10 cm terraces.
- **Decks** (`detail.decks`): walkable slabs over another floor. Agents can stand on them, sight lines are
  blocked by them (also straight up from under them), and the viewshed treats a deck below the eye as a floor.
- **Anchors** (`detail.anchors`): corrected callout points where the published point sits off its area
  (Sunset: all 15 points, 5-22 m off; spot fixes on Corrode, Summit and Breeze). Used only by the 3D board.
- **Rim** (`detail.rim`): cliff-edged maps (Abyss) draw their outline as a low parapet.
- Ziplines take `y0`/`y1` heights and a negative `h` = sag (Fracture's cables run under defender spawn).
  Drops with a `b` point are drawn as an edge line.

## Outlines traced from the minimap's pixels (Dec 22)

The renderer no longer draws walls from the 25 cm collision cells. `buildModel` keeps the minimap's
per-pixel classes (`model.fine`), and `vectorize` traces walls, building masses, box outlines and ledges
from those pixels (about 13 cm each on a 1000 px minimap), taking each pixel's kind and height from its cell.
Drawn lines become thin wall faces with lit tops and the transparent inside of a building becomes its
hatched mass, the same as the 2D map. Hand-placed crates are drawn from their exact rotated footprint.
Across the 13 maps, 95% of 3D wall edges are now within 0.12–0.17 m of the minimap lines (they were
0.24–0.33 m before). Sight lines and snapping still use the cell grid.
