/** Shapes shared by the Coach AI route (server) and the chat panel (browser). */

/** One finding from the team-patterns pipeline step (data/generated/patterns/{teamId}.json). */
export interface PatternFinding {
  id: string;
  side: "attacker" | "defender" | null;
  kind: string;
  text: string;
  n: number;
  rate?: number;
  base?: number;
  strength?: "strong" | "moderate" | "weak";
}

export interface TeamPatterns {
  team: { id: string; name: string };
  maps: Record<string, { games: number; rounds: number; findings: PatternFinding[] }>;
  overall?: PatternFinding[];
}

/** A plan the assistant drew, already placed on the map (u, v from 0 to 1, defender spawn at the top). */
export interface Drawing {
  map: string;
  title: string;
  /** which side the plan is for */
  side: "attack" | "defense";
  /** the team the plan is for: "us" (our team) or "them" */
  for: "us" | "them";
  agents: { team: "us" | "them"; agent: string; u: number; v: number; at: string; note?: string }[];
  utility: { team: "us" | "them"; agent: string; ability: string; u: number; v: number; at: string }[];
  /** movement arrows: points in order */
  paths: { team: "us" | "them"; label?: string; pts: [number, number][] }[];
  notes: string[];
}

/** What the app tells the assistant about the screen the coach is on. */
export interface CoachContext {
  us: { id: string; name: string } | null;
  them: { id: string; name: string } | null;
  page: string;
  map: string | null;
  filters: string[];
}

/** Lines of the streamed answer (one JSON object per line). */
export type CoachEvent =
  | { type: "text"; delta: string }
  /** drop the last N characters of answer text: the model failed mid-answer and the step is being redone */
  | { type: "undo_text"; chars: number }
  | { type: "tool"; id: string; name: string; label: string }
  | { type: "tool_done"; id: string; ok: boolean }
  | { type: "drawing"; drawing: Drawing }
  /** the whole conversation so far, to send back with the next question */
  | { type: "history"; messages: unknown[] }
  | { type: "error"; message: string }
  | { type: "done" };
