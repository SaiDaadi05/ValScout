"use client";

import { useEffect, useRef, useState, type PointerEvent as Press } from "react";
import { ABILITIES, AGENT_IDS, abilitySpec } from "@/lib/abilityData";
import { useIcons } from "@/lib/icons";
import { lifeOf } from "@/lib/plan/clock";
import { setFive, swapAgent, swapSides } from "@/lib/plan/edit";
import { factsOf } from "@/lib/plan/facts";
import type { Slot, Team } from "@/lib/plan/types";
import { agentName } from "@/lib/playcall/names";
import { OUR } from "../playcall/colors";
import { cx } from "../playcall/kit";
import { hands } from "./Canvas";
import { type Armed, desk } from "./desk";
import { Ic } from "./Ic";
import { colorOf } from "./marks";
import { useStore } from "./store";

/** The match data and the icons spell some abilities differently. */
const sameAbility = (a: string, b: string) => a === b || (abilitySpec(a)?.name ?? a) === (abilitySpec(b)?.name ?? b);

/** A round portrait. Dashed: not on the map yet. */
export function Face({ agent, size = 32, color = OUR, dash, dim }: { agent: string; size?: number; color?: string; dash?: boolean; dim?: boolean }) {
  const src = useIcons().agent(agent);
  return (
    <span className="b2-face" style={{ width: size, height: size, border: `2px ${dash ? "dashed" : "solid"} ${color}`, opacity: dim ? 0.45 : 1 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" draggable={false} /> : <b style={{ fontSize: size * 0.34 }}>{agentName(agent).slice(0, 2)}</b>}
    </span>
  );
}
export function AbilityIcon({ name, size = 25, color, on, dim, count }: { name: string; size?: number; color?: string; on?: boolean; dim?: boolean; count?: number }) {
  const a = useIcons().ability(name);
  return (
    <span className={cx("b2-abi", on && "on", dim && "dim")} style={{ width: size, height: size, borderColor: color }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {a ? <img src={a.src} alt={a.name} draggable={false} style={{ width: size * 0.66, height: size * 0.66 }} /> : <b>{name.slice(0, 2)}</b>}
      {!!count && <em>{count}</em>}
    </span>
  );
}
/** One line of facts about an ability for its tooltip. */
const line = (name: string): string => {
  const a = abilitySpec(name);
  const f = a ? factsOf(a).filter((x) => x.f).slice(0, 4) : [];
  return f.map((x) => `${x.what} ${x.value}`).join(", ") || "Shown as a marker, no size published";
};

/** Drag something from the kit onto the map; a plain press arms it, and the next click on the map puts it down. */
function useCarry() {
  return (e: Press, a: Armed, click: () => void) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const [x0, y0] = [e.clientX, e.clientY];
    let on = false;
    const over = (q: PointerEvent) => {
      const el = document.querySelector("[data-testid=board-2d], .b2-3d canvas")?.getBoundingClientRect();
      return !!el && q.clientX > el.left && q.clientX < el.right && q.clientY > el.top && q.clientY < el.bottom;
    };
    const at = (q: PointerEvent) => {
      const h = hands.now;
      const m = desk.doc.get()?.m;
      return h && m ? m.tf.boxToWorld(h.box(h.at(q))) : null;
    };
    const move = (q: PointerEvent) => {
      if (!on && Math.hypot(q.clientX - x0, q.clientY - y0) < 5) return;
      if (!on) desk.arm(a);
      on = true;
      const w = over(q) ? at(q) : null;
      desk.hover.set(w && { at: w, alt: q.altKey });
    };
    const done = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
    };
    const stop = () => {
      done();
      desk.arm(null);
    };
    const up = (q: PointerEvent) => {
      done();
      if (!on) {
        click();
        return;
      }
      const solid = document.querySelector(".b2-3d canvas");
      if (solid && over(q)) {
        // the 3D view finds the floor under the pointer itself
        const data = new DataTransfer();
        data.setData("text/plain", JSON.stringify({ kind: a.kind, team: a.team, agent: a.agent, ability: a.ability }));
        solid.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, clientX: q.clientX, clientY: q.clientY, dataTransfer: data }));
      }
      const w = !solid && over(q) ? at(q) : null;
      if (w) desk.put1(a, w, !q.altKey);
      desk.arm(null);
      desk.hover.set(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  };
}

