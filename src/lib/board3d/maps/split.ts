/**
 * Split: reconstruction data for the 3D board. Positions are scene meters on the processed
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
      "conf": "low",
      "note": "open street level with spawn"
    },
    "A Main": {
      "y": 1.5,
      "conf": "low",
      "note": "Sewer ascender (~4-5 m) tops out on A Main/Lobby floor; attackers walk uphill to A"
    },
    "A Sewer": {
      "y": -2.5,
      "conf": "medium",
      "note": "Split_Sewer_Ascenders: sewer floor 4-5 m below the doorway at the rope top; current -1.0 is too shallow"
    },
    "A Site": {
      "y": 1.5,
      "conf": "medium",
      "note": "A Main enters site flat"
    },
    "A Back": {
      "y": 1.5,
      "conf": "low",
      "note": "Split_A_Back"
    },
    "A Screens": {
      "y": 1.5,
      "conf": "low",
      "note": "no visible change from A Back"
    },
    "A Rafters": {
      "y": 4.5,
      "conf": "medium",
      "note": "Split_A_Site stairs ~3 m from site; use a zone, not a callout blend"
    },
    "A Tower": {
      "y": 4.5,
      "conf": "medium",
      "note": "Split_A_Rafters window shows tower floor level with heaven; Split_A_Tower opens to top of Ramps"
    },
    "A Ramps": {
      "y": 1.5,
      "conf": "low",
      "note": "slope from Mid side (~1.5) up to A Tower (4.5) is the authored ramp; the area around its foot is at the foot's height. At 3.0 it left a 1.5 m pit at the bottom of the ramp and a 3 m ledge strip along its west side (Dec 26 check)"
    },
    "Mid Bottom": {
      "y": 0.0,
      "conf": "low",
      "note": "Split_Mid_Bottom: stairs up toward Mid Top"
    },
    "Mid Top": {
      "y": 1.5,
      "conf": "low",
      "note": "stairs up from Mid Bottom"
    },
    "Mid Mail": {
      "y": 4.5,
      "conf": "medium",
      "note": "Split_Mid_Top: ~12 steps up into the \u30a2\u30d1\u30fc\u30c8B building; Split_Mail is the same wood-floor upper storey as B Tower. Current 1.5 is wrong."
    },
    "Mid Vent": {
      "y": 5.5,
      "conf": "low",
      "note": "ropes rise ~4 m from Mid Top (1.5) and from the A-arrow floor; vent floor is a grate deck"
    },
    "B Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "attacker street"
    },
    "B Link": {
      "y": 0.5,
      "conf": "low",
      "note": "Split_B_Link 3-4 steps"
    },
    "B Garage": {
      "y": 0.5,
      "conf": "low",
      "note": "Split_Garage flat"
    },
    "B Site": {
      "y": 1.0,
      "conf": "low",
      "note": "zig-zag steps ~0.7 m up from the Garage side"
    },
    "Back": {
      "y": 1.0,
      "conf": "low",
      "note": "Split_B_Back near site level"
    },
    "B Alley": {
      "y": 1.5,
      "conf": "low",
      "note": "guess"
    },
    "B Rafters": {
      "y": 1.0,
      "conf": "low",
      "note": "callout dot sits on site floor west of the walkway; the raised walkway itself is the 'B Rafters walkway' zone (4.5). At 4.5 this dot lifted the east 6 m of B Site (x 22-30) to heaven height."
    },
    "B Tower": {
      "y": 4.5,
      "conf": "medium",
      "note": "same wood floor as Mail and Rafters"
    },
    "B Stairs": {
      "y": 3.0,
      "conf": "low",
      "note": "Split_Stairs: staircase between defender side and tower level; should be a StairSpec"
    },
    "Defender Spawn": {
      "y": 3.0,
      "conf": "low",
      "note": "unchanged guess"
    }
  },
  "detail": {
    "simplify": true,
    "solid": [
      [102.6, 49.2, 104.3, 59.8],
      [104.0, 49.3, 111.6, 56.3],
      [111.5, 49.25, 112.0, 61.0],
      [112.0, 49.63, 112.5, 61.0],
      [112.5, 50.0, 113.0, 61.0],
      [113.0, 50.38, 113.5, 61.0],
      [113.5, 50.76, 114.0, 61.0],
      [114.0, 51.13, 114.5, 61.0],
      [114.5, 51.51, 115.0, 61.0],
      [115.0, 51.89, 115.5, 61.0],
      [115.5, 52.26, 116.0, 61.0],
      [116.0, 52.64, 116.5, 61.0],
      [116.5, 53.02, 117.0, 61.0],
      [117.0, 53.39, 117.5, 61.0],
      [117.5, 53.77, 118.0, 61.0],
      [118.0, 54.15, 118.5, 61.0],
      [118.5, 54.52, 119.0, 61.0],
      [113.8, 55.0, 121.0, 61.0]
    ],
    "remove": [
      [112.9, 40.5, 116.0, 44.6],
      [94.0, 43.5, 95.6, 45.1]
    ],
    "boxHeights": [
      { "at": [34.4, 80.6], "h": 1.0, "conf": "medium" },
      { "at": [79.9, 39.4], "h": 1.2, "conf": "medium" },
      { "at": [79.0, 55.8], "h": 1.2, "conf": "medium" }
    ],
    "links": [
      {
        "type": "rope",
        "name": "B Tower ascender",
        "a": [
          35.2,
          53.1
        ],
        "h": 3.5,
        "conf": "high",
        "note": "Review: rise read from Split_B_Tower_Ascender (~3.5 m), position from existing wiki marker"
      },
      {
        "type": "rope",
        "name": "Sewer ascender",
        "a": [
          99.0,
          75.9
        ],
        "h": 4.5,
        "conf": "high",
        "note": "Review: Split_Sewer_Ascenders, two ropes side by side"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          74.3,
          45.1
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          70.0,
          52.2
        ],
        "h": 4.0,
        "conf": "high"
      }
    ],
    "refs": [
      "sai references: Split Riot 00-05 and 18 ValoGuessr screenshots (A Heaven, B Heaven, Mid Vent ropes, Sewer, Garage)",
      "wiki map markers: 7 ascenders",
      "independent review Dec 21 (53 reference images): review/split_findings.json"
    ],
    "open": [
      "exact outline of A heaven vs A Tower on the minimap (needs a top-down in-game or a screenshot from the A Main exit)",
      "absolute heights (site vs spawn) - only relative rises can be read from these images",
      "whether Mid Vent passes over any walkable floor (deck) - needs a view from Mid Top looking up at the vent",
      "B Stairs direction and exact footprint"
    ],
    "zones": [
      {
        "name": "A Rafters heaven",
        "poly": [
          [
            91,
            36
          ],
          [
            101,
            36
          ],
          [
            101,
            48
          ],
          [
            97,
            52
          ],
          [
            92,
            52
          ]
        ],
        "y": 4.5,
        "conf": "low",
        "note": "Review: Split_A_Site + Split_A_Rafters; outline read off the grid strip west of site, needs checking"
      },
      {
        "name": "A Tower room",
        "rect": [
          76,
          30,
          90,
          44
        ],
        "y": 4.5,
        "conf": "low",
        "note": "Review: Split_A_Tower"
      },
      {
        "name": "Mail + B Tower upper floor",
        "poly": [
          [
            36,
            53
          ],
          [
            44,
            53
          ],
          [
            44,
            55
          ],
          [
            54,
            55
          ],
          [
            54,
            62
          ],
          [
            44,
            62
          ],
          [
            44,
            67
          ],
          [
            36,
            67
          ]
        ],
        "y": 4.5,
        "conf": "low",
        "note": "Review: Split_Mail, Split_B_Tower wood floor continuous"
      },
      {
        "name": "B Rafters walkway",
        "poly": [[29.7, 36.3], [31.7, 36.3], [31.7, 47.5], [36.0, 47.5], [36.0, 51.4], [29.7, 51.4]],
        "y": 4.5,
        "conf": "low",
        "note": "Minimap: 2 m strip between the thin line at x 29.7 and the white block (x 31.7-39.8, z 35.8-47.5), joined to B Tower along z 47.5-51.4. Split_B_Rafters / BHeaven: narrow raised walkway with a crate. Height = B Tower (estimate)."
      },
      {
        "name": "B Tower rope nook (site level)",
        "rect": [29.7, 51.4, 35.9, 58.0],
        "y": 1.0,
        "conf": "medium",
        "note": "Split_B_Tower_Ascender: the rope stands on site-level floor in a nook below the tower opening; minimap line at x 35.9 (z 51.4-58) is the tower edge"
      },
      {
        "name": "Vent shaft floor",
        "rect": [69.8, 44.0, 74.6, 56.0],
        "y": 1.5,
        "conf": "low",
        "note": "Split_Vent_Mid/A_Ascenders: ropes rise from a lower floor at each end of this strip up into the vent (Mid Vent 5.5). Was 0 (unassigned). Level with Mid Top (estimate)."
      }
    ],
    "stairs": [
      {
        "rect": [
          100,
          37,
          104,
          47
        ],
        "up": "w",
        "y0": 1.5,
        "y1": 4.5,
        "conf": "low",
        "note": "Review: Split_A_Site: wide stair on the west edge of site rising to heaven"
      },
      {
        "rect": [77.6, 48, 92, 66],
        "up": "n",
        "y0": 1.5,
        "y1": 4.5,
        "ramp": true,
        "conf": "medium",
        "note": "Split_Ramps: a smooth metal checker-plate ramp (not stairs) rising north to the A Tower door"
      },
      {
        "rect": [
          54,
          56,
          58,
          62
        ],
        "up": "w",
        "y0": 1.5,
        "y1": 4.5,
        "conf": "low",
        "note": "Review: Split_Mid_Top: stairs up into Mail through the \u30a2\u30d1\u30fc\u30c8B door"
      },
      {
        "rect": [
          46,
          36,
          50,
          44
        ],
        "up": "s",
        "y0": 3.0,
        "y1": 4.5,
        "conf": "low",
        "note": "Review: Split_Stairs (B Stairs); direction uncertain. Starts at the 3.0 floor it opens onto (was 1.5: a 1.3 m drop at its foot, Dec 26 check)"
      },
      {
        "rect": [
          55,
          66,
          62,
          76
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.5,
        "conf": "low",
        "note": "Review: Split_Mid_Bottom wide stairs to Mid Top"
      },
      {
        "rect": [73.7, 73.3, 76.9, 81.0],
        "up": "n",
        "y0": -2.5,
        "y1": 0.0,
        "conf": "low",
        "note": "Sewer entry from Mid Bottom: the sewer's west arm (minimap x 73.7-76.9) opens onto Mid Bottom at z 73-80; steps down so the 2.5 m drop is walkable (was a sheer edge). Position from minimap, steps estimated."
      }
    ],
    "boxes": [
      {
        "name": "A site generator",
        "c": [
          114,
          42
        ],
        "w": 1.4,
        "d": 2.0,
        "h": 2.2,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: Split_A_Site; minimap rect at (113-115,40-44)"
      },
      {
        "name": "A Rafters planter",
        "c": [94.8, 44.3],
        "w": 2.0,
        "d": 1.9,
        "h": 1.1,
        "kind": "box",
        "conf": "medium",
        "note": "minimap square outline at x 93.8-95.8, z 43.4-45.3 (was drawn as a hollow ring); Split_A_Rafters: planter ~1.1 m"
      },
      {
        "name": "Mid Top stacked crates",
        "c": [
          62,
          64
        ],
        "w": 2.4,
        "d": 1.2,
        "h": 2.3,
        "kind": "crate",
        "conf": "low",
        "note": "Review: Split_Mid_Top"
      }
    ]
  }
};
