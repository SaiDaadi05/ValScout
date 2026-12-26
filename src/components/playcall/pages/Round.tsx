"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { title } from "@/lib/format";
import { useIcons } from "@/lib/icons";
import { polyline } from "@/lib/playcall/heat";
import { clamp, clock, day, sum } from "@/lib/playcall/math";
import type { Round as OneRound } from "@/lib/playcall/model";
import { abilityName } from "@/lib/playcall/names";
import { useBring } from "../../board2d/bring";
import { DEEP, INK, INK3, OPP, OUR } from "../colors";
import { RoundMap, teamColor } from "../field";
import { Agent, cx, Ends, Fit, Pick, PlayButton, type Player, Row, Seg, Slider, useDrag, usePlay } from "../kit";
import { useOpFrame } from "../OperatorContext";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { Empty } from "./shared";

/** One round on the map, with everything ten players did running down the clock beside it. */
export function Round() {
  const { M, V, focus } = usePlaycall();
  const { pool } = useRounds();
  const first = useMemo(() => V.example(pool.filter((r) => r.pt !== null)) ?? V.example(pool) ?? V.example(M.them.r), [M, V, pool]);
  // the round in the address, for a reload or a shared link
  const [linked] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    return { id: q.get("r") ?? "", t: Number(q.get("t")) || 0 };
  });
  const round = focus.round ?? linked;
  const r = (round.id && M.byId(round.id)) || first;
  if (!r) return <Empty>No rounds under these filters.</Empty>;
  const start = round.id === r.id ? round.t : 0;
  return <Watch key={`${r.id}|${start}`} r={r} start={start} />;
}

