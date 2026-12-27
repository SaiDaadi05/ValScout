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
      "y": 0.5,
      "conf": "low",
      "note": "on the site floor, same level as A Site: 0.2 made the whole site one long slope (Dec 26 check). A water channel ~0.3 m below the site is reported but its outline is not known, so it is not drawn"
    },
    "A Bridge": {
      "y": 1.0,
      "conf": "low",
      "note": "ground under the bridge: the spawn-to-A Ramp passage (x 99-106.6) at spawn level; the walkway itself is the A Bridge deck"
    },
    "A Ramp": {
      "y": 1.0,
      "conf": "low",
      "note": "slope from the spawn passage (1.0) down to A Site (0.5); value estimated"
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
      "y": 3.5,
      "conf": "low",
      "note": "Nest room (x 55.6-63.8, z 26.6-36.8 on the minimap) above Mid Top behind a ledge line at z 36.8 with stepped boxes in front of it; it opens east into the corridor that becomes A Bridge over the spawn passage. Absolute value estimated (about 2.5 m above Mid Top)."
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
    "simplify": true,
    "doors": [
      {
        "type": "auto",
        "name": "Mid one-way door",
        "a": [81.3, 78.1],
        "b": [81.3, 81.9],
        "h": 3.0,
        "conf": "medium"
      }
    ],
    "links": [
      {
        "type": "rope",
        "name": "Ascender",
        "a": [105.7, 30.5],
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
        "name": "Halls corridor below the steps",
        "rect": [85.0, 84.0, 92.5, 90.5],
        "y": 0.0,
        "conf": "low",
        "note": "the narrow corridor from Mid Bottom up to the Mid Hall steps stays at the Mid Bottom level (Dec 26 check)"
      },
      {
        "name": "Defender Spawn room",
        "rect": [56.0, 4.0, 107.0, 25.9],
        "y": 1.5,
        "conf": "low",
        "note": "one room on the minimap; without it the Mid Nest value blended across the west half of spawn"
      },
      {
        "name": "Spawn to A Ramp passage (under A Bridge)",
        "rect": [95.5, 25.9, 106.7, 41.0],
        "y": 1.0,
        "conf": "low",
        "note": "passage x 99-106.6 between spawn and A Ramp; runs under the bridge; set 0.5 m below spawn so the bridge has headroom (estimate)"
      },
      {
        "name": "Mid Nest room",
        "rect": [55.6, 26.6, 63.8, 36.8],
        "y": 3.5,
        "conf": "low",
        "note": "room traced on the minimap; ledge line at z 36.8 toward Mid Top"
      },
      {
        "name": "Nest doorway",
        "rect": [63.7, 27.6, 64.9, 31.0],
        "y": 3.5,
        "conf": "low",
        "note": "gap in the thin wall at x 63.8-64.9 on the minimap"
      },
      {
        "name": "Nest corridor (west)",
        "rect": [64.8, 26.5, 75.6, 35.2],
        "y": 3.5,
        "conf": "low",
        "note": "corridor traced on the minimap"
      },
      {
        "name": "Nest corridor (east, to A Bridge)",
        "rect": [75.6, 30.3, 99.0, 35.2],
        "y": 3.5,
        "conf": "low",
        "note": "corridor traced on the minimap, continuous with the bridge deck"
      },
      {
        "name": "Mid Top under the Nest",
        "rect": [51.5, 36.8, 67.5, 45.0],
        "y": 1.0,
        "conf": "low",
        "note": "keeps Mid Top flat up to the Nest ledge (the callout blend otherwise ramps it)"
      },
      {
        "name": "Pyramid water channel",
        "rect": [114.1, 64.8, 120.1, 66.7],
        "y": 0.2,
        "conf": "low",
        "note": "double line between the two pyramid squares on the minimap; shallow channel in Riot 02 / ATTS (depth estimated)"
      }
    ],
    "stairs": [
      {
        "rect": [86, 80, 91, 84],
        "up": "n",
        "y0": 0.0,
        "y1": 0.5,
        "conf": "low",
        "note": "Review: Halls: steps up inside Mid Hall; position guessed. Rise set to the Mid Hall floor (0.5) with the corridor below them at 0 (zone): it was a 1 m flight inside a level 0.5 corridor, a bump up and back down (Dec 26 check)"
      },
      {
        "rect": [75.6, 25.9, 83.6, 30.3],
        "up": "s",
        "y0": 1.5,
        "y1": 3.5,
        "conf": "low",
        "note": "the only opening between spawn and the Nest corridor on the minimap (x 75.5-83.7); stair position inferred, not seen"
      },
      {
        "rect": [99.0, 24.6, 106.6, 25.9],
        "up": "n",
        "y0": 1.0,
        "y1": 1.5,
        "conf": "low",
        "note": "short step from the spawn room down into the passage under A Bridge (estimate)"
      }
    ],
    "decks": [
      {
        "name": "A Bridge",
        "rect": [99.0, 30.6, 106.6, 35.3],
        "y": 3.5,
        "t": 0.4,
        "conf": "low",
        "note": "railing lines on the minimap at z 30.6 / 35.3 from x 101 to the outer wall (106.6) cross the spawn passage: a walkway over it, continuous with the Nest corridor. Height estimated (about 2.1 m clear over the passage)."
      }
    ],
    "boxes": [
      {
        "name": "Nest corridor crates",
        "c": [74.55, 28.35],
        "w": 2.1,
        "d": 2.9,
        "h": 1.2,
        "kind": "crate",
        "conf": "low",
        "note": "outline traced on the minimap at x 73.5-75.6, z 26.9-29.8 in the corridor beside the spawn stair; height estimated"
      },
      {
        "name": "Pyramid west plinth",
        "c": [110.1, 65.8],
        "w": 8.0,
        "d": 7.8,
        "h": 0.4,
        "kind": "box",
        "conf": "medium",
        "note": "square traced on the minimap; the pyramid stands on a low square base ringed by water (Riot 02, ValoGuessr ATTS); base height estimated"
      },
      {
        "name": "Pyramid west",
        "c": [110.1, 65.8],
        "w": 5.0,
        "d": 5.0,
        "h": 1.4,
        "y0": 0.4,
        "kind": "machine",
        "conf": "low",
        "note": "lower tier of the tapered pyramid (Riot 02, ATTS); drawn as three stepped tiers, about 3.8 m in all (estimated)"
      },
      {
        "name": "Pyramid west (middle)",
        "c": [110.1, 65.8],
        "w": 4.0,
        "d": 4.0,
        "h": 1.2,
        "y0": 1.8,
        "kind": "machine",
        "conf": "low"
      },
      {
        "name": "Pyramid west (top)",
        "c": [110.1, 65.8],
        "w": 2.8,
        "d": 2.8,
        "h": 1.0,
        "y0": 3.0,
        "kind": "machine",
        "conf": "low"
      },
      {
        "name": "Pyramid east plinth",
        "c": [124.1, 65.8],
        "w": 8.0,
        "d": 7.8,
        "h": 0.4,
        "kind": "box",
        "conf": "medium",
        "note": "square traced on the minimap; the pyramid stands on a low square base ringed by water (Riot 02, ValoGuessr ATTS); base height estimated"
      },
      {
        "name": "Pyramid east",
        "c": [124.1, 65.8],
        "w": 5.0,
        "d": 5.0,
        "h": 1.4,
        "y0": 0.4,
        "kind": "machine",
        "conf": "low",
        "note": "lower tier of the tapered pyramid (Riot 02, ATTS); drawn as three stepped tiers, about 3.8 m in all (estimated)"
      },
      {
        "name": "Pyramid east (middle)",
        "c": [124.1, 65.8],
        "w": 4.0,
        "d": 4.0,
        "h": 1.2,
        "y0": 1.8,
        "kind": "machine",
        "conf": "low"
      },
      {
        "name": "Pyramid east (top)",
        "c": [124.1, 65.8],
        "w": 2.8,
        "d": 2.8,
        "h": 1.0,
        "y0": 3.0,
        "kind": "machine",
        "conf": "low"
      },
      {
        "name": "A Ramp long block",
        "c": [107.4, 51.85],
        "w": 7.6,
        "d": 2.8,
        "rot": 135,
        "h": 1.0,
        "kind": "box",
        "conf": "low",
        "note": "rotated rectangle traced on the minimap (corners about (109.1,48.2), (111.2,50.1), (105.7,55.5), (103.7,53.6)); what it is and its height are not shown in the references (estimate)"
      }
    ],
    "anchors": {
      "A Lobby": [93.0, 117.0]
    },
    "remove": [
      [64.0, 34.5, 106.7, 36.0],
      [99.5, 29.9, 106.7, 31.2],
      [73.3, 26.7, 75.8, 30.0],
      [105.8, 61.6, 114.4, 70.0],
      [119.8, 61.6, 128.4, 70.0],
      [103.4, 47.8, 111.5, 55.9]
    ]
  }
};
