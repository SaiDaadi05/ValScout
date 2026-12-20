"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ACCENT } from "@/lib/format";

const ICONS: Record<string, ReactNode> = {
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  check: <path d="M5 12l4 4 10-10" />,
  spark: (
    <>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  play: <path d="M7 4l13 8-13 8z" />,
  pause: <path d="M7 4h4v16H7zM14 4h4v16h-4z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  send: <path d="M4 12l16-8-6 16-3-7z" />,
  pen: <path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" />,
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  map: <path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5zM9 4v13.5M15 6.5V20" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.8 9.2c-.6-1-1.6-1.5-2.8-1.5-1.7 0-2.8.9-2.8 2.1s1.1 1.8 2.8 2.2 2.8 1 2.8 2.2-1.1 2.1-2.8 2.1c-1.2 0-2.2-.5-2.8-1.5M12 6v12" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c1.2-4 4-6 7.5-6s6.3 2 7.5 6" />
    </>
  ),
  panel: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M15 4v16" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6L6 18" />,
  filter: <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  chevron: <path d="M6 9l6 6 6-6" />,
  sword: <path d="M14.5 4H20v5.5L9 20.5 3.5 15zM5 13l6 6M3 21l3-3" />,
  shield: <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />,
  both: <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6zM12 3v18" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  trophy: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" />,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  scope: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" />,
  layers: <path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4" />,
  reset: <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />,
};

export function Icon({ name, size = 18 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

/** Plain card. `accent` is accepted for older call sites and ignored: cards carry no color. */
export function Card({ children, className = "", style, id }: { children: ReactNode; className?: string; accent?: string; style?: CSSProperties; id?: string }) {
  return (
    <section id={id} className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-edge bg-panel p-5 shadow-[0_10px_40px_rgba(0,0,0,.28)] ${className}`} style={style}>
      {children}
    </section>
  );
}

/** Card heading. The optional `sub` explainer hides behind an info icon so cards stay quiet. */
export function SectionTitle({ children, sub, right, hint, step }: { children: ReactNode; sub?: ReactNode; color?: string; right?: ReactNode; hint?: ReactNode; step?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
        {step && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-sky-400/15 px-2 text-[12px] font-extrabold text-sky-300">{step}</span>}
        <h2 className="text-[16px] font-bold text-slate-950">{children}</h2>
        {sub && typeof sub === "string" && (
          <span title={sub} aria-label={sub} className="cursor-help text-slate-400 hover:text-slate-600">
            <Icon name="info" size={14} />
          </span>
        )}
        {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
      </div>
      {hint && <p className="text-[13px] leading-snug text-slate-500">{hint}</p>}
    </div>
  );
}

export function Chip({ children, color = "#CBD5E1", tint = "#1A2438", solid = false }: { children: ReactNode; color?: string; tint?: string; solid?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 self-start whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={solid ? { background: color, color: "#0B1120" } : { background: tint, color }}
    >
      {children}
    </span>
  );
}

export function Bar({ value, max = 1, color, width = 72, height = 8, label }: { value: number; max?: number; color: string; width?: number | string; height?: number; label?: ReactNode }) {
  const w = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div className={`flex items-center gap-2 ${typeof width === "string" ? "w-full min-w-0" : ""}`}>
      <div className={`rounded-full bg-slate-200 ${typeof width === "string" ? "min-w-0 flex-1" : "flex-none"}`} style={{ width: typeof width === "string" ? undefined : width, height }}>
        <div className="rounded-full" style={{ width: `${w * 100}%`, height, background: color }} />
      </div>
      {label !== undefined && <span className="whitespace-nowrap tabular-nums">{label}</span>}
    </div>
  );
}

/** Big number with a short label. Numbers are white unless `color` is the accent. */
export function Stat({ label, value, sub, color }: { label: string; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="flex min-w-[120px] flex-1 flex-col gap-0.5 rounded-2xl border border-edge bg-panel px-4 py-3" title={typeof sub === "string" ? sub : undefined}>
      <span className="text-[12px] text-slate-400">{label}</span>
      <span className="text-[26px] font-bold leading-tight tracking-tight tabular-nums" style={{ color: color === ACCENT ? ACCENT : "#F1F6FB" }}>
        {value}
      </span>
      {sub && <span className="truncate text-[11.5px] text-slate-400">{sub}</span>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; color?: string }) {
  return (
    <div className="glass inline-flex flex-wrap rounded-full p-1" role="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${on ? "bg-sky-100 text-[#04131E]" : "text-slate-500 hover:text-slate-800"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ on, onClick, color, children }: { on: boolean; onClick: () => void; color: string; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${on ? "border-sky-400/50 bg-sky-400/15 text-slate-950" : "border-edge bg-glass text-slate-500 hover:text-slate-800"}`}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: on ? color : "#475569" }} />
      {children}
    </button>
  );
}

/** Small vertical histogram. */
export function MiniBars({ values, labels, color = ACCENT, height = 64, highlight }: { values: number[]; labels?: string[]; color?: string; height?: number; highlight?: number }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-[3px]" style={{ height }}>
        {values.map((v, i) => (
          <div
            key={i}
            title={labels ? `${labels[i]}: ${v}` : String(v)}
            className="flex-1 rounded-t-sm"
            style={{ height: `${Math.max(2, (v / max) * 100)}%`, background: color, opacity: highlight === undefined || highlight === i ? 1 : 0.35 }}
          />
        ))}
      </div>
      {labels && (
        <div className="flex gap-[3px] text-[10px] text-slate-500">
          {labels.map((l, i) => (
            <span key={i} className="flex-1 truncate text-center">
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** One horizontal bar split into colored segments. */
export function Stacked({ parts, height = 12 }: { parts: { value: number; color: string; label: string }[]; height?: number }) {
  const total = parts.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <div className="flex w-full overflow-hidden rounded-full bg-slate-100" style={{ height }}>
      {parts.map((p, i) => (
        <div key={i} title={`${p.label}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</div>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-[13px] font-medium text-sky-400 hover:text-sky-300">
      {children}
    </Link>
  );
}

export function Callout({ color, tint, children }: { color: string; tint: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl p-3" style={{ background: tint }}>
      <span className="flex-none" style={{ color }}>
        <Icon name="check" />
      </span>
      <span className="font-medium leading-snug">{children}</span>
    </div>
  );
}
