/**
 * Summit: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "Art": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 05 shows a ~1.5 m half-level inside the gallery, but no reference says which half is upper or where the stair is. As a 1.5 m callout blend it tilted the A Cave corridor (x 108-113) into a ramp and left sheer 1.5 m edges at the A Hall and droppable-wall doorways, so the room is drawn flat until a reference settles it."
    },
    "B Tower": {
      "y": 3.0,
      "conf": "low",
      "note": "Ascender at (25.3,31.1) and silent drop at (7.5,28.7) both border the strip x3-25, z27-32. That implies an upper walkway about rope height. Keep 3.0, but author it as a zone (see\u2026"
    },
    "B Drop": {
      "y": 0.0,
      "conf": "low",
      "note": "The silent drop lands here at B Site level; the walkway it drops from is the B Tower zone. At 3.0 this dot raised a 5 x 9 m triangle of B Site (x 3-13, z 33-41) into a ramp."
    },
    "B Trophy": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised trophy room. The value 1.0 is unsupported."
    },
    "Mid Window": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised Mid Window. The droppable wall at z47.4 sits on this floor with y0=0, which is consistent with ground level."
    },
    "Mid Top": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows Mid Top raised. The value 1.5 is unsupported."
    },
    "Attacker Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "Reference level."
    }
  },
  "detail": {
    "simplify": true,
    "remove": [
      [98.5, 54.4, 101.5, 56.4],
      [9.2, 45.6, 13.8, 50.8]
    ],
    "doors": [
      {
        "type": "shutter",
        "name": "A droppable wall",
        "a": [
          102.6,
          42.8
        ],
        "b": [
          108.4,
          42.8
        ],
        "h": 3.5,
        "y0": 0,
        "conf": "medium"
      },
      {
        "type": "shutter",
        "name": "Mid droppable wall",
        "a": [
          59.6,
          47.4
        ],
        "b": [
          65.4,
          47.4
        ],
        "h": 3.5,
        "y0": 0,
        "conf": "medium"
      },
      {
        "type": "shutter",
        "name": "B droppable wall",
        "a": [
          13.3,
          32.9
        ],
        "b": [
          19.3,
          32.9
        ],
        "h": 3.5,
        "y0": 0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "drop",
        "name": "Silent drop",
        "a": [
          7.5,
          28.7
        ],
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          25.3,
          31.1
        ],
        "h": 3.0,
        "note": "rise set to the walkway height (estimate)",
        "conf": "high"
      },
      {
        "type": "drop",
        "name": "B Tower edge drop to B Site",
        "a": [
          13,
          31.5
        ],
        "b": [
          25,
          31.5
        ],
        "conf": "low",
        "note": "Review: If B Tower is an upper walkway (rope up, silent drop down), its south edge over B Site is a one-way drop. Inferred, not seen."
      }
    ],
    "refs": [
      "sai references: Summit Riot 00-19 (A hall, B site, art gallery, caves)",
      "wiki map markers: 3 droppable walls and switches, silent drop, ascender",
      "independent review Dec 21 (13 reference images): review/summit_findings.json"
    ],
    "open": [
      "How the droppable walls work and what each state looks like (Riot 16 may show one dropped). Settle with the wiki mechanic description or in-game before/after screenshots.",
      "The real height of the B Tower walkway and whether the B droppable wall is on the walkway or at ground. Settle with a screenshot from B Site looking north at B Tower.",
      "Which half of Art is upper, and how it connects to A Hall/A Garden.",
      "Whether the A Site central block is a building or a planter/statue base.",
      "No reference shows A Cave's exit onto A Site or the A Site ledge heights in detail."
    ],
    "zones": [
      {
        "name": "B Tower / B Drop upper walkway",
        "poly": [[3.0, 26.7], [24.6, 26.7], [24.6, 31.5], [19.0, 31.5], [19.0, 32.0], [13.0, 32.0], [13.0, 30.6], [7.2, 30.6], [7.2, 31.5], [3.0, 31.5]],
        "y": 3.0,
        "conf": "low",
        "note": "Outline traced on the minimap: north outer wall z 26.7, south edge = the inner blocks (x 7.2-13, z 30.6-33.7 and x 19-27.5, z 31.5-33.9) and the B droppable wall line (x 13-19, z ~32-33.7); east end = the thin minimap line at x 24.6, so the ascender (25.3, 31.1) stands on the floor below it. Height is an estimate (rope + silent drop imply an upper walkway)."
      }
    ],
    "boxes": [
      {
        "name": "Mid Fountain basin",
        "c": [
          65.5,
          78
        ],
        "w": 3.0,
        "d": 3.0,
        "h": 0.9,
        "kind": "pillar",
        "conf": "medium",
        "note": "Review: Circle on the grid at (65.5,78), d~3 m. Riot 19 shows a ~0.9 m round basin."
      },
      {
        "name": "B Site rotated crate (north)",
        "c": [12.1, 47.25],
        "w": 2.05,
        "d": 2.1,
        "rot": -24,
        "h": 1.8,
        "kind": "crate",
        "conf": "medium",
        "note": "Traced on the minimap (pair of rotated squares on B Site); replaces an auto outline that rendered as a hollow ring. Height kept at the map default (no reference)."
      },
      {
        "name": "B Site rotated crate (south)",
        "c": [10.7, 49.1],
        "w": 1.8,
        "d": 2.0,
        "rot": -23,
        "h": 1.8,
        "kind": "crate",
        "conf": "medium",
        "note": "Traced on the minimap, second of the pair. Height = map default."
      },
      {
        "name": "A Garden angled cover",
        "c": [99.95, 55.4],
        "w": 3.8,
        "d": 1.9,
        "rot": -21,
        "h": 2.0,
        "kind": "box",
        "conf": "low",
        "note": "Rotated rectangle traced on the minimap (corners ~(97.8,55.2) (101.3,53.8) (102.1,55.6) (98.5,57.0)); was a low ledge. Riot 02/16 show tall angled cover in the A Garden courtyard (leaning panel / statue base); height a guess."
      },
      {
        "name": "A Lobby round object",
        "c": [
          90,
          99
        ],
        "w": 1.6,
        "d": 1.6,
        "h": 0.9,
        "kind": "pillar",
        "conf": "low",
        "note": "Review: Small circle on the grid at (90,99). Height assumed similar to the fountain basin. No screenshot."
      }
    ],
    "anchors": {
      "Attacker Spawn": [
        63.0,
        122.0
      ]
    }
  }
};
