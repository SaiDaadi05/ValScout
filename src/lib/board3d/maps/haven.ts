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
      "A Tower floor height and where its stair rises: needs a picture of the tower stair from A Site.",
      "How B (1.4) meets A Link and C Link (steps or ramps on the east and west sides of B): no reference.",
      "Exact Mid Window floor height.",
      "Defender Spawn height.",
      "Whether A Site is above A Long/A Lobby: no side-on picture."
    ],
    "zones": [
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
      }
    ],
    "stairs": [
      {
        "rect": [
          61.8,
          61.3,
          66.0,
          64.3
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.4,
        "conf": "medium",
        "note": "Review: B doorway traced on the grid (jambs at x 61.8 and 66.0, wall line z 60.2-61.3). Steps in Haven_Courtyard and Riot 03; their run is ~3 m."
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
          65.0,
          49.5
        ],
        "h": 2.8,
        "conf": "low"
      }
    ]
  }
};
