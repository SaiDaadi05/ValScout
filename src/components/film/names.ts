/** The pages drawn on the dark stage, by the short key their code uses. */
export type PageKey = "MV" | "PS" | "EC" | "SE" | "FT" | "AN" | "WR" | "CT" | "CS" | "MB";
export interface FilmPage {
  key: PageKey;
  name: string;
  href: string;
  /** the question the page answers */
  question: string;
}
export const FILM_PAGES: FilmPage[] = [
  { key: "PS", name: "Player Stats", href: "/players/stats", question: "Who is this player, and how do we prepare for them?" },
  { key: "EC", name: "Economy", href: "/economy", question: "What will they buy next, and how do we use it?" },
  { key: "FT", name: "Fights", href: "/fights", question: "Where do they fight, who starts it, and what happens after?" },
  { key: "MV", name: "Map Video", href: "/round", question: "What happened in this round, and which moments decided it?" },
  { key: "SE", name: "Two Endings", href: "/endings", question: "Two rounds start alike. When do they part, and what gives it away?" },
  { key: "AN", name: "Answer", href: "/answer", question: "How far is every finding on its way to the team?" },
  { key: "WR", name: "War Room", href: "/war-room", question: "What deserves our attention before this match?" },
  { key: "CT", name: "Counters", href: "/counters", question: "They do this. What do we do?" },
  { key: "CS", name: "Call Sheet", href: "/call-sheet", question: "I just saw something. What do I call?" },
  { key: "MB", name: "Match Brief", href: "/brief", question: "What do our five need to know before the match?" },
];
export const THEIRS: PageKey[] = ["PS", "EC", "FT", "MV", "SE"];
export const OURS: PageKey[] = ["AN", "WR", "CT", "CS", "MB"];
export const pageAt = (href: string) => FILM_PAGES.find((p) => p.href === href);
export const pageOf = (key: PageKey) => FILM_PAGES.find((p) => p.key === key)!;
export const PAGE_NAME = Object.fromEntries(FILM_PAGES.map((p) => [p.key, p.name])) as Record<PageKey, string>;

export type Params = Record<string, string | undefined>;
/** The address of a page with what it opens. A round keeps the short names it always had: r and t. */
export function addressOf(key: PageKey, params: Params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k === "round" ? "r" : k, v);
  const s = q.toString();
  return pageOf(key).href + (s ? `?${s}` : "");
}
export function paramsOf(q: URLSearchParams): Params {
  const out: Params = {};
  for (const [k, v] of q) out[k === "r" ? "round" : k] = v;
  return out;
}
