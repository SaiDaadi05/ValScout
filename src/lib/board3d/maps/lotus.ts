/**
 * Lotus: reconstruction data for the 3D board. Positions are scene meters on the processed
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
    "A Lobby": {
      "y": 0.0,
      "conf": "medium",
      "note": "Lotus Riot 06 / A_Lobby: flat, opens to grass at same level"
    },
    "A Main": {
      "y": 0.0,
      "conf": "medium",
      "note": "A_Main, Rubble, Destructible_Wall: continuous grass"
    },
    "A Rubble": {
      "y": 0.0,
      "conf": "medium",
      "note": "Rubble picture"
    },
    "A Root": {
      "y": 0.0,
      "conf": "low",
      "note": "Root picture: grass path, no steps"
    },
    "A Door": {
      "y": 0.0,
      "conf": "medium",
      "note": "door track flush with grass both sides"
    },
    "A Tree": {
      "y": 0.0,
      "conf": "medium",
      "note": "Tree / Riot 03"
    },
    "A Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "wet site floor continuous with Tree side; ascender lip ~3 m above it"
    },
    "A Hut": {
      "y": 0.0,
      "conf": "medium",
      "note": "Hut picture: hut interior floor is the same wet site floor (current 1.0 is wrong)"
    },
    "A Drop": {
      "y": 0.0,
      "conf": "low",
      "note": "Silent_Drop: pocket floor is wet site floor one storey below A Top"
    },
    "A Top": {
      "y": 0.0,
      "conf": "medium",
      "note": "A_Site_Ascender: rope needed, lip ~2.8-3.2 m above site floor (current 1.5 is too low for a rope); drawn as authored zones/ramps with hard edges instead of a callout height (callout heights blend over whole regions and bend the walls around them)"
    },
    "A Stairs": {
      "y": 0.0,
      "conf": "low",
      "note": "Stairs picture: room level with outside grass; the flight inside climbs toward spawn"
    },
    "A Link": {
      "y": 0.0,
      "conf": "medium",
      "note": "A_Link: level with B site floor"
    },
    "B Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "Riot 04 / B_Site; dais is a zone, not the callout floor"
    },
    "B Main": {
      "y": 0.0,
      "conf": "low",
      "note": "B_Main: one small step only"
    },
    "B Pillars": {
      "y": 0.0,
      "conf": "low",
      "note": "Pillars picture; steps at frame bottom suggest a small drop toward spawn, not measured"
    },
    "B Upper": {
      "y": 0.0,
      "conf": "low",
      "note": "stairs going up out of the B site NE arch (B_Site picture); rise not measurable; drawn as authored zones/ramps with hard edges instead of a callout height (callout heights blend over whole regions and bend the walls around them)"
    },
    "Defender Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "A Top floor runs into spawn on the grid with no stairs drawn; spawn therefore at A Top level. Inferred.; drawn as authored zones/ramps with hard edges instead of a callout height (callout heights blend over whole regions and bend the walls around them)"
    },
    "C Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "C_Lobby"
    },
    "C Main": {
      "y": 0.0,
      "conf": "low",
      "note": "C_Main"
    },
    "C Door": {
      "y": 0.0,
      "conf": "medium",
      "note": "C_Rotating_Door: paved floor flush with door track"
    },
    "C Site": {
      "y": 0.0,
      "conf": "low",
      "note": "water floor; the wooden deck is a zone"
    },
    "C Bend": {
      "y": 0.0,
      "conf": "low",
      "note": "Bend: water floor with wooden steps up to deck"
    },
    "C Hall": {
      "y": 0.0,
      "conf": "low",
      "note": "C_Hall: paved path slightly above wooden/water site floor; drawn as authored zones/ramps with hard edges instead of a callout height (callout heights blend over whole regions and bend the walls around them)"
    },
    "C Link": {
      "y": 0.0,
      "conf": "low",
      "note": "flat interior"
    },
    "C Waterfall": {
      "y": 0.0,
      "conf": "low",
      "note": "no clear evidence for the current -0.5; keep flat until measured"
    },
    "C Gravel": {
      "y": 0.0,
      "conf": "low",
      "note": "between C Hall and defender spawn; inferred ramp toward spawn; drawn as authored zones/ramps with hard edges instead of a callout height (callout heights blend over whole regions and bend the walls around them)"
    }
  },
  "detail": {
    "simplify": true,
    "doors": [
      {
        "type": "rotating",
        "name": "A rotating door",
        "pivot": [
          110.18,
          64.45
        ],
        "w": 6.0,
        "t": 0.6,
        "h": 4.0,
        "axis": "x",
        "conf": "high",
        "note": "turns 180 degrees over about 10 s; position and width from the minimap gap"
      },
      {
        "type": "rotating",
        "name": "C rotating door",
        "pivot": [
          41.48,
          72.2
        ],
        "w": 6.0,
        "t": 0.6,
        "h": 4.0,
        "axis": "z",
        "conf": "high"
      }
    ],
    "panels": [
      {
        "type": "breakable",
        "name": "A breakable wall",
        "a": [
          85.95,
          54.72
        ],
        "b": [
          85.95,
          56.96
        ],
        "h": 3.0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          107.5,
          32.7
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "drop",
        "name": "Silent drop (fix)",
        "a": [
          115.5,
          25.0
        ],
        "b": [
          120.0,
          25.5
        ],
        "conf": "medium",
        "note": "Review: Silent_Drop picture + ledge line at x 116.5 on the grid; current link has no landing point b"
      }
    ],
    "refs": [
      "sai references: Lotus Riot 00-08 (rotating door room, A Tree, C Waterfall, B site)",
      "wiki map markers: rotating doors, breakable wall, silent drop, ascender",
      "independent review Dec 21 (39 reference images): review/lotus_findings.json"
    ],
    "open": [
      "Exact height of defender spawn / A Top / B Upper: need an in-game side view or a measured jump test (e.g. how many crate-heights from A site floor to A Top lip).",
      "Footprint of the B site dais and the C site wooden deck: need a top-down in-game shot of B and C sites.",
      "Where the flight in A Stairs sits on the grid (west or east of the column at x 102.4..105).",
      "Whether C Waterfall/C Link are slightly sunken (current -0.5): need a side picture across the waterfall steps.",
      "Breakable wall panel size: picture suggests a ~1.5-2 m panel, current h 3.0; after breaking the opening width/height.",
      "A Hut: removed the authored wall at z 35.5 (the minimap shows open floor there; the hut is the U-shaped solid at 109.8-117.8, 37.5-44.5, open to the north between its two prongs)"
    ],
    "zones": [
      {
        "name": "Corridor at the top of the C Link stairs",
        "rect": [46.0, 30.6, 64.9, 34.6],
        "y": 3.0,
        "conf": "low",
        "note": "the C Link stairs climb to 3 m here but this strip between them and the spawn plateau was left at 0: a 3 m trench at the top of the flight (Dec 26 check). Spawn-level height inferred like the plateau"
      },
      {
        "name": "Defender spawn plateau (east)",
        "rect": [
          72.3,
          7,
          95.5,
          30.6
        ],
        "y": 3.0,
        "conf": "low",
        "note": "same level as A Top (no stairs drawn between them on the minimap); A Top is ~3 m above A site (ascender picture). Height inferred"
      },
      {
        "name": "Defender spawn plateau (north)",
        "rect": [
          64.9,
          7,
          72.3,
          21.9
        ],
        "y": 3.0,
        "conf": "low",
        "note": "same level as A Top (no stairs drawn between them on the minimap); A Top is ~3 m above A site (ascender picture). Height inferred"
      },
      {
        "name": "Defender spawn plateau (west)",
        "rect": [
          46,
          7,
          64.9,
          30.6
        ],
        "y": 3.0,
        "conf": "low",
        "note": "same level as A Top (no stairs drawn between them on the minimap); A Top is ~3 m above A site (ascender picture). Height inferred"
      },
      {
        "name": "A Top walkway",
        "rect": [
          94.5,
          22.0,
          116.5,
          27.5
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "Review: grid: floor north of the wall bar x 85.8..120.6, z 27.5..29.4; ledge line at x 116.5 separates it from A Drop pocket; height from ascender picture"
      },
      {
        "name": "A Top ledge over site",
        "poly": [
          [
            101.8,
            27.5
          ],
          [
            109.1,
            27.5
          ],
          [
            109.1,
            29.4
          ],
          [
            105.0,
            35.1
          ],
          [
            102.4,
            35.1
          ],
          [
            101.8,
            29.4
          ]
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "Review: grid diagonal line (109.1,29.4)-(105.0,35.1) is the ascender lip; A_Site_Ascender"
      },
      {
        "name": "C Mound sand heap (outer slope)",
        "poly": [
          [
            28.0,
            77.7
          ],
          [
            32.1,
            74.8
          ],
          [
            37.0,
            76.0
          ],
          [
            38.7,
            78.6
          ],
          [
            37.8,
            81.7
          ],
          [
            34.6,
            83.7
          ],
          [
            29.8,
            82.0
          ]
        ],
        "y": 0.45,
        "conf": "medium",
        "note": "outline traced on the minimap; Mound picture: crest ~0.8-1.2 m, players walk over it. Drawn as two levels so it reads as a heap"
      },
      {
        "name": "B site dais",
        "rect": [
          60.5,
          46.5,
          68.5,
          50.5
        ],
        "y": 1.3,
        "conf": "low",
        "note": "Review: Riot 04 + B_Site: dais ~1.3 m on north side of the semicircle drawn on the grid (centre [64.5,55.5]); footprint inferred"
      },
      {
        "name": "C site wooden deck",
        "rect": [
          10.5,
          50,
          17.6,
          63.2
        ],
        "y": 0.8,
        "conf": "medium",
        "note": "lighter shading traced on the minimap (10.5-17.6,50-63.2); C_Site/Bend pictures: raised wooden deck ~0.6-1.0 m"
      },
      {
        "name": "B Upper corridor",
        "rect": [
          72.3,
          30.6,
          82.3,
          40.2
        ],
        "y": 3.0,
        "conf": "low",
        "note": "corridor from defender spawn toward B site; level with spawn (estimate)"
      },
      {
        "name": "C Gravel west end",
        "rect": [
          25.5,
          25,
          30,
          35.6
        ],
        "y": 0.6,
        "conf": "low",
        "note": "level with C Hall (estimate)"
      },
      {
        "name": "C Hall walkway",
        "rect": [
          7.5,
          35.5,
          32.5,
          43.6
        ],
        "y": 0.6,
        "conf": "low",
        "note": "C_Hall picture: paved path slightly above the wooden/water site floor; 0.6 estimated"
      },
      {
        "name": "C Hall exit to C site",
        "rect": [
          9.8,
          43.6,
          15.6,
          50
        ],
        "y": 0.6,
        "conf": "low",
        "note": "continues C Hall level to the wooden deck"
      },
      {
        "name": "C Mound sand heap (crest)",
        "poly": [
          [
            30.7,
            78.38
          ],
          [
            32.95,
            76.79
          ],
          [
            35.65,
            77.45
          ],
          [
            36.59,
            78.88
          ],
          [
            36.09,
            80.58
          ],
          [
            34.33,
            81.68
          ],
          [
            31.69,
            80.75
          ]
        ],
        "y": 0.9,
        "conf": "medium",
        "note": "inner half of the traced heap outline; crest height from the Mound picture (estimate)"
      }
    ],
    "stairs": [
      {
        "rect": [
          59.0,
          50.5,
          70.0,
          53.5
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.3,
        "conf": "low",
        "note": "Review: semicircular steps in front of the B dais (Riot 04); draw as a fan if possible"
      },
      {
        "rect": [
          95.0,
          30.0,
          101.4,
          34.0
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "Review: Lotus_Stairs: flight from A Stairs room up toward spawn; exact rect not on grid. Rise likely split with a ramp"
      },
      {
        "rect": [
          72.3,
          40.2,
          82.3,
          47.6
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "B Site picture: stairs go up beyond the NE arch of B site toward B Upper; placed in the N-S corridor, position and rise estimated"
      },
      {
        "rect": [
          46,
          34.6,
          51,
          40.6
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "C Link (flat room) has to meet the C Gravel corridor at spawn level somewhere; stairs placed at its north end, estimate"
      },
      {
        "rect": [
          30,
          25.4,
          46,
          34.6
        ],
        "up": "e",
        "y0": 0.6,
        "y1": 3.0,
        "ramp": true,
        "conf": "low",
        "note": "C Gravel: slope from spawn level down to C Hall; position and rise estimated"
      },
      {
        "rect": [
          2.5,
          55,
          10.5,
          61.3
        ],
        "up": "e",
        "y0": 0.0,
        "y1": 0.8,
        "conf": "medium",
        "note": "minimap draws a shading gradient here (deck fading into C Bend); Bend picture: wooden steps up onto the deck"
      }
    ],
    "walls": [],
    "boxes": [
      {
        "name": "A Hut crate",
        "c": [
          117.8,
          40.9
        ],
        "w": 2.0,
        "d": 2.4,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: small rect below hut on grid; crate in A_Site picture"
      },
      {
        "name": "A Top box",
        "c": [
          108.8,
          27.4
        ],
        "w": 2.0,
        "d": 2.2,
        "h": 1.15,
        "kind": "crate",
        "conf": "low",
        "note": "Review: small rect on grid at x 107.7..109.8, z 26.2..28.5"
      },
      {
        "name": "C Door crates (2 high)",
        "c": [
          37.0,
          67.8
        ],
        "w": 1.8,
        "d": 1.8,
        "h": 2.3,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: grid rect x 36..38, z 66.9..68.8; stacked crates in C_Rotating_Door picture"
      },
      {
        "name": "B Pillars pillars",
        "c": [
          58.9,
          84.3
        ],
        "w": 0.6,
        "d": 0.6,
        "h": 4.0,
        "kind": "pillar",
        "conf": "medium",
        "note": "Review: grid dots; Pillars picture (second at [58.9,88.1])"
      },
      {
        "name": "B Pillars pillar (south)",
        "c": [
          58.9,
          88.1
        ],
        "w": 0.6,
        "d": 0.6,
        "h": 4.0,
        "kind": "pillar",
        "conf": "medium",
        "note": "second dot traced on the minimap (Pillars picture shows an arcade); height estimated like the north pillar"
      }
    ]
  }
};
