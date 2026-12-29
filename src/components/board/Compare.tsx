"use client";

import { useMemo, useState } from "react";
import { useMatch } from "../MatchContext";
import { useIcons } from "@/lib/icons";
import { type Align, NEAR_M, eventsAfter, moveFrom, numbersOf, shiftTo, usesOf } from "@/lib/plan/compare";
import { downAt, phaseAt, stamp } from "@/lib/plan/clock";
import { isBlank } from "@/lib/plan/edit";
import { planOfRound } from "@/lib/plan/fromRound";
import { calloutAt } from "@/lib/plan/maps";
import { type AgentObj, type Page, type Plan, SPIKE_TIME } from "@/lib/plan/types";
import { DEEP } from "../playcall/colors";
import { cx, useDrag, useSize } from "../playcall/kit";
import { type Other, desk } from "./desk";
import { Ic } from "./Ic";
import { GOLD, colorOf } from "./marks";
import { useLook } from "./Over";
import { openRound, resultOf, useRoundList } from "./Recorded";
import { STILL, Still, fitted } from "./Still";
import { useStore } from "./store";

interface Side {
  plan: Plan;
  page: Page;
  name: string;
}
const pageOf = (plan: Plan, id?: string) => plan.pages.find((g) => g.id === id) ?? plan.pages[0];
const kindOf = (p: Plan) => (p.us === "atk" ? "attack" : "defense");

