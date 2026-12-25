"use client";

import { type AbilityObj, type AgentObj, type Obj } from "@/lib/plan/types";
import { measure, poseAt } from "@/lib/plan/clock";
import { type Layer, layerOf } from "@/lib/plan/edit";
import { heading, turnBetween } from "@/lib/plan/geo";
import type { PlanMap } from "@/lib/plan/maps";
import { cx } from "../playcall/kit";
import { desk } from "./desk";
import { Ic, type IconName } from "./Ic";
import { AbilityIcon, Face } from "./Kit";
import { colorOf } from "./marks";
import { useStore } from "./store";

const ICON: Record<Exclude<Obj["kind"], "agent" | "ability">, IconName> = { line: "arrow", circle: "circle", text: "text", mark: "mark", measure: "ruler", sight: "sight" };
const nameOf = (o: Obj, m: PlanMap): [string, string] => {
  switch (o.kind) {
    case "agent":
      return [desk.nameOf(o), o.moves.length ? `${o.moves.length} ${o.moves.length === 1 ? "run" : "runs"}` : "stands"];
    case "ability":
      return [o.ability, `${desk.say2(o.t).s}, ${desk.callout(m.tf.worldToBox([o.x, o.y]))}`];
    case "line":
      return [o.label ?? { pen: "Drawing", arrow: "Arrow", line: "Line", zone: "Zone", box: "Box" }[o.made], o.label ? o.made : ""];
    case "circle":
      return [o.label ?? "Circle", `${(o.r / 100).toFixed(1)} m`];
    case "text":
      return [o.text.split("\n")[0] || "Text", "text"];
    case "mark":
      return [`Number ${o.n}`, desk.callout(m.tf.worldToBox([o.x, o.y]))];
    case "measure": {
      const q = measure(m, o.a, o.b, o.walk);
      return [`${q.metres.toFixed(1)} m`, `${q.run.toFixed(1)} s ${o.walk ? "on foot" : "straight"}`];
    }
    case "sight":
      return ["Sightline", `${desk.callout(m.tf.worldToBox(o.a))} to ${desk.callout(m.tf.worldToBox(o.b))}`];
  }
};
const NAMES: Record<Layer, string> = { agents: "Players", utility: "Utility", drawings: "Drawings" };

