"use client";

import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import type { OpRound } from "@/lib/operator/ownership";
import type { Beat } from "@/lib/operator/story";
import { RELATION_TEXT } from "@/lib/operator/utility";
import { clamp, clock } from "@/lib/playcall/math";
import { useIcons } from "@/lib/icons";
import { DEEP, INK, INK3, OPP, OUR, RAIL } from "../../colors";
import { RoundMap } from "../../field";
import { cx, Fit, PlayButton, Row, Seg, useDrag, usePlay, type Player } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { spread } from "./parts";

/** The clock of a replay, which stops playing as soon as somebody grabs it. */
export function useReplay(o: OpRound, start: number, speed = 4) {
  const max = Math.min(140, Math.ceil(o.r.dur));
  const p = usePlay(max, clamp(start, 0, max), speed);
  const { set, stop } = p;
  const jump = useCallback(
    (t: number) => {
      stop();
      set(clamp(t, 0, max));
    },
    [set, stop, max],
  );
  return { p, jump, max };
}
export type ReplayClock = ReturnType<typeof useReplay>;

/** Space plays and pauses, the arrows go from one Operator moment to the next. */
export function useReplayKeys({ p, jump }: ReplayClock, beats: Beat[]) {
  const { toggle, t } = p;
  const step = useCallback(
    (way: 1 | -1) => {
      const e = way > 0 ? beats.find((x) => x.t > t + 0.1) : [...beats].reverse().find((x) => x.t < t - 0.1);
      if (e) jump(e.t);
    },
    [beats, t, jump],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(on.tagName) || on.isContentEditable || on.getAttribute("role") === "slider") return;
      if (e.key === " " && on.tagName !== "BUTTON") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [toggle, step]);
  return step;
}

/** One round on the map, with the Operator marked and its own clock below. */
export function ReplayMap({ o, clock: c, names = true, focus, children }: { o: OpRound; clock: ReplayClock; names?: boolean; focus?: boolean; children?: ReactNode }) {
  const { frames } = usePlaycall();
  const near = useSupporters(o, c.p.t);
  return (
    <Fit>
      {(w, h) => (
        <RoundMap r={o.r} t={Math.min(c.p.t, o.r.dur)} w={w} h={h} box={frames.full} size={20} names={names} whole={focus && o.lead ? o.lead.j : null}>
          {focus && near}
          {children}
        </RoundMap>
      )}
    </Fit>
  );
}

/** Lines from the Operator to every teammate close enough to help at this second. */
function useSupporters(o: OpRound, t: number) {
  const { O } = useOperator();
  const { M } = usePlaycall();
  const c = o.own.find((x) => O.H.holds(o, x, t));
  const me = c && O.H.spot(o, c, t);
  if (!c || !me) return null;
  return [0, 1, 2, 3, 4].map((j) => {
    const q = j === c.j ? null : M.at(o.r, j, t);
    if (!q || q.q > 1 || M.meters(me, q) > 20) return null;
    return <line key={j} x1={me.u * 1000} y1={me.v * 1000} x2={q.u * 1000} y2={q.v * 1000} stroke="#fff" strokeWidth="3" opacity=".7" strokeDasharray="4 7" />;
  });
}

export function Controls({ clock: c, o, step, children }: { clock: ReplayClock; o: OpRound; step?: (way: 1 | -1) => void; children?: ReactNode }) {
  const { p } = c;
  return (
    <Row gap={12} className="op-controls">
      {step && (
        <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous Operator moment" data-tip="Previous Operator moment|Left arrow">
          ‹
        </button>
      )}
      <PlayButton p={p} size={36} />
      {step && (
        <button className="icon-btn" onClick={() => step(1)} aria-label="Next Operator moment" data-tip="Next Operator moment|Right arrow">
          ›
        </button>
      )}
      <span className="mono op-clock">{clock(p.t, o.r.pt)}</span>
      <Speed p={p} />
      {children}
    </Row>
  );
}
const Speed = ({ p }: { p: Player }) => (
  <Seg
    label="Speed"
    value={p.rate}
    on={p.setRate}
    options={[
      [1, "1×"],
      [2, "2×"],
      [4, "4×"],
      [8, "8×"],
    ]}
  />
);

