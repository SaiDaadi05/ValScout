import type { FilterKey } from "@/lib/filters";

export interface NavPage {
  href: string;
  title: string;
  /** short label and icon for the side rail */
  short?: string;
  icon: string;
  /** filters this page responds to */
  filters: readonly FilterKey[];
  /** page shows one map at a time, so "All maps" is not offered */
  singleMap?: boolean;
}

export interface NavSection {
  key: string;
  label: string;
  icon: string;
  pages: NavPage[];
}

const ROUND_FILTERS = ["side", "buys", "obuys", "situation", "result", "half"] as const;
const MATCH_FILTERS = ["recent", "event"] as const;

export const SECTIONS: NavSection[] = [
  {
    key: "overview",
    label: "Overview",
    icon: "grid",
    pages: [
      {
        href: "/plan", icon: "target", short: "Game plan", title: "Game plan", filters: [...MATCH_FILTERS],
      },
      {
        href: "/unusual", icon: "flag", short: "Unusual", title: "What's unusual", filters: [],
      },
      {
        href: "/brief", icon: "panel", short: "Brief", title: "Brief", filters: [],
      },
    ],
  },
  {
    key: "maps",
    label: "Maps",
    icon: "map",
    pages: [
      {
        href: "/patterns", icon: "grid", short: "Patterns", title: "Patterns", singleMap: true,
        filters: ["map", "side"],
      },
      {
        href: "/war-room", icon: "map", short: "War room", title: "War room", singleMap: true,
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
      },
      {
        href: "/utility", icon: "layers", short: "Utility", title: "Utility",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
      },
      {
        href: "/operator", icon: "scope", short: "Operator", title: "Operator",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS, "player"],
      },
      {
        href: "/coach", icon: "pen", short: "Board", title: "Tactic board", singleMap: true, filters: ["map"],
      },
    ],
  },
  {
    key: "economy",
    label: "Economy",
    icon: "coin",
    pages: [
      {
        href: "/economy", icon: "coin", short: "Economy", title: "Economy",
        filters: ["map", "side", "obuys", "half", ...MATCH_FILTERS],
      },
    ],
  },
  {
    key: "players",
    label: "Players",
    icon: "user",
    pages: [
      {
        href: "/players", icon: "user", short: "Players", title: "Players",
        filters: ["map", ...ROUND_FILTERS, ...MATCH_FILTERS],
      },
    ],
  },
];

export const PAGES = SECTIONS.flatMap((s) => s.pages.map((p) => ({ ...p, section: s })));

export function pageFor(path: string) {
  return PAGES.find((p) => path === p.href || path.startsWith(p.href + "/")) ?? PAGES[0];
}
