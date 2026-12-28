import type { Verdict, Know } from "@/lib/playcall/cues";
import type { Read } from "@/lib/playcall/reads";
import { abilityName, inZone } from "@/lib/playcall/names";
import { clock } from "@/lib/playcall/math";

/** The three sections, under the names the prototypes try out. */
export type PageKey = "overview" | "signs" | "midround";
export const PAGES: { key: PageKey; name: string; about: string; was: string }[] = [
  { key: "overview", name: "Opponent Overview", about: "Who they are on this map, how they like to play it, and what changed.", was: "Scout" },
  { key: "signs", name: "Early-Round Signs", about: "What you can notice in the first 30 seconds, and what usually follows.", was: "Read" },
  { key: "midround", name: "Mid-Round Decisions", about: "What they do once the first fight is over, and where the round ends.", was: "Follow" },
];

/** How far to trust a pattern, in words a player would use. "Still true" gets its month from trustWord. */
export const TRUST: Record<Verdict, string> = {
  held: "Still true",
  lean: "Likely",
  few: "Few rounds",
  none: "No pattern",
  gone: "Stopped working",
  old: "Old lineup only",
};
export const trustWord = (v: Verdict, since: string | null) => (v === "held" ? (since ? `Still true ${since}` : "Reliable") : TRUST[v]);
export const trustText = (v: Verdict, since: string | null) =>
  ({
    held: since ? `Well above normal all season, and again ${since}.` : "Well above normal in these rounds.",
    lean: since ? `Above normal all season. The rounds ${since} agree, but there are too few to be sure.` : "Above normal, from too few matches to be sure.",
    few: "Fewer than 8 rounds. Watch them, do not plan around them.",
    none: "No different from what they normally do.",
    gone: `It worked before and stopped ${since ?? "lately"}.`,
    old: "Only seen with the lineup they no longer play.",
  })[v];

/** Who can know this while the round is running. */
export const KNOWN_BY: Record<Know, string> = {
  0: "Only visible on video",
  1: "Someone has to look",
  2: "A defender can see it",
  3: "Shown in the kill feed",
  4: "Our own choice",
};

/** Openings of the attack: where three or more stand at 1:20. */
export const startName = (key: string) =>
  key === "Mid" ? "Through Mid" : key === "spread" ? "Spread out" : key === "over" ? "Over before 1:20" : `Toward ${key}`;
export const startAbout = (key: string) =>
  key === "spread"
    ? "No three together at 1:20"
    : key === "over"
      ? "Planted or finished before 1:20"
      : `Three or more ${key === "Mid" ? "in Mid" : `around ${key}`} at 1:20`;

/** "2 A, 1 Mid, 2 C" as "2 on A, 1 in Mid, 2 on C" */
export const setupName = (s: string) =>
  s
    .split(", ")
    .map((x) => x.replace(/^(\d) Mid$/, "$1 in Mid").replace(/^(\d) ([A-C])$/, "$1 on $2"))
    .join(", ");

export const finishName = (z: string) => (z === "no" ? "No plant" : `Plant ${z}`);

/** A sign as a short sentence, without its second. */
export function signName(x: Read): string {
  const p = x.cue[0];
  if (!p) return x.name;
  if (x.id === "clear" && p.k === "empty") return x.cue[1] ? `Nobody in ${p.c[0]}, nobody seen in Mid` : `Nobody in ${p.c[0]}`;
  if (x.id === "busy" && p.k === "empty") return `Nobody in ${p.c[0]}, someone seen in Mid`;
  if (x.id === "quiet") return "Nobody seen in Mid";
  if (p.k === "seen") return `Someone seen ${inZone(p.z)}`;
  if (p.k === "cast") return `Early ${abilityName(p.a)} ${p.z === "Mid" ? "in Mid" : `at ${p.z}`}`;
  if (p.k === "man" && x.cue.length === 1) return p.c ? `${p.p} is at ${p.c[0]}` : `${p.p} starts around ${p.z}`;
  return x.name;
}
/** "at 1:25", "by 1:20" or "any time" */
export function signTime(x: Read): string {
  const t = Math.max(-1, ...x.cue.map((p) => ("t" in p ? p.t : -1)));
  if (t < 0) return "any time";
  return `${x.cue.some((p) => p.k === "cast" || p.k === "seen" || p.k === "unseen") ? "by" : "at"} ${clock(t)}`;
}
export const signSecond = (x: Read) => Math.max(0, ...x.cue.map((p) => ("t" in p ? p.t : 0)));

/** Moments that split a round in two, renamed for people who have not read the code. */
export const TURN: Record<string, { name: string; yes: string; no: string }> = {
  won: { name: "The first fight", yes: "They win it", no: "They lose it" },
  up: { name: "A player up or down", yes: "One player up", no: "One player down" },
  hitok: { name: "Their first push onto a site", yes: "Spike down within 15 s", no: "No plant within 15 s" },
  gainMid: { name: "Mid at 1:20", yes: "Two or more hold Mid", no: "One or none in Mid" },
  spend: { name: "Early utility, full buys", yes: "6 or more used by 1:20", no: "5 or fewer used by 1:20" },
  quiet: { name: "Early utility against them", yes: "They face 4 or fewer by 1:20", no: "They face 5 or more by 1:20" },
  opdead: { name: "Losing their Operator", yes: "Operator lost before the plant", no: "" },
  noanchor: { name: "Where their first player dies", yes: "Away from the sites", no: "On a site" },
};
export const turnOf = (key: string) =>
  TURN[key] ??
  (key.startsWith("gain")
    ? { name: `Reaching ${key.slice(4)} Site early`, yes: `Someone on ${key.slice(4)} Site by 1:10`, no: `Nobody on ${key.slice(4)} Site by 1:10` }
    : { name: key, yes: key, no: "" });
