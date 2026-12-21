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
      "y": 2.0,
      "conf": "low",
      "note": "conveyor walkway along the attacker side of A; height not visible in these images"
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
      "y": 3.0,
      "conf": "medium",
      "note": "Riot 03 stair (~3 m) to a railed walkway on defender side"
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
      "y": 0.3,
      "conf": "medium",
      "note": "UpTube/OnTube: tube floor ~ground. Current 2.5 is wrong"
    },
    "B Yellow": {
      "y": 0.0,
      "conf": "medium",
      "note": "B Yellow is a floor AREA named after the yellow container; containers must be boxes, the floor is ground. Current 2.0 is wrong"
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
      "y": 0.5,
      "conf": "low",
      "note": "BHeaven: railing with a drop behind; site slightly above surroundings"
    },
    "B Snow Pile": {
      "y": 0.5,
      "conf": "low"
    },
    "B Kitchen": {
      "y": 0.5,
      "conf": "low",
      "note": "interior, no step visible"
    },
    "B Hall": {
      "y": 0.5,
      "conf": "low"
    },
    "B Hut": {
      "y": 0.5,
      "conf": "low"
    },
    "Back": {
      "y": 0.5,
      "conf": "low"
    },
    "B Snowman": {
      "y": 0.5,
      "conf": "low"
    },
    "Defender Spawn": {
      "y": 1.0,
      "conf": "low",
      "note": "guess"
    }
  },
  "detail": {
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
      "container stacks on B and Mid: positions are only partly readable from the minimap"
    ],
    "zones": [
      {
        "name": "A defender platform (zipline end)",
        "rect": [
          103,
          39,
          115,
          43
        ],
        "y": 3.5,
        "conf": "medium",
        "note": "Review: minimap block at (103-115,39-43) with an ascender at each end (102.9,41.4)/(115.4,41.5) and the zipline end (112.7,43.7): it is a raised platform reached by ropes"
      },
      {
        "name": "A Nest container top",
        "rect": [
          103,
          66,
          115,
          69
        ],
        "y": 3.0,
        "conf": "medium",
        "note": "Review: minimap rect under the A Nest dot with ascender (103.7,68.6) and zipline end (112.7,66.7)"
      },
      {
        "name": "A Rafters walkway",
        "rect": [
          90,
          34,
          125,
          37
        ],
        "y": 3.0,
        "conf": "low",
        "note": "Review: grid band under the A Rafters dot + Riot 03 staircase; outline uncertain"
      },
      {
        "name": "B site raised container hut",
        "rect": [
          24,
          54,
          36,
          59
        ],
        "y": 2.8,
        "conf": "low",
        "note": "Review: Riot 07 two-storey hut + B ascender at (26.2,58.1) next to the minimap rect (24-36,54-59)"
      }
    ],
    "stairs": [
      {
        "rect": [
          92,
          37,
          96,
          44
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "Review: Riot 03 exterior staircase to the railed walkway; position guessed"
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
      }
    ]
  }
};
