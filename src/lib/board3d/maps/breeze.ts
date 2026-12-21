/**
 * Breeze: reconstruction data for the 3D board. Positions are scene meters on the processed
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
    "A Lobby": {
      "y": 0.0,
      "conf": "low",
      "note": "dot misplaced (see remove_or_fix)"
    },
    "A Shop": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 14 flat sand"
    },
    "A Site": {
      "y": 0.5,
      "conf": "low",
      "note": "Riot 02 site slightly above the pyramid channel"
    },
    "A Pyramids": {
      "y": 0.2,
      "conf": "low",
      "note": "water channel ~0.3 m below site; use a zone for the channel only"
    },
    "A Bridge": {
      "y": 3.0,
      "conf": "low",
      "note": "Riot 02 railed walkway on the defender side; should be a deck, not a callout blend"
    },
    "A Ramp": {
      "y": 1.5,
      "conf": "low",
      "note": "slope between defender spawn and A site"
    },
    "Defender Spawn": {
      "y": 1.5,
      "conf": "low",
      "note": "unchanged"
    },
    "Mid Wood Doors": {
      "y": 0.5,
      "conf": "low"
    },
    "Mid Hall": {
      "y": 0.5,
      "conf": "low",
      "note": "Halls: ~1 m steps inside; average"
    },
    "Mid Top": {
      "y": 1.0,
      "conf": "low",
      "note": "Riot 08: steps down from the pillar level"
    },
    "Mid Pillar": {
      "y": 1.0,
      "conf": "low",
      "note": "Riot 08"
    },
    "Mid Nest": {
      "y": 2.0,
      "conf": "low",
      "note": "unchanged; no clear reference"
    },
    "Mid Bottom": {
      "y": 0.0,
      "conf": "low"
    },
    "Mid Cannon": {
      "y": 0.0,
      "conf": "low"
    },
    "Defender Side Arches": {
      "y": 1.5,
      "conf": "low",
      "note": "Riot 05/07 stairs up ~1-1.5 m"
    },
    "B Tunnel": {
      "y": 0.5,
      "conf": "low",
      "note": "Riot 10 flat"
    },
    "B Elbow": {
      "y": 0.0,
      "conf": "low"
    },
    "B Main": {
      "y": 0.0,
      "conf": "low"
    },
    "B Window": {
      "y": 0.0,
      "conf": "low"
    },
    "B Site": {
      "y": 0.0,
      "conf": "low",
      "note": "Riot 03 flat sand"
    },
    "B Wall": {
      "y": 0.0,
      "conf": "low"
    },
    "Back": {
      "y": 0.0,
      "conf": "low"
    }
  },
  "detail": {
    "doors": [
      {
        "type": "auto",
        "name": "Mid one-way door",
        "a": [
          81.3,
          78.1
        ],
        "b": [
          81.3,
          81.9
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
          105.7,
          30.5
        ],
        "h": 4.0,
        "conf": "high"
      }
    ],
    "refs": [
      "sai references: Breeze Riot 00-17 and 18 ValoGuessr screenshots (Halls, Jail door, Witch door, Arches)",
      "wiki map markers: ascender, automatic door",
      "independent review Dec 21 (36 reference images): review/breeze_findings.json"
    ],
    "open": [
      "A Bridge: exact span and what passes underneath (needs a screenshot from A Ramp looking at the bridge)",
      "A cave: no reference image shows its geometry (Gem close-up only)",
      "Mid Nest height and how it is reached",
      "B Elbow slope and the Mid Pillar upper/lower split: only one image each"
    ],
    "zones": [
      {
        "name": "Pyramid water channel",
        "rect": [
          106,
          64,
          128,
          68
        ],
        "y": 0.0,
        "conf": "low",
        "note": "Review: Riot 02/Titties: shallow channel between the two pyramid squares on the grid (bar at z 65-67)"
      }
    ],
    "stairs": [
      {
        "rect": [
          86,
          80,
          91,
          84
        ],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "conf": "low",
        "note": "Review: Halls: 5 steps up inside Mid Hall; position guessed"
      }
    ],
    "decks": [
      {
        "name": "A Bridge",
        "rect": [
          98,
          31,
          107,
          35
        ],
        "y": 3.0,
        "t": 0.5,
        "conf": "low",
        "note": "Review: double lines on the grid at z 31/35 x 98-107 + rope at (105.7,30.5) + Riot 02 railed walkway; whether a walkable floor runs underneath must be confirmed"
      }
    ],
    "boxes": [
      {
        "name": "Pyramid west",
        "c": [
          110,
          66
        ],
        "w": 4.5,
        "d": 4.5,
        "h": 3.0,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: grid square (106-114,62-70) + Riot 02"
      },
      {
        "name": "Pyramid east",
        "c": [
          124,
          66
        ],
        "w": 4.5,
        "d": 4.5,
        "h": 3.0,
        "kind": "machine",
        "conf": "medium",
        "note": "Review: grid square (120-128,62-70) + Riot 02"
      }
    ],
    "anchors": {
      "A Lobby": [
        93.0,
        117.0
      ]
    }
  }
};
