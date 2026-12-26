"use client";

import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { HOW_NAME, isCarried, isNew, type OpRound } from "@/lib/operator/ownership";
import { LAYERS, OPENING, SPANS, type Layer, type Mark, type Span } from "@/lib/operator/positions";
import { clamp, clock, count, day, pct, plural } from "@/lib/playcall/math";
import { polyline } from "@/lib/playcall/heat";
import { abilityName, agentName } from "@/lib/playcall/names";
import { GRAY, INK, OPP, RAIL } from "../../colors";
import { Field, MapText, useScale, type HeatLayer } from "../../field";
import { Ability, cx, Fit, Pick, Row, Seg, useSize } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Marks, Quiet, roundLine, Share, SpotNames, Spots, useProof } from "./parts";
import { Profile, useVersions, VersionMap, VersionPicker } from "./Profile";

type Draw = "spots" | "heat" | "areas" | "rounds" | "paths";
const DRAWS: [Draw, string][] = [
  ["spots", "Spots"],
  ["heat", "Heat"],
  ["areas", "Areas"],
  ["rounds", "Every round"],
  ["paths", "Paths"],
];
type Split = "none" | "won" | "new" | "helped" | "players";
const WHOLE = SPANS.find((s) => s.key === "all")!.span;
/** Layers that are about one moment have nothing between two of them to draw. */
const naturalSpan = (l: Layer) => (l === "stand" ? OPENING : WHOLE);