function Watch({ r, start }: { r: OneRound; start: number }) {
  const { M, V, setFocus, setSide, frames } = usePlaycall();
  const { show: showOperator } = useOpFrame();
  const bring = useBring();
  const T = r.T;
  const max = Math.min(120, Math.ceil(r.dur));
  const p = usePlay(max, Math.min(start, max), 4);
  const [selected, setSelected] = useState<number | null>(null);
  const [show, setShow] = useState({ trails: true, utility: true, names: true });
  const [beside, setBeside] = useState<string | null>(null);
  const moments = useMemo(() => V.story(r), [V, r]);
  const events = useMemo(() => V.events(r), [V, r]);
  const drift = useMemo(() => V.drift(r), [V, r]);
  const alike = useMemo(() => V.similar(r, T.r, 8), [V, r, T]);
  const mix = M.mix(alike.map((x) => x.r));
  const other = beside ? M.byId(beside) : undefined;
  const list = T.r.filter((x) => x.g === r.g);
  const at = list.indexOf(r);
  const color = r.team === "them" ? OPP : OUR;
  const { set, stop, toggle, t } = p;
  const jump = useCallback(
    (s: number) => {
      stop();
      set(clamp(s, 0, max));
    },
    [set, stop, max],
  );
  const step = useCallback(
    (way: 1 | -1) => {
      const e = way > 0 ? events.find((x) => x.t > t + 0.1) : [...events].reverse().find((x) => x.t < t - 0.1);
      if (e) jump(e.t);
    },
    [events, t, jump],
  );
  const openRound = (x: OneRound | undefined) => x && setFocus({ round: { id: x.id, t: Math.min(t, x.dur) } });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(on.tagName) || on.isContentEditable || on.getAttribute("role") === "slider") return;
      // a focused button already answers to the space bar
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
  const holder = T === M.them ? r.pn[r.O?.find((c) => c[0] < 5 && c[1] === 0)?.[0] ?? -1] : undefined;
  const winner = r.w ? T.name : T.games[r.g].opp;
  return (
    <div className="round">
      <div className="round-map">
        <Fit>
          {(w, h) => (
            <RoundMap
              r={r}
              t={t}
              w={w}
              h={h}
              box={frames.full}
              size={21}
              names={show.names}
              trails={show.trails ? 8 : 0}
              utilFor={show.utility ? 9 : 0}
              selected={selected}
              onSelect={setSelected}
              focus={selected !== null}
              whole={selected}
            />
          )}
        </Fit>
        <Row gap={14}>
          <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous event" data-tip="Previous event|Left arrow">
            ‹
          </button>
          <PlayButton p={p} size={42} />
          <button className="icon-btn" onClick={() => step(1)} aria-label="Next event" data-tip="Next event|Right arrow">
            ›
          </button>
          <span className="mono round-clock">{clock(t, r.pt)}</span>
          <Slider value={t} on={jump} max={max} />
          <Seg
            label="Speed"
            value={p.rate}
            on={p.setRate}
            options={[
              [1, "1×"],
              [4, "4×"],
              [8, "8×"],
            ]}
          />
        </Row>
        <Row gap={16} className="layers">
          <span>Show</span>
          {(["trails", "utility", "names"] as const).map((k) => (
            <button key={k} className={cx("toggle", show[k] && "on")} aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>
              {title(k)}
            </button>
          ))}
          {selected !== null && (
            <button className="link" onClick={() => setSelected(null)}>
              {r.pn[selected]}: whole path, white dots are records. Show all ten
            </button>
          )}
          <button className="link" style={{ marginLeft: "auto" }} onClick={() => void bring.round(r, t)} data-tip="Put it on the board|As a plan you can change, at this second">
            Put on the board
          </button>
        </Row>
      </div>
      {other ? (
        <Beside r={r} other={other} p={p} alike={alike.map((x) => x.r)} list={list} setBeside={setBeside} openRound={openRound} jump={jump} />
      ) : (
        <Fit>{(w, h) => <Score r={r} w={w} h={h} t={t} max={max} jump={jump} selected={selected} setSelected={setSelected} off={drift.off} />}</Fit>
      )}
      <div className="round-side">
        <Pick big value={r.g} on={(g) => openRound(T.r.find((x) => x.g === +g))} options={T.games.map((g, i) => [i, `${g.opp}, ${day(g.date)}`] as const)} />
        <Row gap={8}>
          <button className="icon-btn" onClick={() => openRound(list[at - 1])} disabled={at <= 0} aria-label="Previous round">
            ‹
          </button>
          <Pick
            value={r.id}
            on={(id) => openRound(M.byId(id))}
            options={list.map((x) => [x.id, `Round ${x.rn}`, `${x.s ? "Def" : "Att"}, ${x.w ? "won" : "lost"}`] as const)}
          />
          <button className="icon-btn" onClick={() => openRound(list[at + 1])} disabled={at === list.length - 1} aria-label="Next round">
            ›
          </button>
        </Row>
        {alike.length > 0 && (
          <button className={cx("link", other && "waiting")} style={{ alignSelf: "flex-start" }} onClick={() => setBeside(other ? null : alike[0].r.id)}>
            {other ? "Stop comparing" : "Compare with another round"}
          </button>
        )}
        {holder && (
          <button
            className="link"
            style={{ alignSelf: "flex-start" }}
            onClick={() => {
              setSide(r.s ? "def" : "att");
              showOperator("rounds", { round: r.id, set: null });
            }}
            data-tip="Follow the Operator|This round in the Operator section"
          >
            {holder} with the Operator
          </button>
        )}
        <div className="win-now">
          <span className="hero" style={{ color }}>
            {Math.round(M.chance(r, t) * 100)}%
          </span>
          <span>
            {T.name} win chance now
            <em>{winner} won the round</em>
          </span>
        </div>
        <section>
          <h3>Jump to</h3>
          {moments.map((m, i) => (
            <button key={i} className={cx("jump", Math.abs(t - m.t) < 1 && "on")} onClick={() => jump(m.t)}>
              <span className="mono">{clock(m.t, r.pt)}</span>
              <span>
                {m.label}
                <em>{m.swing === undefined ? m.detail : `${m.detail}, ${T.name} ${m.swing > 0 ? "+" : "−"}${Math.round(Math.abs(m.swing) * 100)}`}</em>
              </span>
            </button>
          ))}
        </section>
        <section>
          <h3>
            {drift.name}, {drift.n} rounds
          </h3>
          {drift.off !== null ? (
            <button className="link" onClick={() => jump(drift.off!)}>
              Leaves the pattern at {clock(drift.off)}
            </button>
          ) : (
            <p>{drift.points.length ? "Runs like the others." : "Too few rounds like it to compare."}</p>
          )}
        </section>
        {alike.length > 0 && (
          <section>
            <h3>Most alike, {alike.length} rounds</h3>
            <Ends mix={mix} read={M.topSite(mix)} h={22} fs={12} width={224} />
            <div className="similar">
              {alike.slice(0, 4).map((x) => (
                <button
                  key={x.r.id}
                  className={cx(beside === x.r.id && "on")}
                  onClick={() => setBeside(beside === x.r.id ? null : x.r.id)}
                  data-tip={`${M.roundName(x.r)}|Click to play it beside this round`}
                >
                  {M.roundTag(x.r)}
                  <em>{x.r.site ?? "–"}</em>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** A second round on the same clock. */
function Beside({
  r,
  other,
  p,
  alike,
  list,
  setBeside,
  openRound,
  jump,
}: {
  r: OneRound;
  other: OneRound;
  p: Player;
  alike: OneRound[];
  list: OneRound[];
  setBeside: (id: string) => void;
  openRound: (x: OneRound) => void;
  jump: (t: number) => void;
}) {
  const { M, frames } = usePlaycall();
  const ends = (x: OneRound) => (x.site ? `plants ${x.site}` : "no plant");
  const own = (x: OneRound) => (x.s === 0 ? M.attackers(x) : M.defenders(x));
  const options = [
    ...alike.map((x) => [x.id, M.roundTag(x), `alike, ${ends(x)}`] as const),
    ...list.filter((x) => x !== r && x.s === r.s && !alike.includes(x)).map((x) => [x.id, M.roundTag(x), ends(x)] as const),
  ];
  const count = (x: OneRound, z: string, t: number) => own(x).filter((j) => M.zoneOf(x, t, j) === z && M.aliveAt(x, j, t)).length;
  const now = (x: OneRound, z: string) => count(x, z, Math.min(p.t, x.dur));
  const split = useMemo(() => {
    for (let t = 5; t < Math.min(r.dur, other.dur, 60); t += 2.5) if (sum(M.zones.map((z) => Math.abs(count(r, z, t) - count(other, z, t)))) >= 4) return t;
    return null;
  }, [M, r, other]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="compare">
      <Row justify="space-between">
        <Pick
          big
          label="Beside it"
          value={other.id}
          on={setBeside}
          options={options.some(([id]) => id === other.id) ? options : [[other.id, M.roundTag(other)] as const, ...options]}
        />
        <button className="link" onClick={() => openRound(other)}>
          Open this one
        </button>
      </Row>
      <Fit>{(w, h) => <RoundMap r={other} t={Math.min(p.t, other.dur)} w={w} h={h} box={frames.full} size={21} />}</Fit>
      <table>
        <thead>
          <tr>
            <th>
              {r.T.name} players at {clock(p.t)}
            </th>
            {M.zones.map((z) => (
              <th key={z}>{z}</th>
            ))}
            <th>Ends</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              [r, "Left"],
              [other, "Right"],
            ] as const
          ).map(([x, label]) => (
            <tr key={label}>
              <td>
                {label}, {M.roundTag(x)}
              </td>
              {M.zones.map((z) => (
                <td key={z} className={now(r, z) !== now(other, z) ? "diff" : ""}>
                  {now(x, z)}
                </td>
              ))}
              <td>{x.site ? `Plant ${x.site}` : "No plant"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {split !== null ? (
        <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => jump(split)}>
          They stop looking alike at {clock(split)}
        </button>
      ) : (
        <span className="small">They stay alike for the first minute.</span>
      )}
    </div>
  );
}

/** Ten players side by side while time runs down. The gap in a line is a stretch the data does not cover. */
function Score({
  r,
  w,
  h,
  t,
  max,
  jump,
  selected,
  setSelected,
  off,
}: {
  r: OneRound;
  w: number;
  h: number;
  t: number;
  max: number;
  jump: (t: number) => void;
  selected: number | null;
  setSelected: (j: number | null) => void;
  off: number | null;
}) {
  const { M } = usePlaycall();
  const { ability: icon } = useIcons();
  const [top, bottom, middle, chance] = [62, 8, 54, 46];
  const col = (w - middle - chance) / 10;
  const x = (j: number) => (j < 5 ? col * (j + 0.5) : col * 5 + middle + col * (j - 5 + 0.5));
  const y = (s: number) => top + ((h - bottom - top) * s) / max;
  const center = col * 5 + middle / 2;
  const drag = useDrag((_, v) => jump(((v * h - top) / (h - bottom - top)) * max));
  const color = r.team === "them" ? OPP : OUR;
  const win = (q: number) => w - chance + 6 + (chance - 10) * q;
  const curve = useMemo(() => Array.from({ length: Math.floor(max) + 1 }, (_, s) => [s, M.chance(r, s)] as const), [M, r, max]);
  // two throws of one player close together stand side by side
  const throws = useMemo(() => {
    const px = (h - bottom - top) / max;
    const last = new Map<number, { at: number; k: number }[]>();
    return r.C.filter((c) => c[0] >= -1 && c[0] <= max).map((c) => {
      const at = Math.max(0, c[0]) * px;
      const own = last.get(c[1]) ?? [];
      const k = own.some((q) => q.k === 0 && at - q.at < 19) ? 1 : 0;
      last.set(c[1], [...own, { at, k }]);
      return { c, k };
    });
  }, [r, h, max, bottom, top]);
  const lives = useMemo(
    () =>
      r.pn.map((_, j) => {
        const died = r.K.find((k) => k[2] === j);
        const end = died ? died[0] : r.dur;
        const S = Array.from({ length: (r.S[j]?.length ?? 0) / 3 }, (_, i) => r.S[j][i * 3]);
        const parts: { from: number; to: number; known: boolean }[] = [];
        let from = 0;
        for (let i = 1; i < S.length; i++) {
          if (S[i] - S[i - 1] <= 6 || S[i] >= end + 1) continue;
          parts.push({ from, to: Math.max(0, S[i - 1]), known: true }, { from: Math.max(0, S[i - 1]), to: S[i], known: false });
          from = S[i];
        }
        parts.push({ from, to: end, known: true });
        return parts.filter((q) => q.to > q.from);
      }),
    [r],
  );
  return (
    <>
      <svg width={w} height={h}>
        {r.pn.map((n, j) => (
          <g key={j} opacity={selected !== null && selected !== j ? 0.35 : 1}>
            {selected === j && <rect x={x(j) - col / 2} y="0" width={col} height={h} fill="#fff" opacity=".06" />}
            {lives[j].map((q, i) => (
              <line
                key={i}
                x1={x(j)}
                x2={x(j)}
                y1={y(q.from)}
                y2={y(Math.min(q.to, max))}
                stroke={teamColor(r, j)}
                strokeWidth={q.known ? 3 : 1.5}
                strokeDasharray={q.known ? undefined : "2 5"}
                opacity={q.known ? 0.7 : 0.6}
                data-tip={q.known ? undefined : `No record of ${n} for ${Math.round(q.to - q.from)} s`}
              />
            ))}
          </g>
        ))}
        {Array.from({ length: 11 }, (_, i) => i * 10)
          .filter((s) => s < max && (r.pt === null || s < r.pt - 3))
          .map((s) => (
            <text key={s} x={center} y={y(s) + 4} textAnchor="middle" fontSize="12.5" fill={INK3} fontFamily="var(--font-mono)">
              {clock(s)}
            </text>
          ))}
        {r.pt !== null && (
          <g>
            <line x1="0" x2={w} y1={y(r.pt)} y2={y(r.pt)} stroke="#fff" strokeWidth="2" />
            <rect x={col * 5} y={y(r.pt) - 11} width={middle} height="22" fill="#fff" />
            <text x={center} y={y(r.pt) + 4.5} textAnchor="middle" fontSize="13" fontWeight="760" fill={DEEP}>
              Spike {r.site}
            </text>
          </g>
        )}
        {r.df !== null && (
          <g>
            <line x1="0" x2={w} y1={y(r.df)} y2={y(r.df)} stroke={INK3} strokeWidth="2" />
            <text x={center} y={y(r.df) - 5} textAnchor="middle" fontSize="12" fill={INK}>
              Defuse
            </text>
          </g>
        )}
        <path d={`${polyline([[win(0), y(0)], ...curve.map(([s, q]): [number, number] => [win(q), y(s)]), [win(0), y(max)]])}z`} fill={color} opacity=".35" />
        <line x1={win(0.5)} x2={win(0.5)} y1={top} y2={h - bottom} stroke="#8195B3" strokeDasharray="2 4" />
        {["Win", "chance"].map((s, i) => (
          <text key={s} x={w - chance / 2 + 2} y={28 + i * 15} textAnchor="middle" fontSize="11.5" fill={INK3}>
            {s}
          </text>
        ))}
        {r.K.filter((k) => k[0] <= max).map((k, i) => (
          <g
            key={i}
            opacity={k[0] <= t ? 1 : 0.6}
            data-tip={`${clock(k[0], r.pt)}|${r.pn[k[1]]} kills ${r.pn[k[2]]}, ${title(M.weapons[k[3]] ?? "") || "ability"}`}
          >
            <line x1={x(k[1])} x2={x(k[2])} y1={y(k[0])} y2={y(k[0])} stroke={INK} strokeWidth="1.5" opacity=".8" />
            <circle cx={x(k[1])} cy={y(k[0])} r="4.5" fill={INK} />
            <path
              d="M-5.5-5.5L5.5 5.5M5.5-5.5L-5.5 5.5"
              transform={`translate(${x(k[2])} ${y(k[0])})`}
              stroke={teamColor(r, k[2])}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
        ))}
        {throws.map(({ c, k }, i) => {
          const a = M.abilityOf(c);
          const src = icon(a)?.src;
          return (
            <g
              key={i}
              transform={`translate(${x(c[1]) + (k ? 11 : -11)} ${y(Math.max(0, c[0]))})`}
              opacity={c[0] <= t ? 1 : 0.55}
              data-tip={`${clock(c[0], r.pt)}, ${abilityName(a)}|${r.pn[c[1]]} from ${M.names[M.floor.calloutAt(c[3], c[4])]}`}
            >
              <rect x="-9" y="-9" width="18" height="18" rx="3" fill="#0A1220" stroke={teamColor(r, c[1])} strokeWidth="1.2" />
              {src && <image href={src} x="-7" y="-7" width="14" height="14" />}
            </g>
          );
        })}
        {off !== null && (
          <g>
            <line x1="0" x2={col * 5} y1={y(off)} y2={y(off)} stroke={INK} strokeDasharray="5 4" />
            <text x="2" y={y(off) - 4} fontSize="11.5" fill={INK}>
              leaves the pattern
            </text>
          </g>
        )}
        <line x1="0" x2={w} y1={y(t)} y2={y(t)} stroke="#fff" strokeWidth="1.5" />
        <path d={`M${w - 1} ${y(t) - 6}l-8 6 8 6z`} fill="#fff" />
      </svg>
      <div
        {...drag}
        role="slider"
        aria-label="Time"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(t)}
        aria-valuetext={clock(t, r.pt)}
        tabIndex={0}
        style={{ position: "absolute", left: col * 5, width: middle, top: 0, bottom: 0, cursor: "ns-resize", touchAction: "none" }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") jump(t + 1);
          if (e.key === "ArrowUp") jump(t - 1);
        }}
      />
      {r.pn.map((n, j) => (
        <button
          key={j}
          className={cx("score-name", selected === j && "on")}
          style={{ left: x(j) - col / 2, width: col }}
          aria-pressed={selected === j}
          onClick={() => setSelected(selected === j ? null : j)}
        >
          <Agent a={r.ag[j]} size={32} color={teamColor(r, j)} />
          <span>{n}</span>
        </button>
      ))}
    </>
  );
}
