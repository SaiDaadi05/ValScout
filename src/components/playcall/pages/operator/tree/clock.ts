import { timer, type Timer } from "d3";

/** One round clock for everything that plays: the big replay, the pinned one and all rounds of a position together. */
type Listener = (t: number) => void;
const listeners = new Set<Listener>();
let running: Timer | null = null;
export const clockState = { t: 0, end: 100, playing: false, speed: 4 };
const flags = new Set<() => void>();
const tell = () => listeners.forEach((l) => l(clockState.t));
const flag = () => flags.forEach((l) => l());

export const onClock = (l: Listener) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** Play, pause and speed only, for buttons. */
export const onFlags = (l: () => void) => {
  flags.add(l);
  return () => void flags.delete(l);
};
export function seek(t: number) {
  clockState.t = Math.max(0, Math.min(clockState.end, t));
  tell();
}
export function pause() {
  running?.stop();
  running = null;
  if (clockState.playing) {
    clockState.playing = false;
    flag();
  }
}
export function play() {
  if (clockState.playing) return;
  if (clockState.t >= clockState.end - 0.2) clockState.t = 0;
  clockState.playing = true;
  let last = 0;
  running = timer((now) => {
    const d = (now - last) / 1000;
    last = now;
    clockState.t += Math.min(d, 0.1) * clockState.speed;
    if (clockState.t >= clockState.end) {
      clockState.t = clockState.end;
      tell();
      pause();
      return;
    }
    tell();
  });
  flag();
}
export const toggle = () => (clockState.playing ? pause() : play());
export function speed(x: number) {
  clockState.speed = x;
  flag();
}
/** Starts over for another round. */
export function load(end: number, at = 0) {
  pause();
  clockState.end = end;
  clockState.t = at;
  tell();
  flag();
}