/** Agents and abilities work without the downloaded pictures too, with letters in their place. */
const PLAIN = AGENT_IDS.map((key) => ({ key, name: agentName(key), src: null as string | null, abilities: ABILITIES.filter((a) => a.agentId === key).map((a) => ({ slot: a.slot as string, name: a.name })) })).sort((a, b) => a.name.localeCompare(b.name));
function useAgents(): typeof PLAIN {
  const all = useIcons().agents();
  return all.length ? all : PLAIN;
}

/** Every agent, to pick one. */
export function AgentPicker({ used, title, on, close, extra, style }: { used: readonly string[]; title: string; on: (agent: string) => void; close: () => void; extra?: React.ReactNode; style?: React.CSSProperties }) {
  const all = useAgents();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const out = (e: Event) => !ref.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("pointerdown", out);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", out);
      window.removeEventListener("keydown", esc, true);
    };
  }, [close]);
  return (
    <div className="b2-pop b2-agents" ref={ref} style={style} role="dialog" aria-label={title} data-ui="">
      <b>{title}</b>
      <div>
        {all.map((a) => (
          <button key={a.key} className={used.includes(a.key) ? "used" : ""} aria-label={a.name} data-tip={a.name} onClick={() => on(a.key)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {a.src ? <img src={a.src} alt="" /> : <span>{a.name.slice(0, 2)}</span>}
          </button>
        ))}
      </div>
      {extra}
    </div>
  );
}

function Row({ s, team, on }: { s: Slot; team: Team; on: boolean }) {
  const agents = useAgents();
  const doc = useStore(desk.doc, (d) => d)!;
  const t = useStore(desk.clock, (c) => Math.floor(c.t * 2) / 2);
  const ui = useStore(desk.ui, (u) => u);
  const carry = useCarry();
  const [swap, setSwap] = useState<{ top: number } | null>(null);
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const o = page.objs.find((x) => x.kind === "agent" && x.team === team && x.agent === s.agent);
  const kit = agents.find((a) => a.key === s.agent)?.abilities ?? [];
  const color = colorOf(team, plan);
  const armed = ui.armed?.team === team && ui.armed.agent === s.agent ? ui.armed : null;
  const mine: Armed = { kind: "agent", team, agent: s.agent, name: s.name };
  return (
    <div className={cx("b2-man", o && ui.sel.has(o.id) && "on")} data-agent={s.agent} data-team={team} onContextMenu={(e) => { e.preventDefault(); setSwap({ top: e.currentTarget.offsetTop }); }}>
      <button
        className="b2-pickup"
        aria-label={`${s.name ?? agentName(s.agent)}, ${agentName(s.agent)}`}
        aria-pressed={armed?.kind === "agent"}
        data-tip={`${agentName(s.agent)}${s.name ? `, ${s.name}` : ""}|${o ? "Click to select. Drag to put them somewhere else" : "Drag onto the map, or click and then click the map"}. Right click to change the agent`}
        onPointerDown={(e) =>
          carry(e, mine, () => {
            if (o) desk.pick([o.id]);
            else desk.arm(armed?.kind === "agent" ? null : mine);
          })
        }
      >
        <Face agent={s.agent} size={32} color={armed?.kind === "agent" ? "#fff" : color} dash={!o} dim={!on && !o} />
      </button>
      <div>
        <b>
          {s.name ?? agentName(s.agent)}
          <button className="b2-swap" aria-label={`Change ${s.name ?? agentName(s.agent)}'s agent`} data-tip="Change the agent" onClick={(e) => setSwap({ top: (e.currentTarget.closest(".b2-man") as HTMLElement).offsetTop })}>
            <Ic n="more" s={13} />
          </button>
        </b>
        <span>
          {kit.map((a) => {
            const uses = page.objs.filter((x) => x.kind === "ability" && x.team === team && x.agent === s.agent && sameAbility(x.ability, a.name));
            const gone = uses.filter((x) => x.kind === "ability" && lifeOf(x).on <= t).length;
            const it: Armed = { kind: "ability", team, agent: s.agent, name: s.name, ability: a.name, by: o?.id };
            const isOn = armed?.kind === "ability" && sameAbility(armed.ability!, a.name);
            return (
              <button key={a.slot} className="b2-pickup" aria-label={a.name} aria-pressed={isOn} data-tip={`${a.name}|${line(a.name)}`} onPointerDown={(e) => carry(e, it, () => desk.arm(isOn ? null : it))}>
                <AbilityIcon name={a.name} on={isOn} dim={uses.length > 0 && gone === uses.length} count={uses.length} />
              </button>
            );
          })}
        </span>
      </div>
      {swap && (
        <AgentPicker
          title={`${s.name ?? agentName(s.agent)} plays`}
          used={plan.rosters[team].map((x) => x.agent)}
          style={{ top: Math.min(swap.top, 330) }}
          close={() => setSwap(null)}
          on={(a) => {
            desk.plan((p) => swapAgent(p, team, s.agent, a));
            setSwap(null);
          }}
          extra={
            <button className="b2-out" onClick={() => { desk.plan((p) => setFive(p, team, p.rosters[team].filter((x) => x.agent !== s.agent))); setSwap(null); }}>
              Take {s.name ?? agentName(s.agent)} out
            </button>
          }
        />
      )}
    </div>
  );
}

