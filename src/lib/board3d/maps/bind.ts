/**
 * Bind: reconstruction data for the 3D board. Positions are scene meters on the processed
 * minimap (x right, z down, origin top-left), the same frame as the 2D board. conf: high = traced on the
 * minimap or placed from the wiki map markers; medium = read off reference screenshots; low = estimated.
 * Floor heights are not measured in game. Wall heights (wallTops) are measured from gameplay video: the skyline
 * above each wall, seen from camera spots read off the in-game minimap (conf medium = 5+ frames agree, low = 3-4).
 * No roofs: the top stays open so the board can be read from above.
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
      "note": "corridor from defender spawn; the tower itself is the 3 m zone in detail"
    },
    "A Lamps": {
      "y": 0.0,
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
        "name": "A Site floor at the foot of the Tower ramp",
        "rect": [117.5, 45.6, 131.0, 52.0],
        "y": 0.0,
        "conf": "medium",
        "note": "the ramp starts from the site floor: the A Tower corridor height was bleeding 0.6 m into the site here (Dec 26 check)"
      },
      {
        "name": "A Short platform",
        "rect": [110.0, 93.6, 114.6, 99.6],
        "y": 1.2,
        "conf": "low",
        "note": "the narrow strip right of the lobby stairs is a flat platform at A Short height out to the wall, not a second flight (sai, Dec 23)"
      },
      {
        "name": "B Link",
        "rect": [48.0, 96.9, 62.0, 104.4],
        "y": 0.45,
        "conf": "low",
        "note": "a little above the spawn corridor: three low steps up from it (sai, Dec 23)"
      },
      {
        "name": "Hookah floor",
        "rect": [
          41.6,
          62.8,
          49.8,
          83.7
        ],
        "y": 0.6,
        "conf": "medium",
        "note": "Video 3 (41 s outside, 137-140 s inside): sill about eye height from B site and waist height inside, so the floor is ~0.6 m up. The way down to B Short at z 73-77 is not shown."
      },
      {
        "name": "A Tower",
        "rect": [112.0, 33.0, 131.0, 41.0],
        "y": 2.5,
        "conf": "medium",
        "note": "Video 1 69 s, video 2 55-72 s: the tower is a small walled room on a raised floor, entered by the ramp from the site or the corridor from defender spawn (sai, Dec 22). Height about 2.5 m, estimated."
      },
      {
        "name": "A Tower platform",
        "rect": [125.2, 41.0, 131.0, 44.8],
        "y": 1.5,
        "conf": "low",
        "note": "ledge at about half the wall's height on the right of the funnel: players step out of the tower onto it and stay above the site (sai, Dec 22). Extent and height estimated."
      },
      {
        "name": "Lobby-Short corridor",
        "rect": [94.0, 86.4, 113.6, 93.6],
        "y": 1.2,
        "conf": "low",
        "note": "top of the stairs from A Lobby; the floor at the cubby is above the lobby (video 2, 7-20 s). Height estimated."
      }
    ],
    "stairs": [
      {
        "rect": [117.5, 41.0, 128.0, 45.6],
        "up": "n",
        "y0": 0.0,
        "y1": 2.5,
        "ramp": true,
        "conf": "medium",
        "note": "A Tower ramp: the funnel from the site rises as one flat ramp to the tower door, no steps (video 2, 62-68 s; sai, Dec 22)"
      },
      {
        "rect": [107.0, 33.0, 112.0, 38.6],
        "up": "e",
        "y0": 1.0,
        "y1": 2.5,
        "ramp": true,
        "conf": "low",
        "note": "Tower from the defender-spawn corridor (video 2, 44-57 s); where the corridor climbs is estimated"
      },
      {
        "rect": [104.0, 93.6, 110.0, 100.2],
        "up": "n",
        "y0": 0.0,
        "y1": 1.2,
        "conf": "medium",
        "note": "Lobby to A Short: stairs up from the lobby, then left, then right into A Short (video 2, 7-20 s; sai, Dec 22)"
      },
      {
        "rect": [84.0, 86.4, 94.0, 93.6],
        "up": "e",
        "y0": 0.0,
        "y1": 1.2,
        "ramp": true,
        "conf": "low",
        "note": "corridor eases down west toward A Link (video 2, 21-24 s, no steps seen)"
      },
      {
        "rect": [93.5, 77.0, 101.6, 86.4],
        "up": "s",
        "y0": 0.0,
        "y1": 1.2,
        "ramp": true,
        "conf": "low",
        "note": "A Short eases down north toward the site: the small level change past the cubby (estimated)"
      },
      {
        "rect": [62.0, 98.3, 64.4, 104.2],
        "up": "w",
        "y0": 0.0,
        "y1": 0.45,
        "conf": "low",
        "note": "three low steps up from the spawn corridor into B Link (sai, Dec 23)"
      },
      {
        "rect": [50.0, 72.6, 65.0, 89.5],
        "up": "n",
        "y0": 0.0,
        "y1": 1.0,
        "ramp": true,
        "conf": "low",
        "note": "B Short rises smoothly up to the B Window (Hookah) floor (sai, Dec 23); top meets the Hookah floor at 1.0 (was 0.6, left a 0.4 m lip, Dec 26 check)"
      },
      {
        "rect": [54.6, 90.0, 60.6, 96.9],
        "up": "s",
        "y0": 0.0,
        "y1": 0.45,
        "ramp": true,
        "conf": "low",
        "note": "B Short eases up into B Link (estimated)"
      }
    ],
    "walls": [
      {
        "name": "A Tower south wall",
        "a": [113.5, 41.0],
        "b": [131.0, 41.0],
        "t": 0.4,
        "h": 1.6,
        "openings": [
          { "s0": 7.8, "s1": 14.8, "top": 1.6 }
        ],
        "conf": "medium",
        "note": "tower front: the wall from the left runs all the way across at half height, with one plain rectangular opening at the top of the ramp that also leads out onto the side platform (sai, Dec 23)"
      },
      {
        "name": "A Tower west wall",
        "a": [113.5, 33.0],
        "b": [113.5, 41.0],
        "t": 0.4,
        "h": 3.2,
        "openings": [
          { "s0": 0.6, "s1": 3.8, "top": 2.6 }
        ],
        "conf": "low",
        "note": "tower room side toward the defender-spawn corridor, door where video 2 walks in (50-55 s)"
      },
      {
        "name": "B Link to B Short doorway",
        "a": [56.2, 97.4],
        "b": [61.2, 97.4],
        "t": 1.0,
        "h": 6.5,
        "openings": [
          { "s0": 0.5, "s1": 4.5, "top": 2.2 }
        ],
        "conf": "low",
        "note": "the gap from B Link into B Short is narrower than the open minimap gap, with a plain rectangular arch and a short piece in from each side (sai, Dec 23)"
      },
      {
        "name": "A Bath entrance arch",
        "a": [131.9, 85.5],
        "b": [136.1, 85.5],
        "t": 0.8,
        "h": 6.5,
        "openings": [
          { "s0": 0.5, "s1": 3.7, "top": 2.2 }
        ],
        "conf": "low",
        "note": "the short hallway from A Lobby into A Bath: a wall piece from each side and a plain arch over the narrow gap (minimap lines at z 85.5; sai, Dec 23)"
      },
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
        "h": 3.4,
        "openings": [
          {
            "s0": 2.5,
            "s1": 5.5,
            "top": 2.3,
            "sill": 1.0
          }
        ],
        "conf": "medium",
        "note": "Review: thick window line on the grid at x 43.6-47.6, z 62.6; a frame: solid wall with one square hole, sill ~1 m, top below the cutaway line so it reads as a box with a hole (video 3, 26-41 s and 138-140 s; sai, Dec 22)"
      }
    ],
    "boxes": [
      {"name": "A Lobby corner box", "c": [126.05, 94.8], "w": 2.1, "d": 2.1, "h": 1.8, "kind": "box", "conf": "low", "note": "L-shaped box in the wall corner: the shape is right, the arm toward the lobby is a step lower (sai, Dec 23)"},
      {"name": "A Lobby corner box step", "c": [125.55, 96.45], "w": 1.1, "d": 1.3, "h": 1.0, "kind": "box", "conf": "low"},
      {"name": "A Short recess platform", "c": [111.05, 87.25], "w": 7.1, "d": 1.9, "h": 1.6, "kind": "box", "conf": "low", "note": "the L-shaped recess above the lobby stairs: the long side is a platform at half height, the short side a quarter-height step up to it (sai, Dec 23; place and heights estimated)"},
      {"name": "A Short recess step", "c": [113.75, 89.1], "w": 1.7, "d": 1.8, "h": 0.8, "kind": "box", "conf": "low"},
      {"name": "B Fountain wall box", "c": [48.05, 110.7], "w": 1.9, "d": 2.2, "h": 2.6, "kind": "box", "conf": "low", "note": "plain box against the wall by the fountain, as tall as the cut wall top (sai, Dec 23)"},
      {"name": "B Fountain rim", "c": [36.75, 105.0], "w": 2.64, "d": 0.35, "rot": 90.0, "h": 0.5, "kind": "box", "conf": "low", "note": "fountain rebuilt: octagon rim at half the old height, a closed eight-point star inside, a small flower-shaped spout in the middle (sai, Dec 23)"},
      {"name": "B Fountain rim", "c": [35.89, 107.09], "w": 2.64, "d": 0.35, "rot": 135.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [33.8, 107.95], "w": 2.64, "d": 0.35, "rot": 180.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [31.71, 107.09], "w": 2.64, "d": 0.35, "rot": 225.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [30.85, 105.0], "w": 2.64, "d": 0.35, "rot": 270.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [31.71, 102.91], "w": 2.64, "d": 0.35, "rot": 315.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [33.8, 102.05], "w": 2.64, "d": 0.35, "rot": 0.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain rim", "c": [35.89, 102.91], "w": 2.64, "d": 0.35, "rot": 45.0, "h": 0.5, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [35.4, 105.0], "w": 3.5, "d": 0.3, "rot": 90.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [33.8, 106.6], "w": 3.5, "d": 0.3, "rot": 180.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [32.2, 105.0], "w": 3.5, "d": 0.3, "rot": 270.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [33.8, 103.4], "w": 3.5, "d": 0.3, "rot": 0.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [34.93, 106.13], "w": 3.5, "d": 0.3, "rot": 135.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [32.67, 106.13], "w": 3.5, "d": 0.3, "rot": 225.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [32.67, 103.87], "w": 3.5, "d": 0.3, "rot": 315.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain star", "c": [34.93, 103.87], "w": 3.5, "d": 0.3, "rot": 45.0, "h": 0.45, "kind": "box", "conf": "low"},
      {"name": "B Fountain spout", "c": [33.8, 105.0], "w": 0.7, "d": 0.7, "rot": 0, "h": 0.9, "kind": "pillar", "conf": "low"},
      {"name": "B Fountain spout", "c": [33.8, 105.0], "w": 0.7, "d": 0.7, "rot": 45, "h": 0.9, "kind": "pillar", "conf": "low"},
      {
        "name": "A Bath corner box",
        "c": [129.1, 68.3],
        "w": 2.0,
        "d": 2.2,
        "h": 1.8,
        "kind": "box",
        "conf": "low",
        "note": "a square box in the wall corner by the Bath exit, on the floor (sai, Dec 23: half of the old long box, no platform under it)"
      },
      {
        "name": "A Short box",
        "c": [100.05, 77.25],
        "w": 2.1,
        "d": 4.9,
        "h": 2.0,
        "kind": "box",
        "conf": "low",
        "note": "the box against the wall between A Short and A Cubby, flat on every side (sai, Dec 23)"
      },
      {
        "name": "A Short step box",
        "c": [100.05, 80.4],
        "w": 2.1,
        "d": 1.4,
        "h": 1.0,
        "kind": "box",
        "conf": "low",
        "note": "a smaller box at half the height in front of it, toward A Short, to jump up (sai, Dec 23)"
      },
      {
        "name": "A Link corner box",
        "c": [78.8, 86.9],
        "w": 1.4,
        "d": 1.4,
        "h": 0.9,
        "kind": "box",
        "conf": "low",
        "note": "a small low box tucked into the corner, in place of the round pillar on the minimap (sai, Dec 23)"
      },
      {
        "name": "B Garden exit box",
        "c": [26.7, 59.8],
        "w": 2.1,
        "d": 2.0,
        "h": 1.8,
        "kind": "box",
        "conf": "low",
        "note": "half the size of the minimap box (sai, Dec 23)"
      },
      {
        "name": "A truck",
        "c": [
          108.0,
          57.6
        ],
        "w": 8.4,
        "d": 2.7,
        "h": 2.6,
        "profile": [[0, 2.6], [0.5, 2.6], [0.75, 1.3], [1, 1.3]],
        "kind": "machine",
        "conf": "medium",
        "note": "small truck: tall flat cargo back (west half), slopes down over a quarter, low flat hood (east end) (video 2 73-74 s; sai, Dec 22)"
      },
      {
        "name": "A L-crate arm",
        "c": [
          118.65,
          55.6
        ],
        "w": 4.3,
        "d": 2.2,
        "h": 2.4,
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
        "note": "Review: stem of the L outline (x 116.5-118.7, z 56.7-60.7). Both legs of the L are the same height (sai, Dec 22)."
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
        "h": 1.4,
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
    "simplify": true,
    "solidTop": 6.5,
    "solid": [
      [117.3, 69.3, 120.3, 70.1],
      [124.2, 69.3, 130.6, 70.1],
      [130.3, 85.1, 132.6, 85.9],
      [135.4, 85.1, 141.2, 85.9],
      [138.3, 79.3, 141.4, 85.9],
      [54.2, 96.9, 56.9, 97.9],
      [60.5, 96.9, 63.2, 97.9]
    ],
    "walkable": [
      [125.2, 41.0, 131.0, 44.8]
    ],
    "remove": [
      [101.1, 58.4, 101.9, 59.2],
      [119.5, 44.4, 130.0, 45.8],
      [129.0, 50.3, 130.3, 51.6],
      [100.6, 51.4, 104.4, 53.0],
      [112.6, 32.8, 114.4, 38.9],
      [41.5, 62.0, 50.2, 63.5],
      [125.6, 66.6, 130.6, 70.2],
      [98.6, 74.3, 101.6, 80.3],
      [77.4, 85.8, 80.4, 89.1],
      [25.2, 58.4, 28.2, 63.2],
      [30.3, 101.5, 37.3, 108.5],
      [124.6, 93.4, 127.5, 97.4],
      [107.2, 86.0, 114.8, 90.2],
      [46.7, 109.4, 49.4, 112.1]
    ],
    "boxHeights": [
      { "at": [112.5, 67.4], "h": 0.6, "conf": "low" }
    ],
    "wallTops": [
      { "at": [64.4, 38.7], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [68.3, 38.7], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [103.5, 43.9], "h": 11.5, "r": 6, "conf": "medium" },
      { "at": [111.3, 43.9], "h": 10.0, "r": 6, "conf": "low" },
      { "at": [31.5, 44.8], "h": 10.0, "r": 6, "conf": "low" },
      { "at": [91.6, 44.8], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [99.6, 44.8], "h": 11.5, "r": 6, "conf": "medium" },
      { "at": [31.5, 48.7], "h": 10.0, "r": 6, "conf": "medium" },
      { "at": [91.6, 48.8], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [99.3, 50.3], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [16.3, 52.6], "h": 6.5, "r": 6, "conf": "medium" },
      { "at": [52.9, 53.3], "h": 11.0, "r": 6, "conf": "medium" },
      { "at": [98.6, 55.1], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [50.2, 56.6], "h": 11.0, "r": 6, "conf": "medium" },
      { "at": [102.9, 56.6], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [21.4, 58.8], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [95.7, 59.3], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [25.0, 60.0], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [49.9, 60.7], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [130.3, 61.4], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [25.4, 64.4], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [40.5, 64.4], "h": 7.5, "r": 6, "conf": "low" },
      { "at": [88.3, 64.5], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [130.2, 64.7], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [94.2, 67.9], "h": 11.5, "r": 6, "conf": "low" },
      { "at": [29.1, 68.1], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [113.1, 68.3], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [25.5, 68.7], "h": 11.0, "r": 6, "conf": "medium" },
      { "at": [130.9, 68.9], "h": 9.0, "r": 6, "conf": "medium" },
      { "at": [60.3, 70.6], "h": 5.0, "r": 6, "conf": "low" },
      { "at": [56.2, 71.7], "h": 5.0, "r": 6, "conf": "low" },
      { "at": [115.2, 72.2], "h": 11.0, "r": 6, "conf": "medium" },
      { "at": [94.2, 72.6], "h": 11.5, "r": 6, "conf": "medium" },
      { "at": [111.3, 73.5], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [123.0, 76.4], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [28.9, 76.8], "h": 12.0, "r": 6, "conf": "medium" },
      { "at": [139.0, 79.5], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [90.3, 80.0], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [20.7, 80.2], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [21.0, 83.9], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [65.5, 83.9], "h": 12.0, "r": 6, "conf": "medium" },
      { "at": [91.7, 84.0], "h": 12.0, "r": 6, "conf": "medium" },
      { "at": [138.9, 84.9], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [111.3, 86.1], "h": 8.0, "r": 6, "conf": "low" },
      { "at": [106.9, 87.1], "h": 8.0, "r": 6, "conf": "low" },
      { "at": [115.7, 87.7], "h": 8.0, "r": 6, "conf": "low" },
      { "at": [65.5, 87.8], "h": 12.0, "r": 6, "conf": "medium" },
      { "at": [140.7, 87.8], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [65.5, 91.7], "h": 12.0, "r": 6, "conf": "medium" },
      { "at": [115.7, 91.7], "h": 8.0, "r": 6, "conf": "low" },
      { "at": [140.3, 91.9], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [141.5, 92.5], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [128.0, 93.8], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [140.2, 95.7], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [65.1, 96.0], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [140.2, 98.6], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [123.0, 99.0], "h": 10.0, "r": 6, "conf": "low" },
      { "at": [115.4, 99.1], "h": 9.5, "r": 6, "conf": "low" },
      { "at": [44.9, 103.4], "h": 10.0, "r": 6, "conf": "low" },
      { "at": [25.2, 111.5], "h": 5.0, "r": 6, "conf": "low" },
      { "at": [29.0, 115.4], "h": 5.0, "r": 6, "conf": "low" },
      { "at": [48.9, 116.4], "h": 11.0, "r": 6, "conf": "low" },
      { "at": [52.6, 116.4], "h": 6.5, "r": 6, "conf": "low" },
      { "at": [67.2, 116.4], "h": 5.5, "r": 6, "conf": "low" },
      { "at": [33.0, 116.6], "h": 5.0, "r": 6, "conf": "medium" },
      { "at": [37.0, 116.6], "h": 5.0, "r": 6, "conf": "medium" },
      { "at": [88.7, 121.4], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [92.0, 122.0], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [76.6, 123.5], "h": 6.0, "r": 6, "conf": "low" },
      { "at": [79.7, 124.0], "h": 9.0, "r": 6, "conf": "low" },
      { "at": [82.7, 124.7], "h": 12.0, "r": 6, "conf": "low" },
      { "at": [99.6, 127.8], "h": 12.0, "r": 6, "conf": "low" }
    ]
  }
};
