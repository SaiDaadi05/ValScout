/**
 * Bind: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "A Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "reference floor"
    },
    "A Tower": {
      "y": 1.0,
      "conf": "medium",
      "note": "~5 steps (ValoGuessr Heaven ledge); triangle stair fan traced on the grid at x 117.5-128, z 40.8-44.7"
    },
    "A Lamps": {
      "y": 0.8,
      "conf": "low",
      "note": "wiki A Site: ~5 steps at the back of the site rise west toward the Lamps side"
    },
    "A Teleporter": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki A Teleporter: flush with the cobbles"
    },
    "A Cubby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Short": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki A Short: flat"
    },
    "A Bath": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki Bath: flat, flush arch to outside"
    },
    "A Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Link": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "A Exit": {
      "y": 0.0,
      "conf": "low",
      "note": "exit room floor near ground (wiki exit room)"
    },
    "B Site": {
      "y": 0.0,
      "conf": "medium",
      "note": "flat sand (wiki B Site)"
    },
    "B Elbow": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki B Elbow: sand flush with the tiled hall"
    },
    "B Hall": {
      "y": 0.0,
      "conf": "low",
      "note": "flush with Elbow (wiki B Elbow)"
    },
    "B Window": {
      "y": 1.0,
      "conf": "medium",
      "note": "wiki B Window: Hookah floor at the window sill ~1 m above B Site"
    },
    "B Garden": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "B Teleporter": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "B Long": {
      "y": 0.0,
      "conf": "medium",
      "note": "wiki B Long: flat"
    },
    "B Short": {
      "y": 0.0,
      "conf": "low",
      "note": "ValoGuessr BShort: flat"
    },
    "B Exit": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "B Link": {
      "y": 0.0,
      "conf": "low",
      "note": "no reference"
    },
    "B Fountain": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 07: flat plaza"
    },
    "Defender Spawn": {
      "y": 1.0,
      "conf": "low",
      "note": "kept from current data"
    },
    "Attacker Side Cave": {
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
    "voids": [
      [
        7.4,
        73.4,
        9.9,
        137.2
      ],
      [
        7.4,
        134.6,
        74.3,
        137.2
      ],
      [
        114.45,
        134.6,
        159.9,
        137.2
      ],
      [
        157.2,
        87.3,
        159.9,
        137.2
      ],
      [
        9.9,
        73.4,
        12.8,
        76.3
      ],
      [
        12.8,
        72.3,
        15.1,
        76.4
      ],
      [
        152.2,
        86.2,
        157.2,
        90.6
      ]
    ],
    "voidAt": [
      [
        84.3,
        74.0
      ]
    ],
    "doors": [
      {
        "type": "auto",
        "name": "B exit room door (one-way)",
        "a": [
          65.3,
          74.55
        ],
        "b": [
          65.3,
          78.05
        ],
        "h": 3.0,
        "conf": "medium",
        "note": "opens from inside only"
      },
      {
        "type": "auto",
        "name": "A exit room door (one-way)",
        "a": [
          140.9,
          86.0
        ],
        "b": [
          140.9,
          90.7
        ],
        "h": 3.0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "teleporter",
        "name": "B Teleporter to A exit",
        "a": [
          16.5,
          74.6
        ],
        "b": [
          148.4,
          88.7
        ],
        "conf": "high"
      },
      {
        "type": "teleporter",
        "name": "A Teleporter to B exit",
        "a": [
          94.7,
          70.3
        ],
        "b": [
          72.6,
          76.5
        ],
        "conf": "high"
      }
    ],
    "refs": [
      "sai references: Bind Riot 00-07 and 18 ValoGuessr screenshots (A Short, B Short, Hookah, Elbow, Tele, Garage)",
      "wiki map markers: teleporters, exit rooms, automatic doors",
      "independent review Dec 21 (16 reference images): review/bind_findings.json"
    ],
    "open": [
      "Hookah: where its 1 m floor steps down to B Short (east exit at about x 49.8-56, z 73-77). Needs an interior picture of the east door.",
      "A Lamps height and the exact rect of the two back stairs in wiki A Site.",
      "Which leg of the A L-crate is 2-high: needs a top-down or side picture with known orientation.",
      "Which exit room has which sign: the wiki 'B Teleporter Exit Room' shows 'REACTOR A'. Check the room-to-callout mapping in game.",
      "Where Riot 04's covered stair is on the grid.",
      "Defender Spawn height."
    ],
    "zones": [
      {
        "name": "Hookah floor",
        "rect": [
          41.6,
          62.8,
          49.8,
          83.7
        ],
        "y": 1.0,
        "conf": "medium",
        "note": "Review: building traced on the grid; floor at the window sill (wiki B Window). The way down to B Short at z 73-77 is not shown."
      }
    ],
    "stairs": [
      {
        "rect": [
          117.5,
          40.8,
          128.0,
          44.7
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "medium",
        "note": "Review: triangular fan of steps from the tower to the site on the grid (narrow end x 121.6-123.7 at z 40.8); ~5 steps"
      }
    ],
    "walls": [
      {
        "name": "Hookah window wall",
        "a": [
          41.6,
          62.6
        ],
        "b": [
          49.8,
          62.6
        ],
        "t": 0.5,
        "h": 4.2,
        "openings": [
          {
            "s0": 2.0,
            "s1": 6.0,
            "top": 3.6,
            "sill": 1.0,
            "arch": true
          }
        ],
        "conf": "medium",
        "note": "Review: thick window line on the grid at x 43.6-47.6, z 62.6; arched window with a ~1 m sill in wiki B Window"
      }
    ],
    "boxes": [
      {
        "name": "A truck",
        "c": [
          108.0,
          57.6
        ],
        "w": 8.4,
        "d": 2.7,
        "h": 2.6,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: long rect on the grid at x 103.8-112.2, z 56.3-59; truck in wiki A Site and ValoGuessr Heaven"
      },
      {
        "name": "A L-crate arm",
        "c": [
          118.65,
          55.6
        ],
        "w": 4.3,
        "d": 2.2,
        "h": 1.2,
        "kind": "crate",
        "conf": "low",
        "note": "Review: top bar of the L outline (x 116.5-120.8, z 54.5-56.7)"
      },
      {
        "name": "A L-crate column",
        "c": [
          117.6,
          58.7
        ],
        "w": 2.2,
        "d": 4.0,
        "h": 2.4,
        "kind": "crate",
        "conf": "low",
        "note": "Review: stem of the L outline (x 116.5-118.7, z 56.7-60.7). wiki A Site has a 2-high column, but which leg is 2-high is not certain."
      },
      {
        "name": "B container",
        "c": [
          41.2,
          49.3
        ],
        "w": 9.4,
        "d": 4.0,
        "h": 1.7,
        "kind": "box",
        "conf": "low",
        "note": "Review: rect on the grid at x 36.5-45.9, z 47.3-51.3; large container in wiki B Site"
      },
      {
        "name": "B low box",
        "c": [
          41.2,
          52.2
        ],
        "w": 4.8,
        "d": 1.9,
        "h": 1.1,
        "kind": "box",
        "conf": "low",
        "note": "Review: rect on the grid at x 38.8-43.6, z 51.3-53.2; lower box in front of the container in wiki B Site"
      },
      {
        "name": "B green stack",
        "c": [
          44.7,
          46.4
        ],
        "w": 2.2,
        "d": 1.9,
        "h": 2.3,
        "kind": "crate",
        "conf": "low",
        "note": "Review: small rect on the grid at x 43.6-45.8, z 45.4-47.3; 2-high green crates in wiki B Site"
      },
      {
        "name": "Hookah cushion box",
        "c": [
          48.6,
          69.2
        ],
        "w": 2.3,
        "d": 2.7,
        "h": 1.2,
        "y0": 0,
        "kind": "box",
        "conf": "low",
        "note": "Review: rect on the grid at x 47.5-49.8, z 67.8-70.5; stepped box in wiki B Window (stands on the 1.0 Hookah floor)"
      }
    ],
    "roofs": [
      {
        "name": "Hookah roof",
        "rect": [
          41.6,
          62.6,
          49.8,
          83.7
        ],
        "y": 4.2,
        "kind": "slab",
        "conf": "medium",
        "note": "Review: coffered ceiling (wiki B Window, ValoGuessr Hookah)"
      },
      {
        "name": "Bath roof",
        "rect": [
          117.3,
          69.4,
          140.9,
          74.6
        ],
        "y": 3.6,
        "kind": "slab",
        "conf": "low",
        "note": "Review: interior room (wiki Bath)"
      },
      {
        "name": "Lamps roof",
        "rect": [
          88.0,
          52.0,
          103.7,
          59.0
        ],
        "y": 3.6,
        "kind": "slab",
        "conf": "low",
        "note": "Review: interior shop (wiki Lamps)"
      }
    ]
  }
};