/** Where the Operator is, at any part of the round, and everything about each place. */
export function PositionsView() {
  const { O, B, pick, set } = useOperator();
  const [layer, setLayer] = useState<Layer>("stand");
  const [span, setSpan] = useState<Span>(OPENING);
  const [draw, setDraw] = useState<Draw>("spots");
  const [split, setSplit] = useState<Split>("none");
  const [over, setOver] = useState(false);
  const os = B.op;
  const layers = useMemo(() => {
    const has = O.P.available(os);
    return LAYERS.filter((l) => has.includes(l.key));
  }, [O, os]);
  const players = O.H.players(os);
  const versions = useVersions();
  const marks = useMemo(() => O.P.marks(os, layer, span), [O, os, layer, span]);
  const about = LAYERS.find((l) => l.key === layer)!;

  const splits: [Split, string, [string, (o: OpRound) => boolean][]][] = [
    ["won", "Won and lost", [["They won", (o) => !!o.r.w], ["They lost", (o) => !o.r.w]]],
    ["new", "New and kept", [["New this round", (o) => o.start.some(isNew)], ["Kept from before", (o) => o.start.some(isCarried)]]],
    [
      "helped",
      "With and without help",
      [
        ["Teammate within 20 m", (o) => (O.S.company(o, 15)?.[0].d ?? 99) <= 20],
        ["Alone at 1:25", (o) => (O.S.company(o, 15)?.[0].d ?? 0) > 20],
      ],
    ],
    ...(players[1]?.[1] >= 3
      ? [
          [
            "players",
            `${players[0][0]} and ${players[1][0]}`,
            players.slice(0, 2).map(([n]) => [n, (o: OpRound) => !!o.lead && O.H.name(o, o.lead) === n]),
          ] as [Split, string, [string, (o: OpRound) => boolean][]],
        ]
      : []),
  ];
  const parts = splits.find((x) => x[0] === split)?.[2] ?? null;
  const spot = pick.spot;
  const here = useMemo(() => {
    if (spot === null) return [];
    const g = draw === "spots" && split === "none" ? O.P.groups(marks).find((x) => x.callout === spot) : undefined;
    return g?.marks ?? marks.filter((m) => O.H.callout(m) === spot);
  }, [O, marks, spot, draw, split]);
  const choose = (callout: number) => set({ spot: spot === callout ? null : callout });
  const view = (list: Mark[], rounds: OpRound[], w: number, h: number, color = OPP, max?: number) => (
    <PlaceMap list={list} rounds={rounds} draw={draw} span={span} w={w} h={h} color={color} max={max} onSpot={choose} spot={spot} />
  );
  const groupsMax = (lists: Mark[][]) => Math.max(1, ...lists.flatMap((l) => O.P.groups(l).map((g) => g.marks.length)));
  const player = pick.player;
  return (
    <div className="op-positions">
      <div className="op-side">
        <Seg
          label="What to look at"
          value={player !== null}
          on={(p) => set({ player: p ? (players[0]?.[0] ?? null) : null })}
          options={[
            [false, "Places"],
            [true, "Player"],
          ]}
        />
        {player === null ? (
          <>
            <div className="op-list" role="radiogroup" aria-label="Moments">
              {layers.map((l) => {
                const n = l.key === layer ? O.P.roundsIn(marks) : null;
                return (
                  <button
                    key={l.key}
                    role="radio"
                    aria-checked={layer === l.key}
                    className={cx(layer === l.key && "on")}
                    data-tip={`${l.label}|${l.about}`}
                    onClick={() => {
                      setLayer(l.key);
                      setSpan(naturalSpan(l.key));
                      set({ spot: null });
                    }}
                  >
                    {l.label}
                    {n !== null && <em>{n}</em>}
                  </button>
                );
              })}
            </div>
            <div>
              <h3>Drawn as</h3>
              <div className="op-words">
                {DRAWS.filter(([k]) => k !== "paths" || layer === "stand").map(([k, label]) => (
                  <button key={k} className={cx("toggle", draw === k && "on")} aria-pressed={draw === k} onClick={() => setDraw(k)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <h3>Compare</h3>
              <Pick value={split} on={setSplit} options={[["none", "Nothing"], ...splits.map(([k, label]) => [k, label] as const)]} />
              {parts && (
                <div style={{ marginTop: 10 }}>
                  <Seg
                    label="Layout"
                    value={over}
                    on={setOver}
                    options={[
                      [false, "Side by side"],
                      [true, "One map"],
                    ]}
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <VersionPicker versions={versions} />
        )}
      </div>
      <div className="op-map">
        {player !== null ? (
          <Fit>{(w, h) => <VersionMap versions={versions} w={w} h={h} />}</Fit>
        ) : !parts ? (
          <Fit>{(w, h) => view(marks, os, w, h)}</Fit>
        ) : over ? (
          <Fit>
            {(w, h) => (
              <Overlay
                a={marks.filter((m) => parts[0][1](m.o))}
                b={marks.filter((m) => parts[1][1](m.o))}
                names={[parts[0][0], parts[1][0]]}
                heat={draw === "heat"}
                w={w}
                h={h}
              />
            )}
          </Fit>
        ) : (
          <div className="op-pair">
            {parts.map(([label, f]) => {
              const own = os.filter(f);
              const list = marks.filter((m) => f(m.o));
              return (
                <div key={label}>
                  <h3>
                    {label}, {plural(own.length, "round")}
                  </h3>
                  <Fit>{(w, h) => (own.length ? view(list, own, w, h, OPP, groupsMax(parts.map(([, g]) => marks.filter((m) => g(m.o))))) : <Quiet title="No such rounds" />)}</Fit>
                </div>
              );
            })}
          </div>
        )}
        {player === null ? (
          <SpanBar span={span} set={setSpan} fixed={layer === "plant" || layer === "save"} />
        ) : (
          <p className="op-caption">Where they open, one circle per place. {versions.b ? `Gray: ${versions.b.label}` : ""}</p>
        )}
      </div>
      <div className="op-inspect">
        {player !== null ? (
          <Profile versions={versions} />
        ) : here.length && spot !== null ? (
          <Place name={O.H.place(spot)} list={here} of={os} close={() => set({ spot: null })} around={draw === "spots" && split === "none"} callout={spot} />
        ) : (
          <Places list={marks} title={about.label} about={about.about} on={choose} />
        )}
      </div>
    </div>
  );
}

function PlaceMap({
  list,
  rounds,
  draw,
  span,
  w,
  h,
  color,
  max,
  onSpot,
  spot,
}: {
  list: Mark[];
  rounds: OpRound[];
  draw: Draw;
  span: Span;
  w: number;
  h: number;
  color: string;
  max?: number;
  onSpot: (callout: number) => void;
  spot: number | null;
}) {
  const { M, frames } = usePlaycall();
  const { O } = useOperator();
  const proof = useProof();
  const total = O.P.roundsIn(list);
  const groups = useMemo(() => (draw === "spots" ? O.P.groups(list) : []), [O, list, draw]);
  const heat = useMemo((): HeatLayer | null => (draw === "heat" || draw === "spots" ? { points: list, sigma: draw === "heat" ? 2 : 2.4, color, opacity: draw === "heat" ? 1 : 0.8 } : null), [draw, list, color]);
  const areas = useMemo(() => (draw === "areas" ? O.P.areas(list) : []), [O, list, draw]);
  const fill = useMemo(() => {
    const top = areas[0]?.n ?? 1;
    return draw === "areas" ? Object.fromEntries(areas.map((a) => [a.callout, { color, opacity: 0.18 + 0.72 * (a.n / top) }])) : undefined;
  }, [areas, draw, color]);
  const selected = groups.find((g) => g.callout === spot) ?? null;
  return (
    <Field
      w={w}
      h={h}
      box={frames.full}
      heat={heat}
      fill={fill}
      onPick={draw === "areas" || draw === "heat" ? (c) => areaOf(list, c, O) && onSpot(c) : undefined}
      pickTip={(c) => {
        const n = new Set(list.filter((m) => O.H.callout(m) === c).map((m) => m.o.id)).size;
        return `${O.H.place(c)}|${n ? `${n} of ${total} rounds` : "Never here"}`;
      }}
    >
      {draw === "spots" && <Spots groups={groups} total={total} on={(g) => onSpot(g.callout)} selected={selected} max={max} color={color} />}
      {draw === "spots" && <SpotNames groups={groups} max={max} />}
      {draw === "areas" &&
        areas.slice(0, 9).map((a) => (
          <MapText key={a.callout} u={M.map.cen[a.callout][0]} v={M.map.cen[a.callout][1]} color={INK} size={13}>
            {`${O.H.place(a.callout)} ${a.n}`}
          </MapText>
        ))}
      {draw === "paths" && <Paths rounds={rounds} span={span} color={color} />}
      {(draw === "rounds" || draw === "paths") && <Marks marks={list} lines={draw === "rounds"} color={color} on={(m) => proof(roundLine(m.o), [m.o], [], { t: () => m.t })} small={draw === "paths"} />}
    </Field>
  );
}
const areaOf = (list: Mark[], c: number, O: ReturnType<typeof useOperator>["O"]) => list.some((m) => O.H.callout(m) === c);

/** The way of every carrier through the part of the round in view. Dashed where the feed has gaps. */
function Paths({ rounds, span, color }: { rounds: OpRound[]; span: Span; color: string }) {
  const { O, M } = { O: useOperator().O, M: usePlaycall().M };
  const s = useScale();
  const lines = useMemo(
    () =>
      rounds.flatMap((o) => {
        const c = o.lead;
        const win = c && O.P.window(o, span);
        if (!c || !win) return [];
        const out: { far: boolean; line: [number, number][] }[] = [];
        for (let t = Math.max(win[0], c.from); t <= Math.min(win[1], O.H.endOf(o, c)) + 0.01; t += 0.5) {
          const p = M.at(o.r, c.j, t);
          if (!p) break;
          const far = p.gap > 1.6 && p.q !== 0;
          let cur = out[out.length - 1];
          if (!cur || cur.far !== far) {
            const joint = cur?.line[cur.line.length - 1];
            out.push((cur = { far, line: joint ? [joint] : [] }));
          }
          cur.line.push([p.u * 1000, p.v * 1000]);
        }
        return out.filter((x) => x.line.length > 1).map((x) => ({ ...x, o }));
      }),
    [rounds, span, O, M],
  );
  return lines.map((x, i) => (
    <path
      key={i}
      d={polyline(x.line)}
      fill="none"
      stroke={x.o.r.w ? color : GRAY}
      strokeWidth={2.2 / s}
      opacity=".5"
      strokeLinejoin="round"
      strokeDasharray={x.far ? `${3 / s} ${5 / s}` : undefined}
    />
  ));
}

/** Two groups on one map: theirs in rose against gray, as marks or as the difference. */
function Overlay({ a, b, names, heat, w, h }: { a: Mark[]; b: Mark[]; names: [string, string]; heat: boolean; w: number; h: number }) {
  const { H, frames } = usePlaycall();
  const { O } = useOperator();
  const layer = useMemo((): HeatLayer | null => (heat ? { a: H.density(a, 2.4), b: H.density(b, 2.4), color: OPP, less: GRAY } : null), [heat, a, b, H]);
  const [ga, gb] = useMemo(() => [O.P.groups(a), O.P.groups(b)], [O, a, b]);
  const max = Math.max(1, ...[...ga, ...gb].map((g) => g.marks.length));
  return (
    <>
      <Field w={w} h={h} box={frames.full} heat={layer}>
        {!heat && <Spots groups={gb} total={O.P.roundsIn(b)} max={max} color={GRAY} quiet />}
        {!heat && <Spots groups={ga} total={O.P.roundsIn(a)} max={max} />}
      </Field>
      <div className="op-legend">
        <span>
          <i style={{ background: OPP }} /> {names[0]}, {O.P.roundsIn(a)}
        </span>
        <span>
          <i style={{ background: GRAY }} /> {names[1]}, {O.P.roundsIn(b)}
        </span>
        {heat && <span className="faint">Color shows where one group stands more often than the other</span>}
      </div>
    </>
  );
}

/** Which seconds of the round count: a preset, or both ends dragged by hand. */
function SpanBar({ span, set, fixed }: { span: Span; set: (s: Span) => void; fixed?: boolean }) {
  const [ref, w] = useSize();
  const grab = useRef<"from" | "to" | null>(null);
  const [lo, hi] = span.of === "hit" ? [-15, 30] : span.of === "plant" ? [-10, 40] : [0, 100];
  const x = (t: number) => ((t - lo) / (hi - lo)) * w;
  const name = (t: number) => (span.of ? `${t > 0 ? "+" : ""}${t} s` : clock(t));
  const preset = SPANS.find((s) => s.span.from === span.from && s.span.to === span.to && s.span.of === span.of);
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return Math.round(lo + clamp((e.clientX - b.left) / b.width, 0, 1) * (hi - lo));
  };
  const move = (t: number) => {
    if (grab.current === "from") set({ ...span, from: Math.min(t, span.to) });
    if (grab.current === "to") set({ ...span, to: Math.max(t, span.from) });
  };
  if (fixed) return <p className="op-caption">One moment per round, so there is no time to pick.</p>;
  const ticks = span.of ? [lo, 0, hi] : [0, 20, 40, 60, 80, 100];
  return (
    <div className="op-span">
      <Pick value={preset?.key ?? "own"} on={(k) => set(SPANS.find((s) => s.key === k)?.span ?? span)} options={[...SPANS.map((s) => [s.key, s.label] as const), ...(preset ? [] : [["own", "Your own"] as const])]} />
      <div
        ref={ref}
        className="op-span-rail"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const t = at(e);
          grab.current = Math.abs(t - span.from) < Math.abs(t - span.to) || t < span.from ? "from" : "to";
          move(t);
        }}
        onPointerMove={(e) => e.buttons & 1 && move(at(e))}
      >
        <svg width={w} height="34">
          <line x1="0" x2={w} y1="10" y2="10" stroke={RAIL} strokeWidth="4" />
          <line x1={x(span.from)} x2={x(span.to)} y1="10" y2="10" stroke={INK} strokeWidth="4" />
          {ticks.map((t) => (
            <text key={t} x={x(t)} y="31" fontSize="11.5" fill="#8195B3" textAnchor={t === lo ? "start" : t === hi ? "end" : "middle"}>
              {span.of && t === 0 ? (span.of === "hit" ? "site hit" : "plant") : name(t)}
            </text>
          ))}
          {(["from", "to"] as const).map((k) => (
            <circle key={k} cx={clamp(x(span[k]), 7, Math.max(7, w - 7))} cy="10" r="7" fill="#fff" />
          ))}
        </svg>
        {(["from", "to"] as const).map((k) => (
          <input
            key={k}
            type="range"
            aria-label={k === "from" ? "From" : "To"}
            aria-valuetext={name(span[k])}
            min={lo}
            max={hi}
            value={span[k]}
            onChange={(e) => {
              grab.current = k;
              move(+e.target.value);
            }}
          />
        ))}
      </div>
      <span className="mono op-span-text">
        {name(span.from)} to {name(span.to)}
      </span>
    </div>
  );
}

/** The places of a layer, most used first. */
function Places({ list, title, about, on }: { list: Mark[]; title: string; about: string; on: (callout: number) => void }) {
  const { O } = useOperator();
  const areas = O.P.areas(list);
  const total = O.P.roundsIn(list);
  if (!areas.length) return <Quiet title="Nothing here in this part of the round">Drag the ends of the bar under the map to look at more of it.</Quiet>;
  return (
    <>
      <div>
        <h2>{title}</h2>
        <p className="small">{about}.</p>
      </div>
      <div className="op-places">
        {areas.slice(0, 13).map((a) => (
          <button key={a.callout} onClick={() => on(a.callout)}>
            <span>{O.H.place(a.callout)}</span>
            <Share k={a.n} n={total} width="100%" />
            <b>{a.n}</b>
          </button>
        ))}
      </div>
      <p className="small">{plural(total, "round")}. Pick a place here or on the map to see who, when and what happens there.</p>
    </>
  );
}

function Place({ name, list, of, close, around, callout }: { name: string; list: Mark[]; of: OpRound[]; close: () => void; around: boolean; callout: number }) {
  const { O, show } = useOperator();
  const { M } = usePlaycall();
  const proof = useProof();
  const x = useMemo(() => {
    const c = around ? { u: list.reduce((s, m) => s + m.u, 0) / list.length, v: list.reduce((s, m) => s + m.v, 0) / list.length } : null;
    return O.P.inspect(list, of, (p) => (c ? M.meters(p, c) <= 9 : O.H.callout(p) === callout));
  }, [O, M, list, of, around, callout]);
  const rest = of.filter((o) => !x.rounds.includes(o));
  const how = count(list, (m) => HOW_NAME[m.c.how]);
  const names = (l: [string, number][], n = 2) => l.slice(0, n).map(([k, v]) => `${k} ${v}`).join(", ");
  const rows: [string, ReactNode][] = [
    ["Who", names(x.players)],
    ["Agent", names(x.agents.map(([a, n]) => [agentName(a), n]))],
    ["Got it", names(how)],
    ["There from", x.arrive === null ? "not read" : `${clock(x.arrive)}${x.leave !== null ? `, leaves around ${clock(x.leave)}` : ""}${x.stayed ? `, never left in ${x.stayed}` : ""}`],
    ["Company", x.known ? `${x.company.length ? names(x.company) : "nobody"}${x.alone ? `, alone in ${x.alone}` : ""} of ${x.known}` : "not read"],
    ["Contact there", `${x.contacts} of ${list.length}, hit first in ${x.hitFirst}`],
    ["Kills, deaths", `${x.kills} and ${x.died}`],
    ["Then goes to", x.next.length ? names(x.next, 3) : "stays or dies"],
  ];
  return (
    <>
      <Row justify="space-between" align="flex-start">
        <h2>{name}</h2>
        <button className="x" onClick={close} aria-label="Back to all places">
          ×
        </button>
      </Row>
      <Row gap={14} align="baseline">
        <span className="hero">
          {x.n}
          <i> of {x.of}</i>
        </span>
        <span className="small">
          {pct(x.n, x.of)}% of Operator rounds
          <br />
          {M.them.name} won {x.won}
        </span>
      </Row>
      <dl className="op-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
        {x.utility.length > 0 && (
          <div>
            <dt>Help there</dt>
            <dd className="op-icons">
              {x.utility.slice(0, 5).map(([key, n]) => {
                const [a, p] = key.split("|");
                return (
                  <span key={key} data-tip={`${abilityName(a)}|${p}, close to the Operator in ${plural(n, "round")}`}>
                    <Ability a={a} size={24} tip="" />
                    {n}
                  </span>
                );
              })}
            </dd>
          </div>
        )}
      </dl>
      <div className="op-examples">
        {[...x.rounds]
          .reverse()
          .slice(0, 4)
          .map((o) => (
            <button key={o.id} onClick={() => proof(name, [o], [], { t: () => list.find((m) => m.o === o)!.t })}>
              <span>
                {o.r.T.games[o.r.g].opp}, {day(o.r.T.games[o.r.g].date)} R{o.r.rn}
              </span>
              <em>{o.r.w ? "won" : "lost"}</em>
            </button>
          ))}
      </div>
      <Row gap={18}>
        <button className="act" onClick={() => proof(`${name}, ${plural(x.n, "round")}`, x.rounds, [], { t: (o) => list.find((m) => m.o === o)?.t ?? null })}>
          Open {plural(x.n, "round")}
        </button>
        <button className="link" onClick={() => show("rounds", { set: setOf(`Operator at ${name}`, x.rounds, rest), round: null })}>
          In the library
        </button>
      </Row>
    </>
  );
}
