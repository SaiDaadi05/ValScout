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
      "y": 1.5,
      "conf": "low",
      "note": "Riot 05: about a 1.5 m stair between the gallery's two floors. Which half is the higher one relative to A Hall is not shown."
    },
    "B Tower": {
      "y": 3.0,
      "conf": "low",
      "note": "Ascender at (25.3,31.1) and silent drop at (7.5,28.7) both border the strip x3-25, z27-32. That implies an upper walkway about rope height. Keep 3.0, but author it as a zone (see\u2026"
    },
    "B Drop": {
      "y": 3.0,
      "conf": "low",
      "note": "Same upper walkway as B Tower (the silent drop is at its west end). Use the same value so the top is level."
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
        "h": 4.0,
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
        "rect": [
          3,
          27,
          25.5,
          31.5
        ],
        "y": 3.0,
        "conf": "low",
        "note": "Review: The grid strip north of the inner blocks at z31-34 joins the ascender top (25.3,31.1) and the silent drop (7.5,28.7). Its edge to B Site should be a sheer drop, not a ramp."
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
