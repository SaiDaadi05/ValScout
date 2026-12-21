/**
 * Corrode: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "Mid Window": {
      "y": 1.0,
      "conf": "low",
      "note": "Riot 13: ~5 steps (~1 m) up from Mid Top to the arch at z~47."
    },
    "Mid Top": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 13: the camera at Mid Top stands on the same street level as the surrounding paving. No screenshot shows Mid Top 2 m up."
    },
    "Mid Stairs": {
      "y": 0.0,
      "conf": "low",
      "note": "Replace with an explicit stair (see add.stairs). The region value only blends ramps."
    },
    "B Arch": {
      "y": 0.0,
      "conf": "medium",
      "note": "Riot 03 and Riot 18 both show B Arch as a ground-level archway in the B Site wall. The thing on top of that wall is a mine-cart track, not a walkway."
    },
    "B Tower": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised player position named B Tower. The towers in Riot 01/15 are decorative. On the grid the callout is a ground corridor (x35-43, z37-47)."
    },
    "A Crane": {
      "y": 0.0,
      "conf": "low",
      "note": "The crane is scenery (Riot 13/21). No raised floor is shown. The callout dot is also off the floor (see remove_or_fix)."
    },
    "A Elbow": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised Elbow. The value 1.0 is unsupported."
    },
    "A Pocket": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference. The value 0.5 is unsupported."
    },
    "Attacker Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 14 shows a terrace, but it is the reference level for the attack routes. Leave it at 0."
    }
  },
  "detail": {
    "refs": [
      "sai references: Corrode Riot 00-22 (crane yard, foundry, arches, B tower)",
      "wiki map markers: none for this map",
      "independent review Dec 21 (16 reference images): review/corrode_findings.json"
    ],
    "open": [
      "Whether B Tower or A Crane are playable raised positions. Settle with an in-game screenshot from the B Site or A Site plant toward those callouts.",
      "Whether the upper gantry in Riot 04 is playable, and in which building it is.",
      "Whether A Elbow or A Pocket have steps. Settle with a screenshot from A Site looking east.",
      "The exact location and direction of the Mid Stairs flight. One screenshot (Riot 13) is the only evidence, and its camera position is estimated.",
      "Crate positions on both sites. The grid shows small squares (e.g. (112,50), (119,54), (41,63), (31,69)) but no screenshot pins them individually."
    ],
    "stairs": [
      {
        "rect": [
          68,
          47,
          72,
          51
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "low",
        "note": "Review: Riot 13: ~5 steps up to the arch between Mid Top and Mid Window. Placed at the narrow threshold drawn at x68-72, z46-48."
      }
    ],
    "walls": [
      {
        "name": "B Site parapet west",
        "a": [
          27,
          49
        ],
        "b": [
          27,
          62
        ],
        "t": 0.4,
        "h": 1.0,
        "conf": "medium",
        "note": "Review: Traced from the bracket outline on the grid. Height from Riot 03/18 (~0.9-1 m)."
      },
      {
        "name": "B Site parapet north",
        "a": [
          27,
          49
        ],
        "b": [
          33,
          49
        ],
        "t": 0.4,
        "h": 1.0,
        "conf": "medium",
        "note": "Review: grid bracket + Riot 18"
      },
      {
        "name": "B Site parapet south",
        "a": [
          27,
          61.5
        ],
        "b": [
          33,
          61.5
        ],
        "t": 0.4,
        "h": 1.0,
        "conf": "medium",
        "note": "Review: grid bracket + Riot 18"
      },
      {
        "name": "A Site parapet west",
        "a": [
          106,
          52
        ],
        "b": [
          106,
          60.5
        ],
        "t": 0.4,
        "h": 0.9,
        "conf": "medium",
        "note": "Review: Grid U-outline around A Site. Height from Riot 08 (~0.9 m stone parapet)."
      },
      {
        "name": "A Site parapet south",
        "a": [
          106,
          60.5
        ],
        "b": [
          120.5,
          60.5
        ],
        "t": 0.4,
        "h": 0.9,
        "conf": "medium",
        "note": "Review: grid U-outline + Riot 08"
      },
      {
        "name": "A Site parapet east",
        "a": [
          120.5,
          47
        ],
        "b": [
          120.5,
          60.5
        ],
        "t": 0.4,
        "h": 0.9,
        "conf": "medium",
        "note": "Review: grid U-outline + Riot 08"
      }
    ],
    "boxes": [
      {
        "name": "B Site greenhouse",
        "c": [
          37,
          55
        ],
        "w": 4,
        "d": 8,
        "rot": 0,
        "h": 1.7,
        "kind": "box",
        "conf": "medium",
        "note": "Review: Rectangle x35-39, z51-59 on the grid. Riot 18/03 show a glass-roofed block roughly 1.5x crate height."
      },
      {
        "name": "Attacker Spawn fountain",
        "c": [
          70,
          124
        ],
        "w": 4,
        "d": 4,
        "h": 0.8,
        "kind": "pillar",
        "conf": "medium",
        "note": "Review: Hexagon on the grid at (70,124). Riot 14/01 show a low fountain basin."
      }
    ],
    "anchors": {
      "A Crane": [
        100.0,
        26.0
      ],
      "A Main": [
        108.0,
        84.0
      ],
      "A Lobby": [
        98.0,
        97.0
      ]
    }
  }
};
