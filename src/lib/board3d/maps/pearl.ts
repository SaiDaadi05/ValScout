/**
 * Pearl: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "Attacker Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "reference floor"
    },
    "Mid Shops": {
      "y": 0.0,
      "conf": "low",
      "note": "flat corridor"
    },
    "Mid Top": {
      "y": 0.0,
      "conf": "low",
      "note": "no stairs drawn between Mid Top and spawn; current 1.0 unsupported"
    },
    "Mid Plaza": {
      "y": 0.0,
      "conf": "low",
      "note": "statue plaza flat (Riot 03 / MidOth)"
    },
    "Mid Doors": {
      "y": 0.0,
      "conf": "low",
      "note": "BMidToArt: flat covered passage"
    },
    "Mid Connector": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference shows a step"
    },
    "B Ramp": {
      "y": 0.0,
      "conf": "low",
      "note": "name suggests a slope; BLongFlowers shows only small steps. Keep 0 unless a side shot shows the ramp"
    },
    "B Main": {
      "y": 0.0,
      "conf": "low",
      "note": "BLongCrevice flat"
    },
    "B Screen": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "B Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "BHeaven / Riot 07: flat site floor"
    },
    "B Hall": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "B Link": {
      "y": 0.0,
      "conf": "low",
      "note": "thin ledge line on grid at z 65.3 (x 43.4..57.5) is a step, not a level"
    },
    "B Tower": {
      "y": 3.0,
      "conf": "medium",
      "note": "BHeaven + Riot 07: upper room/parapet about one storey over B site (current 1.5 too low)"
    },
    "B Tunnel": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "Defender Side Records": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "Defender Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "Defender Side Water": {
      "y": 0.0,
      "conf": "low",
      "note": "Water picture flat"
    },
    "Art": {
      "y": 0.0,
      "conf": "medium",
      "note": "ArtCorner: courtyard flat; the raised part is the hall at the top of the stairs"
    },
    "A Restaurant": {
      "y": 0.0,
      "conf": "low",
      "note": "no step seen; current 0.5 unsupported"
    },
    "A Link": {
      "y": 1.5,
      "conf": "low",
      "note": "top of the ArtCorner stairs (~8 steps)"
    },
    "A Main": {
      "y": 0.0,
      "conf": "low",
      "note": "flat"
    },
    "A Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "Riot 06 / ABackSite flat"
    },
    "A Dugout": {
      "y": 0.0,
      "conf": "low",
      "note": "ledge line x 116.3, z 36.3..45.1 is a low wall"
    },
    "A Flowers": {
      "y": 1.0,
      "conf": "low",
      "note": "ABackSite: ~6 steps up from site toward Flowers"
    },
    "A Secret": {
      "y": 1.0,
      "conf": "low",
      "note": "continuous with A Flowers"
    },
    "B Club": {
      "y": 0.0,
      "conf": "low",
      "note": "callout not on grid; current 0.5 unsupported"
    }
  },
  "detail": {
    "refs": [
      "sai references: Pearl Riot 00-09 and 18 ValoGuessr screenshots (A hall, back site, flowers, water)",
      "wiki map markers: none for this map",
      "independent review Dec 21 (30 reference images): review/pearl_findings.json"
    ],
    "open": [
      "Whether Pearl has any genuinely stacked (underground) passage: none of these references shows one; covered corridors (BMidToArt, Water) are roofed at street level. A shot inside Mid Connector/B Link\u2026",
      "Footprint and stair position of the B heaven room.",
      "Whether B Ramp actually slopes (and which way) - a side view along B Ramp.",
      "Exact location of the ArtCorner stairs and the A Flowers steps on the grid."
    ],
    "stairs": [
      {
        "rect": [
          90.0,
          70.0,
          94.0,
          74.0
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.5,
        "conf": "low",
        "note": "Review: ArtCorner stairs up into the hall; exact position near the box at x 90.1..92.2, z 69.2..71.0 not traced"
      },
      {
        "rect": [
          104.0,
          36.0,
          108.0,
          40.0
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "low",
        "note": "Review: ABackSite steps toward A Flowers; position inferred"
      }
    ],
    "decks": [
      {
        "name": "B Tower heaven room",
        "rect": [
          36.2,
          44.0,
          41.5,
          56.0
        ],
        "y": 3.0,
        "t": 0.4,
        "conf": "low",
        "note": "Review: BHeaven / Riot 07; footprint guessed from the B Tower corridor x 36..42 on the grid. If B Tower corridor is itself the upper floor, use a zone instead"
      }
    ],
    "boxes": [
      {
        "name": "Statue column (mid/B plaza)",
        "c": [
          39.5,
          97.0
        ],
        "w": 2.6,
        "d": 2.6,
        "h": 6.0,
        "kind": "pillar",
        "conf": "medium",
        "note": "Review: circle on grid; statue in Riot 03 / MidOth"
      },
      {
        "name": "A site rotated box",
        "c": [
          122.6,
          70.8
        ],
        "w": 1.6,
        "d": 4.5,
        "rot": -60,
        "h": 1.3,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: rotated rect on grid x 120.8..124.5, z 68.4..73.1; low machine boxes in Riot 06"
      },
      {
        "name": "A Flowers L planter",
        "c": [
          109.1,
          42.4
        ],
        "w": 6.0,
        "d": 4.2,
        "h": 1.0,
        "kind": "box",
        "conf": "low",
        "note": "Review: L-shaped outline on grid x 106.1..112.1, z 40.3..44.5"
      },
      {
        "name": "B Hall crate",
        "c": [
          22.6,
          47.8
        ],
        "w": 2.0,
        "d": 4.0,
        "rot": 10,
        "h": 1.15,
        "kind": "crate",
        "conf": "low",
        "note": "Review: grid rect x 21.5..23.6, z 45.5..50"
      },
      {
        "name": "B Screen box",
        "c": [
          9.2,
          53.8
        ],
        "w": 2.8,
        "d": 1.9,
        "h": 1.15,
        "kind": "box",
        "conf": "low",
        "note": "Review: grid rect x 7.7..10.6, z 52.8..54.7"
      },
      {
        "name": "B Ramp box",
        "c": [
          13.7,
          95.7
        ],
        "w": 3.8,
        "d": 1.9,
        "h": 1.15,
        "kind": "crate",
        "conf": "low",
        "note": "Review: grid rect x 11.8..15.6, z 94.8..96.7"
      },
      {
        "name": "Mid Doors box",
        "c": [
          71.6,
          76.8
        ],
        "w": 2.0,
        "d": 6.8,
        "h": 1.0,
        "kind": "box",
        "conf": "low",
        "note": "Review: light outline on grid x 70.6..72.6, z 73.4..80.2 (may be a bench/planter)"
      },
      {
        "name": "A Restaurant counter",
        "c": [
          94.7,
          82.8
        ],
        "w": 0.8,
        "d": 9.0,
        "h": 1.1,
        "kind": "box",
        "conf": "low",
        "note": "Review: thin outline on grid x 94.3..95.1, z 78.3..87.3"
      }
    ]
  }
};
