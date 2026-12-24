/**
 * Sunset: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "Mid Tiles": {
      "y": 0.0,
      "conf": "medium",
      "note": "The raised tiled level (Riot 05/06) is now an explicit zone with steps at its ends; as a 1.2 m callout blend it made jagged ramps leaking into Mid Bottom and the A Lobby link."
    },
    "Mid Top": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows Mid Top raised. The current 1.5 is attached to a dot at (44,47.5), which is actually near B Boba/Mid Top's west end per Riot 00."
    },
    "A Elbow": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference. The current dot (106,65) sits in the A Main corridor, 15+ m from Riot's A Elbow (118,50), so the 1.0 m currently raises A Main/A Site's south edge."
    },
    "B Market": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 12: flat street. The value 0.5 is unsupported."
    },
    "A Main": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 07: flat interior. The value 0.5 is unsupported."
    },
    "A Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "Riot 04: flat site, with a ~1 m stair up at the back exit."
    }
  },
  "detail": {
    "simplify": true,
    "zones": [
      {
        "name": "Mid Tiles raised corridor",
        "rect": [71.6, 64.5, 78.2, 76.0],
        "y": 1.2,
        "conf": "medium",
        "note": "Corridor between the thin minimap wall (x 68.3-72, z 62.5-80) and the big block to the east, where Riot 00 puts MID TILES. Riot 05 (~6 steps up into the tiled courtyard) and Riot 06 (stairs down off the tiles) agree it is raised ~1-1.5 m; 1.2 m is read off the step count."
      }
    ],
    "stairs": [
      {
        "rect": [71.6, 62.0, 78.2, 64.5],
        "up": "s",
        "y0": 0.0,
        "y1": 1.2,
        "conf": "low",
        "note": "north end of Mid Tiles down to Mid Courtyard; which end has which flight is not shown, both ends need a way down"
      },
      {
        "rect": [71.6, 76.0, 78.2, 78.6],
        "up": "n",
        "y0": 0.0,
        "y1": 1.2,
        "conf": "low",
        "note": "south end of Mid Tiles to Mid Bottom (Riot 05: ~6 steps up into the tiles)"
      },
      {
        "rect": [78.2, 72.8, 80.6, 77.2],
        "up": "w",
        "y0": 0.0,
        "y1": 1.2,
        "conf": "low",
        "note": "east arm of the tiles toward A Lobby; step placement estimated so the level change is walkable"
      }
    ],
    "doors": [
      {
        "type": "shutter",
        "name": "B bomb door",
        "a": [
          50.6,
          57.9
        ],
        "b": [
          50.6,
          61.9
        ],
        "h": 3.5,
        "y0": 0,
        "conf": "high"
      }
    ],
    "refs": [
      "sai references: Sunset Riot 00-13 (Mid tiles stairs, A site, B market, arches)",
      "wiki map markers: bomb door and switch",
      "independent review Dec 21 (12 reference images): review/sunset_findings.json"
    ],
    "open": [
      "The exact footprint of the raised Mid Tiles level and its stair locations (the Riot 05 entry and the Riot 06 flight). Settle with a top-down or a screenshot from Mid Courtyard looking south.",
      "B bomb door: exact span and whether it is a vertical shutter. Settle with an in-game screenshot.",
      "A Elbow: whether there is a step between A Elbow and A Site. No reference shows it.",
      "The height of the slightly raised areas behind the short stairs in Riot 04 (A back exit) and Riot 12 (B side arch). Each needs one more angle."
    ],
    "boxes": [
      {
        "name": "A Site double crate on pad",
        "c": [
          106.5,
          52.5
        ],
        "w": 1.6,
        "d": 4.0,
        "rot": -45,
        "h": 1.5,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: The rotated rectangle on the grid at ~(104.5-109, 50-56) and on Riot 00 inside the A highlight. Riot 04 shows a ~1.5 m double crate."
      },
      {
        "name": "Mid Courtyard rotated crates",
        "c": [
          59.5,
          62
        ],
        "w": 1.6,
        "d": 3.4,
        "rot": -40,
        "h": 1.3,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: Rotated double outline on the grid at ~(57-62, 60-64) and on Riot 00. Height assumed from the similar crates in Riot 12."
      },
      {
        "name": "B Market stand/pillar",
        "c": [
          39,
          64
        ],
        "w": 1.6,
        "d": 4.5,
        "h": 1.2,
        "kind": "box",
        "conf": "low",
        "note": "Review: Rounded rectangle on the grid at x38-40, z61-66, which Riot 00 marks as B Market. Height a guess."
      }
    ],
    "anchors": {
      "Attacker Spawn": [
        70.7,
        111.7
      ],
      "B Site": [
        17.8,
        63.6
      ],
      "A Site": [
        105.0,
        49.6
      ],
      "B Lobby": [
        44.8,
        98.1
      ],
      "B Main": [
        28.2,
        80.8
      ],
      "B Market": [
        39.1,
        62.6
      ],
      "Defender Spawn": [
        64.5,
        13.3
      ],
      "Mid Top": [
        60.8,
        41.5
      ],
      "Mid Courtyard": [
        61.4,
        59.6
      ],
      "Mid Tiles": [
        73.0,
        71.4
      ],
      "Mid Bottom": [
        54.1,
        80.2
      ],
      "A Lobby": [
        96.4,
        82.6
      ],
      "A Main": [
        97.3,
        66.1
      ],
      "A Elbow": [
        118.2,
        51.5
      ],
      "A Link": [
        85.3,
        36.8
      ]
    }
  }
};
