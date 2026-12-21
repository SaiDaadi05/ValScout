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
      "note": "Riot 04/08: the library ground floor is level with the surrounding mid. The upper level is a walkway (see the decks entry), not the whole callout. Raising the whole callout\u2026"
    },
    "A Tower": {
      "y": 0.0,
      "conf": "low",
      "note": "On the grid, A Tower is a ground corridor (x88-98, z56-66) between the breakable door (x88) and A Site, with the ascender at its east end (98.4,62.6). The 'tower' is the upper\u2026"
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
    "panels": [
      {
        "type": "breakable",
        "name": "Breakable door",
        "a": [
          88.0,
          54.15
        ],
        "b": [
          88.0,
          56.65
        ],
        "h": 3.0,
        "conf": "medium"
      },
      {
        "type": "breakable",
        "name": "Breakable door",
        "a": [
          70.3,
          61.25
        ],
        "b": [
          70.3,
          63.75
        ],
        "h": 3.0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          98.4,
          62.6
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          68.0,
          55.9
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          42.5,
          76.5
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "rope",
        "name": "Ascender",
        "a": [
          59.9,
          104.4
        ],
        "h": 4.0,
        "conf": "high"
      },
      {
        "type": "drop",
        "name": "A Bridge edge (fall to death)",
        "a": [
          121.5,
          52
        ],
        "b": [
          121.5,
          70
        ],
        "conf": "low",
        "note": "Review: Riot 01/03: edges facing the abyss are open drops. A Bridge sits at the map's east edge on the grid."
      },
      {
        "type": "drop",
        "name": "B Danger edge (fall to death)",
        "a": [
          3,
          63
        ],
        "b": [
          3,
          74
        ],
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
        "rect": [
          57.5,
          52,
          60.5,
          66
        ],
        "y": 2.0,
        "t": 0.4,
        "conf": "low",
        "note": "Review: Riot 04 shows an upper wooden walkway along one wall of the library, and Riot 08 an internal stair. Footprint guessed along the library's west wall (x57-60) because the grid does not draw it. Verify with an in-game\u2026"
      }
    ],
    "boxes": [
      {
        "name": "B Site long planter box",
        "c": [
          8.8,
          53.5
        ],
        "w": 3.5,
        "d": 11.5,
        "rot": 0,
        "h": 1.3,
        "kind": "box",
        "conf": "low",
        "note": "Review: Grid outline at x7-11, z47.5-59.5. Riot 06 shows a long glass-sided box ~1.2-1.4 m tall (likely this one)."
      }
    ],
    "voids": [
      [
        63.2,
        56,
        66.2,
        78
      ]
    ],
    "rim": {
      "h": 1.0,
      "conf": "low",
      "note": "outer edge is a cliff with low parapets or nothing (Riot 01, 03, 09, 11); 1 m parapet drawn everywhere"
    }
  }
};
