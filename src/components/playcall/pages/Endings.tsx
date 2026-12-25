"use client";

import { Fragment, useMemo, useState } from "react";
import type { Cues } from "@/lib/playcall/cues";
import { clamp, clock, interval, pct } from "@/lib/playcall/math";
import { polyline } from "@/lib/playcall/heat";
import type { Round } from "@/lib/playcall/model";
import { DEEP, INK, INK3, OPP, OUR } from "../colors";
import { Field, Formation, Moves } from "../field";
import { cx, Fit, Pick, Row, Seg, Slider, useDrag, useSince } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { five } from "../ReadMap";
import { Empty } from "./shared";

type Points = ReturnType<Cues["recognise"]>;
type Line = "tape" | "look" | "see";
const GAPS = [0, 10, 20, 30];
const COLORS = [OPP, INK] as const;

const isEnd = (k: string) => (r: Round) => (k === "win" ? !!r.w : k === "lose" ? !r.w : k === "no" ? !r.site : r.site === k);

/** Rounds that start alike, split by how they end, on one clock. The third row shows where they part. */
export function Endings() {
  const { M, Q, H, R, side, focus, open, frames } = usePlaycall();
  const { pool } = useRounds();
  const att = side === "att";
  const T = M.them.name;
  const openings = att ? M.openings.map((o) => ({ ...o, n: pool.filter((r) => r.opening === o.key).length })).filter((o) => o.n) : [];
  const [start, setStart] = useState(() => M.openings.find((o) => o.key !== "over" && o.name === focus.path[0])?.key ?? "all");
  const from = openings.some((o) => o.key === start) ? start : "all";
  const [ends, setEnds] = useState<readonly [string, string]>(() => {
    // the two sites with the most plants, or one site and no plant where the other is hardly used
    const { by, no } = M.mix(pool);
    const [a, b] = [...M.sites].sort((x, y) => by[y] - by[x]);
    if (!b || (by[b] < 3 && no > by[b])) return [a, "no"];
    return a < b ? [a, b] : [b, a];
  });
  const [first, setFirst] = useState(5);
  const [view, setView] = useState<"heat" | "players">("heat");
  const names: Record<string, string> = { ...Object.fromEntries(M.sites.map((z) => [z, z])), no: "No plant", win: `${T} win`, lose: `${T} lose` };
  const options = [
    ...M.sites.map((z) => [z, `Ends at ${z}`] as const),
    ["no", "No plant"] as const,
    ["win", `${T} win`] as const,
    ["lose", `${T} lose`] as const,
  ];
  const [a, b] = ends;
  const rs = useMemo(() => (from === "all" ? pool : pool.filter((r) => r.opening === from)), [pool, from]);
  const groups = useMemo(() => [rs.filter(isEnd(a)), rs.filter(isEnd(b))], [rs, a, b]);
  const times = GAPS.map((d) => first + d);
  const heat = useMemo(
    () =>
      GAPS.map((d) =>
        groups.map((g) =>
          H.density(
            H.points(
              g.filter((r) => M.live(r, first + d)),
              first + d,
            ),
            2.4,
          ),
        ),
      ),
    [H, M, groups, first],
  );
  const lines = useMemo(() => {
    if (!att || groups.some((g) => g.length < 6)) return null;
    const of = (kind: Line) => Q.recognise(rs, isEnd(a), isEnd(b), kind, R.look ? { c: R.look.callout, t: R.look.t } : undefined);
    return { tape: of("tape"), look: R.look ? of("look").filter((p) => p.t >= R.look!.t) : [], see: of("see") };
  }, [Q, R.look, att, rs, groups, a, b]);
  const until = first + 20;
  if (!pool.length) return <Empty>No rounds under these filters.</Empty>;
  /** Picking the ending of the other row swaps the two. */
  const pick = (row: 0 | 1, k: string) => setEnds(row === 0 ? [k, k === b ? a : b] : [k === a ? b : a, k]);
  const began = from === "all" ? "All openings" : M.openingName(from);
  return (
    <div className="endings">
      <Row justify="space-between">
        <h1>{att ? "Same start. Two endings." : "Same defense. Two endings."}</h1>
        <Row gap={20}>
          {att && (
            <Pick
              label="Start from"
              value={from}
              on={setStart}
              options={[["all", "Any opening", pool.length], ...openings.map((o) => [o.key, o.name, o.n] as const)]}
            />
          )}
          <Seg
            value={view}
            on={setView}
            options={[
              ["heat", "Heat"],
              ["players", "Players"],
            ]}
          />
        </Row>
      </Row>
      <div className={cx("endings-grid", !att && "no-cues")}>
        <div />
        {times.map((t, i) => (
          <div key={i} className="mono snap-time">
            {clock(t)}
          </div>
        ))}
        {att && <h3 className="cues-title">What gives it away by {clock(until)}</h3>}
        {([0, 1] as const).map((row) => {
          const k = ends[row];
          const g = groups[row];
          return (
            <Fragment key={row}>
              <div className="ending">
                <i style={{ background: COLORS[row] }} />
                <Pick big value={k} on={(v) => pick(row, v)} options={options.map(([v, label]) => [v, label, rs.filter(isEnd(v)).length] as const)} />
                <button
                  className="hero"
                  onClick={() =>
                    open({
                      title: `${began}, ${options.find((o) => o[0] === k)?.[1]}`,
                      sub: `${T} win the round`,
                      rs: g,
                      hit: (r) => !!r.w,
                      base: 0.5,
                      t: until,
                    })
                  }
                >
                  {g.length}
                  <i> {g.length === 1 ? "round" : "rounds"}</i>
                </button>
                {k !== "win" && k !== "lose" && (
                  <span className="small">
                    {T} won {g.filter((r) => r.w).length}
                  </span>
                )}
              </div>
              {times.map((t, i) => {
                const live = g.filter((r) => M.live(r, t));
                return (
                  <Fit key={i}>
                    {(w, h) => (
                      <Field
                        w={w}
                        h={h}
                        box={att ? frames.close : frames.back}
                        heat={view === "heat" ? { a: heat[i][row], color: COLORS[row], opacity: row ? 0.85 : 1 } : null}
                      >
                        {view === "players" ? (
                          <Formation rs={live} t={t} names={M.them.roster} r={30} second={false} color={COLORS[row]} />
                        ) : (
                          i < 3 && (
                            <Moves rs={live} from={t} to={(r) => Math.min(t + 10, r.pt || r.dur, r.dur)} who={att ? undefined : five} cap={3} min={0.4} />
                          )
                        )}
                      </Field>
                    )}
                  </Fit>
                );
              })}
            </Fragment>
          );
        })}
        <div className="ending difference">
          <b>The difference</b>
          {[a, b].map((k, i) => (
            <span key={k}>
              <i style={{ background: COLORS[i] }} />
              {M.sites.includes(k) ? `more ${k}` : names[k]}
            </span>
          ))}
        </div>
        {times.map((t, i) => (
          <Fit key={i}>
            {(w, h) => (
              <Field
                w={w}
                h={h}
                box={att ? frames.close : frames.back}
                heat={groups.every((g) => g.length) ? { a: heat[i][0], b: heat[i][1], less: INK } : null}
              />
            )}
          </Fit>
        ))}
        {att ? (
          <>
            <Cueing rs={rs} ends={ends} names={names} until={until} few={Math.min(groups[0].length, groups[1].length) < 8} />
            <div className="ending recog-label">
              <b>How early can you tell?</b>
              <span className="small">
                {groups[0].length + groups[1].length} of {rs.length} rounds, the ones with these endings. Each is judged without its own match.
              </span>
            </div>
            <div className="recog">
              <Fit>
                {(w, h) =>
                  lines ? (
                    <Recognise w={w} h={h} lines={lines} look={R.look?.callout} first={first} setFirst={setFirst} />
                  ) : (
                    <div className="few" style={{ margin: 10 }}>
                      Fewer than 6 rounds on one side. Nothing to test.
                    </div>
                  )
                }
              </Fit>
            </div>
          </>
        ) : (
          <div className="small endings-note">
            Which end they plant on is the attackers&apos; choice, so there is nothing here to read from {T}. Use the maps to see how {T} stood in each case.
            First snapshot
            <span style={{ width: 260 }}>
              <Slider value={first} on={setFirst} max={25} step={2.5} label="First snapshot" />
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Which signs separate the two endings, by the weaker half of the season. */
function Cueing({ rs, ends, names, until, few }: { rs: Round[]; ends: readonly [string, string]; names: Record<string, string>; until: number; few: boolean }) {
  const { M, Q, open } = usePlaycall();
  const { since } = useSince();
  const [a, b] = ends;
  const { best, same } = useMemo(() => Q.giveaways(rs, isEnd(a), isEnd(b), until), [Q, rs, a, b, until]);
  return (
    <div className="cues">
      {few && <div className="few">Few rounds on one side. Treat every line here as a guess.</div>}
      <div className="cues-head">
        <span />
        <span className="op">{names[a]}</span>
        <span>{names[b]}</span>
      </div>
      {best.map((x) => (
        <button
          key={x.label}
          onClick={() =>
            open({
              title: `${x.label}, ${clock(x.t)}`,
              sub: `Ends: ${names[a]}`,
              rs: rs.filter((r) => M.live(r, x.t) && x.f(r)),
              hit: isEnd(a),
              base: rs.filter(isEnd(a)).length / rs.length,
              t: x.t,
            })
          }
        >
          <span>
            {x.label}
            <em>
              {clock(x.t)}
              {x.know === 0 ? ", recording only" : ""}
            </em>
          </span>
          <b className="op">
            {x.a[0]}
            <i>/{x.a[1]}</i>
          </b>
          <b>
            {x.b[0]}
            <i>/{x.b[1]}</i>
          </b>
        </button>
      ))}
      {best.length ? (
        <p className="small" style={{ paddingTop: 8 }}>
          Picked from many cues{since ? ", the latest rounds included" : ""}. Expect some to fade.
        </p>
      ) : (
        <p className="small">Nothing separates these two yet{since ? ` that also holds ${since.text}` : ""}.</p>
      )}
      {same.length > 0 && (
        <div className="same">
          <h3>Looks the same in both</h3>
          {same.slice(0, 2).map((x) => (
            <p key={x.label}>
              {x.label}, {clock(x.t)}
              <span>
                {x.a[0]}/{x.a[1]} and {x.b[0]}/{x.b[1]}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Share of rounds named right at each second, with the first second it clearly beats a guess. Dragging moves the snapshots. */
function Recognise({
  w,
  h,
  lines,
  look,
  first,
  setFirst,
}: {
  w: number;
  h: number;
  lines: Record<Line, Points>;
  look?: string;
  first: number;
  setFirst: (t: number) => void;
}) {
  const { Q } = usePlaycall();
  const { since } = useSince();
  const [left, right, end] = [14, w - 226, 45];
  const x = (t: number) => left + ((right - left) * t) / end;
  const floor = Math.min(
    0.35,
    ...Object.values(lines)
      .flat()
      .map((p) => Math.min(p.ok, p.guess) / p.n - 0.03),
  );
  const y = (v: number) => h - 20 - ((h - 30) * (v - floor)) / (1 - floor);
  const drag = useDrag((u) => setFirst(clamp(Math.round((u * end) / 2.5) * 2.5, 0, 25)));
  const label: Record<Line, [string, string]> = { tape: ["The recording", OPP], look: [`One look at ${look}`, INK], see: ["What defenders can see", OUR] };
  const shown = (["see", "look", "tape"] as const).filter((k) => lines[k].length);
  if (!lines.tape.length)
    return (
      <div className="few" style={{ margin: 10 }}>
        Too few rounds to test.
      </div>
    );
  const share = (p: Points[number]) => p.ok / p.n;
  const marks = shown.map((k) => ({ k, y: y(share(lines[k][lines[k].length - 1])), from: Q.beats(lines[k]) })).sort((p, q) => p.y - q.y);
  const spaced = marks.reduce<typeof marks>((out, m) => [...out, { ...m, y: Math.max(m.y, out.length ? out[out.length - 1].y + 16 : 0) }], []);
  return (
    <div style={{ position: "relative", width: w, height: h }}>
      <svg width={w} height={h}>
        <rect x={x(first)} y="4" width={x(Math.min(end, first + 30)) - x(first)} height={h - 22} fill="#fff" opacity=".045" />
        {GAPS.map((d) => first + d <= end && <line key={d} x1={x(first + d)} x2={x(first + d)} y1="4" y2={h - 18} stroke={INK} opacity=".5" />)}
        <path d={polyline(lines.tape.map((p) => [x(p.t), y(p.guess / p.n)]))} fill="none" stroke="#6B7F9A" strokeWidth="1.5" strokeDasharray="4 4" />
        <text x={x(2)} y={y(lines.tape[0].guess / lines.tape[0].n) - 6} fontSize="12.5" fill={INK3}>
          a guess
        </text>
        {[0.5, 1].map((v) => (
          <g key={v}>
            <line x1={x(0)} x2={x(end)} y1={y(v)} y2={y(v)} stroke="#1D2D49" />
            <text x={x(end) - 4} y={y(v) + (v === 1 ? 13 : -4)} textAnchor="end" fontSize="12" fill={INK3}>
              {v * 100}% right
            </text>
          </g>
        ))}
        {shown.map((k) => {
          const [name, color] = label[k];
          const from = Q.beats(lines[k]);
          return (
            <g key={k}>
              <path d={polyline(lines[k].map((p) => [x(p.t), y(share(p))]))} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" />
              {lines[k].map((p) => {
                const [lo, hi] = interval(p.ok, p.n);
                return (
                  <circle
                    key={p.t}
                    cx={x(p.t)}
                    cy={y(share(p))}
                    r="7"
                    fill="transparent"
                    data-tip={`${name}, ${clock(p.t)}|Right in ${p.ok} of ${p.n}, likely ${pct(lo, 1)} to ${pct(hi, 1)}%. A guess gets ${p.guess}.${since ? ` ${since.label} ${p.okNow} of ${p.nNow}` : ""}`}
                  />
                );
              })}
              {from && <circle cx={x(from.t)} cy={y(share(from))} r="5.5" fill={color} stroke={DEEP} strokeWidth="2" />}
            </g>
          );
        })}
        {spaced.map((m) => (
          <text key={m.k} x={x(end) + 10} y={m.y + 4} fontSize="13" fontWeight="600" fill={label[m.k][1]}>
            {label[m.k][0]}
            {m.from ? `, from ${clock(m.from.t)}` : ": no better"}
          </text>
        ))}
        {[0, 10, 20, 30, 40].map((s) => (
          <text key={s} x={x(s)} y={h - 4} fontSize="12" fill={INK3} textAnchor="middle" fontFamily="var(--font-mono)">
            {clock(s)}
          </text>
        ))}
      </svg>
      <div
        {...drag}
        role="slider"
        aria-label="First snapshot"
        aria-valuemin={0}
        aria-valuemax={25}
        aria-valuenow={first}
        aria-valuetext={clock(first)}
        tabIndex={0}
        style={{ position: "absolute", left, width: right - left, top: 0, bottom: 18, cursor: "ew-resize", touchAction: "none", pointerEvents: "auto" }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setFirst(Math.min(25, first + 2.5));
          if (e.key === "ArrowLeft") setFirst(Math.max(0, first - 2.5));
        }}
      />
    </div>
  );
}
