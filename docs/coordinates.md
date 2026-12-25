# Coordinates and scale

Every position in ValScout goes through one class, `MapTransform` in `src/lib/mapTransform.ts`. Nothing else converts between game units, map images and the screen.

## Units

- **World** (x, y): VALORANT's Unreal units, the same numbers GRID reports. **100 units = 1 m.** Evidence: Riot's patch 8.09 notes changed Sky Smoke's radius "410 >>> 415" and the wiki lists it as 4.15 m; patch 3.0 changed Aftershock "260 >>> 300", listed as 3 m.
- **Map uv** (u, v): 0..1 across the map image the app shows, u to the right, v down.
- **Box**: the overlay SVG's `viewBox="0 0 1000 1000"` (`MAP_BOX`), so box = uv × 1000.
- **Screen px**: CSS pixels after zoom and pan. Device pixels = CSS px × devicePixelRatio.

## World to map

valorant-api.com gives each map `xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd`. Its axes are swapped:

```
u0 = y · xMultiplier + xScalarToAdd
v0 = x · yMultiplier + yScalarToAdd
```

The pipeline (`pipeline/geometry.py`, `official()`) then crops the image to a square and turns it `rot` quarter turns clockwise so attackers spawn at the bottom. The crop is folded into the four numbers; each clockwise turn maps (u, v) to (1 − v, u). `worldToMapAffine()` rebuilds exactly that as a 2×3 affine matrix:

```
u = a·x + c·y + e
v = b·x + d·y + f
```

Maps with no official image use the pipeline's fallback (u = y, v = −x, the same quarter turns, then (p − lo) / span). The same code path handles both.

`MapTransform` keeps the matrix and its inverse and gives:

| Method | What |
|---|---|
| `worldToMap`, `mapToWorld` | point conversion, exact inverses |
| `worldToBox`, `boxToWorld` | the same in SVG box units |
| `metersToMap(m, dir)` | a length in meters along a world direction, in uv |
| `mapUnitsPerMeter()` | uv per meter; throws if the map is not uniformly scaled |
| `mapSideMeters()` | how many meters the image spans |
| `yawToMapHeading`, `mapHeadingToYaw` | facing angle in world vs degrees clockwise from up on the map |
| `svgMatrix()` | `matrix(...)` for an SVG group, so shapes are drawn in world units |

Ability shapes are drawn inside `<g transform={tf.svgMatrix()}>` in world units with `vector-effect: non-scaling-stroke`. A 4.15 m smoke is a circle of radius 415 world units, and the matrix makes it the right size on every map. If a map were ever scaled differently on its two axes, circles would correctly come out as ellipses.

## Map to screen

Zoom, pan and turning the map are one CSS transform on the board wrapper (`viewportCss`: pan, then zoom, then a rotation about the map's centre, origin 0 0). Dragging empty map turns it (`dragTurn`, `turnTo`); a map shown whole stays whole at any angle (`fitZoom`). Labels and icons turn back by the same angle (`.map-turned` in globals.css), so they stay upright. Turning is only a view: saved positions and facings do not change. `Viewport` {sizePx, zoom, panX, panY, rotationDeg?, dpr?} and `mapToScreen`, `screenToMap`, `metersToScreenPx`, `metersToDevicePx`, `zoomAt` (keeps the point under the cursor fixed) and `clampPan` describe it. Pointer events are converted with the frame's `getBoundingClientRect` and `screenToMap`, so resize, zoom and DPR need no extra cases. Markers and labels are counter-scaled by 1/zoom; footprints are not, so they keep their size in meters.

## Checked values

All 13 maps on valorant-api.com have |xMultiplier| = |yMultiplier| with xMultiplier > 0 and yMultiplier < 0: uniform scale, a pure rotation, no mirroring (read from the live API on 2026-12-20). Ascent's image spans about 142.9 m.

ValoPlant's drawings of the same maps line up with the official minimaps under one uniform scale (91-99% floor overlap on the seven free maps), which independently confirms the transforms. ValoPlant then scales abilities per map with hand-set factors that are off by up to 3.5% (Corrode); this app has no such factor, so a 4.15 m smoke is 4.15 m on every map.

## Seeing it

Add `?debug=scale` to the board's URL. It draws a world grid (1, 5, 10 or 25 m) over the map and shows the transform formula and matrix, the cursor in world meters and map uv, and pixels per meter at the current zoom. The scale bar, the Measure tool (M) and the size and source of every zone (click an ability) are always there.

## Tests

`npm test` runs `tests/mapTransform.test.ts`: round trips for every rotation and crop, meter to pixel, zoom invariance of sizes in meters, resize, the zoom fixed point, non-uniform scales and mirrored maps.
