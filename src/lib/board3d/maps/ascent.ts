/**
 * Ascent: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "B Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "reference floor; Boat House flush through the arches (wiki B Site, Boat House)"
    },
    "Boat House": {
      "y": 0.0,
      "conf": "medium",
      "note": "floor flush with the site through the arches (wiki Boat House)"
    },
    "B Main": {
      "y": 0.0,
      "conf": "low",
      "note": "flat corridor; its level relative to the site is not shown directly"
    },
    "Mid Market": {
      "y": 0.0,
      "conf": "low",
      "note": "callout point lies in the corridor east of the Market room; the room itself is set by a zone"
    },
    "Mid Pizza": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference shows a level change"
    },
    "Mid Bottom": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Mid Courtyard": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Mid Catwalk": {
      "y": 0.0,
      "conf": "medium",
      "note": "grass level; the Catwalk walk itself is a 1.6 m zone (wiki Catwalk)"
    },
    "Mid Link": {
      "y": 0.0,
      "conf": "low",
      "note": "ValoGuessr MidLink: flat grass"
    },
    "Mid Top": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Mid Cubby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Tree": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki Tree: flat yard"
    },
    "A Garden": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki Garden: grass yard at ground level"
    },
    "A Window": {
      "y": 3.6,
      "conf": "low",
      "note": "wiki Window and Rafters: continuous wooden floor with Rafters. The absolute value follows the Rafters estimate."
    },
    "A Rafters": {
      "y": 1.1,
      "conf": "low",
      "note": "ground under the deck (Hell) is at site level; the walkway itself is a deck at 3.6, see add.decks"
    },
    "A Site": {
      "y": 1.1,
      "conf": "medium",
      "note": "six steps from A Main (wiki A Site); 6 x ~0.18 m"
    },
    "A Main": {
      "y": 0.0,
      "conf": "medium",
      "note": "foot of the six site steps (wiki A Site)"
    },
    "A Wine": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Defender Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "Attacker Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    }
  },
  "detail": {
    "remove": [
      [
        14.3,
        30.4,
        16.2,
        41.1
      ],
      [
        32.4,
        30.4,
        38.3,
        45.3
      ],
      [
        46.6,
        34.9,
        51.8,
        42.9
      ],
      [
        21.8,
        35.2,
        25.6,
        41.0
      ],
      [
        30.6,
        42.2,
        32.9,
        45.2
      ]
    ],
    "zones": [
      {
        "name": "A Site front (A Main level)",
        "rect": [
          104.5,
          48.5,
          126.3,
          58.6
        ],
        "y": 0.0,
        "conf": "medium",
        "note": "below the six steps: the platform edge is the ledge line at z 48.5 on the minimap"
      },
      {
        "name": "Toolshed platform",
        "rect": [
          33.1,
          31.1,
          37.6,
          44.7
        ],
        "y": 0.3,
        "conf": "medium",
        "note": "raised plank and cobble floor with the door switch table in the middle (ValoGuessr Lever)"
      },
      {
        "name": "Toolshed step",
        "rect": [
          37.6,
          35.4,
          38.05,
          41.6
        ],
        "y": 0.15,
        "conf": "medium",
        "note": "curved step in front of the open side (bracket on the minimap)"
      },
      {
        "name": "A Site platform",
        "rect": [
          106.4,
          35.3,
          126.3,
          48.5
        ],
        "y": 1.1,
        "conf": "medium",
        "note": "about 6 steps up (wiki A Site); outline traced on the grid"
      },
      {
        "name": "A Window room",
        "rect": [
          93.4,
          29.5,
          105.6,
          34.7
        ],
        "y": 3.6,
        "conf": "low",
        "note": "same wooden floor as Rafters (wiki Window and Rafters pictures); height estimated"
      },
      {
        "name": "Catwalk",
        "rect": [
          71.7,
          76.0,
          76.7,
          88.4
        ],
        "y": 1.6,
        "conf": "medium",
        "note": "raised walk with stairs to the grass (wiki Catwalk screenshot, ValoGuessr Cat)"
      },
      {
        "name": "Catwalk north",
        "rect": [
          71.7,
          59.2,
          76.7,
          66.6
        ],
        "y": 1.6,
        "conf": "low"
      },
      {
        "name": "B door platform",
        "rect": [
          46.8,
          36.9,
          51.6,
          42.4
        ],
        "y": 1.3,
        "conf": "medium",
        "note": "Review: Platform outline traced on the grid at x 46.8-51.6, z 35.1-42.4 (the current zone at x 42.8-49.6 is about 3-4 m too far west). Height of ~7 steps from the wiki B Bomb Door picture. The north part of the outline is the\u2026"
      },
      {
        "name": "Market",
        "poly": [
          [
            52.6,
            34.8
          ],
          [
            63.5,
            34.8
          ],
          [
            63.5,
            42.0
          ],
          [
            60.2,
            46.5
          ],
          [
            52.6,
            46.5
          ]
        ],
        "y": 1.3,
        "conf": "medium",
        "note": "Review: Room traced on the grid (west wall x 52.6, east wall x 63.5, diagonal SE corner). The floor is flush with the B door platform (wiki Market shows a flush threshold). Replaces the current rect at x 50.3-60.2, which is\u2026"
      },
      {
        "name": "A Hell (under Rafters)",
        "rect": [
          106.4,
          29.7,
          126.2,
          35.3
        ],
        "y": 1.1,
        "conf": "low",
        "note": "open passage at site level under the Rafters deck (wiki A Site)"
      }
    ],
    "stairs": [
      {
        "rect": [
          113.6,
          48.5,
          118.9,
          52.5
        ],
        "up": "n",
        "y0": 0,
        "y1": 1.1,
        "conf": "medium"
      },
      {
        "rect": [
          101.0,
          24.2,
          105.6,
          29.5
        ],
        "up": "s",
        "y0": 0,
        "y1": 3.6,
        "conf": "low",
        "note": "route from Rafters toward spawn: real stair position unknown"
      },
      {
        "rect": [
          71.7,
          73.7,
          76.7,
          76.0
        ],
        "up": "s",
        "y0": 0,
        "y1": 1.6,
        "conf": "medium"
      },
      {
        "rect": [
          71.7,
          66.6,
          76.7,
          68.9
        ],
        "up": "n",
        "y0": 0,
        "y1": 1.6,
        "conf": "low"
      },
      {
        "rect": [
          46.8,
          35.1,
          51.6,
          36.9
        ],
        "up": "e",
        "y0": 0.0,
        "y1": 1.3,
        "conf": "low",
        "note": "Review: wiki B Bomb Door: the stair is on the north (left) side of the platform and climbs toward the Market wall. Exact rect inferred from the platform outline."
      }
    ],
    "walls": [
      {
        "name": "Boathouse divider",
        "a": [
          15.2,
          30.3
        ],
        "b": [
          15.2,
          41.2
        ],
        "t": 0.7,
        "h": 6.0,
        "conf": "high",
        "openings": [
          {
            "s0": 0.3,
            "s1": 1.95,
            "top": 3.3,
            "arch": true
          },
          {
            "s0": 8.98,
            "s1": 10.64,
            "top": 3.3,
            "arch": true
          }
        ],
        "note": "two open arches only; the wall between them is solid in both current wiki pictures (the ValoGuessr balustrade shot is an older layout)"
      },
      {
        "name": "Toolshed W",
        "a": [
          32.94,
          30.9
        ],
        "b": [
          32.94,
          45.0
        ],
        "t": 0.3,
        "h": 3.5,
        "conf": "high",
        "note": "closed plank wall on the site side (wiki B Site screenshot)"
      },
      {
        "name": "Toolshed N",
        "a": [
          32.8,
          30.95
        ],
        "b": [
          37.6,
          30.95
        ],
        "t": 0.3,
        "h": 3.5,
        "conf": "high"
      },
      {
        "name": "Toolshed E",
        "a": [
          37.55,
          30.9
        ],
        "b": [
          37.55,
          45.0
        ],
        "t": 0.25,
        "h": 3.5,
        "conf": "medium",
        "openings": [
          {
            "s0": 0.45,
            "s1": 13.65,
            "top": 3.0
          }
        ],
        "note": "open front with corner posts only (ValoGuessr Lever); the minimap line here is the platform edge"
      },
      {
        "name": "Toolshed S",
        "a": [
          32.8,
          44.85
        ],
        "b": [
          37.6,
          44.85
        ],
        "t": 0.3,
        "h": 3.5,
        "conf": "high"
      }
    ],
    "boxes": [
      {
        "name": "B crate",
        "c": [
          23.05,
          36.5
        ],
        "w": 1.9,
        "d": 1.9,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium"
      },
      {
        "name": "B crate",
        "c": [
          23.45,
          39.4
        ],
        "w": 1.9,
        "d": 2.1,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium"
      },
      {
        "name": "B stacked crate",
        "c": [
          23.95,
          38.25
        ],
        "w": 1.9,
        "d": 1.9,
        "rot": 45,
        "h": 1.15,
        "y0": 1.15,
        "kind": "crate",
        "conf": "medium"
      },
      {
        "name": "Toolshed crates",
        "c": [
          31.75,
          43.7
        ],
        "w": 1.9,
        "d": 2.6,
        "h": 1.2,
        "kind": "crate",
        "conf": "low"
      },
      {
        "name": "A generator",
        "c": [
          110.5,
          42.5
        ],
        "w": 2.1,
        "d": 5.8,
        "h": 2.3,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: long rect on the grid (x 109.5-111.6, z 39.6-45.4); generator in wiki A Site and ValoGuessr Rafters, about player height + 0.5"
      },
      {
        "name": "A green crate",
        "c": [
          118.6,
          41.5
        ],
        "w": 1.9,
        "d": 1.9,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: square on the grid; green Ascent crate in wiki A Site"
      },
      {
        "name": "A stone block",
        "c": [
          120.4,
          42.1
        ],
        "w": 1.9,
        "d": 1.9,
        "h": 1.15,
        "kind": "box",
        "conf": "medium",
        "note": "Review: second square on the grid; stone block next to the crate in wiki A Site"
      },
      {
        "name": "A tall wood crate",
        "c": [
          125.4,
          46.3
        ],
        "w": 2.0,
        "d": 2.1,
        "h": 2.5,
        "kind": "crate",
        "conf": "low",
        "note": "Review: square at the east wall on the grid; tall metal-framed crate on the right in wiki A Site"
      },
      {
        "name": "Rafters crate",
        "c": [
          125.4,
          33.5
        ],
        "w": 2.0,
        "d": 2.0,
        "h": 2.5,
        "kind": "crate",
        "conf": "low",
        "note": "Review: square inside the Rafters strip on the grid; tall crate at the east end of the deck in wiki A Site. Whether it stands on the site floor or on the deck is unclear."
      }
    ],
    "boxHeights": [
      {
        "at": [
          26.5,
          27.6
        ],
        "h": 2.3,
        "conf": "medium"
      }
    ],
    "roofs": [
      {
        "name": "Boathouse beams",
        "rect": [
          7.0,
          28.5,
          15.0,
          41.3
        ],
        "y": 6.2,
        "kind": "beams",
        "axis": "x",
        "conf": "medium"
      },
      {
        "name": "Toolshed roof",
        "rect": [
          32.6,
          30.6,
          37.8,
          45.2
        ],
        "y": 3.8,
        "ridge": 0.7,
        "kind": "planks",
        "axis": "z",
        "conf": "medium"
      },
      {
        "name": "Market roof",
        "rect": [
          52.6,
          34.8,
          63.5,
          46.5
        ],
        "y": 5.4,
        "kind": "slab",
        "conf": "low"
      },
      {
        "name": "A Window room roof",
        "rect": [
          93.4,
          29.5,
          105.6,
          34.7
        ],
        "y": 4.6,
        "kind": "slab",
        "conf": "low"
      }
    ],
    "doors": [
      {
        "type": "shutter",
        "name": "A bomb door (A Link)",
        "a": [
          103.9,
          52.95
        ],
        "b": [
          103.9,
          55.4
        ],
        "h": 3.2,
        "y0": 0,
        "conf": "high"
      },
      {
        "type": "shutter",
        "name": "B bomb door (Market)",
        "a": [
          52.1,
          36.4
        ],
        "b": [
          52.1,
          39.7
        ],
        "h": 3.2,
        "y0": 1.3,
        "conf": "high",
        "note": "Review: gap in the 1 m thick Market west wall traced on the grid at x 51.6-52.6, z 36.4-39.7. Replaces the current door at x 50.25."
      }
    ],
    "panels": [
      {
        "type": "panel",
        "name": "Link panel",
        "a": [
          55.25,
          68.0
        ],
        "b": [
          55.25,
          70.6
        ],
        "h": 3.0,
        "hp": 400,
        "conf": "medium"
      },
      {
        "type": "glass",
        "name": "A Window glass",
        "a": [
          95.3,
          35.05
        ],
        "b": [
          97.9,
          35.05
        ],
        "h": 1.4,
        "y0": 1.9,
        "conf": "medium"
      }
    ],
    "props": [
      {
        "type": "boat",
        "c": [
          9.8,
          35.5
        ],
        "len": 6.2,
        "rot": 90,
        "h": 5.4,
        "conf": "low",
        "note": "gondola hanging under the roof beams (ValoGuessr Boathouse)"
      },
      {
        "type": "table",
        "c": [
          35.4,
          38.2
        ],
        "w": 1.4,
        "d": 2.6,
        "h": 0.9,
        "conf": "medium",
        "note": "B door switch table in the middle of the shed (ValoGuessr Lever, wiki switch marker)"
      }
    ],
    "refs": [
      "wiki in-game screenshots: B Site, B Main, B Bomb Door, Boat House, A Site, Catwalk",
      "sai references: Ascent Riot 00-05, ValoGuessr Boathouse, Lever, Market, Rafters, Cat, Tree, Pizza (24 images)",
      "wiki map markers: bomb doors, switches, panel, glass",
      "independent review Dec 21 (16 reference images): review/ascent_findings.json"
    ],
    "open": [
      "Exact Rafters deck height (2.3-2.7 m above the site): needs an in-game side view of the Rafters ledge with a player standing below.",
      "How defenders reach Rafters/Window: the current stair at [101,24.2,105.6,29.5] is a guess. The Garden picture suggests stepped planters climbing toward a doorway near the Garden-Window gap (x\u2026",
      "Extent of the walkable Hell space under Rafters (faint rect on the grid at about x 110.8-122.1, z 30.3-33.0).",
      "The B Site south strip (z 45.3-49.3, x 15.7-42): wiki B Site shows a curb and a short flight of steps, but not which side is higher. A ground-level picture from B Main into the site would settle it.",
      "The step between Market (1.3) and Mid (0): the east exit of the Market shows a sill. Its height is unknown.",
      "Boathouse: the stone curb along the far wall (possible dock edge) is not on the minimap."
    ],
    "decks": [
      {
        "name": "A Rafters (heaven)",
        "rect": [
          106.4,
          29.7,
          126.2,
          35.3
        ],
        "y": 3.6,
        "t": 0.4,
        "conf": "low",
        "note": "Review: Rafters strip traced on the grid (north wall z 29.7, open ledge to the site at z 35.3). wiki A Site shows a raised plank deck with an open passage (Hell) beneath it. Deck height about 2.5 m above the 1.1 m site floor;\u2026"
      }
    ]
  }
};
