/**
 * Icebox: reconstruction data for the 3D board. Positions are scene meters on the processed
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
      "note": "reference"
    },
    "A Belt": {
      "y": 0.0,
      "conf": "low",
      "note": "conveyor walkway along the attacker side of A; height not visible in these images; set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "A Nest": {
      "y": 0.0,
      "conf": "medium",
      "note": "Nest is a raised container platform: model it as a zone/box at the minimap rect, not as a callout height that tilts all of A Pipes"
    },
    "A Pipes": {
      "y": 0.0,
      "conf": "low",
      "note": "ground"
    },
    "A Site": {
      "y": 0.0,
      "conf": "low",
      "note": "ground; Riot 03 shows flat snowy floor"
    },
    "A Screen": {
      "y": 0.0,
      "conf": "low",
      "note": "interior floor level with site (AHeaven window)"
    },
    "A Rafters": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 03 stair (~3 m) to a railed walkway on defender side; set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "Mid Boiler": {
      "y": 0.0,
      "conf": "low",
      "note": "flat interior (MidElev)"
    },
    "Mid Pallet": {
      "y": 0.0,
      "conf": "low"
    },
    "Mid Blue": {
      "y": 0.0,
      "conf": "medium",
      "note": "OnTube/Riot 05: ground among container stacks"
    },
    "B Tube": {
      "y": 0.0,
      "conf": "medium",
      "note": "tube floor drawn as a zone (0.3) so its neighbours stay flat"
    },
    "B Yellow": {
      "y": 0.0,
      "conf": "medium",
      "note": "floor area named after the yellow container; ground"
    },
    "B Green": {
      "y": 0.0,
      "conf": "low"
    },
    "B Orange": {
      "y": 0.0,
      "conf": "low"
    },
    "B Garage": {
      "y": 0.0,
      "conf": "low"
    },
    "B Cubby": {
      "y": 0.0,
      "conf": "low"
    },
    "B Site": {
      "y": 0.0,
      "conf": "low",
      "note": "ground; BHeaven shows the site floor level with B Yellow; the raised part is the hut (zone)"
    },
    "B Snow Pile": {
      "y": 0.0,
      "conf": "low",
      "note": "set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "B Kitchen": {
      "y": 0.0,
      "conf": "low",
      "note": "interior, no step visible; set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "B Hall": {
      "y": 0.0,
      "conf": "low",
      "note": "set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "B Hut": {
      "y": 0.0,
      "conf": "low",
      "note": "set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "Back": {
      "y": 0.0,
      "conf": "low",
      "note": "set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "B Snowman": {
      "y": 0.0,
      "conf": "low",
      "note": "set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    },
    "Defender Spawn": {
      "y": 0.0,
      "conf": "low",
      "note": "guess; set to ground: callout heights tilt whole regions; raised parts are authored as zones instead"
    }
  },
  "detail": {
    "simplify": true,
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          26.2,
          58.1
        ],
        "h": 3.5,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          102.9,
          41.4
        ],
        "h": 3.5,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          115.4,
          41.5
        ],
        "h": 3.5,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          103.7,
          68.6
        ],
        "h": 3.5,
        "conf": "high"
      },
      {
        "type": "zipline",
        "name": "A zipline (both ways)",
        "a": [
          112.7,
          43.7
        ],
        "b": [
          112.7,
          66.7
        ],
        "conf": "high"
      }
    ],
    "refs": [
      "sai references: Icebox Riot 00-09 and 18 ValoGuessr screenshots (A heaven, elevation shots, tube, kitchen)",
      "wiki map markers: 4 ascenders, A zipline ends",
      "independent review Dec 21 (28 reference images): review/icebox_findings.json"
    ],
    "open": [
      "A Belt height and whether it is a walkable conveyor deck over A Main (needs a screenshot from A Main looking up at the belt)",
      "what lies under the grated floors in Riot 08 / ADElevation (a lower walkable level or a decorative pit)",
      "exact outline of A Rafters vs the zipline platform",
      "container stacks on B and Mid: positions are only partly readable from the minimap",
      "B site hut: what the lighter strip (28-31,48-54) north of the hut is (walkway at hut height or ground passage); left at ground"
    ],
    "zones": [
      {
        "name": "A defender platform (zipline end)",
        "rect": [
          103,
          39.5,
          115.2,
          43.3
        ],
        "y": 3.5,
        "conf": "medium",
        "note": "traced on the minimap (lighter rect) with an ascender at each end and the zipline end"
      },
      {
        "name": "A Nest container top",
        "rect": [
          104,
          67,
          115.8,
          70.4
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "traced on the minimap (rect under the A Nest marker) with ascender (103.7,68.6) and zipline end"
      },
      {
        "name": "A Rafters walkway",
        "rect": [
          91.5,
          33.5,
          125,
          36.6
        ],
        "y": 3.0,
        "conf": "low",
        "note": "lighter band on the minimap behind A site + Riot 03 staircase (~3 m); height estimated"
      },
      {
        "name": "B site hut (upper container floor)",
        "rect": [
          24.3,
          54.3,
          36.3,
          59.4
        ],
        "y": 2.8,
        "conf": "medium",
        "note": "traced on the minimap; Riot 07: concrete base ~2.6 m with a walkable container on top"
      },
      {
        "name": "B Tube floor",
        "rect": [
          63.5,
          48.5,
          66.8,
          77.5
        ],
        "y": 0.3,
        "conf": "medium",
        "note": "UpTube/OnTube: tube floor a small step above ground"
      }
    ],
    "stairs": [
      {
        "rect": [
          92,
          36.6,
          96,
          44
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "medium",
        "note": "stair hatch traced on the minimap (92-96,37.5-44); Riot 03 shows ~14 steps up to the railed walkway"
      }
    ],
    "walls": [
      {
        "name": "B Tube west wall",
        "a": [
          63,
          48
        ],
        "b": [
          63,
          78
        ],
        "t": 0.4,
        "h": 2.5,
        "conf": "high",
        "note": "Review: double line on the grid + UpTube"
      },
      {
        "name": "B Tube east wall",
        "a": [
          67,
          48
        ],
        "b": [
          67,
          78
        ],
        "t": 0.4,
        "h": 2.5,
        "conf": "high",
        "note": "Review: double line on the grid + UpTube"
      },
      {
        "name": "B Hall edge (minimap line between B Hall and B site)",
        "a": [
          29.6,
          47.95
        ],
        "b": [
          42.4,
          47.95
        ],
        "t": 0.35,
        "h": 1.0,
        "openings": [
          {
            "s0": 1.9,
            "s1": 3.9,
            "top": 1.0
          }
        ],
        "conf": "low",
        "note": "line traced on the minimap with a gap where the strip north of the hut meets it; read as a low step/rail edge, height estimated"
      },
      {
        "name": "B hut upper container, south side",
        "a": [
          24.6,
          58.95
        ],
        "b": [
          36.0,
          58.95
        ],
        "t": 0.3,
        "h": 2.4,
        "openings": [
          {
            "s0": 1.0,
            "s1": 3.0,
            "top": 2.2
          }
        ],
        "conf": "low",
        "note": "BHeaven: doorway with the ascender rope in front of it; Riot 07 container walls; layout estimated"
      },
      {
        "name": "B hut upper container, north side",
        "a": [
          24.6,
          54.75
        ],
        "b": [
          36.0,
          54.75
        ],
        "t": 0.3,
        "h": 2.4,
        "openings": [
          {
            "s0": 3.5,
            "s1": 8.5,
            "top": 2.0,
            "sill": 1.0
          }
        ],
        "conf": "low",
        "note": "Riot 07: large window in a long side of the upper container; side estimated"
      },
      {
        "name": "B hut upper container, west end",
        "a": [
          24.75,
          54.6
        ],
        "b": [
          24.75,
          59.1
        ],
        "t": 0.3,
        "h": 2.4,
        "conf": "low"
      },
      {
        "name": "B hut upper container, east end",
        "a": [
          35.85,
          54.6
        ],
        "b": [
          35.85,
          59.1
        ],
        "t": 0.3,
        "h": 2.4,
        "conf": "low"
      }
    ],
    "boxes": [
      {
        "name": "B Yellow container",
        "c": [
          19,
          74
        ],
        "w": 4,
        "d": 10,
        "h": 2.6,
        "kind": "box",
        "conf": "medium",
        "note": "Review: minimap rect (17-21,69-79); container height from Riot 05/BHeaven"
      },
      {
        "name": "Mid boiler block",
        "c": [
          80,
          49
        ],
        "w": 4.5,
        "d": 10,
        "h": 3.0,
        "kind": "machine",
        "conf": "low",
        "note": "Review: minimap rect (78-82,44-54)"
      },
      {
        "name": "A site box under the defender platform",
        "c": [
          111.1,
          44.3
        ],
        "w": 3.3,
        "d": 1.6,
        "h": 1.2,
        "kind": "crate",
        "conf": "medium",
        "note": "outline traced on the minimap (109.5-112.8,43.5-45); height estimated"
      },
      {
        "name": "A site container (west half of the site structure)",
        "c": [
          105.4,
          50.5
        ],
        "w": 4.3,
        "d": 3.8,
        "h": 2.6,
        "kind": "box",
        "conf": "medium",
        "note": "traced on the minimap (103.2-107.5,48.6-52.4); container height ~2.6 like the other containers"
      },
      {
        "name": "A site low block (east half of the site structure)",
        "c": [
          112.9,
          50.5
        ],
        "w": 5.6,
        "d": 3.6,
        "h": 1.2,
        "kind": "box",
        "conf": "low",
        "note": "minimap draws it as a line-only rect (read as a low jump-up block); height estimated"
      },
      {
        "name": "B Green container",
        "c": [
          33.6,
          79.4
        ],
        "w": 10.2,
        "d": 2.8,
        "h": 2.6,
        "kind": "box",
        "conf": "medium",
        "note": "outline traced on the minimap (28.5-38.7,78-80.8); Riot overview marks it as the B Green container; height like the other containers (estimate)"
      },
      {
        "name": "B Green crate",
        "c": [
          36.9,
          81.6
        ],
        "w": 2.8,
        "d": 2.0,
        "h": 1.2,
        "kind": "crate",
        "conf": "medium",
        "note": "traced on the minimap (35.5-38.3,80.6-82.6); height estimated"
      }
    ],
    "remove": [
      [
        23.5,
        46.5,
        37,
        60
      ],
      [
        101.5,
        43.3,
        117,
        53.2
      ],
      [
        111.6,
        44,
        113.2,
        67.3
      ],
      [
        103,
        66.5,
        117,
        71
      ],
      [
        16.2,
        68.5,
        17.4,
        80
      ],
      [
        28,
        77.5,
        39.2,
        83
      ]
    ],
    "walkable": [
      [
        24,
        54,
        36.6,
        60.8
      ]
    ]
  }
};
