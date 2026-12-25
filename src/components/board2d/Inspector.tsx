"use client";

import { useMemo, type ReactNode } from "react";
import { abilitySpec, wikiUrl } from "@/lib/abilityData";
import { cutsOf } from "@/lib/plan/check";
import { legsOf, lifeOf, poseAt } from "@/lib/plan/clock";
import { faceAt, withoutMove } from "@/lib/plan/edit";
import { SOURCE, factsOf, isSure, sizeSource } from "@/lib/plan/facts";
import { dist, len, norm } from "@/lib/plan/geo";
import type { PlanMap } from "@/lib/plan/maps";
import { casterOf, issuesOf, lengthRange, steerLimit, steers, turns } from "@/lib/plan/place";
import { type AbilityObj, type AgentObj, BASIS_NAME, PACE, PACE_NAME, type Page, type Pace, type Plan } from "@/lib/plan/types";
import { agentName } from "@/lib/playcall/names";
import { Pick as Choose, cx } from "../playcall/kit";
import { desk } from "./desk";
import { Ic } from "./Ic";
import { AbilityIcon, Face } from "./Kit";
import { colorOf } from "./marks";
import { useStore } from "./store";
import { Sq } from "./Top";

const r1 = (t: number) => Math.round(t * 10) / 10;
const Slide = ({ label, value, min, max, step = 1, on, text }: { label: string; value: number; min: number; max: number; step?: number; on: (v: number) => void; text: string }) => (
  <label className="b2-line">
    <span>{label}</span>
    <input type="range" className="rng" aria-label={label} min={min} max={max} step={step} value={value} style={{ "--p": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties} onChange={(e) => on(+e.target.value)} />
    <b className="n">{text}</b>
  </label>
);
/** A moment on the clock with buttons to shift it. */
export function When({ t, on }: { t: number; on: (t: number) => void }) {
  return (
    <span className="b2-when">
      <button aria-label="Half a second earlier" onClick={() => on(r1(t - 0.5))}>
        <Ic n="minus" s={12} />
      </button>
      <button className="mono" data-tip="Go there" onClick={() => desk.seek(t)}>
        {desk.say2(t).s}
      </button>
      <button aria-label="Half a second later" onClick={() => on(r1(t + 0.5))}>
        <Ic n="plus" s={12} />
      </button>
    </span>
  );
}
const turnOf = (h: number) => (norm(h) > 180 ? norm(h) - 360 : norm(h));

function AgentCard({ o, m, plan, page }: { o: AgentObj; m: PlanMap; plan: Plan; page: Page }) {
  const t = useStore(desk.clock, (c) => (c.playing ? Math.round(c.t * 4) / 4 : c.t));
  const q = poseAt(o, m, t);
  const legs = legsOf(o, m);
  const set = (f: (a: AgentObj) => AgentObj, tag: string | null = null) => desk.set([o.id], (x) => (x.kind === "agent" ? f(x) : x), tag);
  const h = Math.round(turnOf(q.h));
  return (
    <div className="b2-card" data-testid="inspector">
      <div className="b2-title">
        <Face agent={o.agent} size={34} color={colorOf(o.team, plan.us)} />
        <span>
          <input aria-label="Player" value={o.name ?? ""} placeholder={agentName(o.agent)} onChange={(e) => set((a) => ({ ...a, name: e.target.value || undefined }), `name${o.id}`)} />
          <em>
            {agentName(o.agent)}, {desk.callout(q.p)}
            {o.basis && o.basis !== "placed" ? `. ${BASIS_NAME[o.basis]}` : ""}
          </em>
        </span>
        <Sq icon="eye" tip={o.cone ? "Hide what they see" : "Always show what they see"} on={!!o.cone} run={() => set((a) => ({ ...a, cone: !a.cone || undefined }))} />
        <Sq icon="lock" tip={o.lock ? "Unlock" : "Lock"} on={!!o.lock} run={desk.lock} />
        <Sq icon="bin" tip="Take off the map" run={() => desk.del()} />
      </div>
      <Slide label="Facing" value={h} min={-180} max={180} text={`${norm(h)}°`} on={(v) => set((a) => faceAt(a, m, t, page.start, m.tf.mapHeadingToYaw(v)), `yaw${o.id}`)} />
      {legs.length > 0 && (
        <div className="b2-runs">
          {legs.map((l) => {
            const mv = o.moves[l.i];
            const end = l.path[l.path.length - 1];
            return (
              <div key={l.i}>
                <button className="mono" data-tip="Go there" onClick={() => desk.seek(l.t0)}>
                  {desk.say2(l.t0).s}
                </button>
                <span>
                  to {desk.callout(end)}
                  <em>
                    {(len(l.path) / m.unit).toFixed(0)} m, {(l.t1 - l.t0).toFixed(1)} s{mv.dur !== undefined ? ", as recorded" : ""}
                  </em>
                </span>
                <Choose value={mv.pace} label="" on={(pace: Pace) => set((a) => ({ ...a, moves: a.moves.map((x, i) => (i === l.i ? { ...x, pace, dur: undefined } : x)) }))} options={(Object.keys(PACE) as Pace[]).filter((p) => p !== "sprint" || o.agent === "neon").map((p) => [p, PACE_NAME[p], `${PACE[p]} m/s`] as const)} />
                <button aria-label="Remove this run" data-tip="Remove this run" onClick={() => set((a) => withoutMove(a, l.i))}>
                  <Ic n="close" s={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {!legs.length && t <= page.start + 0.05 && <p className="b2-fine">Move the clock on and drag them to make a run, or use the Run tool.</p>}
      {o.out !== undefined && (
        <div className="b2-line">
          <span>Dies</span>
          <span className="n">
            <When t={o.out} on={(v) => set((a) => ({ ...a, out: v }), `out${o.id}`)} />
          </span>
        </div>
      )}
    </div>
  );
}

function AbilityCard({ o, m, plan, page, extra }: { o: AbilityObj; m: PlanMap; plan: Plan; page: Page; extra?: ReactNode }) {
  const spec = abilitySpec(o.ability);
  const life = lifeOf(o, spec);
  const c = casterOf(page.objs, o);
  const set = (f: (a: AbilityObj) => AbilityObj, tag: string | null = null) => desk.set([o.id], (x) => (x.kind === "ability" ? f(x) : x), tag);
  const cuts = useMemo(() => cutsOf(o, m, 4), [o, m]);
  const h = Math.round(turnOf(m.tf.yawToMapHeading(o.yaw)));
  const from = c && poseAt(c, m, life.cast).p;
  const at = m.tf.worldToBox([o.x, o.y]);
  const cw = from && m.tf.boxToWorld(from);
  const bad = spec && !o.thrown ? issuesOf(spec, o, cw ? { x: cw[0], y: cw[1], name: desk.nameOf(c!) } : null, m) : [];
  const range = lengthRange(spec);
  const size = spec && sizeSource(spec);
  const most = spec && steers(spec) ? steerLimit(spec) : null;
  const way = (o.path ?? []).length ? len([at, ...(o.path ?? []).map((p) => m.tf.worldToBox(p))]) / m.unit : 0;
  const main = spec?.zones[0]?.geo;
  const full = main?.type === "rect" ? (main.length?.v ?? 0) : (range?.[1] ?? 0);
  return (
    <div className="b2-card" data-testid="inspector">
      <div className="b2-title">
        <AbilityIcon name={o.ability} size={34} color={colorOf(o.team, plan.us)} />
        <span>
          <b>{o.ability}</b>
          <em>
            {c ? desk.nameOf(c) : agentName(o.agent)}, {desk.callout(at)}
            {o.basis && o.basis !== "placed" ? `. ${BASIS_NAME[o.basis]}` : ""}
          </em>
        </span>
        <Sq icon={o.quiet ? "off" : "eye"} tip={o.quiet ? "Show its ranges" : "Hide its ranges"} run={() => set((a) => ({ ...a, quiet: !a.quiet || undefined }))} />
        <Sq icon="lock" tip={o.lock ? "Unlock" : "Lock"} on={!!o.lock} run={desk.lock} />
        <Sq icon="bin" tip="Remove" run={() => desk.del()} />
      </div>
      {o.thrown && <p className="b2-fine">This is where it was thrown from. The match data doesn&apos;t say where it landed. Drag it to where you think it goes.</p>}
      {turns(spec) && !(o.path ?? []).length && <Slide label="Facing" value={h} min={-180} max={180} text={`${norm(h)}°`} on={(v) => set((a) => ({ ...a, yaw: m.tf.mapHeadingToYaw(v) }), `yaw${o.id}`)} />}
      {range && !(o.path ?? []).length && <Slide label="Length" value={o.len ?? full} min={range[0]} max={range[1]} step={0.5} text={`${o.len ?? full} m`} on={(v) => set((a) => ({ ...a, len: v }), `len${o.id}`)} />}
      {way > 0 && (
        <div className="b2-line">
          <span>Way it goes</span>
          <span className="n">
            {way.toFixed(0)} m{most ? ` of ${most}` : ""}{" "}
            <button className="b2-link" onClick={() => set((a) => ({ ...a, path: undefined }))}>
              Straight again
            </button>
          </span>
        </div>
      )}
      <div className="b2-line">
        <span>Up at</span>
        <span className="n">
          <When t={o.t} on={(t) => set((a) => ({ ...a, t }), `t${o.id}`)} />
        </span>
      </div>
      <div className="b2-line">
        <span>{Number.isFinite(life.off) ? "Gone at" : "Stays up"}</span>
        <span className="n">
          {Number.isFinite(life.off) ? (
            <When t={life.off} on={(t) => set((a) => ({ ...a, dur: Math.max(0.5, r1(t - a.t)) }), `dur${o.id}`)} />
          ) : (
            <button className="b2-link" onClick={() => set((a) => ({ ...a, dur: 12 }))}>
              Set when it goes
            </button>
          )}
          {o.dur !== undefined && (
            <button className="b2-link" onClick={() => set((a) => ({ ...a, dur: undefined }))}>
              As in game
            </button>
          )}
        </span>
      </div>
      {from && spec && spec.cast.mode !== "self" && !o.thrown && (
        <div className="b2-line">
          <span>From {desk.nameOf(c!)}</span>
          <span className="n">
            {(dist(from, at) / m.unit).toFixed(1)} m{spec.cast.range ? ` of ${spec.cast.range.v}` : ""}
          </span>
        </div>
      )}
      {bad.map((x) => (
        <div key={x} className="b2-line bad">
          <Ic n="warn" s={15} />
          {x}
        </div>
      ))}
      {spec && (
        <details>
          <summary>
            Figures
            {size && <em className={cx("b2-pill", !isSure(size) && "est")}>{SOURCE[size.s]}</em>}
          </summary>
          <dl>
            {factsOf(spec).map((x) => (
              <div key={x.what + x.value}>
                <dt>{x.what}</dt>
                <dd>
                  {x.value}
                  {x.f && !isSure(x.f) && <i data-tip={`${SOURCE[x.f.s]}${x.f.note ? `|${x.f.note}` : ""}`}>≈</i>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="b2-fine">
            {spec.limitations[0] ? `${spec.limitations[0]} ` : ""}
            <a href={wikiUrl(spec)} target="_blank" rel="noreferrer">
              Official wiki
            </a>
          </p>
        </details>
      )}
      {cuts.length > 0 && (
        <div className="b2-cuts">
          <b>Closes</b>
          {cuts.map((x) => (
            <span key={x.from + x.to}>
              {x.from} to {x.to}
              <em>{x.metres.toFixed(0)} m</em>
            </span>
          ))}
        </div>
      )}
      {extra}
    </div>
  );
}

/** What is selected, and what can be set about it. */
export function Inspector({ extra }: { extra?: (o: AbilityObj) => ReactNode }) {
  const doc = useStore(desk.doc, (d) => d);
  const sel = useStore(desk.ui, (u) => u.sel);
  if (!doc || sel.size !== 1) return null;
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const o = page.objs.find((x) => sel.has(x.id));
  if (o?.kind === "agent") return <AgentCard o={o} m={doc.m} plan={plan} page={page} />;
  if (o?.kind === "ability") return <AbilityCard o={o} m={doc.m} plan={plan} page={page} extra={extra?.(o)} />;
  return null;
}
