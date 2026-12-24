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
  "simplify": true,
  "refs": [
    "sai references: Corrode Riot 00-22 (crane yard, foundry, arches, B tower)",
    "Riot 00 overview: callout pins read off at 0.288 m/px (map outline x49-466 px = x10.8-130.8 m, y21-493 px = z2.8-138.9 m)",
    "wiki map markers: none for this map (wiki raw page blocked to fetch, Dec 24)",
    "independent review Dec 21 (16 reference images): review/corrode_findings.json"
  ],
  "open": [
    "Mid Stairs: the overview pins it at the L-shaped grey line (x70-75, z68-77) but no screenshot shows that spot. Whether the area east of the rail is a flight of stairs, and which way it rises, is unknown; drawn flat with a low rail.",
    "Whether the A Site east leg (x122, z48-61) is a waist-high parapet like the rest of the U or a full wall. Riot 08 only shows the south and west legs clearly.",
    "Whether B Tower or A Crane are playable raised positions (no screenshot shows one).",
    "Whether the upper gantry in Riot 04 is playable, and in which building it is.",
    "The B Site cover inside the parapet bump (x27-29, z53.6-57.5): drawn as the double crate of Riot 03/18, size and height estimated.",
    "Crate heights away from the sites keep the 1.8 m default; Riot 07/13/17/20 suggest single crates nearer 1.2-1.5 m, but none is pinned to a minimap square."
  ],
  "walkable": [
    [
      106.85,
      53.6,
      107.65,
      61.5
    ],
    [
      106.85,
      60.6,
      122.55,
      61.5
    ],
    [
      121.7,
      47.6,
      122.55,
      61.5
    ]
  ],
  "remove": [
    [
      68.0,
      47.0,
      74.0,
      49.5
    ],
    [
      69.0,
      67.5,
      76.0,
      78.0
    ],
    [
      119.0,
      52.0,
      125.5,
      56.5
    ]
  ],
  "stairs": [
    {
      "rect": [
        68.6,
        45.6,
        73.15,
        50.4
      ],
      "up": "n",
      "y0": 0.0,
      "y1": 1.0,
      "conf": "low",
      "note": "Riot 13: ~5 steps (~1 m) up to the arch between Mid Top and Mid Window. Spans the full throat x68.6-73.1 traced on the minimap (walls at z45.9-49.2); the striped band at z47.6-48.8 (also drawn as steps on the Riot 00 overview) is inside the flight."
    }
  ],
  "walls": [
    {
      "name": "B Site parapet west",
      "a": [
        27.07,
        49.2
      ],
      "b": [
        27.07,
        61.9
      ],
      "t": 0.35,
      "h": 1.0,
      "conf": "medium",
      "note": "Traced on the minimap (thin outline x26.9-27.2, z49.2-61.9). Height from Riot 03/18 (~0.9-1 m)."
    },
    {
      "name": "B Site parapet north",
      "a": [
        27.07,
        49.4
      ],
      "b": [
        32.96,
        49.4
      ],
      "t": 0.4,
      "h": 1.0,
      "conf": "medium",
      "note": "Traced (outline z49.2-49.6, x27-33.0) + Riot 18."
    },
    {
      "name": "B Site parapet south",
      "a": [
        27.07,
        61.7
      ],
      "b": [
        32.96,
        61.7
      ],
      "t": 0.4,
      "h": 1.0,
      "conf": "medium",
      "note": "Traced (outline z61.5-61.9, x27-33.0) + Riot 18."
    },
    {
      "name": "A Site parapet west",
      "a": [
        107.23,
        53.87
      ],
      "b": [
        107.23,
        61.03
      ],
      "t": 0.43,
      "h": 0.95,
      "conf": "medium",
      "note": "Traced on the minimap (x107.0-107.45, z53.9-61.2); the full-height trace is cleared (walkable). Height from Riot 08 (~0.9 m stone parapet)."
    },
    {
      "name": "A Site parapet south",
      "a": [
        107.0,
        61.03
      ],
      "b": [
        122.33,
        61.03
      ],
      "t": 0.43,
      "h": 0.95,
      "conf": "medium",
      "note": "Traced (z60.8-61.24, x107-122.3) + Riot 08."
    },
    {
      "name": "A Site parapet east",
      "a": [
        122.12,
        47.91
      ],
      "b": [
        122.12,
        61.03
      ],
      "t": 0.43,
      "h": 0.95,
      "conf": "low",
      "note": "Traced (x121.9-122.3, z47.9-61.2). Drawn like the other legs of the U; no picture shows this leg's height."
    },
    {
      "name": "Mid Stairs rail",
      "a": [
        69.95,
        68.3
      ],
      "b": [
        69.95,
        77.4
      ],
      "t": 0.3,
      "h": 1.0,
      "conf": "low",
      "note": "Thin grey L on the minimap and the Riot 00 overview at the Mid Stairs pin (grey = low, unlike the white walls). Drawn as a waist-high rail instead of a 1.8 m block."
    },
    {
      "name": "Mid Stairs rail north",
      "a": [
        69.8,
        68.85
      ],
      "b": [
        74.75,
        68.85
      ],
      "t": 0.3,
      "h": 1.0,
      "conf": "low",
      "note": "Top leg of the same L (band z68.3-69.4 ending at the wall x74.7)."
    }
  ],
  "boxes": [
    {
      "name": "B Site greenhouse",
      "c": [
        37.15,
        55.2
      ],
      "w": 3.7,
      "d": 7.9,
      "rot": 0,
      "h": 1.7,
      "kind": "box",
      "conf": "medium",
      "note": "Rectangle x35.3-39.0, z51.3-59.2 on the minimap. Riot 18/03 show a glass-roofed block roughly 1.5x crate height."
    },
    {
      "name": "B Site double crate",
      "c": [
        28.1,
        55.55
      ],
      "w": 2.2,
      "d": 3.9,
      "rot": 0,
      "h": 1.5,
      "kind": "crate",
      "conf": "low",
      "note": "Bump on the west parapet on the minimap (x26.9-29.2, z53.6-57.5). Riot 03/18 show a large double crate against the parapet inside the plant area; its size here is the bump, height estimated (~1.5 m vs ~1 m parapet in Riot 03)."
    },
    {
      "name": "A Site crate (east leg, inside)",
      "c": [
        120.75,
        54.55
      ],
      "w": 2.4,
      "d": 2.4,
      "rot": 6,
      "h": 1.4,
      "kind": "crate",
      "conf": "medium",
      "note": "Rotated square on the minimap (x119.5-122.3, z53.2-55.9, ~6 deg), trimmed to stop at the parapet. Height read off Riot 08 (crate ~1.5x the 0.9 m parapet)."
    },
    {
      "name": "A Elbow crate",
      "c": [
        123.65,
        53.6
      ],
      "w": 2.0,
      "d": 2.0,
      "rot": 0,
      "h": 1.4,
      "kind": "crate",
      "conf": "low",
      "note": "Square on the minimap (x122.6-124.7, z52.6-54.6) just outside the east leg. Height estimated like the site crate."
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
      "note": "Hexagon on the grid at (70,124). Riot 14/01 show a low fountain basin."
    }
  ],
  "boxHeights": [
    {
      "at": [
        113.7,
        50.6
      ],
      "h": 1.4,
      "conf": "low"
    }
  ],
  "anchors": {
    "A Crane": [
      108.3,
      25.0
    ],
    "A Main": [
      110.0,
      85.4
    ],
    "A Lobby": [
      99.0,
      100.5
    ],
    "A Site": [
      113.4,
      56.1
    ],
    "A Elbow": [
      126.3,
      46.9
    ],
    "A Link": [
      83.9,
      63.0
    ],
    "B Site": [
      31.6,
      56.0
    ],
    "B Arch": [
      25.4,
      23.0
    ],
    "B Tower": [
      37.9,
      39.8
    ],
    "B Main": [
      26.5,
      74.5
    ],
    "B Lobby": [
      38.6,
      96.3
    ],
    "Mid Stairs": [
      71.6,
      75.7
    ],
    "Mid Bottom": [
      72.5,
      100.4
    ],
    "Mid Top": [
      70.1,
      53.4
    ],
    "Mid Window": [
      70.8,
      44.2
    ],
    "B Link": [
      54.8,
      57.0
    ]
  }
}
};
