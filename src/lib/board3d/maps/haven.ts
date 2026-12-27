/**
 * Haven: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "C Site": {
      "y": 0.0,
      "conf": "low",
      "note": "reference; no reference shows a step to C Long"
    },
    "C Long": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki C Long: flat"
    },
    "C Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Cubby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "C Link": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "C Garage": {
      "y": 0.0,
      "conf": "medium",
      "note": "garage doors open flush onto the Mid Doors grass (Garage_Door_Panels, ValoGuessr OutsideGarage). The current 1.5 is contradicted."
    },
    "C Window": {
      "y": 0.9,
      "conf": "low",
      "note": "Haven_C_Window: the corridor looks down into the garage through a ~1 m sill; the garage has a ~0.9 m block under the window"
    },
    "Mid Doors": {
      "y": 0.0,
      "conf": "medium",
      "note": "flush with the garage (Garage_Door_Panels)"
    },
    "Mid Courtyard": {
      "y": 0.0,
      "conf": "medium",
      "note": "foot of the B steps (Haven_Courtyard)"
    },
    "Mid Window": {
      "y": 1.0,
      "conf": "low",
      "note": "ValoGuessr MidWindow camera looks down on the courtyard"
    },
    "B Site": {
      "y": 1.4,
      "conf": "high",
      "note": "~8 steps from Mid Courtyard (Haven_Courtyard + Riot 03 + ValoGuessr MidWindow agree)"
    },
    "Back": {
      "y": 1.4,
      "conf": "low",
      "note": "assumed same floor as B Site"
    },
    "A Link": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference; the step from B (1.4) down to A Link is not seen"
    },
    "A Site": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference against A Lobby/A Long"
    },
    "A Long": {
      "y": 0.0,
      "conf": "low",
      "note": "ValoGuessr ALong: flat"
    },
    "A Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Garden": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Sewer": {
      "y": -1.5,
      "conf": "medium",
      "note": "wiki Sewer: ramps climb out on both sides, about 1.5 m"
    },
    "A Tower": {
      "y": 2.5,
      "conf": "low",
      "note": "wiki A Tower is an upper-floor room; height not measurable"
    },
    "Defender Spawn": {
      "y": 1.0,
      "conf": "low",
      "note": "kept from current data; no reference"
    },
    "Attacker Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    }
  },
  "detail": {
  "simplify": true,
  "panels": [
    {
      "type": "panel",
      "name": "Breakable panel",
      "a": [
        69.95,
        85.0
      ],
      "b": [
        72.45,
        85.0
      ],
      "h": 3.0,
      "conf": "low"
    },
    {
      "type": "breakable",
      "name": "Garage door leaf W",
      "a": [
        45.0,
        70.7
      ],
      "b": [
        47.6,
        70.7
      ],
      "h": 3.0,
      "conf": "medium",
      "note": "Review: doorway jambs traced at x 45.0 and 50.2, z 70.7 (the diagonal lines on the grid are the leaves drawn open); two leaves in Garage_Door_Panels"
    },
    {
      "type": "breakable",
      "name": "Garage door leaf E",
      "a": [
        47.6,
        70.7
      ],
      "b": [
        50.2,
        70.7
      ],
      "h": 3.0,
      "conf": "medium",
      "note": "Review: same as above"
    }
  ],
  "refs": [
    "sai references: Haven Riot 00-05 and 18 ValoGuessr screenshots (A Long, A Short, Garage, Mid Window, Heaven, Sewer entrance)",
    "wiki map markers: 3 breakable panels",
    "independent review Dec 21 (13 reference images): review/haven_findings.json"
  ],
  "open": [
    "How B (1.4) meets A Link and C Link (steps or ramps on the east and west sides of B): no reference.",
    "Exact Mid Window floor height.",
    "Defender Spawn height.",
    "Whether A Site is above A Long/A Lobby: no side-on picture.",
    "A Tower: height and both flights (from A Site along z41, and from the A Link corridor at x101.8) are estimates; a picture of the tower stair from A Site would settle them."
  ],
  "zones": [
      {
        "name": "Corridor past the east sewer ramp",
        "rect": [92.5, 59.5, 102.5, 64.0],
        "y": 0.0,
        "conf": "low",
        "note": "the ramp already climbs to 0 at x 92.5; the corridor beyond it was a second 8 m slope from -1.5 (Dec 26 check)"
      },
      {
        "name": "A Lobby side of the south sewer ramp",
        "rect": [78.0, 71.0, 84.5, 77.0],
        "y": 0.0,
        "conf": "low",
        "note": "the ramp already climbs to 0 at z 71; the sewer height was bleeding past its top, a 1 m dip and a second slope back up (Dec 26 check)"
      },
    {
      "name": "A Sewer room",
      "rect": [
        76.0,
        57.2,
        86.0,
        65.0
      ],
      "y": -1.5,
      "conf": "medium",
      "note": "Review: room traced on the grid; sunk floor in wiki Sewer"
    },
    {
      "name": "B Site floor",
      "rect": [
        53.2,
        40.2,
        75.3,
        60.7
      ],
      "y": 1.4,
      "conf": "medium",
      "note": "One flat wooden floor for the whole B room (Haven_B_Site). It was blended into slopes toward C Link, A Link and the courtyard wall; the ~8 steps at the south doorway (Haven_Courtyard, Riot 03) carry the rise."
    },
    {
      "name": "Back floor",
      "rect": [
        60.9,
        34.0,
        69.8,
        40.2
      ],
      "y": 1.4,
      "conf": "low",
      "note": "Same floor as B Site (no step seen)."
    },
    {
      "name": "A Tower upper floor",
      "rect": [
        107.2,
        26.3,
        118.6,
        41.25
      ],
      "y": 2.5,
      "conf": "low",
      "note": "Haven_A_Tower / ValoGuessr Heaven: an upper L-shaped room looking down on A Site through a window. Footprint traced on the minimap (corridor x101.8-111.6, z26.3-32; leg x107.2-118.6, z32-41.3 around the block x111.6-118, z32-36.3). Its front toward the site is the thin line at z41.3-41.6, drawn as the tower's front wall (no stairs from the site: the Heaven picture shows a window over a wall). Height not measurable (~2.5 m kept)."
    },
    {
      "name": "Mid Courtyard (beside the B steps, west)",
      "rect": [
        55.0,
        61.3,
        61.82,
        68.5
      ],
      "y": 0.0,
      "conf": "medium",
      "note": "Courtyard level at the foot of the B steps (Haven_Courtyard); it was sloping up toward B Site because B was the nearest callout."
    },
    {
      "name": "Mid Courtyard (beside the B steps, east)",
      "rect": [
        66.48,
        61.3,
        69.7,
        68.5
      ],
      "y": 0.0,
      "conf": "medium",
      "note": "Same; the crate at the right foot of the steps stands here."
    },
    {
      "name": "Mid Courtyard (below the B steps)",
      "rect": [
        61.82,
        64.6,
        66.48,
        68.5
      ],
      "y": 0.0,
      "conf": "medium",
      "note": "Same."
    }
  ],
  "stairs": [
    {
      "rect": [
        61.82,
        61.3,
        66.48,
        64.6
      ],
      "up": "n",
      "y0": 0.0,
      "y1": 1.4,
      "conf": "medium",
      "note": "B doorway traced on the minimap (jambs at x61.82 and 66.48 in the wall z60.7-61.3). ~8 steps in Haven_Courtyard and Riot 03; run ~3.3 m."
    },
    {
      "rect": [
        78.0,
        65.0,
        83.5,
        71.0
      ],
      "up": "s",
      "y0": -1.5,
      "y1": 0.0,
      "conf": "low",
      "note": "Review: ramp from the sewer room up to A Lobby (wiki Sewer: left archway ramp); the corridor is traced on the grid"
    },
    {
      "rect": [
        86.5,
        57.5,
        92.5,
        63.5
      ],
      "up": "e",
      "y0": -1.5,
      "y1": 0.0,
      "conf": "low",
      "note": "Review: ramp from the sewer room up toward A Site (wiki Sewer: right-hand ramp to the arched exit)"
    },
    {
      "rect": [
        101.8,
        26.3,
        107.2,
        32.0
      ],
      "up": "e",
      "y0": 0.0,
      "y1": 2.5,
      "conf": "low",
      "note": "Estimate: the thin line across the corridor at x101.8 (z25.5-32) is read as the foot of a flight from the A Link side up into the tower."
    }
  ],
  "boxes": [
    {
      "name": "Garage window step",
      "c": [
        47.55,
        56.6
      ],
      "w": 5.3,
      "d": 2.4,
      "h": 0.9,
      "kind": "box",
      "conf": "medium",
      "note": "Review: rect on the grid at x 44.9-50.2, z 55.4-57.8; raised stone block under the C Window in wiki Garage"
    },
    {
      "name": "Garage crate stack",
      "c": [
        52.15,
        65.0
      ],
      "w": 2.1,
      "d": 1.8,
      "h": 2.6,
      "kind": "crate",
      "conf": "medium",
      "note": "Review: rect on the grid at x 51.1-53.2, z 64.1-65.9; three stacked crates in wiki Garage"
    },
    {
      "name": "B steps crate",
      "c": [
        67.0,
        63.6
      ],
      "w": 1.3,
      "d": 1.3,
      "h": 1.2,
      "kind": "crate",
      "conf": "low",
      "note": "Review: crate at the right foot of the B steps (Haven_Courtyard, Riot 03); not on the minimap"
    },
    {
      "name": "B Site machine (bar)",
      "c": [
        65.25,
        50.1
      ],
      "w": 9.9,
      "d": 4.95,
      "rot": 0,
      "h": 2.8,
      "kind": "machine",
      "conf": "medium",
      "note": "T outline traced on the minimap (bar x60.3-70.2, z47.6-52.55). Height from Haven_B_Site (~2.6-3 m, top about at the door lintel). Was drawn as a hollow low outline."
    },
    {
      "name": "B Site machine (stem)",
      "c": [
        65.3,
        53.57
      ],
      "w": 3.8,
      "d": 2.1,
      "rot": 0,
      "h": 2.8,
      "kind": "machine",
      "conf": "medium",
      "note": "Stem of the T (x63.4-67.2, z52.55-54.6) on the minimap."
    }
  ],
  "roofs": [
    {
      "name": "A Sewer roof",
      "rect": [
        76.0,
        57.2,
        86.0,
        75.0
      ],
      "y": 1.6,
      "kind": "beams",
      "axis": "x",
      "conf": "medium",
      "note": "Review: timber ceiling in wiki Sewer and ValoGuessr AShort; ~3 m above the sunk floor"
    },
    {
      "name": "A Short passage roof",
      "rect": [
        86.0,
        57.2,
        100.8,
        63.6
      ],
      "y": 2.8,
      "kind": "beams",
      "axis": "z",
      "conf": "low",
      "note": "Review: ValoGuessr AHell shows a roofed passage opening onto A Site"
    },
    {
      "name": "Garage roof",
      "rect": [
        42.0,
        56.0,
        53.3,
        70.7
      ],
      "y": 4.0,
      "kind": "beams",
      "axis": "x",
      "conf": "medium",
      "note": "Review: ValoGuessr Garage shows ceiling beams with skylights"
    }
  ],
  "boxHeights": [
    {
      "at": [
        107.8,
        49.3
      ],
      "h": 1.4,
      "conf": "medium"
    },
    {
      "at": [
        106.5,
        61.0
      ],
      "h": 2.4,
      "conf": "medium"
    }
  ],
  "remove": [
    [
      59.5,
      47.0,
      71.0,
      55.2
    ]
  ],
  "walls": [
    {
      "name": "A Tower front (window sill)",
      "a": [
        106.7,
        41.45
      ],
      "b": [
        119.1,
        41.45
      ],
      "t": 0.35,
      "h": 3.5,
      "y0": 0.0,
      "conf": "low",
      "note": "Thin line z41.3-41.6 across the tower front on the minimap. ValoGuessr Heaven looks down on A Site over a ~1 m window sill, so the face runs from the site floor to ~1 m above the tower floor (2.5 + 1.0). Ends run 0.5 m into the solid."
    }
  ]
}
};
