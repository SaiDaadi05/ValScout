import { createContext, useContext } from "react";
import type { Node } from "@/lib/operator/tree/nodes";
import { useOpFrame } from "../../../OperatorContext";

export interface Note {
  mark: boolean;
  text: string;
}
export type Notes = Record<string, Note>;
export const NO_NOTES: Notes = {};
const NONE: Note = { mark: false, text: "" };
/** Bookmarks and notes on maps, sides and positions. */
export const NotesContext = createContext<readonly [Notes, (f: (n: Notes) => Notes) => void]>([NO_NOTES, () => {}]);

/** The bookmark and the note of a node. Those of a round are the ones of the round library, so both places show the same. */
export function useNote(n: Node): [Note, (p: Partial<Note>) => void] {
  const [notes, write] = useContext(NotesContext);
  const { saved, save } = useOpFrame();
  if (n.round) {
    const id = n.round.id;
    const had = saved.rounds[id];
    return [
      had ? { mark: had.kept, text: had.note } : NONE,
      (p) =>
        save((s) => {
          const old = s.rounds[id];
          return { ...s, rounds: { ...s.rounds, [id]: { kept: p.mark ?? old?.kept ?? false, note: p.text ?? old?.note ?? "" } } };
        }),
    ];
  }
  return [notes[n.id] ?? NONE, (p) => write((all) => ({ ...all, [n.id]: { ...NONE, ...all[n.id], ...p } }))];
}
