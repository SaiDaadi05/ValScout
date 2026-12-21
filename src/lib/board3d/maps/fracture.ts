/**
 * Fracture: reconstruction data for the 3D board. Positions are scene meters on the processed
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
    "A Hall": {
      "y": 0.0,
      "conf": "low",
      "note": "no stairs on grid between A Hall and Attacker Spawn; current 1.0 unsupported"
    },
    "A Main": {
      "y": 0.0,
      "conf": "low",
      "note": "flat in references"
    },
    "A Door": {
      "y": 0.0,
      "conf": "low",
      "note": "inferred"
    },
    "A Rope": {
      "y": 0.0,
      "conf": "low",
      "note": "rope room is at attacker level; the rope climbs from here (current 1.5 puts the bottom of the rope up)"
    },
    "A Site": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 08: flat"
    },
    "A Link": {
      "y": 3.0,
      "conf": "low",
      "note": "top of A rope (rope h ~4 m implies the ledge above A Rope at x 77.2 is ~3-4 m)"
    },
    "A Drop": {
      "y": 0.0,
      "conf": "low",
      "note": "below the drop edge at x 96.1; continuous with A site"
    },
    "A Dish": {
      "y": 2.5,
      "conf": "low",
      "note": "above the A Drop edge line x 96.1, z 42.2..51.0 on the grid"
    },
    "A Gate": {
      "y": 2.5,
      "conf": "low",
      "note": "continuous sand with A Dish (current -0.5 unsupported)"
    },
    "Attacker Side Bridge": {
      "y": 2.5,
      "conf": "low",
      "note": "CTSpawn: zipline dock at local ground; same ground as A Gate/Bench. The current note 'bridge over the attacker spawn' is wrong: this area is at the far end from Attacker Spawn"
    },
    "Bench": {
      "y": 2.5,
      "conf": "low",
      "note": "continuous with Attacker Side Bridge"
    },
    "Defender Spawn": {
      "y": 3.0,
      "conf": "low",
      "note": "Riot 05: zipline runs well below spawn floor; ropes up to A Link"
    },
    "B Link": {
      "y": 3.0,
      "conf": "low",
      "note": "continuous with defender spawn"
    },
    "B Generator": {
      "y": 2.0,
      "conf": "low",
      "note": "between B Link and B Tunnel; ramp"
    },
    "B Canteen": {
      "y": 0.0,
      "conf": "low",
      "note": "indoor passage at attacker level toward B Main"
    },
    "B Tunnel": {
      "y": 0.0,
      "conf": "low",
      "note": "BUnder: covered passage, flat"
    },
    "B Main": {
      "y": 0.0,
      "conf": "low",
      "note": "BLongFT: stairs climb from B Main toward site"
    },
    "B Tree": {
      "y": 0.0,
      "conf": "low",
      "note": "flat grass; current 1.0 unsupported"
    },
    "B Site": {
      "y": 2.0,
      "conf": "low",
      "note": "BLongFT two flights ~2-2.5 m up from B Main"
    },
    "B Tower": {
      "y": 4.5,
      "conf": "low",
      "note": "BHeaven: upper room ~2.5 m above site floor"
    },
    "B Arcade": {
      "y": 2.0,
      "conf": "low",
      "note": "covered walkway leading into B site at site level"
    }
  },
  "detail": {
    "doors": [
      {
        "type": "auto",
        "name": "One-way door",
        "a": [
          88.5,
          87.95
        ],
        "b": [
          92.5,
          87.95
        ],
        "h": 3.0,
        "conf": "low"
      }
    ],
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          78.6,
          78.4
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          19.1,
          44.3
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "zipline",
        "name": "Zipline north->south",
        "a": [
          60.7,
          24.9
        ],
        "b": [
          60.7,
          90.0
        ],
        "h": -3.0,
        "conf": "high",
        "note": "cable dips into the chasm under defender spawn (Riot 05, CTSpawn); sag estimated"
      },
      {
        "type": "zipline",
        "name": "Zipline south->north",
        "a": [
          65.1,
          89.2
        ],
        "b": [
          65.1,
          24.5
        ],
        "h": -3.0,
        "conf": "high",
        "note": "cable dips into the chasm under defender spawn (Riot 05, CTSpawn); sag estimated"
      },
      {
        "type": "drop",
        "name": "A Drop",
        "a": [
          95.0,
          47.0
        ],
        "b": [
          97.5,
          47.0
        ],
        "conf": "medium",
        "note": "Review: ledge line x 96.1, z 42.2..51.0 on grid"
      }
    ],
    "refs": [
      "sai references: Fracture Riot 00-09 and 18 ValoGuessr screenshots (B heaven, B under, arcade, dish)",
      "wiki map markers: ascenders, zipline starts, automatic door",
      "independent review Dec 21 (30 reference images): review/fracture_findings.json"
    ],
    "open": [
      "All Fracture heights are inferred: no reference shows two levels together with a known object for scale except BHeaven/BLongFT. A side shot across the A Drop edge and from B Main up to B Site would\u2026",
      "Footprint of the B Tower room and where its stairs come down; a top-down of B site or a shot from site looking at the tower.",
      "Exact top landing of both ropes (A Rope -> A Link ledge at x 77.2? B ascender -> which room?).",
      "Which structure covers B Tunnel/Canteen (is the floor above walkable - B Link/Generator?) - a picture from B Generator looking down would settle whether a DeckSpec is needed.",
      "Depth of the zipline below defender spawn."
    ],
    "zones": [
      {
        "name": "A Dish upper (hard edge at A Drop)",
        "rect": [
          89.0,
          30.0,
          103.0,
          42.2
        ],
        "y": 2.5,
        "conf": "low",
        "note": "Review: drop edge line traced at x 96.1, z 42.2..51.0; height inferred"
      }
    ],
    "stairs": [
      {
        "rect": [
          14.0,
          66.0,
          19.8,
          71.0
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 2.0,
        "conf": "low",
        "note": "Review: BLongFT stairs toward site; ledge line x 19.8, z 65..70.6 on grid; exact flight position not traced"
      },
      {
        "rect": [
          5.0,
          61.0,
          8.1,
          65.0
        ],
        "up": "n",
        "y0": 2.0,
        "y1": 4.5,
        "conf": "low",
        "note": "Review: BHeaven / BSite: stair from B Tower room down to site; darker strip x 2.4..8.1, z 54.4..61 on the grid is the likely tower footprint"
      }
    ],
    "decks": [
      {
        "name": "B Tower room",
        "rect": [
          2.4,
          54.4,
          8.1,
          61.0
        ],
        "y": 4.5,
        "t": 0.4,
        "conf": "low",
        "note": "Review: BHeaven: glass room overlooking site; footprint from a darker strip on the grid, unverified"
      }
    ],
    "boxes": [
      {
        "name": "B site box",
        "c": [
          19.1,
          61.2
        ],
        "w": 2.2,
        "d": 2.4,
        "h": 2.3,
        "kind": "box",
        "conf": "medium",
        "note": "Review: grid rect x 18..20.2, z 60..62.4; BSite large box"
      },
      {
        "name": "B site crate",
        "c": [
          21.2,
          62.3
        ],
        "w": 2.0,
        "d": 2.2,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: grid rect x 20.2..22.2, z 61.2..63.4; green crates in Riot 04/BSite"
      },
      {
        "name": "B Arcade crate (rotated)",
        "c": [
          25.9,
          41.5
        ],
        "w": 2.0,
        "d": 4.0,
        "rot": 40,
        "h": 1.5,
        "kind": "crate",
        "conf": "low",
        "note": "Review: rotated rect on grid x 23.7..28, z 39.4..43.6; height not seen"
      },
      {
        "name": "B Tree generator boxes",
        "c": [
          34.1,
          90.9
        ],
        "w": 2.6,
        "d": 6.0,
        "rot": -35,
        "h": 2.0,
        "kind": "machine",
        "conf": "low",
        "note": "Review: rotated outline on grid x 30.7..37.5, z 87.9..93.9; BLong double dark boxes ~2 m"
      },
      {
        "name": "A site crate",
        "c": [
          99.7,
          67.4
        ],
        "w": 1.9,
        "d": 1.9,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: grid rect; Riot 08 crates"
      },
      {
        "name": "A Main crate",
        "c": [
          107.6,
          83.2
        ],
        "w": 2.4,
        "d": 2.1,
        "h": 1.15,
        "kind": "crate",
        "conf": "medium",
        "note": "Review: grid rect x 106.3..109, z 82.1..84.2"
      },
      {
        "name": "A Link box",
        "c": [
          75.1,
          57.6
        ],
        "w": 1.9,
        "d": 3.0,
        "h": 1.5,
        "kind": "box",
        "conf": "low",
        "note": "Review: grid rect x 74.2..76.1, z 56.1..59.1"
      },
      {
        "name": "A site back boxes",
        "c": [
          109.8,
          58.4
        ],
        "w": 1.9,
        "d": 1.9,
        "h": 1.15,
        "kind": "crate",
        "conf": "low",
        "note": "Review: small rects inside the lighter A site back rectangle x 108.8..116.9, z 57.4..65.4"
      }
    ],
    "voids": [
      [
        61.4,
        56.0,
        66.8,
        65.5
      ]
    ]
  }
};
