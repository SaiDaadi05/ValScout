"use client";

import { useRef, useState, type PointerEvent as Press } from "react";
import { abilitySpec } from "@/lib/abilityData";
import { useIcons } from "@/lib/icons";
import { downAt, leadOf, legsOf, lifeOf, phaseAt, stamp } from "@/lib/plan/clock";
import { PHASES, setPhases } from "@/lib/plan/edit";
import { casterOf } from "@/lib/plan/place";
import { type AbilityObj, type AgentObj, BUY_TIME, PLANT_TIME, ROUND_TIME, type Team } from "@/lib/plan/types";
import { DEEP, INK2, INK3 } from "../playcall/colors";
import { cx, Fit } from "../playcall/kit";
import { desk } from "./desk";
import { Ic } from "./Ic";
import { Face } from "./Kit";
import { GOLD, colorOf } from "./marks";
import { useStore } from "./store";
import { Pop } from "./Top";

const half = (t: number, alt: boolean) => (alt ? Math.round(t * 10) / 10 : Math.round(t * 2) / 2);

/**
 * The plan on a clock: a column a player, time running down. Runs, utility, the plant and the phases
 * can be dragged to another moment.
 */
function Lanes({ w, h, teams }: { w: number; h: number; teams: Team[] }) {
  const doc = useStore(desk.doc, (d) => d)!;
  const t = useStore(desk.clock, (c) => c.t);
  const sel = useStore(desk.ui, (u) => u.sel);
  const icons = useIcons();
  const svg = useRef<SVGSVGElement>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const n = useRef(0);
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const m = doc.m;
  const hue = (o: { team: Team }) => colorOf(o.team, plan);
  const men = teams.flatMap((team) => page.objs.filter((o): o is AgentObj => o.kind === "agent" && o.team === team && !o.hide));
  const utils = page.objs.filter((o): o is AbilityObj => o.kind === "ability" && teams.includes(o.team) && !o.hide);
  const loose = utils.filter((u) => !men.some((a) => a.id === casterOf(page.objs, u)?.id));
  const cols = men.length + (loose.length ? 1 : 0);
  const many = cols > 7;
  const [left, top, bot] = [many ? 80 : 88, many ? 38 : 66, 12];
  const col = (w - left - 6) / Math.max(1, cols);
  // with both teams on it there is only room on the line itself
  const box = many ? 8 : 11;
  const x = (i: number) => left + col * (i + 0.5);
  const span = page.end - page.start || 1;
  const y = (s: number) => top + ((h - top - bot) * (s - page.start)) / span;
  const down = downAt(page);
  const cur = phaseAt(page, t);

  /** Follows the pointer; `f` gets the second it is at. */
  const drag = (e: Press, f: (s: number, alt: boolean, tag: string) => void, click?: () => void) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const tag = `clock${++n.current}`;
    const y0 = e.clientY;
    let moved = !click;
    const at = (q: { clientY: number }) => {
      const b = svg.current!.getBoundingClientRect();
      return page.start + ((((q.clientY - b.top) / b.height) * h - top) / (h - top - bot)) * span;
    };
    const go = (q: PointerEvent) => {
      if (!moved && Math.abs(q.clientY - y0) < 4) return;
      moved = true;
      const s = Math.max(page.start, Math.min(page.end, half(at(q), q.altKey)));
      setHeld(s);
      f(s, q.altKey, tag);
    };
    const up = () => {
      window.removeEventListener("pointermove", go);
      window.removeEventListener("pointerup", up);
      setHeld(null);
      if (!moved) click?.();
    };
    window.addEventListener("pointermove", go);
    window.addEventListener("pointerup", up);
    if (!click) go(e.nativeEvent);
  };
  const scrub = (e: Press) => {
    desk.pause();
    drag(e, () => {});
    const b = svg.current!.getBoundingClientRect();
    const seek = (q: { clientY: number }) => desk.seek(page.start + ((((q.clientY - b.top) / b.height) * h - top) / (h - top - bot)) * span);
    seek(e);
    const mv = (q: PointerEvent) => seek(q);
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const util = (u: AbilityObj, i: number, list: AbilityObj[], q: number) => {
    const l = lifeOf(u, abilitySpec(u.ability));
    // the ones close together sit on both sides of the line
    const near = list.slice(0, q).filter((o) => Math.abs(y(u.t) - y(o.t)) < 22).length;
    const px = many ? x(i) : Math.max(left - 4, Math.min(w - 13, x(i) + [16, -16, 38, -38][near % 4]));
    const color = hue(u);
    const on = sel.has(u.id);
    const off = Math.min(page.end, l.off);
    return (
      <g key={u.id} data-clock-util={u.id}>
        {l.off > l.on + 2.5 && !u.thrown && !many && (
          <>
            <rect x={px - 10} y={y(Math.max(page.start, u.t))} width={20} height={Math.max(3, y(off) - y(Math.max(page.start, u.t)))} fill={color} opacity={on ? 0.42 : 0.24} rx={3} />
            {Number.isFinite(l.off) && l.off <= page.end && (
              <rect x={px - 10} y={y(off) - 5} width={20} height={9} fill="transparent" className="ns" onPointerDown={(e) => drag(e, (s, _, tag) => desk.set([u.id], (o) => (o.kind === "ability" ? { ...o, dur: Math.max(0.5, Math.round((s - o.t) * 10) / 10) } : o), tag))}>
                <title>{`Gone at ${stamp(l.off, down).s}. Drag to change`}</title>
              </rect>
            )}
          </>
        )}
        <g
          className="grab"
          onPointerDown={(e) =>
            drag(
              e,
              (s, _, tag) => desk.set([u.id], (o) => (o.kind === "ability" ? { ...o, t: s } : o), tag),
              () => {
                desk.pick([u.id]);
                desk.seek(u.t);
              },
            )
          }
        >
          {on && <rect x={px - box - 3} y={y(u.t) - box - 3} width={2 * box + 6} height={2 * box + 6} rx={5} fill="none" stroke="#fff" strokeWidth={1.6} />}
          <rect x={px - box} y={y(u.t) - box} width={2 * box} height={2 * box} rx={3} fill={DEEP} stroke={color} strokeWidth={1.3} />
          <image href={icons.ability(u.ability)?.src} x={px - box * 0.73} y={y(u.t) - box * 0.73} width={box * 1.46} height={box * 1.46} />
          <title>{`${u.ability}, up at ${stamp(u.t, down).s}${leadOf(abilitySpec(u.ability)) ? `, used ${leadOf(abilitySpec(u.ability)).toFixed(1)} s earlier` : ""}`}</title>
        </g>
      </g>
    );
  };

  return (
    <div className="b2-clock" style={{ width: w, height: h }} data-testid="timeline">
      <svg ref={svg} width={w} height={h} onPointerDown={scrub}>
        {page.phases.map((p, i) => {
          const end = page.phases[i + 1]?.t ?? page.end;
          if (end <= p.t) return null;
          const on = p === cur;
          const tall = y(end) - y(p.t) > 34;
          // the name makes way for the time marker
          const push = on && Math.abs(y(t) - y(p.t) - 12) < 21 ? y(t) - y(p.t) + 14 : 0;
          const st = stamp(p.t, down);
          return (
            <g key={p.id}>
              {on && <rect x={0} y={y(p.t)} width={w} height={y(end) - y(p.t)} fill="#8FACD2" opacity={0.07} />}
              <line x1={0} x2={w} y1={y(p.t)} y2={y(p.t)} stroke="#8FACD2" strokeOpacity={0.28} />
              {i > 0 && (
                <line x1={0} x2={w} y1={y(p.t)} y2={y(p.t)} stroke="transparent" strokeWidth={9} className="ns" data-phase={p.name} onPointerDown={(e) => drag(e, (s, _, tag) => desk.edit((g) => setPhases(g, g.phases.map((q) => (q.id === p.id ? { ...q, t: s } : q))), tag), () => desk.seek(p.t))}>
                  <title>{`${p.name} starts at ${st.s}. Drag to move it`}</title>
                </line>
              )}
              <text x={2} y={y(p.t) + 17 + push} fontSize={13} fontWeight={700} fill={on ? "#fff" : INK2} className="name" onPointerDown={(e) => e.stopPropagation()} onClick={() => desk.seek(p.t)} onDoubleClick={() => setNaming(p.id)}>
                {p.name.length > 12 ? `${p.name.slice(0, 11)}…` : p.name}
                <title>Double click to rename</title>
              </text>
              {tall && !push && (
                <text x={2} y={y(p.t) + 33} fontSize={12} fill={st.spike ? GOLD : INK3} fontFamily="var(--font-mono)">
                  {st.s}
                </text>
              )}
            </g>
          );
        })}
        {men.map((a, i) => {
          const quiet = sel.size > 0 && !sel.has(a.id) && !utils.some((u) => sel.has(u.id) && casterOf(page.objs, u)?.id === a.id);
          const gone = Math.min(page.end, a.out ?? Infinity);
          const color = hue(a);
          const killer = a.outBy !== undefined ? men.findIndex((x) => x.id === a.outBy) : -1;
          return (
            <g key={a.id} opacity={quiet ? 0.45 : 1}>
              <line x1={x(i)} x2={x(i)} y1={y(page.start)} y2={y(gone)} stroke={color} strokeWidth={1.5} opacity={0.4} />
              {a.out !== undefined && a.out <= page.end && killer >= 0 && <line x1={x(killer)} x2={x(i)} y1={y(a.out)} y2={y(a.out)} stroke={hue(men[killer])} strokeWidth={1.4} opacity={0.8} />}
              {a.out !== undefined && a.out <= page.end && <path d="M-5-5L5 5M5-5L-5 5" transform={`translate(${x(i)} ${y(a.out)})`} stroke={color} strokeWidth={2.4} strokeLinecap="round" />}
              {legsOf(a, m).map((l) => (
                <g key={l.i} className="grab" data-clock-run={a.id}>
                  <line x1={x(i)} x2={x(i)} y1={y(Math.max(page.start, l.t0))} y2={y(Math.min(page.end, l.t1))} stroke={color} strokeWidth={6} strokeLinecap="round" />
                  <line
                    x1={x(i)}
                    x2={x(i)}
                    y1={y(l.t0) - 3}
                    y2={y(l.t1) + 3}
                    stroke="transparent"
                    strokeWidth={16}
                    onPointerDown={(e) => {
                      const from = l.t0;
                      let first: number | null = null;
                      drag(
                        e,
                        (s, alt, tag) => {
                          first ??= s;
                          const to = Math.max(page.start, half(from + s - first, alt));
                          desk.set([a.id], (o) => (o.kind === "agent" ? { ...o, moves: a.moves.map((mv, k) => (k === l.i ? { ...mv, t: to } : mv)).sort((p, q) => p.t - q.t) } : o), tag);
                        },
                        () => {
                          desk.pick([a.id]);
                          desk.seek(l.t0);
                        },
                      );
                    }}
                  >
                    <title>{`Runs from ${stamp(l.t0, down).s} to ${stamp(l.t1, down).s}. Drag to move it`}</title>
                  </line>
                </g>
              ))}
              {utils.filter((u) => casterOf(page.objs, u)?.id === a.id).map((u, q, all) => util(u, i, all, q))}
              {page.plant?.by === a.id && (
                <g className="grab" onPointerDown={(e) => drag(e, (s, _, tag) => desk.edit((g) => (g.plant ? { ...g, plant: { ...g.plant, t: s } } : g), tag), () => desk.seek(page.plant!.t))}>
                  <line x1={x(i)} x2={x(i)} y1={y(page.plant.t)} y2={y(page.plant.t + PLANT_TIME)} stroke={GOLD} strokeWidth={6} strokeLinecap="round" />
                  <line x1={x(i)} x2={x(i)} y1={y(page.plant.t)} y2={y(page.plant.t + PLANT_TIME)} stroke="transparent" strokeWidth={18} />
                  <text x={x(i) - 9} y={y(page.plant.t) + 13} textAnchor="end" fontSize={11.5} fontWeight={700} fill={GOLD}>
                    Plant
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {loose.map((u, q, all) => util(u, men.length, all, q))}
        {page.plant && !men.some((a) => a.id === page.plant!.by) && (
          <g className="grab" onPointerDown={(e) => drag(e, (s, _, tag) => desk.edit((g) => (g.plant ? { ...g, plant: { ...g.plant, t: s } } : g), tag), () => desk.seek(page.plant!.t))}>
            <rect x={left - 12} y={y(page.plant.t)} width={w - left + 12} height={y(page.plant.t + PLANT_TIME) - y(page.plant.t)} fill={GOLD} opacity={0.14} />
            <text x={w - 4} y={y(page.plant.t) + 13} textAnchor="end" fontSize={11.5} fontWeight={700} fill={GOLD}>
              Plant
            </text>
          </g>
        )}
        <g pointerEvents="none">
          <line x1={0} x2={w} y1={y(t)} y2={y(t)} stroke="#fff" strokeWidth={1.5} />
          <rect x={0} y={y(t) - 11} width={46} height={22} fill={stamp(t, down).spike ? GOLD : "#fff"} />
          <text x={23} y={y(t) + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill={DEEP} fontFamily="var(--font-mono)">
            {stamp(t, down).s}
          </text>
          {held !== null && (
            <g>
              <line x1={left} x2={w} y1={y(held)} y2={y(held)} stroke="#7DD3FC" strokeWidth={1} strokeDasharray="4 4" />
              <text x={w - 4} y={y(held) - 5} textAnchor="end" fontSize={12} fontWeight={700} fill="#7DD3FC" fontFamily="var(--font-mono)">
                {stamp(held, down).s}
              </text>
            </g>
          )}
        </g>
      </svg>
      {men.map((a, i) => (
        <button key={a.id} className={cx("man", sel.has(a.id) && "on")} data-tip={many ? desk.nameOf(a) : undefined} style={{ left: x(i) - col / 2, width: col }} onClick={() => (sel.has(a.id) && sel.size === 1 ? desk.drop() : desk.pick([a.id]))}>
          <Face agent={a.agent} size={many ? 23 : 30} color={hue(a)} />
          {!many && <span>{desk.nameOf(a)}</span>}
        </button>
      ))}
      {loose.length > 0 && (
        <span className="man" style={{ left: x(men.length) - col / 2, width: col }}>
          <span>No player</span>
        </span>
      )}
      {naming && (
        <input
          autoFocus
          aria-label="Phase name"
          className="b2-phase-name"
          style={{ top: y(page.phases.find((p) => p.id === naming)?.t ?? 0) + 2 }}
          value={page.phases.find((p) => p.id === naming)?.name ?? ""}
          onChange={(e) => desk.edit((g) => ({ ...g, phases: g.phases.map((p) => (p.id === naming ? { ...p, name: e.target.value } : p)) }), `phase${naming}`)}
          onBlur={() => setNaming(null)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" || e.key === "Escape") setNaming(null);
          }}
        />
      )}
    </div>
  );
}

const STARTS: [string, number][] = [
  ["Buy time", -BUY_TIME],
  ["Barriers drop", 0],
];
/** Phases and how long the page runs. */
function ClockTools({ side, setSide }: { side: Side; setSide: (s: Side) => void }) {
  const doc = useStore(desk.doc, (d) => d)!;
  const t = useStore(desk.clock, (c) => Math.round(c.t * 2) / 2);
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const cur = phaseAt(page, t);
  const down = downAt(page);
  const last = down !== null ? down + 45 : ROUND_TIME;
  return (
    <div className="b2-clock-tools">
      <span className="seg" role="group" aria-label="Whose clock">
        <button className={side === "us" ? "on" : ""} onClick={() => setSide("us")}>
          {plan.guest ?? "Us"}
        </button>
        <button className={side === "them" ? "on" : ""} onClick={() => setSide("them")}>
          {plan.against?.name ?? "Them"}
        </button>
        <button className={side === "both" ? "on" : ""} onClick={() => setSide("both")}>
          Both
        </button>
      </span>
      <Pop
        label="Phases"
        className="b2-list up"
        button={(open, set) => (
          <button className="b2-text" aria-expanded={open} onClick={() => set(!open)}>
            Phase at <b className="mono">{stamp(t, down).s}</b>
            <Ic n="more" s={13} />
          </button>
        )}
      >
        {(close) => (
          <>
            {PHASES.map((p) => (
              <button key={p} onClick={() => { desk.phase(p); close(); }}>
                {p}
              </button>
            ))}
            {cur && page.phases.length > 1 && (
              <button className="cut" onClick={() => { desk.edit((g) => setPhases(g, g.phases.filter((p) => p.id !== cur.id))); close(); }}>
                Take {cur.name} out
              </button>
            )}
          </>
        )}
      </Pop>
      <Pop
        label="How long the page runs"
        className="b2-list up right"
        button={(open, set) => (
          <button className="b2-text" aria-expanded={open} onClick={() => set(!open)}>
            <b className="mono">{stamp(page.start, null).s}</b> to <b className="mono">{stamp(page.end, down).s}</b>
            <Ic n="more" s={13} />
          </button>
        )}
      >
        {() => (
          <div className="b2-ends">
            <span>Starts at</span>
            <span className="seg">
              {STARTS.map(([name, s]) => (
                <button key={name} className={page.start === s ? "on" : ""} onClick={() => desk.edit((g) => ({ ...g, start: s, phases: g.phases.map((p, i) => (i === 0 ? { ...p, t: s } : p)) }))}>
                  {name}
                </button>
              ))}
            </span>
            <span>
              Ends at <b className="mono">{stamp(page.end, down).s}</b>
            </span>
            <input
              type="range"
              className="rng"
              aria-label="End of the page"
              min={Math.max(page.start + 5, (page.phases[page.phases.length - 1]?.t ?? 0) + 1)}
              max={last}
              step={1}
              value={Math.min(last, page.end)}
              style={{ "--p": `${(page.end / last) * 100}%` } as React.CSSProperties}
              onChange={(e) => {
                const end = +e.target.value;
                desk.edit((g) => ({ ...g, end }), "end");
                if (desk.t > end) desk.seek(end);
              }}
            />
          </div>
        )}
      </Pop>
    </div>
  );
}

type Side = "us" | "them" | "both";
export function ClockPanel() {
  const doc = useStore(desk.doc, (d) => d);
  const [chosen, setSide] = useState<Side | null>(null);
  if (!doc) return null;
  // a recorded round is about how the two teams meet
  const side = chosen ?? (doc.hist.now.round ? "both" : "us");
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const other: Team = plan.us === "atk" ? "def" : "atk";
  const team = side === "them" ? other : plan.us;
  const teams = side === "both" ? [plan.us, other] : [team];
  const any = page.objs.some((o) => (o.kind === "agent" || o.kind === "ability") && teams.includes(o.team) && !o.hide);
  return (
    <>
      {any ? (
        <Fit style={{ margin: "-2px -6px 0 -4px" }}>{(w, h) => <Lanes w={w} h={h} teams={teams} />}</Fit>
      ) : (
        <div className="b2-empty">
          <b>{team === plan.us ? "Nobody on the map yet" : `No ${plan.against?.name ?? "opponent"} players on the map`}</b>
          <span>Drag players onto the map, move the clock on, and drag them again. Each drag is a run, timed at real speed. Everything shows up here and can be moved in time.</span>
          <button className="b2-btn b2-lite" onClick={() => desk.line(team)} disabled={!plan.rosters[team].length}>
            Put {team === plan.us ? "our" : "their"} five at spawn
          </button>
        </div>
      )}
      <ClockTools side={side} setSide={setSide} />
    </>
  );
}
