"use client";

import { useMemo, useState } from "react";
import { AGENT_FOV } from "@/lib/board";
import { useIcons } from "@/lib/icons";
import { type Flag, type Run, type Why, TRADE_M, coverPast, crossfireOn, flagsOf, lineTo, menAt, runsTo, tradesAt, unwatched } from "@/lib/plan/check";
import { downAt, walkTo } from "@/lib/plan/clock";
import { type P, dist, len, path, view } from "@/lib/plan/geo";
import { calloutAt } from "@/lib/plan/maps";
import { blockersAt } from "@/lib/plan/place";
import { around, other, sideOf, spotsAt } from "@/lib/plan/scout";
import { PACE, type Page, type Plan, SPIKE_TIME } from "@/lib/plan/types";
import { count, median } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { OPP } from "../playcall/colors";
import { cx } from "../playcall/kit";
import { useFrame } from "../playcall/PlaycallContext";
import { desk } from "./desk";
import { Ic } from "./Ic";
import { AbilityIcon, Face } from "./Kit";
import { NS } from "./MapArt";
import { Arrow, Token, colorOf } from "./marks";
import { useStore } from "./store";
import { Switch } from "./Top";

/** Seconds a full defuse takes, from the game's files. */
const DEFUSE = 7;
/** Seconds after the spike goes down at which their usual holding spots are read. */
const HOLD = 8;

export interface Spot {
  name: string;
  agent: string;
  callout: string;
  p: P;
  /** rounds they stood there; none for a player staff put on the map */
  rs: Round[] | null;
  of: Round[];
  why: Why;
}
const WHY: Record<Why, string> = { open: "sees it", walls: "no line", smoke: "cut by a smoke", wall: "cut by a wall" };

