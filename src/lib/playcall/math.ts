/** Small numbers and wording helpers with no data behind them. */

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);
export const pct = (k: number, n: number) => (n ? Math.round((100 * k) / n) : 0);

export function quantile(a: (number | null | undefined)[], q: number): number | null {
  const s = a.filter((x): x is number => x != null).sort((x, y) => x - y);
  if (!s.length) return null;
  const i = (s.length - 1) * q;
  const l = Math.floor(i);
  return s[l] + ((s[l + 1] ?? s[l]) - s[l]) * (i - l);
}
export const median = (a: (number | null | undefined)[]) => quantile(a, 0.5);

/** How often each key comes up, most often first. */
export function count<T>(a: T[], key: (x: T) => string | null | undefined): [string, number][] {
  const o = new Map<string, number>();
  for (const x of a) {
    const k = key(x);
    if (k != null) o.set(k, (o.get(k) ?? 0) + 1);
  }
  return [...o.entries()].sort((x, y) => y[1] - x[1]);
}

/** Wilson range of a share, 90% wide by default. */
export function interval(k: number, n: number, z = 1.645): [number, number] {
  if (!n) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / 2 / n;
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / 4 / n / n);
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

/** Fewer rounds than this on either side never make a clear gap. */
const FEW = 8;

/** Is the gap between two shares clear, or could it be chance? 90% range of the difference (Newcombe). */
export function gap(k1: number, n1: number, k2: number, n2: number) {
  if (!n1 || !n2) return { d: 0, lo: -1, hi: 1, clear: false };
  const a = interval(k1, n1);
  const b = interval(k2, n2);
  const p = k1 / n1;
  const q = k2 / n2;
  const d = p - q;
  const lo = d - Math.hypot(p - a[0], b[1] - q);
  const hi = d + Math.hypot(a[1] - p, q - b[0]);
  return { d, lo, hi, clear: Math.min(n1, n2) >= FEW && (lo > 0 || hi < 0) };
}

/** The game clock counts down from 1:40 at barrier drop, and shows time since the plant after one. */
export function clock(s: number, plant?: number | null) {
  if (plant && s > plant + 0.5) return `+${Math.round(s - plant)} s`;
  const n = Math.max(0, Math.round(100 - s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthOf = (date: string) => MONTHS[+date.slice(5, 7) - 1];
export const monthLong = (date: string) => MONTHS_LONG[+date.slice(5, 7) - 1];
/** "17 Jun" from an ISO date. */
export const day = (date: string) => `${+date.slice(8, 10)} ${monthOf(date)}`;

/** "Jan to Aug 2025" from ISO dates in any order, "Nov 2025 to Feb 2026" across years, "" without any. */
export function span(dates: string[]) {
  if (!dates.length) return "";
  const s = [...dates].sort();
  const [a, b] = [s[0], s[s.length - 1]];
  const [from, to] = [a, b].map((d) => `${monthOf(d)} ${d.slice(0, 4)}`);
  return from === to ? to : `${a.slice(0, 4) === b.slice(0, 4) ? monthOf(a) : from} to ${to}`;
}

export const lower =(s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);
export const noDot = (s: string) => s.replace(/\.$/, "");
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th");

export type Point = [number, number];

/** The point a share f of the way along a line. */
export function along(line: Point[], f: number): Point {
  const parts = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  let left = clamp(f, 0, 1) * sum(parts);
  for (let i = 0; i < parts.length; i++) {
    if (left <= parts[i] || i === parts.length - 1) {
      const t = parts[i] ? Math.min(1, left / parts[i]) : 0;
      return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t];
    }
    left -= parts[i];
  }
  return line[0];
}

/** Drops the bends of a line that are smaller than eps. */
export function simplify(p: Point[], eps = 0.014): Point[] {
  if (p.length < 3) return p;
  const a = p[0];
  const b = p[p.length - 1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1e-6;
  let far = 0;
  let at = 0;
  p.forEach((q, i) => {
    const d = len < 0.01 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs(dx * (q[1] - a[1]) - dy * (q[0] - a[0])) / len;
    if (d > far) {
      far = d;
      at = i;
    }
  });
  return far > eps ? [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)] : [a, b];
}
