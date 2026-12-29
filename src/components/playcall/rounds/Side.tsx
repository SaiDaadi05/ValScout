"use client";

/** What stands beside the dots: where the rounds were, and one round that plays. */
import { useEffect, useMemo, type ReactNode } from "react";
import { Arrow, useScale } from "../field";
import { usePlaycall } from "../PlaycallContext";
import { smooth } from "@/lib/playcall/heat";
import type { Round } from "@/lib/playcall/model";
import { clock } from "@/lib/playcall/math";
import { Icon, Of, Person, ReplayMap, RoundClock, RoundsFilter, Fit, OPP, OUR, useRem, useReplay, useRoundText } from "./kit";
import type { Apart } from "./split";

/** What is selected, from every round down to the last step. Every step can be taken off. What a dot means stands beside it. */
export function Trail({ steps = [], onRemove, both }: { steps?: { key: string; label: string; rs: Round[] }[]; onRemove?: (i: number) => void; /** rounds of either team */ both?: boolean }) {
  const { M } = usePlaycall();
  return (
    <div className="trail">
      <RoundsFilter />
      {steps.map((s, i) => (
        <span key={`${i}${s.key}`} className="trail-step">
          <Icon name="right" size={0.75} />
          <button onClick={() => onRemove?.(i)} aria-label={`Take off ${s.label}`} data-tip="Take this step off">
            <b>{s.label}</b> {s.rs.length}
            <Icon name="close" size={0.75} />
          </button>
        </span>
      ))}
      <span className="dot-key">
        <i className="won" />
        {both ? "Won" : `${M.them.name} won`}
        <i />
        {both ? "Lost" : `${M.them.name} lost`}
      </span>
    </div>
  );
}

/** Two counts for every difference, so nobody has to trust a word like "more". */
export function ApartList({ list }: { list: Apart[] }) {
  if (!list.length) return <p className="soft">Nothing else about these rounds is clearly different from the others.</p>;
  return (
    <ul className="apart">
      {list.map((a) => (
        <li key={a.text}>
          <span>{a.text}</span>
          <Of k={a.own[0]} n={a.own[1]} />
          <small>
            In the other rounds {a.other[0]} of {a.other[1]}
          </small>
        </li>
      ))}
    </ul>
  );
}

const FIVE = () => [0, 1, 2, 3, 4];

/** Half the width of a name, in font sizes. Capitals are wider. */
const broad = (name: string) => [...name].reduce((n, x) => n + (/[A-Z0-9]/.test(x) ? 0.36 : 0.28), 0);

/** A name on the map says so when most of the positions behind it are estimated. */
const named = (name: string, estimated: number) => (estimated > 0.5 ? `${name} (est.)` : name);

/** The five where they usually are at one moment. Portraits move apart until every name can be read. */
export function Team({ rs, t, only, onPick, ours }: { rs: Round[]; t: number; only?: string | null; onPick?: (name: string) => void; ours?: boolean }) {
  const { V, M } = usePlaycall();
  const own = ours ? M.us : M.them;
  const s = useScale();
  const rem = useRem();
  const size = 0.95;
  const unit = rem / s / 1000;
  const list = useMemo(() => {
    const text = 0.875 * unit;
    const r = size * 1.2 * unit;
    const tall = 2 * r + 1.5 * text;
    const out = V.formation(rs, t, only ? [only] : own.lineup, 0).flatMap((f) =>
      f.spots[0] ? [{ f, spot: f.spots[0], u: f.spots[0].u, v: f.spots[0].v, half: Math.max(r, broad(named(f.name, f.spots[0].estimated)) * text) }] : [],
    );
    const letter = { half: 0.8 * unit, tall: 1.4 * unit };
    // small pushes along the shorter way out, until nothing covers anything
    for (let g = 0; g < 60; g++) {
      for (const a of out) {
        for (const q of M.map.sites) {
          const [x, y] = [a.u - q.u || 1e-4, a.v + 0.6 * text - q.v || 1e-4];
          const [ox, oy] = [a.half + letter.half - Math.abs(x), (tall + letter.tall) / 2 - Math.abs(y)];
          if (ox <= 0 || oy <= 0) continue;
          if (ox < oy) a.u += Math.sign(x) * ox;
          else a.v += Math.sign(y) * oy;
        }
        for (const b of out) {
          if (a === b) continue;
          const [x, y] = [b.u - a.u || 1e-4, b.v - a.v || 1e-4];
          const [ox, oy] = [a.half + b.half + 0.3 * text - Math.abs(x), tall - Math.abs(y)];
          if (ox <= 0 || oy <= 0) continue;
          const [du, dv] = ox < oy ? [(Math.sign(x) * ox) / 3, 0] : [0, (Math.sign(y) * oy) / 3];
          a.u -= du;
          a.v -= dv;
          b.u += du;
          b.v += dv;
        }
      }
    }
    return out;
  }, [V, M, own, rs, t, only, unit]);
  return list.map(({ f, spot, u, v }) => (
    <Person
      key={f.name}
      u={u}
      v={v}
      agent={M.agentNow(own, f.name)}
      color={ours ? OUR : OPP}
      label={named(f.name, spot.estimated)}
      size={size}
      selected={only === f.name}
      onClick={onPick && (() => onPick(f.name))}
      estimated={spot.estimated > 0.5}
      tip={`${f.name}|Near this spot in ${spot.n} of ${f.n} rounds${spot.estimated > 0.5 ? ". Mostly estimated" : ""}`}
    />
  ));
}