/** Everything the check panel and its map layers need, worked out once. */
export function useCheck(on: boolean) {
  const doc = useStore(desk.doc, (d) => d);
  const { engine, map, filter } = useFrame();
  const plan = doc?.hist.now;
  const page = plan && (plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0]);
  const m = doc?.m;
  const now = useStore(desk.clock, (c) => Math.round(c.t * 2) / 2);
  const M = engine && map === doc?.map ? engine.M : null;

  const plant = page?.plant;
  const spike = useMemo(() => (on && plant && m ? m.tf.worldToBox([plant.x, plant.y]) : null), [on, plant, m]);
  const down = page ? downAt(page) : null;
  /** while the spike is being planted, or held when they are the ones who plant */
  const at = plan && down !== null ? (plan.us === "atk" ? down - 2 : down + HOLD) : 0;
  const block = useMemo(() => (on && page && m ? blockersAt(page, m, at) : null), [on, page, m, at]);

  const spots = useMemo((): Spot[] => {
    if (!spike || !page || !plan || !m || !block) return [];
    const them = other(plan.us);
    const placed = menAt(page, m, at, them).map((x): Spot => ({ name: desk.nameOf(x.o), agent: x.o.agent, callout: calloutAt(m, x.q.p[0] / 1000, x.q.p[1] / 1000), p: x.q.p, rs: null, of: [], why: lineTo(x.q.p, spike, block) }));
    if (!M || !engine) return placed;
    const site = M.sites.find((s) => around(calloutAt(m, spike[0] / 1000, spike[1] / 1000), s));
    const all = engine.pool("them", sideOf(them), filter);
    // defenders by the clock of the round, attackers by the seconds since they planted on this site
    const rows = them === "def" ? spotsAt(M, all.filter((r) => r.pt === null || r.pt > at), at) : all.filter((r) => r.site === site && r.pt !== null).flatMap((r) => spotsAt(M, [r], r.pt! + HOLD));
    const out: Spot[] = [];
    for (const name of M.them.lineup) {
      if (placed.some((x) => x.name === name)) continue;
      const mine = rows.filter((x) => x.r.pn[x.j] === name).map((x) => ({ ...x, c: calloutAt(m, x.u, x.v) }));
      for (const [callout, n] of count(mine, (x) => x.c)) {
        const here = mine.filter((x) => x.c === callout);
        const [u, v] = [median(here.map((x) => x.u))!, median(here.map((x) => x.v))!];
        const mid = here.reduce((a, b) => (Math.hypot(a.u - u, a.v - v) <= Math.hypot(b.u - u, b.v - v) ? a : b));
        const p: P = [mid.u * 1000, mid.v * 1000];
        if (n < 2 || dist(p, spike) / m.unit > 38) continue;
        out.push({ name, agent: mid.r.ag[mid.j], callout, p, rs: here.map((x) => x.r), of: mine.map((x) => x.r), why: lineTo(p, spike, block) });
      }
    }
    // the spots they use most, whether those see the spike or not
    out.sort((a, b) => b.rs!.length - a.rs!.length).splice(8);
    const rank = (x: Spot) => (x.why === "open" ? 0 : x.why === "walls" ? 2 : 1);
    return [...placed.sort((a, b) => rank(a) - rank(b)), ...out.sort((a, b) => rank(a) - rank(b) || b.rs!.length - a.rs!.length)];
  }, [spike, page, plan, m, block, at, M, engine, filter]);

  /** how long the others need to the spike: their usual spots when we hit, our own five when we retake */
  const runs = useMemo((): (Omit<Run, "man"> & { name: string; agent: string })[] => {
    if (!spike || !page || !plan || !m || down === null) return [];
    if (plan.us === "def") return runsTo(menAt(page, m, down, "def"), spike, m).map((r) => ({ ...r, name: desk.nameOf(r.man.o), agent: r.man.o.agent }));
    const them = menAt(page, m, at, "def").map((x) => ({ name: desk.nameOf(x.o), agent: x.o.agent, p: x.q.p }));
    if (M && engine) {
      const all = engine.pool("them", 1, filter);
      const start = Math.max(0, hitStart(plan, page) ?? down - 12);
      for (const name of M.them.lineup) {
        if (them.some((x) => x.name === name)) continue;
        const mine = spotsAt(M, all, start, name).map((x) => ({ ...x, c: calloutAt(m, x.u, x.v) }));
        const top = count(mine, (x) => x.c)[0];
        if (!top) continue;
        const here = mine.filter((x) => x.c === top[0]);
        them.push({ name, agent: here[0].r.ag[here[0].j], p: [median(here.map((x) => x.u))! * 1000, median(here.map((x) => x.v))! * 1000] });
      }
    }
    return them
      .map((x) => {
        const p = walkTo(m, x.p, spike);
        return { name: x.name, agent: x.agent, path: p, metres: len(p) / m.unit, seconds: len(p) / m.unit / PACE.run };
      })
      .sort((a, b) => a.seconds - b.seconds);
  }, [spike, page, plan, m, down, at, M, engine, filter]);

  const flags = useMemo((): Flag[] => (on && plan && page && m ? flagsOf(plan, page, m, desk.nameOf) : []), [on, plan, page, m]);
  const trades = useMemo(() => (on && page && m && plan ? tradesAt(page, m, now, plan.us) : []), [on, page, m, plan, now]);
  if (!on || !doc || !plan || !page || !m) return null;
  return { plan, page, m, spike, down, at, block, spots, runs, flags, trades, now, M, start: hitStart(plan, page) };
}
export type Checked = NonNullable<ReturnType<typeof useCheck>>;
/** When the hit starts: our first smoke or wall for this plant. */
function hitStart(plan: Plan, page: Page): number | null {
  const c = coverPast(plan, page);
  return c.length ? Math.min(...c.map((x) => x.from)) : page.plant ? page.plant.t : null;
}

export function CheckUnder({ c, show }: { c: Checked; show: { seen: boolean } }) {
  const area = useMemo(() => (c.spike && c.block ? { now: path(view(c.spike, 0, 360, c.block), true), bare: path(view(c.spike, 0, 360, { walls: c.m.walls }), true) } : null), [c.spike, c.block, c.m]);
  if (!area || !show.seen) return null;
  return (
    <g pointerEvents="none">
      <path d={area.bare} fill="none" stroke="#8FACD2" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="3 4" style={NS} />
      <path d={area.now} fill="#4A171B" fillOpacity={0.86} />
    </g>
  );
}
export function CheckOver({ c, show }: { c: Checked; show: { seen: boolean; runs: boolean } }) {
  const icons = useIcons();
  return (
    <g pointerEvents="none">
      {show.runs && c.plan.us === "atk" && c.runs.filter((r) => r.metres > 12).slice(0, 4).map((r) => <Arrow key={r.name} pts={r.path} color={OPP} w={1.8} dash="7 6" opacity={0.75} />)}
      {show.runs && c.plan.us === "def" && c.runs.map((r) => <Arrow key={r.name} pts={r.path} color="#38BDF8" w={1.8} dash="7 6" opacity={0.75} />)}
      {show.seen &&
        c.spike &&
        c.spots.map((s, i) => (
          <g key={`${s.name}${s.callout}${i}`}>
            {s.why === "open" && <Arrow pts={[s.p, c.spike!]} color={OPP} w={1.7} head={false} casing={false} />}
            {s.rs && <Token x={s.p[0]} y={s.p[1]} src={icons.agent(s.agent)} color={s.why === "open" ? OPP : "#6B7F9E"} r={11} dim={s.why === "open" ? 1 : 0.6} />}
          </g>
        ))}
    </g>
  );
}