/** Two plans, two versions, or a plan and a real round, on one clock. */
export function Compare() {
  const doc = useStore(desk.doc, (d) => d);
  const cmp = useStore(desk.cmp, (c) => c);
  const t = useStore(desk.clock, (c) => c.t);
  const list = useRoundList();
  const { them } = useMatch();
  const { M } = list;
  const m = doc?.m;
  const plan = doc?.hist.now;
  const page = plan && pageOf(plan, doc.page);
  const rival = useMemo(() => (M && them ? { id: them.team.id, name: M.them.name } : undefined), [M, them]);
  const b = useMemo((): Side | null => {
    const o = cmp.b;
    if (!o || !plan || !m) return null;
    if (o.kind === "round") {
      const r = M?.byId(o.id);
      if (!M || !r) return null;
      const p = planOfRound(M, m, r, rival);
      return { plan: p, page: p.pages[0], name: p.from ?? p.name };
    }
    const p = o.id === plan.id ? plan : desk.plans().find((x) => x.id === o.id);
    if (!p) return null;
    if (o.v !== undefined) {
      const v = p.versions.find((x) => x.n === o.v);
      if (!v) return null;
      const old: Plan = { ...p, pages: v.pages, rosters: v.rosters, us: v.us };
      return { plan: old, page: pageOf(old, o.page), name: `${p.name}, version ${v.n}` };
    }
    const g = pageOf(p, o.page);
    return { plan: p, page: g, name: p.id === plan.id ? g.name : p.pages.length > 1 ? `${p.name}, ${g.name}` : p.name };
  }, [cmp.b, plan, m, M, rival]);
  const [ref, w, h] = useSize();
  const over = cmp.how === "over";
  const wide = over || !b ? w : (w - 1) / 2;
  const home = useMemo(() => (m && wide > 0 && h > 0 ? fitted(m, wide, h, { l: 18, r: 18, t: 62, b: 16 }) : null), [m, wide, h]);
  const [look, view] = useLook(home);
  if (!doc || !plan || !page || !m) return null;
  const close = () => desk.ui.patch({ over: null });
  const canPlant = !!(b && page.plant && b.page.plant);
  const by: Align = canPlant ? cmp.by : "clock";
  const shift = b ? shiftTo(page, b.page, by) : 0;
  const tb = b ? Math.max(b.page.start, Math.min(b.page.end, t + shift)) : 0;
  const A: Side = { plan, page, name: plan.pages.length > 1 ? `${plan.name}, ${page.name}` : plan.name };
  const r = Math.max(11, Math.min(15, (view?.z ?? 1) * 17));
  const head = (s: Side, at: number, dim?: boolean) => (
    <div className="cmp-name" style={{ opacity: dim ? 0.55 : 1 }}>
      {s.name}
      <span className="mono" style={{ color: stamp(at, downAt(s.page)).spike ? GOLD : undefined }}>
        {stamp(at, downAt(s.page)).s}
      </span>
      <span style={{ fontWeight: 500, fontSize: 13.5, color: "var(--ink3)" }}>{phaseAt(s.page, at)?.name}</span>
    </div>
  );
  return (
    <div className="b2-cmp" role="dialog" aria-label="Side by side" data-testid="compare">
      <div className="cmp-main">
        <div className="lib-head">
          <span className="seg" role="group" aria-label="How">
            <button className={over ? "" : "on"} aria-pressed={!over} onClick={() => desk.cmp.patch({ how: "side" })}>
              Side by side
            </button>
            <button className={over ? "on" : ""} aria-pressed={over} onClick={() => desk.cmp.patch({ how: "over" })}>
              One over the other
            </button>
          </span>
          <span className="seg" role="group" aria-label="Same clock from">
            <button className={by === "plant" ? "on" : ""} aria-pressed={by === "plant"} disabled={!canPlant} data-tip={canPlant ? "Both spikes go down at the same moment" : "Both need a plant for this"} onClick={() => desk.cmp.patch({ by: "plant" })}>
              Same plant
            </button>
            <button className={by === "clock" ? "on" : ""} aria-pressed={by === "clock"} data-tip="Both barriers drop at the same moment" onClick={() => desk.cmp.patch({ by: "clock" })}>
              Same barriers
            </button>
          </span>
          <span className="grow" />
          {b && (
            <button className="b2-btn b2-lite" onClick={() => desk.cmp.patch({ b: null })}>
              Compare with something else
            </button>
          )}
          <button className="b2-sq" aria-label="Back to the board" data-tip="Back to the board|Esc" onClick={close}>
            <Ic n="close" s={16} />
          </button>
        </div>
        <div ref={ref} style={{ flex: 1, minHeight: 0, display: "flex" }}>
          <div ref={look} className="cmp-maps">
            {view && (
              <>
                <div>
                  <Still m={m} plan={plan} page={page} t={t} view={view} r={r} show={STILL} plan2={over && b ? { plan: b.plan, page: b.page, t: tb, dim: 0.42 } : undefined} />
                  {head(A, t)}
                  {over && b && head(b, tb, true)}
                </div>
                {b && !over && (
                  <div>
                    <Still m={m} plan={b.plan} page={b.page} t={tb} view={view} r={r} show={STILL} />
                    {head(b, tb)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {b && <Sync a={A} b={b} t={t} shift={shift} by={by} />}
      </div>
      <aside className="cmp-side" aria-label="What differs">
        {b ? <Numbers a={A} b={b} /> : <Choose list={list} plan={plan} page={page} />}
        {b && cmp.b?.kind === "round" && M && (
          <div className="b2-acts" style={{ marginTop: "auto" }}>
            {page.plant && b.page.plant && !plan.round && (
              <button
                className="b2-btn"
                data-tip="Moves our plant and everything in that phase to their second"
                onClick={() => {
                  const from = phaseAt(page, page.plant!.t)?.t ?? page.plant!.t;
                  const prev = page.phases.filter((p) => p.t < from).pop();
                  // never before the phase that comes first
                  const d = Math.max(prev ? prev.t + 1 - from : -999, downAt(b.page)! - downAt(page)!);
                  desk.edit((g) => moveFrom(g, from, d));
                  desk.say("Our hit now runs on their timing", true);
                }}
              >
                Use their timing
              </button>
            )}
            <button className="b2-btn b2-lite" onClick={() => void openRound(M, M.byId((cmp.b as { id: string }).id)!, rival)}>
              Open the round
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

const ROW = 62;
/** Both plans' utility and kills on one line of time. Drag it to move both clocks. */
function Sync({ a, b, t, shift, by }: { a: Side; b: Side; t: number; shift: number; by: Align }) {
  const [ref, w] = useSize();
  const icons = useIcons();
  const down = downAt(a.page);
  const pad = 26;
  const t0 = by === "plant" ? down! - 45 : a.page.start;
  const t1 = by === "plant" ? down! + 25 : Math.max(a.page.end, b.page.end - shift);
  const x = (s: number) => pad + ((s - t0) / (t1 - t0)) * (w - 2 * pad);
  const drag = useDrag((k) => {
    desk.pause();
    desk.seek(t0 + ((k * w - pad) / (w - 2 * pad)) * (t1 - t0));
  });
  const row = (s: Side, off: number, y: number) => {
    const uses = usesOf(s.page).filter((o) => o.t - off >= t0 && o.t - off <= t1);
    const outs = s.page.objs.filter((o): o is AgentObj => o.kind === "agent" && o.out !== undefined && o.out - off >= t0 && o.out - off <= t1);
    // icons that would cover each other go to the second line, then the third
    const last = [-99, -99, -99];
    const d = downAt(s.page);
    return (
      <g key={y} transform={`translate(0 ${y})`}>
        <rect x={pad - 8} width={Math.max(0, w - 2 * pad + 16)} height={ROW - 4} fill="rgba(143,172,210,.05)" rx={3} />
        {d !== null && <rect x={x(d - off - 4)} width={Math.max(0, x(d - off) - x(d - off - 4))} height={ROW - 4} fill={GOLD} fillOpacity={0.22} />}
        {uses.map((o) => {
          const px = x(o.t - off);
          const i = [0, 1, 2].find((k) => px - last[k] > 19) ?? 2;
          if (px - last[i] < 7) return null;
          last[i] = px;
          const c = colorOf(o.team, s.plan);
          const src = icons.ability(o.ability)?.src;
          return (
            <g key={o.id} transform={`translate(${px - 8.5} ${2 + i * 18.5})`}>
              <title>{`${o.ability}, ${stamp(o.t, d).s}`}</title>
              <rect width={17} height={17} rx={3} fill={DEEP} stroke={c} strokeWidth={1.2} />
              {src && <image href={src} x={2} y={2} width={13} height={13} />}
            </g>
          );
        })}
        {outs.map((o) => (
          <path key={`x${o.id}`} d={`M${x(o.out! - off) - 5} ${ROW - 15}l10 10m0-10l-10 10`} stroke={colorOf(o.team, s.plan)} strokeWidth={2.6}>
            <title>{`${desk.nameOf(o)} is out, ${stamp(o.out!, d).s}`}</title>
          </path>
        ))}
      </g>
    );
  };
  const marks = by === "plant" ? [-40, -30, -20, -10, 0, 10, 20].map((s): [number, string] => [down! + s, s === 0 ? "Spike down" : `${Math.abs(s)} s ${s < 0 ? "before" : "after"}`]) : Array.from({ length: Math.floor((t1 - t0) / 20) + 1 }, (_, i): [number, string] => [t0 + i * 20, stamp(t0 + i * 20).s]);
  return (
    <div ref={ref} className="cmp-sync" role="slider" tabIndex={0} aria-label="Time in both" aria-valuemin={t0} aria-valuemax={t1} aria-valuenow={Math.round(t)} {...drag}>
      {w > 0 && (
        <svg width={w} height={ROW * 2 + 18} style={{ overflow: "visible" }}>
          {row(a, 0, 0)}
          {row(b, shift, ROW)}
          {marks.map(([s, name]) => (
            <text key={name} x={x(s)} y={ROW * 2 + 13} textAnchor="middle" fontSize={12} fill="#8195B3">
              {name}
            </text>
          ))}
          {t >= t0 && t <= t1 && <path d={`M${x(t)} -4V${ROW * 2 - 2}`} stroke="#fff" strokeWidth={2} />}
        </svg>
      )}
    </div>
  );
}

const sec = (x: number) => `${Math.round(x)} s`;
function Numbers({ a, b }: { a: Side; b: Side }) {
  const m = desk.doc.get()!.m;
  const [na, nb] = [useMemo(() => numbersOf(a.page, m), [a.page, m]), useMemo(() => numbersOf(b.page, m), [b.page, m])];
  const both = na.down !== null && nb.down !== null;
  const cell = (n: typeof na, s: Side): (string | number)[] => [
    n.down === null ? "No plant" : stamp(n.down).s,
    ...(both ? [n.before, n.smoke === null ? "None" : `${sec(n.smoke)} before`, n.atkNear ?? "", n.defNear ?? ""] : []),
    n.used.atk,
    n.used.def,
    n.first ? stamp(n.first.t, n.down !== null && n.first.t >= n.down ? n.down : null).s : s.plan.round ? "None" : "Not planned",
  ];
  const rows = ["Spike down at", ...(both ? ["Utility in the 20 s before", "First smoke or wall", `Attackers within ${NEAR_M} m`, `Defenders within ${NEAR_M} m`] : []), "Attackers' utility", "Defenders' utility", "First player out"];
  const [ca, cb] = [cell(na, a), cell(nb, b)];
  const after = nb.down !== null ? eventsAfter(b.page, nb.down).slice(0, 9) : eventsAfter(b.page, 0).filter((e) => e.what === "out").slice(0, 9);
  const d = nb.down ?? 0;
  return (
    <>
      <table>
        <thead>
          <tr>
            <th />
            <th>{a.name}</th>
            <th>{b.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x, i) => (
            <tr key={x}>
              <td>{x}</td>
              <td>{ca[i]}</td>
              <td>{cb[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {after.length > 0 && (
        <section>
          <h3 style={{ marginBottom: 8 }}>{nb.down !== null ? "After that plant" : "Who went down"}</h3>
          <div className="cmp-after">
            {after.map((e, i) => {
              const c = e.who && colorOf(e.team, b.plan);
              const spot = e.use ?? e.who;
              const q = spot && m.tf.worldToBox([spot.x, spot.y]);
              return [
                <span key={`t${i}`} className="mono">
                  {nb.down !== null ? `+${(e.t - d).toFixed(0)} s` : stamp(e.t).s}
                </span>,
                <span key={i}>
                  {e.what === "out" ? (
                    <>
                      {e.by && <b style={{ color: colorOf(e.by.team, b.plan) }}>{desk.nameOf(e.by)}</b>}
                      {e.by ? " kills " : ""}
                      <b style={{ color: c ?? undefined }}>{desk.nameOf(e.who!)}</b>
                      {e.by ? "" : " is out"}
                    </>
                  ) : (
                    <>
                      <b style={{ color: c ?? undefined }}>{e.who ? desk.nameOf(e.who) : ""}</b> uses {e.use!.ability}
                      {q && !e.use!.thrown ? ` at ${calloutAt(m, q[0] / 1000, q[1] / 1000)}` : q ? ` from ${calloutAt(m, q[0] / 1000, q[1] / 1000)}` : ""}
                    </>
                  )}
                </span>,
              ];
            })}
          </div>
        </section>
      )}
      {(a.plan.round || b.plan.round) && <p className="b2-fine">Recorded round: dashed rings are worked out between two records, utility sits where it was thrown from. A spike goes off {SPIKE_TIME} s after it is down.</p>}
    </>
  );
}

/** What to put next to the open plan. */
function Choose({ list, plan, page }: { list: ReturnType<typeof useRoundList>; plan: Plan; page: Page }) {
  const { M, rs, side, setSide, site, setSite } = list;
  const [more, setMore] = useState(false);
  const pick = (b: Other) => desk.cmp.patch({ b });
  const others = desk.plans().filter((p) => p.id !== plan.id && !isBlank(p));
  const pages = plan.pages.filter((g) => g.id !== page.id);
  const row = (key: string, name: string, note: string, b: Other) => (
    <button key={key} onClick={() => pick(b)}>
      <span>{name}</span>
      <em />
      <em>{note}</em>
    </button>
  );
  const vs = [...plan.versions].reverse();
  return (
    <>
      <div className="b2-title">
        <span>
          <b>Compare with</b>
        </span>
      </div>
      {pages.length > 0 && (
        <section className="rows wide">
          <h3>Pages of this plan</h3>
          {pages.map((g) => row(g.id, g.name, "", { kind: "plan", id: plan.id, page: g.id }))}
        </section>
      )}
      {vs.length > 0 && (
        <section className="rows wide">
          <h3>Older versions</h3>
          {vs.slice(0, 4).map((v) => row(`v${v.n}`, `v${v.n}, ${v.note}`, "", { kind: "plan", id: plan.id, page: page.id, v: v.n }))}
        </section>
      )}
      {others.length > 0 && (
        <section className="rows wide">
          <h3>Other plans</h3>
          {(more ? others : others.slice(0, 5)).map((p) => row(p.id, p.name, kindOf(p), { kind: "plan", id: p.id }))}
          {others.length > 5 && (
            <button className="b2-link" onClick={() => setMore(!more)}>
              {more ? "Show fewer" : `${others.length - 5} more`}
            </button>
          )}
        </section>
      )}
      {M ? (
        <section style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <h3>Real rounds</h3>
          <div className="b2-filters" style={{ margin: "6px 0 8px", gap: 7 }}>
            <span className="seg">
              <button className={side === 0 ? "on" : ""} onClick={() => setSide(0)}>{`${M.them.name} attack`}</button>
              <button className={side === 1 ? "on" : ""} onClick={() => setSide(1)}>{`${M.them.name} defend`}</button>
            </span>
            <span className="seg">
              {["all", ...M.sites].map((s) => (
                <button key={s} className={site === s ? "on" : ""} onClick={() => setSite(s)}>
                  {s === "all" ? "Any" : s}
                </button>
              ))}
            </span>
          </div>
          <div className="rows cmp-pick">
            {rs.map((r) => (
              <button key={r.id} onClick={() => pick({ kind: "round", id: r.id })} title={resultOf(M, r)}>
                <span>{M.roundTag(r)}</span>
                <em>{r.site ? `Plant ${r.site}` : "No plant"}</em>
                <em className={cx(!!r.w && "won")}>{r.w ? "Won" : "Lost"}</em>
              </button>
            ))}
            {!rs.length && <p className="b2-fine">No rounds match.</p>}
          </div>
        </section>
      ) : (
        !others.length && !pages.length && !vs.length && <p className="b2-fine">Add a page, keep a version or make a second plan first.</p>
      )}
    </>
  );
}
