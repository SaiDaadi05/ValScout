/**
 * Abyss: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Heights are never measured in game.
 */
import type { MapRecon } from "../types.ts";

export const recon: MapRecon = {
  "elevations": {
    "Mid Library": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 04/08: the library ground floor is level with the surrounding mid. The upper level is a walkway (see the decks entry), not the whole callout. Raising the whole callout…"
    },
    "A Tower": {
      "y": 0.0,
      "conf": "low",
      "note": "On the grid, A Tower is a ground corridor (x88-98, z56-66) between the breakable door (x88) and A Site, with the ascender at its east end (98.4,62.6). The 'tower' is the upper…"
    },
    "B Tower": {
      "y": 0.0,
      "conf": "low",
      "note": "Same reasoning as A Tower. The upper position needs its own footprint, which these references do not give."
    },
    "B Nest": {
      "y": 2.0,
      "conf": "low",
      "note": "Keep the current value (no contradicting reference). Not verified."
    },
    "Mid Catwalk": {
      "y": 0.0,
      "conf": "low",
      "note": "The catwalk is a narrow walkway along the mid gap (jagged cliff edge at x~66, z60-80 on the grid), not a raised floor in the minimap sense. No screenshot shows it raised."
    },
    "A Vent": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised vent. Value 1.0 is unsupported."
    },
    "A Bridge": {
      "y": 0.0,
      "conf": "low",
      "note": "No reference shows a raised bridge relative to A Site. Its defining feature is open drops on its sides."
    }
  },
  "detail": {
    "simplify": true,
    "panels": [
      {
        "type": "breakable",
        "name": "Breakable door",
        "a": [88.0, 54.15],
        "b": [88.0, 56.65],
        "h": 3.0,
        "conf": "medium"
      },
      {
        "type": "breakable",
        "name": "Breakable door",
        "a": [70.3, 61.25],
        "b": [70.3, 63.75],
        "h": 3.0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [98.4, 62.6],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [68.0, 55.9],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [42.5, 76.5],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [59.9, 104.4],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "drop",
        "name": "A Bridge edge (fall to death)",
        "a": [121.5, 52],
        "b": [121.5, 70],
        "conf": "low",
        "note": "Review: Riot 01/03: edges facing the abyss are open drops. A Bridge sits at the map's east edge on the grid."
      },
      {
        "type": "drop",
        "name": "B Danger edge (fall to death)",
        "a": [3, 63],
        "b": [3, 74],
        "conf": "low",
        "note": "Review: B Danger juts out on the west edge (grid x3-14, z63-74). It is known in game as an exposed ledge over the abyss."
      }
    ],
    "refs": [
      "sai references: Abyss Riot 00-11 (towers, library, B door)",
      "wiki map markers: 2 breakable doors, 4 ascenders",
      "independent review Dec 21 (15 reference images): review/abyss_findings.json"
    ],
    "open": [
      "Exact footprints and heights of A Tower and B Tower upper perches. Settle with an in-game screenshot from the rope top looking down, or a top-down at height.",
      "Whether the black strip x63-66, z39-78 in mid is a void gap or a solid building. Settle with a mid screenshot from Mid Catwalk looking west.",
      "Which perimeter segments have parapets vs open edges (A Bridge, B Danger, both spawns, Mid Top). Settle with in-game screenshots at each edge.",
      "Which door Riot 05 shows. The wiki marks breakable doors at (88,55.4) and (70.3,62.5), and Riot 05's door is on the B side with a rope in front, so it may be a different, non-breakable door.",
      "The library walkway's footprint and the B Nest height."
    ],
    "decks": [
      {
        "name": "Mid Library upper walkway",
        "rect": [54.6, 45.5, 57.2, 60.4],
        "y": 3.0,
        "t": 0.4,
        "conf": "low",
        "note": "Riot 04 shows an upper wooden walkway along one wall of the library and Riot 08 a stair with a railing beside a wall. Placed along the corridor's west wall (x 54.5 on the minimap), ending at the stepped outline at z 60.5 (possibly the stair). Footprint and height are guesses. Raised from 2.0 to 3.0 (Dec 26 check): at 2.0 the slab left 1.6 m under it, less than a standing player, over a corridor players walk along"
      }
    ],
    "boxes": [
      {
        "name": "B Site long planter box",
        "c": [8.7, 53.6],
        "w": 4.0,
        "d": 11.8,
        "h": 1.3,
        "kind": "box",
        "conf": "medium",
        "note": "outline traced on the minimap at x 6.7-10.7, z 47.7-59.5; Riot 06 shows a long glass-sided box about 1.2-1.4 m tall"
      },
      {
        "name": "B Site crate (west)",
        "c": [22.8, 49.0],
        "w": 1.9,
        "d": 1.9,
        "rot": 45,
        "h": 1.6,
        "kind": "crate",
        "conf": "medium",
        "note": "rotated square traced on the minimap; Riot 03: two staggered crates, the rear one taller (heights estimated)"
      },
      {
        "name": "B Site crate (east)",
        "c": [24.9, 49.8],
        "w": 1.9,
        "d": 1.9,
        "rot": 45,
        "h": 1.2,
        "kind": "crate",
        "conf": "medium",
        "note": "rotated square traced on the minimap; Riot 03 (height estimated)"
      },
      {
        "name": "B Site cabinet",
        "c": [11.55, 50.65],
        "w": 1.7,
        "d": 1.9,
        "h": 1.6,
        "kind": "box",
        "conf": "low",
        "note": "square traced on the minimap at x 10.7-12.4, z 49.7-51.6; tall metal cabinet in Riot 03 (height estimated)"
      },
      {
        "name": "B Site barrel",
        "c": [13.0, 50.0],
        "w": 0.9,
        "d": 0.9,
        "h": 0.9,
        "kind": "barrel",
        "conf": "medium",
        "note": "circle on the minimap; green barrels in Riot 03"
      },
      {
        "name": "B Site barrel",
        "c": [13.0, 51.0],
        "w": 0.9,
        "d": 0.9,
        "h": 0.9,
        "kind": "barrel",
        "conf": "medium",
        "note": "circle on the minimap; green barrels in Riot 03"
      },
      {
        "name": "B Site low box",
        "c": [12.65, 52.55],
        "w": 3.9,
        "d": 1.9,
        "h": 1.0,
        "kind": "box",
        "conf": "low",
        "note": "rect traced on the minimap at x 10.7-14.6, z 51.6-53.5 (height estimated)"
      },
      {
        "name": "A Site box (west)",
        "c": [106.3, 55.6],
        "w": 4.0,
        "d": 1.7,
        "h": 1.2,
        "kind": "box",
        "conf": "low",
        "note": "rect traced on the minimap at x 104.3-108.3, z 54.75-56.45 (height estimated)"
      },
      {
        "name": "A Site box (step)",
        "c": [107.3, 56.95],
        "w": 2.0,
        "d": 0.95,
        "h": 0.6,
        "kind": "box",
        "conf": "low",
        "note": "small rect traced on the minimap at x 106.3-108.3, z 56.45-57.4 (height estimated)"
      },
      {
        "name": "A Site box (tall)",
        "c": [109.3, 56.6],
        "w": 2.0,
        "d": 3.75,
        "h": 1.8,
        "kind": "box",
        "conf": "low",
        "note": "rect traced on the minimap at x 108.3-110.3, z 54.75-58.5 against the central block (height estimated)"
      }
    ],
    "voids": [
      [63.2, 56, 66.2, 78]
    ],
    "rim": {
      "h": 1.0,
      "conf": "low",
      "note": "outer edge is a cliff with low parapets or nothing (Riot 01, 03, 09, 11); 1 m parapet drawn everywhere"
    },
    "remove": [
      [21.0, 47.5, 26.6, 51.6],
      [10.5, 49.4, 14.9, 53.8],
      [104.0, 54.5, 110.6, 58.8],
      [54.4, 60.3, 58.4, 64.9]
    ],
    "stairs": [
      {
        "rect": [54.6, 60.4, 57.2, 64.6],
        "up": "n",
        "y0": 0.0,
        "y1": 3.0,
        "conf": "low",
        "note": "stepped outline against the library west wall on the minimap (x 54.5-58.2, z 60.5-64.7) read as the internal stair of Riot 08, climbing to the walkway deck; height estimated"
      },
      {
        "rect": [22.6, 87.2, 26.5, 91.5],
        "up": "n",
        "y0": 0.0,
        "y1": 2.0,
        "conf": "low",
        "note": "guessed access from B Lobby up to B Nest (the corridor south of the nest); replaces the callout blend that made a slanted ramp here"
      }
    ],
    "zones": [
      {
        "name": "B Main corridor",
        "rect": [2.0, 74.0, 28.0, 81.55],
        "y": 0.0,
        "conf": "medium",
        "note": "corridor outline on the minimap; without it the B Nest value (2.0) blends a slope into the corridor"
      },
      {
        "name": "B Nest platform",
        "rect": [9.3, 81.55, 26.85, 87.2],
        "y": 2.0,
        "conf": "low",
        "note": "room outline traced on the minimap (x 9.4-27, z 81.6-87); height kept from the earlier estimate, not verified"
      }
    ]
  }
};
