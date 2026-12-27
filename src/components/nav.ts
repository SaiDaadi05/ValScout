import type { FilterKey } from "@/lib/filters";

export interface NavPage {
  href: string;
  title: string;
  /** what the page fills: a fixed screen drawn from one map's rounds, a page that scrolls, or everything between the bars */
  screen: "map" | "scroll" | "whole";
  /** filters this page responds to. Map pages use the quick filters in the bottom bar instead. */
  filters: readonly FilterKey[];
  /** page shows one map at a time, so "All maps" is not offered */
  singleMap?: boolean;
  /** the attack or defend switch changes what this page shows */
  sides?: boolean;
  /** map pages: the quick filters at the bottom apply */
  quick?: boolean;
  /** opened from another page instead of the top bar */
  parent?: string;
  /** questions the Coach AI panel suggests on this page */
  prompts: (them: string, map: string) => string[];
}

export interface NavSection {
  key: string;
  label: string;
  pages: NavPage[];
}

const ROUND_FILTERS = ["side", "buys", "obuys", "situation", "result", "half"] as const;
const MATCH_FILTERS = ["recent", "event"] as const;

/** The four steps of match prep, in the order staff work through them, and the Operator, which has a say in all of them. */
export const SECTIONS: NavSection[] = [
  {
    key: "scout",
    label: "Scout",
    pages: [
      {
        href: "/overview",
        title: "Overview",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`What are the three things to know about ${t} on ${m}?`, `What changed in ${t}'s recent maps?`],
      },
      {
        href: "/veto",
        title: "Map veto",
        screen: "scroll",
        filters: [...MATCH_FILTERS],
        prompts: (t) => [`What should we ban first against ${t}?`, "Which map is our best pick?", `What changed in ${t}'s recent maps?`],
      },
      {
        href: "/opponent",
        title: "Opponent",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t) => [`What is the most exploitable habit of ${t}?`, "Where are they below league average?"],
      },
      {
        href: "/opponent/metrics",
        title: "Every metric",
        screen: "scroll",
        filters: [],
        parent: "/opponent",
        prompts: (t) => [`What is the most exploitable habit of ${t}?`, "Where are they below league average?"],
      },
      {
        href: "/players",
        title: "Players",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t) => [`Which ${t} player should we target on pistol rounds?`, "Who takes their opening duels?"],
      },
      {
        href: "/players/stats",
        title: "Player stats",
        screen: "scroll",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS],
        parent: "/players",
        prompts: (t) => [`Which ${t} player should we target on pistol rounds?`, "Who takes their opening duels?"],
      },
      {
        href: "/teams",
        title: "Teams",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`How do we compare with ${t} on ${m}?`],
      },
    ],
  },
  {
    key: "read",
    label: "Read",
    pages: [
      {
        href: "/tells",
        title: "Tells",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`If ${t} win the opening duel on ${m}, where do they go?`, `How do ${t} rotate on ${m} defense?`],
      },
      {
        href: "/tells/patterns",
        title: "Every pattern",
        screen: "scroll",
        filters: ["map", "side"],
        singleMap: true,
        parent: "/tells",
        prompts: (t, m) => [`If ${t} win the opening duel on ${m}, where do they go?`, `How do ${t} react after a failed hit?`],
      },
      {
        href: "/utility",
        title: "Utility",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t) => [`Which ${t} utility should we bait out first?`, "When do they use their ultimates on retakes?"],
      },
      {
        href: "/utility/league",
        title: "Against the league",
        screen: "scroll",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
        parent: "/utility",
        prompts: (t) => [`Which ${t} utility should we bait out first?`, "When do they use their ultimates on retakes?"],
      },
      {
        href: "/ability",
        title: "Ability",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`Which ability do ${t} use most on ${m}?`],
      },
      {
        href: "/fights",
        title: "Fights",
        screen: "scroll",
        singleMap: true,
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
        prompts: (t, m) => [`How do ${t} set up on ${m} defense?`, `Draw a counter to their most common ${m} attack.`, "Where do they take first contact?"],
      },
      {
        href: "/economy",
        title: "Economy",
        screen: "scroll",
        filters: ["map", "side", "obuys", "half", ...MATCH_FILTERS],
        prompts: (t) => [`Should we force after losing pistol against ${t}?`, "How do they play their bonus rounds?"],
      },
    ],
  },
  {
    key: "follow",
    label: "Follow",
    pages: [
      {
        href: "/tree",
        title: "Tree",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`Where do ${t} plant after winning the first fight on ${m}?`],
      },
      {
        href: "/explorer",
        title: "Explorer",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t) => [`How do ${t} react after a failed hit?`, `What do ${t} do a player up?`],
      },
      {
        href: "/endings",
        title: "Two endings",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`How do ${t}'s rounds on ${m} differ by where they plant?`],
      },
      {
        href: "/round",
        title: "Round",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        prompts: (t) => [`How do ${t} use their economy after a lost round?`],
      },
    ],
  },
  {
    key: "answer",
    label: "Answer",
    pages: [
      {
        href: "/war-room",
        title: "War room",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`Draw a counter to ${t}'s most common ${m} attack.`],
      },
      {
        href: "/counters",
        title: "Counters",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`Draw a counter to ${t}'s most common ${m} attack.`, `How do we attack ${t} on ${m}?`],
      },
      {
        href: "/call-sheet",
        title: "Call sheet",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`What should our players call against ${t} on ${m}?`],
      },
      {
        href: "/coach",
        title: "Board",
        screen: "map",
        singleMap: true,
        filters: ["map"],
        prompts: (t, m) => [`Draw a retake for B on ${m} against ${t}.`, `Plan our pistol round on ${m}.`],
      },
      {
        href: "/brief",
        title: "Match brief",
        screen: "map",
        filters: ["map"],
        singleMap: true,
        prompts: () => ["Summarize this brief in five bullet points for the players."],
      },
      {
        href: "/brief/matchup",
        title: "Matchup on all maps",
        screen: "scroll",
        filters: [],
        parent: "/brief",
        prompts: () => ["Summarize this matchup in five bullet points for the players."],
      },
    ],
  },
  {
    key: "operator",
    label: "Operator",
    pages: [
      {
        href: "/operator/map",
        title: "Map",
        screen: "whole",
        filters: ["map"],
        singleMap: true,
        prompts: (t, m) => [`How do we beat the Operator on ${m}?`, `Where does the Operator of ${t} stand on ${m} defense?`],
      },
      {
        href: "/operator",
        title: "Report",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        prompts: (t, m) => [`How do we beat the Operator on ${m}?`, `Does ${t} buy the OP on low buys?`],
      },
    ],
  },
];

export const PAGES = SECTIONS.flatMap((s) => s.pages.map((p) => ({ ...p, section: s })));

/** The page an address belongs to: the exact one, else the closest page above it. */
export function pageFor(path: string) {
  return PAGES.find((p) => path === p.href) ?? PAGES.find((p) => path.startsWith(p.href + "/")) ?? PAGES[0];
}
