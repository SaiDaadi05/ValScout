import type { ReactNode } from "react";

const D = {
  select: <path d="M5 3l13 8-6 1.4L9.2 18z" />,
  path: (
    <>
      <circle cx="5" cy="18" r="2" />
      <path d="M7 18h6a3.5 3.5 0 000-7h-2a3.5 3.5 0 010-7h7m-3-2.5L18.5 4 15 6.5" />
    </>
  ),
  arrow: <path d="M4 20L20 4m-9 0h9v9" />,
  pen: <path d="M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4" />,
  zone: <path d="M5 8l7-4 7 5-2 10H7z" />,
  shape: (
    <>
      <rect x="3" y="9" width="11" height="11" />
      <circle cx="15" cy="9" r="6" />
    </>
  ),
  circle: <circle cx="12" cy="12" r="8" />,
  box: <rect x="4" y="6" width="16" height="12" />,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  mark: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.5 9l2-1.2V16" />
    </>
  ),
  ruler: <path d="M3 16L16 3l5 5L8 21zM7 12l2 2m1-5l2 2m1-5l2 2" />,
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  off: <path d="M4 4l16 16M9.5 5.4A9.8 9.8 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.8M6 7.5A17 17 0 002 12s4 7 10 7a9.7 9.7 0 004-.9M10 10a3 3 0 004 4" />,
  sight: <path d="M3 12h13m0-4l5 4-5 4M3 8v8" />,
  erase: <path d="M8 20h12M5 15l9-10 6 5-9 10H8z" />,
  undo: <path d="M8 5L4 9l4 4M4 9h9a6 6 0 010 12h-2" />,
  redo: <path d="M16 5l4 4-4 4m4-4h-9a6 6 0 000 12h2" />,
  flip: <path d="M4 12a8 8 0 0114-5l2 2m0-5v5h-5M20 12a8 8 0 01-14 5l-2-2m0 5v-5h5" />,
  swap: <path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4m4-4H7" />,
  full: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  two: <path d="M3.5 5h7.5v14H3.5zM13 5h7.5v14H13z" />,
  layers: <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="1.5" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </>
  ),
  spike: <path d="M12 2l5 6-2 12h-6L7 8zM7 8h10M12 2v6" />,
  play: <path d="M7 4l13 8-13 8z" fill="currentColor" />,
  pause: <path d="M7 4h4v16H7zM14 4h4v16h-4z" fill="currentColor" />,
  prev: <path d="M18 5l-9 7 9 7zM6 5v14" />,
  next: <path d="M6 5l9 7-9 7zM18 5v14" />,
  dots: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />,
  more: <path d="M8 10l4 4 4-4" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  warn: <path d="M12 4l9 16H3zM12 10v5m0 2.5v.01" />,
  share: <path d="M12 15V4m-4 4l4-4 4 4M5 13v7h14v-7" />,
  group: <path d="M4 4h6v6H4zM14 14h6v6h-6zM10 7h7v7" />,
  copy: <path d="M8 8h12v12H8zM16 8V4H4v12h4" />,
  bin: <path d="M5 7h14M10 7V4h4v3m-7 0l1 13h8l1-13" />,
  front: <path d="M4 4h10v10H4zM18 10v8h-8" />,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
  keys: <path d="M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof D;

/** The board's own line icons. */
export const Ic = ({ n, s = 18 }: { n: IconName; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    {D[n]}
  </svg>
);