/** Both fives with their abilities. */
export function Kit() {
  const doc = useStore(desk.doc, (d) => d);
  const [add, setAdd] = useState<Team | null>(null);
  if (!doc) return <aside className="b2-kit" />;
  const plan = doc.hist.now;
  const page = plan.pages.find((g) => g.id === doc.page) ?? plan.pages[0];
  const them: Team = plan.us === "atk" ? "def" : "atk";
  const names = desk.fives;
  const side = (team: Team) => {
    const ours = team === plan.us;
    const name = ours ? (plan.guest ?? names.usName ?? "Our team") : (plan.against?.name ?? names.against?.name ?? "Opponent");
    const five = plan.rosters[team];
    const missing = five.filter((s) => !page.objs.some((o) => o.kind === "agent" && o.team === team && o.agent === s.agent));
    const known = ours ? (plan.guest ? [] : names.us) : names.them;
    const same = known.length > 0 && known.length === five.length && known.every((k) => five.some((s) => s.agent === k.agent));
    return (
      <section key={team} aria-label={name}>
        <div className="b2-kit-head">
          <b className={ours ? (plan.guest ? "" : "we") : "op"}>{name}</b>
          <span>{team === "atk" ? "attack" : "defend"}</span>
          {ours && !plan.round && (
            <button aria-label="Swap sides" data-tip="Swap sides|Turns the plan around: who attacks and who defends" onClick={() => desk.plan(swapSides)}>
              <Ic n="swap" s={15} />
            </button>
          )}
        </div>
        {five.map((s) => (
          <Row key={s.agent} s={s} team={team} on={!!missing.length && missing.length < five.length} />
        ))}
        <div className="b2-kit-foot">
          {missing.length > 0 && (
            <button onClick={() => desk.line(team)} data-tip="Puts everyone who isn't on the map yet at their spawn">
              Put {missing.length === five.length ? "all" : missing.length} at spawn
            </button>
          )}
          <button onClick={() => setAdd(team)} aria-label={`Add an agent to ${name}`}>
            <Ic n="plus" s={13} />
            Agent
          </button>
          {!same && known.length > 0 && (
            <button onClick={() => desk.plan((p) => setFive(p, team, known))} data-tip={`The five ${name} played last on this map, on the agents they play now`}>
              Last five
            </button>
          )}
        </div>
      </section>
    );
  };
  return (
    <aside className="b2-kit" aria-label="Agents and abilities" data-ui="">
      {side(plan.us)}
      {side(them)}
      {add && (
        <AgentPicker
          title={add === plan.us ? "Add to our side" : "Add to their side"}
          used={plan.rosters[add].map((s) => s.agent)}
          style={{ bottom: 12 }}
          close={() => setAdd(null)}
          on={(a) => {
            desk.plan((p) => (p.rosters[add].some((s) => s.agent === a) ? p : { ...p, rosters: { ...p.rosters, [add]: [...p.rosters[add], { agent: a }] } }));
            setAdd(null);
          }}
        />
      )}
    </aside>
  );
}
