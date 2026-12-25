import { desk, type Tool } from "./desk";
import { draft } from "./drafts";
import { hands } from "./Canvas";

const TOOL_KEYS: Record<string, Tool> = { v: "select", w: "path", a: "arrow", p: "pen", z: "zone", o: "shape", t: "text", n: "mark", m: "ruler", s: "eye", b: "spike", e: "erase" };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /TEXTAREA|SELECT/.test(t.tagName) || (t instanceof HTMLInputElement && t.type !== "range"));

let spaceAt = 0;
let nudgeAt = 0;
let run = 0;

/** Every shortcut of the board, for the list behind "?". */
export const KEYS: [string, [string, string][]][] = [
  ["Tools", [["Select", "V"], ["Run", "W"], ["Arrow", "A"], ["Draw", "P"], ["Zone", "Z"], ["Circle or box", "O"], ["Text", "T"], ["Number", "N"], ["Measure", "M"], ["Sightline", "S"], ["Plant", "B"], ["Erase", "E"]]],
  ["Map", [["Zoom", "Wheel or pinch"], ["Turn", "Drag empty map"], ["Slide", "Right drag or two fingers"], ["Move the map with any tool", "Hold Space"], ["Whole map", "R"], ["Turn around", "X"], ["Zoom to the selection", "Double click"], ["Only the map", "F"], ["2D or 3D", "3"]]],
  ["Selection", [["Add or take out", "Shift click"], ["Box", "Shift drag"], ["Everything", "mod A"], ["Duplicate", "mod D"], ["Copy, cut, paste", "mod C X V"], ["Group, ungroup", "mod G, ⇧ mod G"], ["Forward, back", "mod ] ["], ["Turn 15°", "] ["], ["Move a little", "Arrow keys"], ["Move 1 m", "Shift arrows"], ["Lock", "L"], ["Hide", "H"], ["Remove", "Delete"]]],
  ["While dragging", [["No snapping", "Alt"], ["Steps of 15°", "Shift"], ["Draw the run by hand", "Shift with Run"], ["Keep placing", "Shift click"], ["Finish a line", "Enter"], ["Stop", "Esc"]]],
  ["Clock", [["Play, pause", "Space"], ["Next, previous event", ". ,"], ["Half a second", "Shift . ,"], ["Start, end", "Home End"]]],
  ["Plan", [["Undo, redo", "mod Z, ⇧ mod Z"], ["All plans", "mod O"], ["Keep a version", "mod S"], ["Present", "mod Enter"], ["This list", "?"]]],
];

function stop(e: KeyboardEvent) {
  e.preventDefault();
  e.stopPropagation();
}

export function onKeyDown(e: KeyboardEvent) {
  const u = desk.ui.get();
  if (typing(e.target) || !desk.now) return;
  if (u.over) {
    if (e.key === "Escape" && u.over !== "present") desk.ui.patch({ over: null });
    return;
  }
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod) {
    const act: Record<string, () => void> = {
      z: () => (e.shiftKey ? desk.redo() : desk.undo()),
      y: desk.redo,
      d: desk.twice,
      g: () => (e.shiftKey ? desk.untie() : desk.tie()),
      c: desk.copy,
      x: desk.cut,
      v: () => desk.paste(),
      a: desk.pickAll,
      o: () => desk.ui.patch({ over: "library", libTab: "plans" }),
      s: () => desk.keep("Kept by hand"),
      enter: () => desk.ui.patch({ over: "present" }),
      "]": () => desk.order(1),
      "[": () => desk.order(-1),
    };
    // text picked on the page is copied as usual
    if ((k === "c" || k === "x") && window.getSelection()?.toString()) return;
    if (act[k] && !e.altKey) {
      stop(e);
      act[k]();
    }
    return;
  }
  if (e.altKey) return;
  const menu = !!u.menu;
  if (menu && e.key !== "Escape") return;
  if (e.key === "?") {
    stop(e);
    desk.ui.patch({ over: "keys" });
    return;
  }
  if (e.code === "Space") {
    if (e.target instanceof HTMLButtonElement && e.target.matches(":focus-visible")) return;
    stop(e);
    if (!e.repeat) {
      spaceAt = performance.now();
      if (hands.now) hands.now.busy = false;
      desk.ui.patch({ held: true });
    }
    return;
  }
  const arrow = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (arrow) {
    if (!u.sel.size || u.view3d) return;
    stop(e);
    // the way it looks on screen, whichever way the map is turned
    const r = (-desk.view.get().turn * Math.PI) / 180;
    const step = (e.shiftKey ? 1 : 0.25) * desk.now.m.unit;
    const now = performance.now();
    if (now - nudgeAt > 600) run++;
    nudgeAt = now;
    desk.shove((arrow[0] * Math.cos(r) - arrow[1] * Math.sin(r)) * step, (arrow[0] * Math.sin(r) + arrow[1] * Math.cos(r)) * step, `nudge${run}`);
    return;
  }
  const act: Record<string, () => void> = {
    Escape: () => {
      if (u.menu) desk.ui.patch({ menu: null });
      else if (draft.get()) draft.set(null);
      else if (u.armed) desk.arm(null);
      else if (u.tool !== "select") desk.use("select");
      else if (u.sel.size) desk.drop();
      else if (u.full) desk.full(false);
    },
    Delete: () => desk.del(),
    Backspace: () => desk.del(),
    Enter: () => {
      const d = draft.get();
      if (d && (d.kind === "line" || d.kind === "zone")) hands.now?.finish();
      else if (!(e.target instanceof HTMLButtonElement)) desk.play();
    },
    Home: () => desk.seek(desk.now!.page.start),
    End: () => desk.seek(desk.now!.page.end),
    ".": () => desk.hop(1),
    ",": () => desk.hop(-1),
    ">": () => desk.seek(Math.round((desk.t + 0.5) * 2) / 2),
    "<": () => desk.seek(Math.round((desk.t - 0.5) * 2) / 2),
    "]": () => desk.spinBy(-turnStep()),
    "[": () => desk.spinBy(turnStep()),
    r: desk.reset,
    x: desk.halfTurn,
    f: () => desk.full(),
    l: desk.lock,
    h: () => desk.hide(),
    "3": () => !u.no3d && desk.ui.patch({ view3d: !u.view3d, armed: null, tool: "select" }),
  };
  // the 3D view has its own camera keys
  const f = u.view3d && "rfx".includes(k) ? undefined : (act[e.key] ?? act[k]);
  if (f) {
    if ((e.key === "l" || e.key === "h") && !u.sel.size) return;
    if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
    stop(e);
    f();
    return;
  }
  if (TOOL_KEYS[k] && !e.shiftKey && (!u.view3d || "vps".includes(k))) {
    stop(e);
    desk.use(TOOL_KEYS[k]);
  }
}
/** World yaw runs against the map's heading, so ] turns clockwise on screen. */
const turnStep = () => 15 * Math.sign(desk.now!.m.tf.mapHeadingToYaw(0) - desk.now!.m.tf.mapHeadingToYaw(1) || 1);

export function onKeyUp(e: KeyboardEvent) {
  if (e.code !== "Space") return;
  const u = desk.ui.get();
  if (!u.held) return;
  desk.ui.patch({ held: false });
  if (typing(e.target)) return;
  e.preventDefault();
  // a tap plays; holding it was for moving the map
  if (performance.now() - spaceAt < 260 && !hands.now?.busy) desk.play();
}
