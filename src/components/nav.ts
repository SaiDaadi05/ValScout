import type { FilterKey } from "@/lib/filters";

export interface NavPage {
  href: string;
  title: string;
  /** one line for the menu of its section */
  about?: string;
  /** what the page fills: a fixed screen drawn from one map's rounds, a page that scrolls, everything between the bars, as the pages of rounds do, or the dark stage of src/components/film */
  screen: "map" | "scroll" | "whole" | "rounds" | "film";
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
  /** its name where the bar is full */
  short?: string;
  about?: string;
  pages: NavPage[];
}

const ROUND_FILTERS = ["side", "buys", "obuys", "situation", "result", "half"] as const;
const MATCH_FILTERS = ["recent", "event"] as const;

/** The three questions about the opponent, what we answer, and the Operator, which has a say in all of them. */
export const SECTIONS: NavSection[] = [
  {
    key: "overview",
    label: "Opponent Overview",
    short: "Overview",
    about: "Who they are on this map, how they like to play it, and what changed",
    pages: [
      {
        href: "/overview",
        title: "Opponent Overview",
        about: "Every round on this map, split the way you want",
        screen: "rounds",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`What are the three things to know about ${t} on ${m}?`, `What changed in ${t}'s recent maps?`],
      },
      {
        href: "/teams",
        title: "Next to other teams",
        about: "Where they stand out in the league, and next to us",
        screen: "rounds",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/overview",
        prompts: (t, m) => [`How do we compare with ${t} on ${m}?`, "Where are they below league average?"],
      },
      {
        href: "/opponent/metrics",
        title: "Every metric",
        screen: "scroll",
        filters: [],
        parent: "/teams",
        prompts: (t) => [`What is the most exploitable habit of ${t}?`, "Where are they below league average?"],
      },
      {
        href: "/veto",
        title: "Map veto",
        about: "Which maps to ban, pick and expect",
        screen: "scroll",
        filters: [...MATCH_FILTERS],
        parent: "/overview",
        prompts: (t) => [`What should we ban first against ${t}?`, "Which map is our best pick?", `What changed in ${t}'s recent maps?`],
      },
      {
        href: "/players/stats",
        title: "Player Stats",
        about: "Who each of them is, and how to prepare for them",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/overview",
        prompts: (t) => [`Which ${t} player should we target on pistol rounds?`, "Who takes their opening duels?"],
      },
      {
        href: "/economy",
        title: "Economy",
        about: "What they buy next, with which guns, and how to use it",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/overview",
        prompts: (t) => [`Should we force after losing pistol against ${t}?`, "How do they play their bonus rounds?"],
      },
    ],
  },
  {
    key: "signs",
    label: "Early-Round Signs",
    short: "Signs",
    about: "What you can notice in the first 30 seconds, and what usually follows",
    pages: [
      {
        href: "/signs",
        title: "Early-Round Signs",
        about: "Pick a spot or an ability, and see what follows",
        screen: "rounds",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`What gives ${t} away early on ${m}?`, `How do ${t} rotate on ${m} defense?`],
      },
      {
        href: "/ability",
        title: "One ability",
        about: "When and where they use it, all round long",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        parent: "/signs",
        prompts: (t, m) => [`Which ability do ${t} use most on ${m}?`],
      },
      {
        href: "/utility",
        title: "Abilities together",
        about: "Which ability follows which",
        screen: "map",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        quick: true,
        parent: "/signs",
        prompts: (t) => [`Which ${t} utility should we bait out first?`, "When do they use their ultimates on retakes?"],
      },
      {
        href: "/utility/league",
        title: "Abilities in the league",
        about: "How much they use next to every other team",
        screen: "scroll",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
        parent: "/signs",
        prompts: (t) => [`Which ${t} utility should we bait out first?`, "When do they use their ultimates on retakes?"],
      },
      {
        href: "/tells/patterns",
        title: "Every pattern in words",
        about: "One long list, with the rounds behind each line",
        screen: "scroll",
        filters: ["map", "side"],
        singleMap: true,
        parent: "/signs",
        prompts: (t, m) => [`If ${t} win the opening duel on ${m}, where do they go?`, `How do ${t} react after a failed hit?`],
      },
    ],
  },
  {
    key: "mid-round",
    label: "Mid-Round Decisions",
    short: "Mid-round",
    about: "What they do once the first fight is over, and where the round ends",
    pages: [
      {
        href: "/mid-round",
        title: "Mid-Round Decisions",
        about: "Follow the rounds from the first fight to the finish",
        screen: "rounds",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`Where do ${t} plant after winning the first fight on ${m}?`, `What do ${t} do a player up?`],
      },
      {
        href: "/endings",
        title: "Same Start, Two Endings",
        about: "When rounds that start alike part, and what gives it away",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/mid-round",
        prompts: (t, m) => [`How do ${t}'s rounds on ${m} differ by where they plant?`],
      },
      {
        href: "/round",
        title: "Map Video",
        about: "One round second by second, or two next to each other",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/mid-round",
        prompts: (t) => [`How do ${t} use their economy after a lost round?`],
      },
      {
        href: "/fights",
        title: "Fights",
        about: "Where they fight, who starts it, and what happens after",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        parent: "/mid-round",
        prompts: (t, m) => [`How do ${t} set up on ${m} defense?`, `Draw a counter to their most common ${m} attack.`, "Where do they take first contact?"],
      },
    ],
  },
  {
    key: "answer",
    label: "Answer",
    pages: [
      {
        href: "/answer",
        title: "Answer",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`What should we prepare first for ${t} on ${m}?`, `Which of our calls against ${t} are still open?`],
      },
      {
        href: "/war-room",
        title: "War Room",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`Draw a counter to ${t}'s most common ${m} attack.`],
      },
      {
        href: "/counters",
        title: "Counters",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
        prompts: (t, m) => [`Draw a counter to ${t}'s most common ${m} attack.`, `How do we attack ${t} on ${m}?`],
      },
      {
        href: "/call-sheet",
        title: "Call Sheet",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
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
        title: "Match Brief",
        screen: "film",
        filters: ["map", "side"],
        singleMap: true,
        sides: true,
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

/** The pages behind the first one of a section, for its menu. Sections with several main pages show those in the top bar instead. */
export const deeper = (s: NavSection) => (s.pages.filter((p) => !p.parent).length === 1 ? s.pages.filter((p) => p.parent === s.pages[0].href) : []);

/** The page an address belongs to: the exact one, else the closest page above it. */
export function pageFor(path: string) {
  return PAGES.find((p) => path === p.href) ?? PAGES.find((p) => path.startsWith(p.href + "/")) ?? PAGES[0];
}
