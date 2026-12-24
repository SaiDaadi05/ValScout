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
      "y": 0.0,
      "conf": "medium",
      "note": "BHeaven + Riot 07: upper room/parapet about one storey over B site (current 1.5 too low); now drawn as authored zones/stairs with hard edges (a callout height blends over its whole region and bends the walls around it)"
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
      "y": 0.0,
      "conf": "low",
      "note": "top of the ArtCorner stairs (~8 steps); now drawn as authored zones/stairs with hard edges (a callout height blends over its whole region and bends the walls around it)"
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
      "y": 0.0,
      "conf": "low",
      "note": "ABackSite: ~6 steps up from site toward Flowers; now drawn as authored zones/stairs with hard edges (a callout height blends over its whole region and bends the walls around it)"
    },
    "A Secret": {
      "y": 0.0,
      "conf": "low",
      "note": "continuous with A Flowers; now drawn as authored zones/stairs with hard edges (a callout height blends over its whole region and bends the walls around it)"
    },
    "B Club": {
      "y": 0.0,
      "conf": "low",
      "note": "callout not on grid; current 0.5 unsupported"
    }
  },
  "detail": {
    "simplify": true,
    "refs": [
      "sai references: Pearl Riot 00-09 and 18 ValoGuessr screenshots (A hall, back site, flowers, water)",
      "wiki map markers: none for this map",
      "independent review Dec 21 (30 reference images): review/pearl_findings.json"
    ],
    "open": [
      "Whether Pearl has any genuinely stacked (underground) passage: none of these references shows one; covered corridors (BMidToArt, Water) are roofed at street level. A shot inside Mid Connector/B Link\u2026",
      "Footprint and stair position of the B heaven room.",
      "Whether B Ramp actually slopes (and which way) - a side view along B Ramp.",
      "Exact location of the ArtCorner stairs and the A Flowers steps on the grid.",
      "Pearl elevations (Flowers/Secret level, A Link hall, B Tower stairs) are placed from photos without drawn stairs: a top-down or side view of A back site, the Art-A Link hall and the B Tower stair would settle them"
    ],
    "stairs": [
      {
        "rect": [
          36.2,
          45.3,
          41.4,
          50.6
        ],
        "up": "s",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "stairs up to the heaven room between the minimap lines at z 45.3 and 50.6 (thin side line toward B site at x 36.2); placement read from the minimap, rise from BHeaven"
      },
      {
        "rect": [
          82,
          15.4,
          86,
          26.8
        ],
        "up": "e",
        "y0": 0.0,
        "y1": 1.0,
        "ramp": true,
        "conf": "low",
        "note": "joins the raised Flowers corridor to defender spawn; position estimated"
      },
      {
        "rect": [
          113.3,
          33.3,
          122.5,
          36.6
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "low",
        "note": "ABackSite steps behind the site kiosk, placed at the north end of A Dugout; position estimated"
      },
      {
        "rect": [
          94,
          26.8,
          98.8,
          30.4
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "low",
        "note": "top of the diagonal channel from Flowers down toward A Main; position estimated"
      },
      {
        "rect": [
          86.8,
          58.2,
          95.2,
          61.4
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.5,
        "conf": "medium",
        "note": "ArtCorner: arch with ~8 steps (~1.4-1.6 m) up from the Art courtyard; placed at the north exit of the courtyard (traced corridor x 86.8-95.2)"
      },
      {
        "rect": [
          86.8,
          47.2,
          95.2,
          50.4
        ],
        "up": "s",
        "y0": 0.0,
        "y1": 1.5,
        "conf": "low",
        "note": "way back down to A Main level at the north end of the hall; estimate"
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
    ],
    "zones": [
      {
        "name": "B Tower heaven room",
        "rect": [
          36.2,
          50.6,
          41.4,
          58.5
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "lighter shading traced on the minimap (36.2-41.4, 42-58.5, lines across at z 45.3 and 50.6); BHeaven/Riot 07: about one storey over B site"
      },
      {
        "name": "B Tower balcony over B site",
        "rect": [
          31.2,
          52.4,
          36.4,
          54.7
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "lighter strip traced on the minimap reaching toward B site; Riot 07: low parapet with a sign box ~3 m over the site"
      },
      {
        "name": "A Flowers / A Secret upper level",
        "poly": [
          [
            86,
            15.4
          ],
          [
            106.3,
            15.4
          ],
          [
            122.7,
            32.0
          ],
          [
            122.7,
            33.3
          ],
          [
            113.3,
            33.3
          ],
          [
            113.3,
            31.6
          ],
          [
            99,
            26.8
          ],
          [
            86,
            26.8
          ]
        ],
        "y": 1.0,
        "conf": "low",
        "note": "ABackSite: ~6 steps up from A site toward Flowers; the extent of the raised level is an estimate (no stairs are drawn on the minimap)"
      },
      {
        "name": "A Link covered hall",
        "rect": [
          86.8,
          50.4,
          95.2,
          58.2
        ],
        "y": 1.5,
        "conf": "low",
        "note": "ArtCorner: ~8 steps up from the Art courtyard into a covered hall; hall placed in the corridor north of Art; extent estimated"
      }
    ],
    "walls": [
      {
        "name": "B Tower west wall (stair side, toward B site)",
        "a": [
          36.15,
          45.0
        ],
        "b": [
          36.15,
          52.5
        ],
        "t": 0.35,
        "h": 4.0,
        "conf": "low",
        "note": "thin line traced on the minimap at x 36.2 between the site and the tower stair; height estimated"
      }
    ]
  }
};