const s1 = (x: number) => `${x.toFixed(1)} s`;
/** Bars of our cover against the seconds others need. */
function Bars({ c }: { c: Checked }) {
  const cover = coverPast(c.plan, c.page);
  const down = c.down!;
  const attack = c.plan.us === "atk";
  const start = attack ? (c.start ?? down - 12) : down;
  const runs = c.runs.filter((r) => (attack ? r.metres > 6 : true)).slice(0, 5);
  if (!runs.length && !cover.length) return null;
  const t0 = Math.min(start, down - 6);
  const t1 = Math.min(down + 45, Math.max(down + 6, ...cover.map((x) => Math.min(x.to, down + 20)), ...runs.map((r) => start + r.seconds)) + 1);
  const x = (t: number) => `${Math.max(0, Math.min(100, (100 * (t - t0)) / (t1 - t0)))}%`;
  return (
    <section>
      <h3>{attack ? "From the hit to the spike" : "Getting back to the spike"}</h3>
      <div className="b2-gant">
        {attack &&
          cover.map((v) => (
            <button key={v.o.id} className="row" onClick={() => { desk.pick([v.o.id]); desk.seek(v.o.t); }}>
              <span>
                <AbilityIcon name={v.o.ability} size={18} color={colorOf(v.o.team, c.plan)} />
                {v.o.ability}
              </span>
              <i>
                <s style={{ left: x(down - 4), right: `calc(100% - ${x(down)})` }} />
                <u style={{ left: x(v.from), right: `calc(100% - ${x(Number.isFinite(v.to) ? v.to : t1)})` }} />
              </i>
              <em className={v.past < 0 ? "bad" : ""}>{!Number.isFinite(v.to) ? "stays up" : v.past < 0 ? `gone ${s1(-v.past)} early` : `${s1(v.past)} past it`}</em>
            </button>
          ))}
        {runs.map((r) => {
          const come = start + r.seconds;
          const left = SPIKE_TIME - r.seconds - DEFUSE;
          return (
            <div key={r.name} className="row">
              <span>
                <Face agent={r.agent} size={18} color={attack ? OPP : "#38BDF8"} />
                {r.name}
              </span>
              <i>
                <s style={{ left: x(attack ? down - 4 : down), right: `calc(100% - ${x(attack ? down : down + 0.4)})` }} />
                <b className={attack ? "op" : "we"} style={{ left: x(start), right: `calc(100% - ${x(come)})` }} />
              </i>
              <em className={attack && come < down ? "bad" : ""}>{attack ? (come < down ? `${s1(down - come)} before it` : `${s1(come - down)} after it`) : `${s1(r.seconds)}, ${left > 0 ? `${left.toFixed(0)} s spare` : "too late"}`}</em>
            </div>
          );
        })}
      </div>
      <p className="b2-fine">
        {attack ? "They set off when our first piece goes up" : "From where everyone stands when the spike goes down"}, shortest way, rifle out, {PACE.run} m/s.{attack ? "" : ` Spare: what is left after a full ${DEFUSE} s defuse.`}
      </p>
    </section>
  );
}

