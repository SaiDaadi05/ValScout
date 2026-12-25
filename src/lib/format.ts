const SPECIAL: Record<string, string> = { "kay/o": "KAY/O", kayo: "KAY/O" };

export function title(s: string | null | undefined): string {
  if (!s) return "Unknown";
  if (SPECIAL[s.toLowerCase()]) return SPECIAL[s.toLowerCase()];
  return s
    .replace(/-/g, " ")
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/'/g, "’");
}

export const pct = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined || Number.isNaN(x) ? "–" : `${(x * 100).toFixed(digits)}%`;

export const num = (x: number | null | undefined, digits = 1) =>
  x === null || x === undefined || Number.isNaN(x) ? "–" : x.toFixed(digits);

export const ratio = (a: number, b: number) => (b ? a / b : 0);

export function fmtMetric(v: number | null | undefined, kind: "pct" | "sec" | "num") {
  if (v === null || v === undefined) return "–";
  if (kind === "pct") return pct(v);
  if (kind === "sec") return `${v.toFixed(0)}s`;
  return v.toFixed(1);
}

/** GRID slot -> the key a player presses. */
export const SLOT_KEY: Record<string, string> = { GRENADE: "C", ABILITY_1: "Q", ABILITY_2: "E", ULTIMATE: "X", PASSIVE: "P" };
export const SLOT_ORDER = ["GRENADE", "ABILITY_1", "ABILITY_2", "ULTIMATE"];

export const AGENT_ROLE: Record<string, string> = {
  jett: "Duelist", raze: "Duelist", reyna: "Duelist", phoenix: "Duelist", yoru: "Duelist", neon: "Duelist", iso: "Duelist", waylay: "Duelist",
  sova: "Initiator", breach: "Initiator", skye: "Initiator", "kay/o": "Initiator", fade: "Initiator", gekko: "Initiator", tejo: "Initiator",
  omen: "Controller", brimstone: "Controller", viper: "Controller", astra: "Controller", harbor: "Controller", clove: "Controller",
  sage: "Sentinel", cypher: "Sentinel", killjoy: "Sentinel", chamber: "Sentinel", deadlock: "Sentinel", vyse: "Sentinel", veto: "Sentinel",
};

/*
 * One accent color. Everything else is a neutral gray; rose marks the opponent only where
 * their numbers sit next to ours.
 */
export const ACCENT = "#38BDF8";
export const ACCENT_DIM = "#0369A1";
export const NEUTRAL = "#94A3B8";
export const MUTED = "#475569";

/** Agents are told apart by name, not color. */
export const ROLE_COLOR: Record<string, string> = { Duelist: NEUTRAL, Initiator: NEUTRAL, Controller: NEUTRAL, Sentinel: NEUTRAL };


export const SIDE_COLOR = { attacker: ACCENT, defender: NEUTRAL } as const;
export const SIDE_LABEL = { attacker: "Attack", defender: "Defense" } as const;

export const BUY_LABEL: Record<string, string> = { pistol: "Pistol", eco: "Eco", half: "Half buy", full: "Full buy" };
/** Buys run from dim to bright accent as the money goes up; pistols are gray. */
export const BUY_COLOR: Record<string, string> = { pistol: "#64748B", eco: "#0C4A6E", half: "#0284C7", full: ACCENT };

export function smoothWr(w: number, l: number) {
  return (w + 2) / (w + l + 4);
}

export function plural(n: number, word: string, pluralWord?: string) {
  return `${n} ${n === 1 ? word : pluralWord ?? word + "s"}`;
}

/** Our team is the accent, the opponent rose. */
export const US_COLOR = ACCENT;
export const THEM_COLOR = "#FB7185";

/** A dark wash of an accent color for chip and card backgrounds. */
export const wash = (hex: string, alpha = 0.16) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;

/*
 * Result colors. The theme stays blue and black; green and red only say "won" and "lost"
 * (or better and worse). Anything close to normal stays the color of plain text.
 */
export const WIN = "#4ADE80";
export const LOSS = "#F87171";
export const MID = "#A9B8CF";

/**
 * Green or red for a rate that is clearly better or worse than `base`, which is what counts
 * as normal (50% for a win rate, the league average for a stat). Within `band` it stays neutral.
 */
export function rateColor(v: number | null | undefined, base = 0.5, band = 0.05): string | undefined {
  if (v === null || v === undefined || Number.isNaN(v)) return undefined;
  if (v >= base + band) return WIN;
  if (v <= base - band) return LOSS;
  return MID;
}

/** A plant rate around 60% is normal for an attacking side. */
export const PLANT_BASE = 0.6;

/** Same scale for a win-loss record. */
export const recordColor = (w: number, l: number) => (w + l ? rateColor(w / (w + l)) : undefined);

/** Soft cell background for a rate in a table. */
export const rateBg = (v: number | null | undefined, base = 0.5) => {
  const c = rateColor(v, base);
  return c && c !== MID ? wash(c, 0.1) : "transparent";
};

/** Sizes are given in pixels of the 1600 wide page and scale with the window. */
export const rem = (px: number) => `${px / 16}rem`;
