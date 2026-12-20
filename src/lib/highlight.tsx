import type { ReactNode } from "react";
import { LOSS, PLANT_BASE, rateColor, WIN } from "./format";

const GOOD = /^(?:win the opening duel|won the opening duel|getting the first kill|a successful hit)$/;
const BAD = /^(?:lose the opening duel|lost the opening duel|losing the opening duel|a failed hit)$/;
const KEY = /^(?:Operator|aggressive|lurk|stack(?:s|ed)?|rotate off it|stay and plant|light rotation|heavy rotation|spread out|switch to a different site|go back to the same site)$/;

const RE = new RegExp(
  [
    // won or lost openers and hits
    String.raw`\b(?:win|won|lose|lost|losing) the opening duel\b`,
    String.raw`\bgetting the first kill\b`,
    String.raw`\ba (?:successful|failed) hit\b`,
    // win and plant rates
    String.raw`\b(?:round win|plant rate|wins?|won) \d+%`,
    // keywords coaches look for
    String.raw`\b(?:Operator|aggressive|lurk|stack(?:s|ed)?|rotate off it|stay and plant|light rotation|heavy rotation|spread out|switch to a different site|go back to the same site)\b`,
    // sites
    String.raw`\b(?:[ABC]|Mid)\b(?![’'])`,
    // any other number
    String.raw`\b\d+(?:\.\d+)?(?:%| s\b)?`,
  ].join("|"),
  "g",
);

/**
 * Turns a plain-language finding into something you can scan: green/red for won/lost
 * openers, the green/yellow/red scale for win and plant rates, sky pills for sites and
 * bold for every other number and keyword.
 */
export function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(RE)) {
    const p = m[0];
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    last = at + p.length;
    const k = i++;
    if (GOOD.test(p)) out.push(<b key={k} className="font-semibold" style={{ color: WIN }}>{p}</b>);
    else if (BAD.test(p)) out.push(<b key={k} className="font-semibold" style={{ color: LOSS }}>{p}</b>);
    else if (/^(?:round win|plant rate|wins?|won) \d+%$/.test(p)) {
      const v = parseInt(p.replace(/\D/g, ""), 10) / 100;
      out.push(<b key={k} className="font-semibold" style={{ color: rateColor(v, p.startsWith("plant") ? PLANT_BASE : 0.5) }}>{p}</b>);
    } else if (KEY.test(p)) out.push(<b key={k} className="font-semibold text-slate-950">{p}</b>);
    else if (/^(?:[ABC]|Mid)$/.test(p))
      out.push(<span key={k} className="mx-px inline-block rounded bg-sky-400/15 px-1 text-[0.92em] font-bold leading-tight text-sky-300">{p}</span>);
    else out.push(<b key={k} className="font-semibold text-slate-950">{p}</b>);
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