/** Reads the plan back: what can see the spike, who arrives when, who trades whom, and what doesn't add up. */
export function CheckPanel({ c, show, setShow }: { c: Checked; show: { seen: boolean; runs: boolean }; setShow: (p: Partial<{ seen: boolean; runs: boolean }>) => void }) {
  const { open } = useFrame();
  const [all, setAll] = useState(false);
  const { plan, page, m, spike, spots, flags, trades, at, down } = c;
  const attack = plan.us === "atk";
  const them = plan.against?.name ?? "they";
  const see = spots.filter((s) => s.why === "open").length;
  const ours = menAt(page, m, Math.max(c.now, down ?? 0), plan.us);
  const cross = spike && c.block ? crossfireOn(spike, ours, blockersAt(page, m, Math.max(c.now, down!)))[0] : undefined;
  const bare = spike && ours.length ? unwatched(page, m, Math.max(c.now, down!), plan.us, spike, AGENT_FOV).slice(0, 4) : [];
  if (!page.objs.length)
    return (
      <div className="b2-empty">
        <b>Nothing to check yet</b>
        <span>Put players, utility and the plant on the map. This page then shows who can see the spike, when they get there and what doesn&apos;t add up.</span>
      </div>
    );
  const shown = all ? flags : flags.slice(0, 5);
  return (
    <div className="b2-check" data-testid="check">
      {flags.length > 0 ? (
        <section>
          <h3>{flags.some((f) => f.bad) ? "Fix first" : "Have a look"}</h3>
          <div className="b2-flags">
            {shown.map((f, i) => (
              <button key={i} className={f.bad ? "bad" : ""} onClick={() => { desk.seek(f.t); desk.pick(f.ids); }}>
                <Ic n="warn" s={15} />
                <span>{f.text}</span>
                <em className="mono">{desk.say2(f.t).s}</em>
              </button>
            ))}
          </div>
          {flags.length > 5 && (
            <button className="b2-link" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `${flags.length - 5} more`}
            </button>
          )}
        </section>
      ) : (
        <p className="b2-good">
          <Ic n="check" s={15} />
          Casts, ranges, runs and the plant all work as drawn.
        </p>
      )}
      {!spike ? (
        <section>
          <h3>Who sees the spike</h3>
          <p className="b2-fine">Plant the spike on the map first (press B and click).</p>
        </section>
      ) : (
        <>
          <section>
            <div className="b2-big">
              <b className={see ? "op" : "ok"}>{see}</b>
              <span>
                of the {spots.length} spots {attack ? `${them} use near this plant` : `${them} hold this plant from`} {see === 1 ? "sees" : "see"} the spike at <span className="mono">{desk.say2(at).s}</span>
              </span>
            </div>
            {spots.map((s, i) => (
              <div className="b2-line spot" key={i}>
                <Face agent={s.agent} size={22} color={s.why === "open" ? OPP : "#6B7F9E"} />
                <span>{s.name}</span>
                {s.rs ? (
                  <button className="b2-num" onClick={() => open({ title: `${s.name} at ${s.callout}`, rs: s.of, hit: (r) => s.rs!.includes(r), t: attack ? at : (r) => (r.pt ?? 0) + HOLD })}>
                    {s.callout}, {s.rs.length} of {s.of.length}
                  </button>
                ) : (
                  <em>{s.callout}, on the plan</em>
                )}
                <i className={s.why === "open" ? "bad" : s.why === "walls" ? "" : "ok"}>{WHY[s.why]}</i>
              </div>
            ))}
            {!spots.length && <p className="b2-fine">No recorded spots near this plant{c.M ? "" : ": this map has no match data"}.</p>}
            <div style={{ marginTop: 6 }}>
              <Switch on={show.seen} set={() => setShow({ seen: !show.seen })}>
                Show what sees the spike
              </Switch>
              <Switch on={show.runs} set={() => setShow({ runs: !show.runs })}>
                {attack ? "Show how they rotate" : "Show our ways back"}
              </Switch>
            </div>
          </section>
          <Bars c={c} />
          {(cross || bare.length > 0) && (
            <section>
              <h3>Holding it</h3>
              {cross && (
                <div className="b2-line">
                  <span>Best crossfire</span>
                  <span className="n">
                    {desk.nameOf(cross.a.o)} and {desk.nameOf(cross.b.o)}, {Math.round(cross.deg)}°
                  </span>
                </div>
              )}
              {bare.length > 0 && (
                <div className="b2-line">
                  <span>Nobody watches</span>
                  <span className="n wrap">{bare.map((b) => b.name).join(", ")}</span>
                </div>
              )}
            </section>
          )}
        </>
      )}
      {trades.length > 1 && (
        <section>
          <h3>
            Who can trade whom at <span className="mono">{desk.say2(c.now).s}</span>
          </h3>
          {trades.map((q) => {
            const ok = !!q.by && q.line && q.metres <= TRADE_M;
            return (
              <div className="b2-line spot" key={q.man.o.id}>
                <Face agent={q.man.o.agent} size={22} color={colorOf(plan.us, plan)} />
                <span>{desk.nameOf(q.man.o)}</span>
                <em>
                  {q.by ? `${desk.nameOf(q.by.o)} ${q.line ? "has a line" : "is closest"}, ${q.metres.toFixed(1)} m${q.line ? "" : ", no line"}` : "alone"}
                </em>
                <i className={cx(ok ? "ok" : "bad")}>
                  <Ic n={ok ? "check" : "warn"} s={15} />
                </i>
              </div>
            );
          })}
        </section>
      )}
      <p className="b2-fine">Flat map: boxes you can see over and height differences aren&apos;t counted. A trade means a line within {TRADE_M} m, our own working number.</p>
    </div>
  );
}