/** Everything on the page, to find, hide and lock it. The last row is on top. */
export function LayerPanel() {
  const doc = useStore(desk.doc, (d) => d);
  const sel = useStore(desk.ui, (u) => u.sel);
  const show = useStore(desk.ui, (u) => u.show);
  if (!doc) return null;
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  if (!page.objs.length)
    return (
      <div className="b2-empty">
        <b>Nothing on this page yet</b>
        <span>Whatever you put on the map is listed here, to pick, hide, lock or remove it.</span>
      </div>
    );
  const picked = page.objs.filter((o) => sel.has(o.id));
  const pair = picked.length === 2 && picked.every((o) => o.kind === "agent") ? (picked as AgentObj[]) : null;
  const plant = page.plant && doc.m.tf.worldToBox([page.plant.x, page.plant.y]);
  const deg = pair && plant && Math.round(Math.abs(turnBetween(heading(plant, poseAt(pair[0], doc.m, desk.t).p), heading(plant, poseAt(pair[1], doc.m, desk.t).p))));
  return (
    <div className="b2-layers">
      {(["agents", "utility", "drawings"] as Layer[]).map((l) => {
        const list = page.objs.filter((o) => layerOf(o) === l).reverse();
        if (!list.length) return null;
        const all = list.every((o) => o.hide);
        return (
          <section key={l} aria-label={NAMES[l]}>
            <h3>
              {NAMES[l]}
              <em>{list.length}</em>
              <button aria-label={all ? `Show ${NAMES[l].toLowerCase()}` : `Hide ${NAMES[l].toLowerCase()}`} data-tip={all ? "Show all" : "Hide all"} onClick={() => desk.edit((g) => ({ ...g, objs: g.objs.map((o) => (layerOf(o) === l ? { ...o, hide: all ? undefined : true } : o)) }))}>
                <Ic n={all || !show[l] ? "off" : "eye"} s={15} />
              </button>
              <button aria-label={`Remove all ${NAMES[l].toLowerCase()}`} data-tip="Remove all|You can undo it" onClick={() => desk.clear(l)}>
                <Ic n="bin" s={15} />
              </button>
            </h3>
            {list.map((o) => {
              const [a, b] = nameOf(o, doc.m);
              return (
                <div key={o.id} className={cx("lay", sel.has(o.id) && "on", o.hide && "gone")} data-layer={o.id}>
                  <button onClick={(e) => { desk.pick([o.id], e.shiftKey || e.metaKey || e.ctrlKey ? "flip" : "only"); if (o.kind === "ability") desk.seek(o.t); }}>
                    {o.kind === "agent" ? <Face agent={o.agent} size={22} color={colorOf(o.team, plan.us)} /> : o.kind === "ability" ? <AbilityIcon name={(o as AbilityObj).ability} size={22} color={colorOf(o.team, plan.us)} /> : <span style={{ color: "color" in o ? o.color : undefined, display: "flex" }}><Ic n={o.kind === "line" ? (o.made === "pen" ? "pen" : o.closed ? "zone" : "arrow") : ICON[o.kind]} s={17} /></span>}
                    <span>
                      {a}
                      <em>{b}</em>
                    </span>
                    {o.group && <Ic n="group" s={13} />}
                  </button>
                  <button aria-label={o.lock ? "Unlock" : "Lock"} className={o.lock ? "set" : ""} onClick={() => desk.edit((g) => ({ ...g, objs: g.objs.map((x) => (x.id === o.id ? { ...x, lock: !o.lock || undefined } : x)) }))}>
                    <Ic n="lock" s={14} />
                  </button>
                  <button aria-label={o.hide ? "Show" : "Hide"} className={o.hide ? "set" : ""} onClick={() => desk.hide(new Set([o.id]))}>
                    <Ic n={o.hide ? "off" : "eye"} s={15} />
                  </button>
                </div>
              );
            })}
          </section>
        );
      })}
      {pair && deg !== null && (
        <p className="b2-fine">
          {desk.nameOf(pair[0])} and {desk.nameOf(pair[1])} are {deg}° apart, seen from the spike.
        </p>
      )}
    </div>
  );
}

/** Words that go with the page and its phases; they are what present mode shows. */
export function NotesPanel() {
  const doc = useStore(desk.doc, (d) => d);
  const t = useStore(desk.clock, (c) => c.t);
  if (!doc) return null;
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const cur = [...page.phases].reverse().find((p) => p.t <= t + 0.01) ?? page.phases[0];
  return (
    <div className="b2-notes">
      {page.phases.map((p) => (
        <label key={p.id} className={cx(p === cur && "on")}>
          <span>
            {p.name}
            <em className="mono">{desk.say2(p.t).s}</em>
          </span>
          <textarea
            rows={Math.max(2, (p.note ?? "").split("\n").length)}
            placeholder="What gets called, one thing a line"
            value={p.note ?? ""}
            onFocus={() => desk.seek(p.t)}
            onChange={(e) => desk.edit((g) => ({ ...g, phases: g.phases.map((q) => (q.id === p.id ? { ...q, note: e.target.value || undefined } : q)) }), `note${p.id}`)}
          />
        </label>
      ))}
      <label>
        <span>About this page</span>
        <textarea rows={5} placeholder="When we call it, what we need, what makes us stop" value={page.notes} onChange={(e) => desk.edit((g) => ({ ...g, notes: e.target.value }), "notes")} />
      </label>
      <p className="b2-fine">Phase notes are what everyone reads in Present.</p>
    </div>
  );
}