/** The ways most of them take between two moments. The lines stop short of a site letter, so the letter stays readable. */
export function Ways({
  rs,
  from,
  to,
  min = 0.35,
  cap = 2,
}: {
  rs: Round[];
  from: number | ((r: Round) => number);
  to: (r: Round) => number;
  min?: number;
  cap?: number;
}) {
  const { V, M } = usePlaycall();
  const s = useScale();
  const list = useMemo(
    () =>
      V.arrows(V.flow(rs, from, to, FIVE).steps, min, cap).flatMap((x) => {
        const near = (p: readonly [number, number]) => M.map.sites.some((q) => Math.hypot(p[0] - q.u, p[1] - q.v) < 0.042);
        let end = x.line.length;
        while (end > 2 && near(x.line[end - 1])) end--;
        // the step that enters the letter's space is cut where it enters
        const line = x.line.slice(0, end);
        const next = x.line[end];
        if (next) {
          const a = line[line.length - 1];
          let k = 1;
          while (k > 0 && near([a[0] + (next[0] - a[0]) * k, a[1] + (next[1] - a[1]) * k])) k -= 0.05;
          if (k > 0.1) line.push([a[0] + (next[0] - a[0]) * k, a[1] + (next[1] - a[1]) * k]);
        }
        return line.length > 1 ? [{ ...x, line }] : [];
      }),
    [V, M, rs, from, to, min, cap],
  );
  const width = (2.4 + 7 * Math.min(1, s)) / s;
  return list.map((x, i) => (
    <Arrow
      key={i}
      d={smooth(x.line)}
      width={width * (0.4 + 0.6 * x.weight)}
      color="#EAF0F9"
      opacity={0.75}
      tip={`About ${(x.net / Math.max(1, rs.length)).toFixed(1)} players a round go this way`}
    />
  ));
}

/** Said once above the rows of a group that is too small to count. */
export const TooFew = ({ n }: { n: number }) => <p>{n === 1 ? "Just this round." : "Too few for a pattern, so here they are."}</p>;

/** One round, playing. */
export function Watch({ r, start, onClose }: { r: Round; start: number; onClose: () => void }) {
  const { go } = usePlaycall();
  const p = useReplay(r, Math.min(start, r.dur));
  const x = useRoundText()(r);
  const last = [...r.K].reverse().find((k) => k[0] <= p.t);
  const planted = r.pt !== null && r.pt <= p.t && (!last || r.pt > last[0]);
  return (
    <section className="one-round" aria-label="One round">
      <header>
        <h2>
          {x.match}, {x.date}, round {x.round}
        </h2>
        <button className="more" onClick={onClose}>
          <Icon name="close" size={0.875} />
          Close
        </button>
      </header>
      <p className="soft">
        {x.end}. {x.won}.
      </p>
      <Fit>{(w, h) => <ReplayMap r={r} t={p.t} w={w} h={h} size={0.95} />}</Fit>
      <p className="now" aria-live="off">
        {planted ? `Spike down at ${r.site}, ${clock(r.pt!)}` : last ? `${r.pn[last[1]]} kills ${r.pn[last[2]]}, ${clock(last[0], r.pt)}` : "No kill yet"}
      </p>
      <RoundClock r={r} p={p} />
      <div className="next">
        <button className="more" onClick={() => go("/round", { round: { id: r.id, t: p.t } })}>
          All ten players, second by second
          <Icon name="right" size={0.8} />
        </button>
      </div>
    </section>
  );
}

/** Escape takes back the last thing that was done. */
export function useEscape(back: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // an open menu closes first. This listens before the menu does, or the menu would already be gone here
      if (e.key === "Escape" && !document.querySelector(".dot-page .pop")) back();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [back]);
}

export const Hint = ({ children }: { children: ReactNode }) => <p className="hint">{children}</p>;
