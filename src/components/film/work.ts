"use client";

import { useCallback, useMemo } from "react";
import type { Fact } from "./analysis/facts";
import type { Path, Spots } from "./analysis/paths";
import { useFilm } from "./Film";

/** What we work on: findings picked in the War Room, and how far each one is on its way to the team. Kept with the plan. */

const flip = (L: string[], id: string, on: boolean) => (on ? [...L.filter((x) => x !== id), id] : L.filter((x) => x !== id));

/** The findings we prepare for. Picking one puts the call that answers it into the plan. */
export function useChosen() {
  const { plan, facts } = useFilm();
  const ids = plan.bag<string[]>("chosen", []).filter((id) => facts.byId.has(id));
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => {
      const on = !ids.includes(id);
      plan.put("chosen", flip(ids, id, on));
      const read = facts.byId.get(id)?.read;
      if (on && read && !plan.has(read)) plan.toggle(read);
    },
  };
}

/** What we say to a path: the call of the call sheet when there is one, else a line of its own. */
export function useSay() {
  const { plan } = useFilm();
  return useCallback(
    (p: Path) => {
      if (p.read) {
        const c = plan.call(p.read);
        const id = p.read;
        return { say: c.say, act: c.act, to: c.to, ok: c.ok, edit: (x: Partial<{ say: string; act: string; to: string | null; ok: boolean }>) => plan.edit(id, x) };
      }
      const own = plan.bag<Record<string, Partial<{ say: string; act: string; to: string | null; ok: boolean }>>>("said", {});
      const c = own[p.key] ?? {};
      return {
        say: c.say ?? p.say, act: c.act ?? p.act, to: c.to === undefined ? p.to : c.to, ok: c.ok ?? false,
        edit: (x: Partial<{ say: string; act: string; to: string | null; ok: boolean }>) => plan.put("said", { ...own, [p.key]: { ...c, ...x } }),
      };
    },
    [plan],
  );
}

/** The set-up of a path with what staff moved and rewrote, and the way onto the Board. */
export function usePrepared() {
  const { plan, facts, toBoard, setSide, T } = useFilm();
  const onBoard = plan.bag<string[]>("boards", []);
  /** the finding it answers, however somebody got to it */
  const idOf = (p: Path) => p.fact ?? (p.read && facts.list.find((f) => f.read === p.read)?.id) ?? p.key;
  return {
    spots: (p: Path): Spots => Object.fromEntries(Object.entries(p.spots).map(([n, at]) => [n, plan.spots[`${p.key}.${n}`] ?? at])),
    moved: (p: Path) => Object.keys(p.spots).some((n) => plan.spots[`${p.key}.${n}`]),
    steps: (p: Path): [number, string][] => p.steps.map(([t, s], i) => [t, plan.notes[`against.${p.key}.${i}`] ?? s]),
    rewrite: (p: Path, i: number, text: string) => plan.note(`against.${p.key}.${i}`, text),
    move: (p: Path, name: string, to: { u: number; v: number }) => plan.move(`${p.key}.${name}`, to),
    onBoard: (p: Path) => onBoard.includes(idOf(p)),
    board: (p: Path) => {
      plan.put("boards", flip(onBoard, idOf(p), true));
      setSide(p.side);
      toBoard({
        name: p.side === "att" ? `Against ${T}: ${p.see}` : `Attack ${T}: ${p.see}`, rs: p.rs, theirs: p.side,
        steps: p.steps.map(([t, s], i): [number, string] => [t, plan.notes[`against.${p.key}.${i}`] ?? s]),
        at: Object.fromEntries(Object.entries(p.spots).map(([n, at]) => [n, plan.spots[`${p.key}.${n}`] ?? at])),
      });
    },
  };
}

export type StepKey = "counter" | "call" | "board" | "brief";
export const STEPS: StepKey[] = ["counter", "call", "board", "brief"];
export interface Work {
  f: Fact;
  path: Path;
  done: Record<StepKey, boolean>;
  /** the first step that is still open */
  next: StepKey | null;
}
/** Every finding we chose with the steps it has behind it. */
export function useWork() {
  const { plan, facts, paths, att, def, side } = useFilm();
  const chosen = useChosen();
  const say = useSay();
  const key = chosen.ids.join();
  const list = useMemo(
    () => key.split(",").flatMap((id) => { const f = facts.byId.get(id); const path = f && paths.ofFact(f, att, def, side); return f && path ? [{ f, path }] : []; }),
    [key, facts, paths, att, def, side],
  );
  const marks = { counter: plan.bag<string[]>("answered", []), board: plan.bag<string[]>("boards", []), brief: plan.bag<string[]>("brief", []) };
  const work = list.map(({ f, path }): Work => {
    const done = { counter: marks.counter.includes(f.id), call: say(path).ok, board: marks.board.includes(f.id), brief: marks.brief.includes(f.id) };
    return { f, path, done, next: STEPS.find((s) => !done[s]) ?? null };
  });
  return {
    work,
    /** settles or reopens the counter, or takes the finding into the brief */
    mark: (step: "counter" | "board" | "brief", id: string, on: boolean) => plan.put(step === "counter" ? "answered" : step === "board" ? "boards" : "brief", flip(marks[step], id, on)),
    settled: (id: string) => marks.counter.includes(id),
    briefed: marks.brief,
  };
}
