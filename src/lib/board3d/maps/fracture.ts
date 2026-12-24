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
  "simplify": true,
    "pits": [[58.8, 25.6, 67.2, 48.4], [58.8, 67.3, 67.2, 90.4]],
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
    },
    {
      "name": "B Tower room",
      "rect": [
        2.25,
        51.4,
        17.75,
        55.05
      ],
      "y": 4.5,
      "conf": "low",
      "note": "BHeaven: glass-walled room ~2.5 m above the site floor. Footprint = the strip x2.3-17.7, z51.4-55.0 on the minimap, separated from site by the thin wall z55.0-55.9 (the glass)."
    },
    {
      "name": "B Site floor",
      "rect": [
        8.1,
        55.0,
        21.4,
        66.2
      ],
      "y": 2.0,
      "conf": "low",
      "note": "One flat level for the plant area (lighter shade on the minimap); BLongFT puts it ~2 m above B Main."
    },
    {
      "name": "B Site floor (west)",
      "rect": [
        4.2,
        61.6,
        12.7,
        73.2
      ],
      "y": 2.0,
      "conf": "low",
      "note": "Same level, west part of the plant area down to its south wall z71.4-73.1."
    },
    {
      "name": "B Arcade corridor (below the tower flight)",
      "rect": [
        14.0,
        40.0,
        17.7,
        45.6
      ],
      "y": 2.0,
      "conf": "low",
      "note": "Keeps the corridor north of the tower flight at B Arcade level (it was taking the B Tower height as the nearest callout)."
    },
    {
      "name": "B Generator upper floor",
      "rect": [
        19.75,
        55.9,
        40.0,
        70.0
      ],
      "y": 2.0,
      "conf": "low",
      "note": "Same level as B Site. Its west edge is the ledge line x19.75, z66.2-70.8 beside the B Main flight, its south edge the line of the thin box x28-33, z69.8-70.5 and the wall x33-40, z69.8-70.6 on the minimap; B Tunnel (BUnder: a covered passage) runs below at 0. Replaces a diagonal blended edge that crossed open floor."
    },
    {
      "name": "B Main (foot of the site flight)",
      "rect": [
        13.4,
        70.8,
        20.0,
        77.0
      ],
      "y": 0.0,
      "conf": "low",
      "note": "The floor below the BLongFT flight belongs to B Main; it was taking the B Site height (nearest callout) and made a 2 m step at the foot of the stairs."
    }
  ],
  "stairs": [
    {
      "rect": [
        13.65,
        66.2,
        19.75,
        70.8
      ],
      "up": "n",
      "y0": 0.0,
      "y1": 2.0,
      "conf": "low",
      "note": "BLongFT: two flights (~8 + ~5 steps, ~2-2.5 m) from B Main up to B Site. Traced between the wall at x12.7-13.6 and the ledge line x19.75, z66.2-70.8 on the minimap; the top is the site edge z66.2."
    },
    {
      "rect": [
        4.25,
        55.0,
        8.1,
        61.6
      ],
      "up": "n",
      "y0": 2.0,
      "y1": 4.5,
      "conf": "low",
      "note": "BHeaven: a flight drops from the glass room down to site. Placed in the darker (non-site) strip x4.2-8.1, z55-61.6 on the minimap, the only opening between the B Tower strip and the site."
    },
    {
      "rect": [
        14.2,
        45.6,
        17.7,
        51.4
      ],
      "up": "s",
      "y0": 2.0,
      "y1": 4.5,
      "conf": "low",
      "note": "Estimate: the B Tower strip (4.5) meets the B Arcade corridor (2.0) here with no other opening on the minimap; drawn as a flight instead of a blended slope. No picture of this spot."
    },
    {
      "rect": [
        89.5,
        60.2,
        95.6,
        69.5
      ],
      "up": "w",
      "y0": 0.0,
      "y1": 3.0,
      "conf": "low",
      "note": "Estimate. The A Link floor (3.0, top of the A rope) and A Site (0) meet across open floor here with no wall on the minimap; drawn as a flight rising west instead of a 3 m cliff. No picture shows this spot; position and direction unverified."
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
  ],
  "boxHeights": [
    {
      "at": [
        30.5,
        70.1
      ],
      "h": 1.0,
      "conf": "low"
    }
  ]
}
};
