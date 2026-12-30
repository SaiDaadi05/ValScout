/** What the tooltips of the light and the dark pages share for people who use the keyboard. */

/**
 * The element whose words belong to what has the keyboard focus, or null when the focus came from a pointer.
 * A button without words of its own speaks for the evidence mark inside it, which cannot be focused there.
 */
export function focusedTip(at: Element | null): Element | null {
  if (!at?.matches?.(":focus-visible")) return null;
  return at.closest("[data-tip], [data-focus-tip]") ?? (at.matches("button, a") ? at.querySelector(".verd[data-tip]") : null);
}

/** The words for the keyboard. A card whose parts have tips for the pointer sums them up in data-focus-tip, which the pointer never shows. */
export const focusedText = (at: Element) => at.getAttribute("data-focus-tip") ?? at.getAttribute("data-tip");

/** What the words add to the name an element already has: "Play|Space bar" on a button called Play is "Space bar". */
export const addedWords = (tip: string, name: string) =>
  tip
    .split("|")
    .filter((x) => x && x !== name.trim())
    .join(". ");

/** Ties the words to the element for screen readers. Gives back what undoes it. */
export function describe(el: Element, note: HTMLElement, tip: string): () => void {
  const words = addedWords(tip, el.getAttribute("aria-label") ?? el.textContent ?? "");
  if (!words) return () => {};
  note.textContent = words;
  const ids = () => (el.getAttribute("aria-describedby") ?? "").split(" ").filter((x) => x && x !== note.id);
  el.setAttribute("aria-describedby", [...ids(), note.id].join(" "));
  return () => {
    const rest = ids().join(" ");
    if (rest) el.setAttribute("aria-describedby", rest);
    else el.removeAttribute("aria-describedby");
  };
}