/** The clock of one round: who has the Operator, what was thrown and how it stands to the Operator, and who died. Drag to move through it. */
export function Track({ o, clock: c }: { o: OpRound; clock: ReplayClock }) {
  const { O } = useOperator();
  const { ability: icon } = useIcons();
  const beats = useMemo(() => O.W.beats(o), [O, o]);
  // what is thrown far from the Operator stays a dot on the line, so the rest can be read
  const [throws, far] = useMemo(() => {
    const all = O.W.throws(o);
    return [all.filter((q) => q.relation !== "away"), all.filter((q) => q.relation === "away")];
  }, [O, o]);
  const { max, jump, p } = c;
  const r = o.r;
  const [name, left] = [64, 142];
  const drag = useDrag((x) => jump(x * max));
  const about = ({ q, relation, tip }: (typeof throws)[number]) => `${tip} ${q.t <= 0 ? "before the barriers drop" : `at ${clock(q.t, r.pt)}`}|${RELATION_TEXT[relation]}`;
  return (
    <div className="op-track">
      <Fit>
        {(w) => {
          const span = w - left - 8;
          const x = (t: number) => left + (clamp(t, 0, max) / max) * span;
          const at = spread(
            throws.map((q) => q.q.t),
            x,
            { size: 18, strip: [name, left - 10] },
          );
          return (
            <div
              {...drag}
              role="slider"
              aria-label="Time"
              aria-valuemin={0}
              aria-valuemax={max}
              aria-valuenow={Math.round(p.t)}
              aria-valuetext={clock(p.t, r.pt)}
              tabIndex={0}
              className="op-track-grab"
              style={{ left, right: 8 }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") jump(p.t + 1);
                if (e.key === "ArrowLeft") jump(p.t - 1);
              }}
            >
              <svg width={w} height="106" style={{ marginLeft: -left }}>
                {["Operator", "Utility", "Kills"].map((s, i) => (
                  <text key={s} x="0" y={[16, 47, 80][i]} fontSize="12.5" fill={INK3}>
                    {s}
                  </text>
                ))}
                <line x1={name} x2={left - 8} y1="43" y2="43" stroke={RAIL} strokeWidth="1.5" />
                <text x={(name + left - 8) / 2} y="103" fontSize="11.2" fill={INK3} textAnchor="middle">
                  before
                </text>
                {[12, 43, 76].map((y) => (
                  <line key={y} x1={left} x2={w - 8} y1={y} y2={y} stroke={RAIL} strokeWidth="1.5" />
                ))}
                {[...o.own, ...o.foe].map((q, i) => (
                  <line
                    key={i}
                    x1={x(q.from)}
                    x2={x(O.H.endOf(o, q))}
                    y1="12"
                    y2="12"
                    stroke={q.j < 5 ? OPP : OUR}
                    strokeWidth="5"
                    opacity={q.j < 5 ? 1 : 0.7}
                    data-tip={`${r.pn[q.j]} has an Operator|${clock(q.from)} to ${clock(O.H.endOf(o, q), r.pt)}`}
                  />
                ))}
                {r.pt !== null && (
                  <g data-tip={`Spike down${r.site ? ` at ${r.site}` : ""}|${clock(r.pt)}`}>
                    <line x1={x(r.pt)} x2={x(r.pt)} y1="2" y2="88" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 3" />
                  </g>
                )}
                {far.map((f, i) => (
                  <circle key={i} cx={f.q.t > 0 ? x(f.q.t) : name + 8 + ((i * 9) % (left - name - 24))} cy="43" r="3" fill={INK3} data-tip={about(f)} />
                ))}
                {throws.map(({ q, relation, tip }, i) => {
                  const src = icon(q.a)?.src;
                  return (
                    <g key={i} transform={`translate(${at[i].x} ${at[i].row ? 52 : 34})`} data-tip={about({ q, relation, tip })}>
                      <rect x="-8.5" y="-8.5" width="17" height="17" rx="3" fill={DEEP} stroke={relation === "support" ? "#fff" : OPP} strokeWidth={relation === "support" ? 2 : 1.2} />
                      {src && <image href={src} x="-6.5" y="-6.5" width="13" height="13" />}
                    </g>
                  );
                })}
                {r.K.filter((k) => k[0] <= max).map((k, i) => (
                  <path
                    key={i}
                    d="M-4.5-4.5L4.5 4.5M4.5-4.5L-4.5 4.5"
                    transform={`translate(${x(k[0])} 76)`}
                    stroke={k[2] < 5 ? OPP : OUR}
                    strokeWidth="3"
                    strokeLinecap="round"
                    data-tip={`${r.pn[k[1]]} kills ${r.pn[k[2]]}|${clock(k[0], r.pt)}`}
                  />
                ))}
                {beats
                  .filter((b) => ["hit", "kill"].includes(b.kind))
                  .map((b, i) => (
                    <g key={i} transform={`translate(${x(b.t)} 12)`} data-tip={`${b.text}|${clock(b.t, r.pt)}`}>
                      <circle r="7" fill={DEEP} stroke="#fff" strokeWidth="1.6" />
                      <circle r={b.kind === "kill" ? 3.2 : 0} fill="#fff" />
                      <path d="M0-7v3.4M0 3.6V7M-7 0h3.4M3.6 0H7" stroke="#fff" strokeWidth="1.6" />
                    </g>
                  ))}
                {Array.from({ length: Math.floor(max / 10) + 1 }, (_, i) => i * 10)
                  .filter((t) => r.pt === null || Math.abs(x(t) - x(r.pt)) > 36)
                  .map((t) => (
                    <text key={t} x={x(t)} y="103" fontSize="11.2" fill={INK3} textAnchor="middle" fontFamily="var(--font-mono)">
                      {clock(t, r.pt)}
                    </text>
                  ))}
                {r.pt !== null && (
                  <text x={x(r.pt)} y="103" fontSize="11.2" fill={INK} textAnchor="middle" fontWeight="700">
                    plant
                  </text>
                )}
                <line x1={x(p.t)} x2={x(p.t)} y1="0" y2="90" stroke="#fff" strokeWidth="2" />
              </svg>
            </div>
          );
        }}
      </Fit>
    </div>
  );
}

export function Beats({ o, clock: c }: { o: OpRound; clock: ReplayClock }) {
  const { O } = useOperator();
  return (
    <div className="op-beats">
      {O.W.beats(o).map((b, i) => (
        <button key={i} className={cx("jump", Math.abs(c.p.t - b.t) < 1 && "on")} onClick={() => c.jump(b.t)}>
          <span className="mono">{clock(b.t, o.r.pt)}</span>
          <span>{b.text}</span>
        </button>
      ))}
    </div>
  );
}
