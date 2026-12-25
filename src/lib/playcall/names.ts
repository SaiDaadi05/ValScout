import { AGENT_ROLE, title } from "../format.ts";

/** What an ability is thrown for. Used to group the Utility page and to say what a defender could see. */
export type Kind = "smoke" | "flash" | "info" | "damage" | "other";

const KINDS: Record<Exclude<Kind, "other">, string[]> = {
  smoke: [
    "nebula-dissipate",
    "dark-cover",
    "toxic-screen",
    "poison-cloud",
    "viper's-pit",
    "sky-smoke",
    "ruse",
    "shrouded-step",
    "cosmic-divide",
    "cloudburst",
    "cyber-cage",
    "cascade",
    "cove",
    "high-tide",
    "waveform",
  ],
  flash: ["blindside", "flashpoint", "paranoia", "arc-rose", "guiding-light", "flash-drive", "curveball", "leer", "dizzy", "saturate"],
  info: [
    "haunt",
    "prowler",
    "stealth-drone",
    "recon-bolt",
    "owl-drone",
    "spycam",
    "trapwire",
    "alarmbot",
    "fakeout",
    "trailblazer",
    "seize",
    "zero-point",
    "sonic-sensor",
    "wingman",
    "interceptor",
    "trademark",
    "seekers",
    "neural-theft",
  ],
  damage: [
    "guided-salvo",
    "special-delivery",
    "aftershock",
    "snake-bite",
    "shock-bolt",
    "nanoswarm",
    "fault-line",
    "nova-pulse",
    "gravity-well",
    "razorvine",
    "shear",
    "turret",
    "incendiary",
    "orbital-strike",
    "frag-ment",
    "hot-hands",
    "blaze",
    "paint-shells",
    "boom-bot",
    "blast-pack",
    "mosh-pit",
    "gravnet",
    "barrier-mesh",
    "barrier-orb",
    "slow-orb",
    "storm-surge",
    "meddle",
    "undercut",
    "relay-bolt",
    "crosscut",
    "chokehold",
    "m-pulse",
    "rolling-thunder",
    "hunter's-fury",
    "armageddon",
    "showstopper",
    "bassquake",
  ],
};
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([k, list]) => list.map((a) => [a, k as Kind] as const)));
export const kindOf = (ability: string): Kind => KIND_OF.get(ability) ?? "other";
export const KIND_NAME: Record<Kind, string> = { smoke: "Smoke", flash: "Flash", info: "Info", damage: "Clear or stop", other: "Move and ultimate" };
export const KIND_ORDER: Kind[] = ["smoke", "flash", "info", "damage", "other"];

/** Smokes and walls everyone near them can see. */
export const IN_THE_OPEN = new Set([
  "nebula-dissipate",
  "dark-cover",
  "toxic-screen",
  "poison-cloud",
  "viper's-pit",
  "cosmic-divide",
  "sky-smoke",
  "ruse",
  "high-tide",
]);

export const abilityName = (a: string) => (a === "nebula-dissipate" ? "Nebula" : a === "frag-ment" ? "FRAG/ment" : a === "null-cmd" ? "NULL/cmd" : title(a));
export const agentName = (a: string) => (a ? title(a) : "");
export const roleOf = (agent: string) => AGENT_ROLE[agent] ?? "";
export const BUYS = ["Pistol", "Eco", "Half buy", "Full buy"];

/** "in Mid", "around A" */
export const inZone = (z: string) => (z === "Mid" ? "in Mid" : z === "Spawn" ? "at spawn" : `around ${z}`);
/** "in Mid", "at A" */
export const atZone = (z: string) => (z === "Mid" ? "in Mid" : z === "Spawn" ? "at spawn" : `at ${z}`);

/** Short team name for headings and buttons. */
export const shortTeam = (name: string) =>
  name
    .replace(/ \(\d+\)$/, "")
    .replace(/ (Esports|eSports|Gaming)$/i, "")
    .trim() || name;
