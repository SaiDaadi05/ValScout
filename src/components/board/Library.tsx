"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMatch } from "../MatchContext";
import { title } from "@/lib/format";
import { isBlank, newPage, newPlan } from "@/lib/plan/edit";
import { planOfRound } from "@/lib/plan/fromRound";
import { type PlanMap, ALL_MAPS, loadMap } from "@/lib/plan/maps";
import { openFile, readPlan, plansKey } from "@/lib/plan/persist";
import { other, putUsual, sideOf, usualAt } from "@/lib/plan/scout";
import type { Plan, Team } from "@/lib/plan/types";
import { PLANT_TIME, SPIKE_TIME } from "@/lib/plan/types";
import { median, plural } from "@/lib/playcall/math";
import { cx, useSize } from "../playcall/kit";
import { useFrame } from "../playcall/PlaycallContext";
import { desk } from "./desk";
import { Ic } from "./Ic";
import { openRound, resultOf, useRoundList } from "./Recorded";
import { SendIt } from "./Send";
import { STILL, Still, bestTime, fitted } from "./Still";
import { useStore } from "./store";

const PAD = { l: 14, r: 14, t: 10, b: 10 };
const when = (t: number) => {
  const d = new Date(t);
  const now = new Date();
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return days === 0 ? `today, ${time}` : days === 1 ? `yesterday, ${time}` : d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
};

/** The drawing of a map once it is there. */
export function useMap(key: string): PlanMap | null {
  const [m, set] = useState<PlanMap | null>(null);
  useEffect(() => {
    let on = true;
    loadMap(key).then((x) => on && set(x), () => {});
    return () => {
      on = false;
    };
  }, [key]);
  return m?.key === key ? m : null;
}
export function Thumb({ plan, w, h, pageId }: { plan: Plan; w: number; h: number; pageId?: string }) {
  const m = useMap(plan.map);
  const page = plan.pages.find((g) => g.id === pageId) ?? plan.pages[0];
  const view = useMemo(() => m && fitted(m, w, h, PAD), [m, w, h]);
  return m && view ? <Still m={m} plan={plan} page={page} t={bestTime(page)} view={view} show={{ ...STILL, names: false, ranges: false }} r={9} /> : <div style={{ width: w, height: h }} />;
}

/** Plans kept for the other maps, read straight from the browser. */
function otherShelves(but: string): Record<string, Plan[]> {
  const out: Record<string, Plan[]> = {};
  for (const map of ALL_MAPS) {
    if (map === but) continue;
    try {
      const s = JSON.parse(localStorage.getItem(plansKey(map)) ?? "null") as { plans?: unknown[] } | null;
      const list = (s?.plans ?? []).map(readPlan).filter((p): p is Plan => p !== null && !isBlank(p));
      if (list.length) out[map] = list;
    } catch {
      // not readable: that map simply isn't listed
    }
  }
  return out;
}

function Card({ p, on, run, open, note }: { p: Plan; on: boolean; run: () => void; open: () => void; note?: string }) {
  const [ref, w] = useSize();
  const h = Math.round(w * 0.78);
  return (
    <button className={cx("plan", on && "on")} onClick={run} onDoubleClick={open} data-plan={p.id}>
      <span ref={ref} style={{ display: "block", height: h || 200 }}>
        {w > 0 && <Thumb plan={p} w={w} h={h} />}
      </span>
      <span className="row">
        <b>{p.name}</b>
        <em>{p.us === "atk" ? "Attack" : "Defense"}</em>
        <i>{note ?? when(p.saved)}</i>
      </span>
    </button>
  );
}

/** Every plan, its versions, real rounds and ready starting points. */
export function Library() {
  const doc = useStore(desk.doc, (d) => d);
  const tab = useStore(desk.ui, (u) => u.libTab);
  const { setFilters } = useMatch();
  const here = doc?.map ?? "";
  const [map, setMap] = useState(here);
  const [side, setSide] = useState<Team | "both">("both");
  const [picked, setPicked] = useState<string | null>(null);
  const [gone, setGone] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const close = () => desk.ui.patch({ over: null });
  const others = useMemo(() => {
    void gone;
    return otherShelves(here);
  }, [here, gone]);
  if (!doc) return null;
  const mine = desk.plans();
  const lists: [string, Plan[]][] = [[here, mine], ...Object.entries(others)];
  const shown = (map === "all" ? lists.flatMap(([, l]) => l) : (lists.find(([k]) => k === map)?.[1] ?? [])).filter((p) => side === "both" || p.us === side).sort((a, b) => b.saved - a.saved);
  const cur = shown.find((p) => p.id === picked) ?? shown.find((p) => p.id === doc.hist.now.id) ?? shown[0];
  const open = (p: Plan) => {
    if (p.map === here) desk.openPlan(p.id);
    else {
      // the board of the other map opens on this plan
      try {
        const s = JSON.parse(localStorage.getItem(plansKey(p.map))!) as object;
        localStorage.setItem(plansKey(p.map), JSON.stringify({ ...s, open: p.id }));
      } catch {
        // storage blocked: that map opens on its last plan
      }
      setFilters({ map: p.map });
    }
    close();
  };
  const read = async (f: File | undefined) => {
    if (!f) return;
    const p = f.size < 5e6 ? openFile(await f.text()) : null;
    if (!p || !ALL_MAPS.includes(p.map)) {
      desk.say("That file is not a plan from this board");
      return;
    }
    if (p.map === here) desk.addPlan(p, `Opened ${p.name}`);
    else {
      try {
        const s = JSON.parse(localStorage.getItem(plansKey(p.map)) ?? "null") as { plans?: unknown[]; old?: boolean } | null;
        localStorage.setItem(plansKey(p.map), JSON.stringify({ ...s, v: 3, open: p.id, plans: [p, ...(s?.plans ?? [])] }));
        setFilters({ map: p.map });
      } catch {
        desk.say("This browser has no room left for more plans");
        return;
      }
    }
    close();
  };
  return (
    <div className="b2-lib" role="dialog" aria-label="Plans" data-testid="library">
      <div className="lib-main">
        <div className="lib-head">
          <span className="seg big" role="tablist">
            {(
              [
                ["plans", "Plans"],
                ["rounds", "Real rounds"],
                ["start", "Ready starts"],
              ] as const
            ).map(([k, name]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => desk.ui.patch({ libTab: k })}>
                {name}
              </button>
            ))}
          </span>
          {tab === "plans" && (
            <>
              {lists.length > 1 && (
                <span className="seg" aria-label="Map">
                  {lists.map(([k, l]) => (
                    <button key={k} className={map === k ? "on" : ""} onClick={() => setMap(k)}>
                      {title(k)} {l.length}
                    </button>
                  ))}
                  <button className={map === "all" ? "on" : ""} onClick={() => setMap("all")}>
                    All
                  </button>
                </span>
              )}
              <span className="seg" aria-label="Side">
                {(
                  [
                    ["both", "Both sides"],
                    ["atk", "Attack"],
                    ["def", "Defense"],
                  ] as const
                ).map(([k, name]) => (
                  <button key={k} className={side === k ? "on" : ""} onClick={() => setSide(k)}>
                    {name}
                  </button>
                ))}
              </span>
            </>
          )}
          <span className="grow" />
          <button className="b2-btn b2-lite" onClick={() => file.current?.click()}>
            Open a file
          </button>
          <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Plan file" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
          <button className="b2-btn" onClick={() => { desk.fresh(); close(); }}>
            <Ic n="plus" s={15} />
            New plan
          </button>
          <button className="b2-sq" aria-label="Back to the board" data-tip="Back to the board|Esc" onClick={close}>
            <Ic n="close" s={16} />
          </button>
        </div>
        {tab === "plans" && (
          <div className="plans">
            {shown.map((p) => (
              <Card key={p.id} p={p} on={p === cur} run={() => setPicked(p.id)} open={() => open(p)} note={map === "all" ? title(p.map) : undefined} />
            ))}
            {!shown.length && <p className="b2-fine">No plans here yet.</p>}
          </div>
        )}
        {tab === "rounds" && <Rounds />}
        {tab === "start" && <Starts done={close} />}
      </div>
      {tab === "plans" && cur && <Details key={cur.id} p={cur} here={here} open={() => open(cur)} again={() => { setPicked(null); setGone((n) => n + 1); }} />}
    </div>
  );
}

function Details({ p, here, open, again }: { p: Plan; here: string; open: () => void; again: () => void }) {
  const [sure, setSure] = useState(false);
  const mine = p.map === here;
  const g = p.pages[0];
  const n = p.pages.reduce((s, q) => s + q.objs.filter((o) => o.kind === "ability").length, 0);
  const isOpen = desk.doc.get()?.hist.now.id === p.id;
  return (
    <aside className="lib-side" aria-label={p.name}>
      <div className="b2-title">
        <span>{mine ? <input aria-label="Name of the plan" value={p.name} onChange={(e) => desk.rename(p.id, e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} /> : <b>{p.name}</b>}</span>
        <button className="b2-btn" onClick={open}>
          {isOpen ? "Back to it" : "Open"}
        </button>
      </div>
      <p className="b2-fine">
        {title(p.map)}, {p.us === "atk" ? "attack" : "defense"}
        {p.against ? ` against ${p.against.name}` : ""}. {plural(p.pages.length, "page")}, {plural(g.phases.length, "phase")}
        {p.pages.length > 1 ? " on the first" : ""}, {plural(n, "piece")} of utility.{p.from ? ` ${p.from}.` : ""}
      </p>
      <section>
        <h3>Versions</h3>
        {isOpen && (
          <div className="ver on">
            <span>
              As it is now<em>{when(p.saved)}</em>
            </span>
            <button className="b2-link" onClick={() => desk.keep("Kept by hand")}>
              Keep this
            </button>
          </div>
        )}
        <div className="vers">
          {[...p.versions].reverse().map((v) => (
            <div className="ver" key={v.n}>
              <b>v{v.n}</b>
              <span>
                {v.note}
                <em>{when(v.at)}</em>
              </span>
              {isOpen && (
                <button className="b2-link" onClick={() => desk.back(v.n)}>
                  Go back
                </button>
              )}
            </div>
          ))}
        </div>
        {!p.versions.length && <p className="b2-fine">Press Keep this, or {`⌘S`} on the board, before a big change. You can always go back to it.</p>}
      </section>
      {mine && isOpen && <SendIt plan={p} />}
      {mine && (
        <section className="lib-end">
          <button className="b2-text" onClick={() => { desk.copyPlan(p.id); again(); }}>
            <Ic n="copy" s={15} />
            Duplicate
          </button>
          {sure ? (
            <span className="b2-sure">
              Remove it for good?
              <button className="b2-link" onClick={() => { desk.delPlan(p.id); again(); }}>
                Remove
              </button>
              <button className="b2-link" onClick={() => setSure(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="b2-text" onClick={() => setSure(true)}>
              <Ic n="bin" s={15} />
              Remove
            </button>
          )}
        </section>
      )}
    </aside>
  );
}

/** Pick a recorded round and look at it before it goes on the board. */
function Rounds() {
  const { M, rs, side, setSide, site, setSite, game, setGame } = useRoundList();
  const { them } = useMatch();
  const doc = desk.doc.get();
  const [at, setAt] = useState<string | null>(null);
  const [ref, w, h] = useSize();
  const r = rs.find((x) => x.id === at) ?? rs[0];
  const rival = M && them ? { id: them.team.id, name: M.them.name } : undefined;
  const plan = useMemo(() => (M && r && doc ? planOfRound(M, doc.m, r, rival) : null), [M, r, doc]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!M)
    return (
      <div className="b2-empty">
        <b>No rounds on this map</b>
        <span>The opponent hasn&apos;t played it in the data.</span>
      </div>
    );
  const seg = <T extends string | number>(label: string, v: T, on: (x: T) => void, list: readonly (readonly [T, ReactNode])[]) => (
    <span className="seg" role="group" aria-label={label}>
      {list.map(([k, name]) => (
        <button key={String(k)} className={v === k ? "on" : ""} aria-pressed={v === k} onClick={() => on(k)}>
          {name}
        </button>
      ))}
    </span>
  );
  return (
    <div className="lib-rounds">
      <div className="lib-list">
        <div className="b2-filters">
          {seg("Side", side, setSide, [[0, `${M.them.name} attack`], [1, `${M.them.name} defend`]] as const)}
          {seg("Site", site, setSite, [["all", "Any"], ...M.sites.map((s): [string, string] => [s, s]), ["none", "No plant"]])}
          <select aria-label="Match" value={game} onChange={(e) => setGame(e.target.value)}>
            <option value="all">Every match</option>
            {M.them.games.map((g, i) => (
              <option key={g.gid} value={i}>
                {g.opp}, {g.date}
              </option>
            ))}
          </select>
        </div>
        <div className="rows" role="listbox" aria-label="Rounds">
          {rs.map((x) => (
            <button key={x.id} role="option" aria-selected={x === r} className={x === r ? "on" : ""} onClick={() => setAt(x.id)} onDoubleClick={() => void openRound(M, x, rival)}>
              <span>{M.roundTag(x)}</span>
              <em>{x.site ? `Plant ${x.site}` : "No plant"}</em>
              <em>{x.w ? `${M.them.name} won` : `${M.them.name} lost`}</em>
            </button>
          ))}
          {!rs.length && <p className="b2-fine">No rounds match.</p>}
        </div>
      </div>
      <div className="lib-look">
        <div ref={ref} style={{ flex: 1, minHeight: 0 }}>
          {plan && doc && w > 0 && h > 0 && <Still m={doc.m} plan={plan} page={plan.pages[0]} t={bestTime(plan.pages[0])} view={fitted(doc.m, w, h, PAD)} r={13} />}
        </div>
        {r && (
          <div className="lib-line">
            <span>
              <b>{`${M.them.name} v ${M.roundName(r)}`}</b>
              <em>{resultOf(M, r)}</em>
            </span>
            <button className="b2-btn" onClick={() => void openRound(M, r, rival)}>
              Put it on the board
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Starting points made from what both teams really do, never from a made-up setup. */
function Starts({ done }: { done: () => void }) {
  const { engine, map, filter } = useFrame();
  const doc = desk.doc.get()!;
  const M = engine && map === doc.map ? engine.M : null;
  const us = desk.fives.side;
  const them = other(us);
  const m = doc.m;
  const base = (name: string) => newPlan(doc.map, name, { us, against: desk.fives.against, rosters: us === "atk" ? { atk: desk.fives.us, def: desk.fives.them } : { atk: desk.fives.them, def: desk.fives.us } });
  const list: { name: string; about: string; plan: () => Plan }[] = [];
  if (M && engine) {
    const rs = engine.pool("them", sideOf(them), filter);
    const ours = M.us.r.filter((r) => r.s === sideOf(us));
    const usual = (T: "them" | "us", list2: typeof rs, t: number) => usualAt(M, m, list2, t, M[T].lineup);
    if (rs.length)
      list.push({
        name: `${M.them.name} at 1:20`,
        about: `Where each of them stands most often, over ${plural(rs.length, "round")}. Build your answer around it.`,
        plan: () => {
          const p = base(`Against ${M.them.name}'s usual ${them === "atk" ? "attack" : "setup"}`);
          return putUsual(p, p.pages[0].id, m, them, usual("them", rs, 20));
        },
      });
    if (ours.length)
      list.push({
        name: `Our usual ${us === "atk" ? "attack" : "setup"}`,
        about: `Our five where they stood most often at 1:20, over ${plural(ours.length, "round")}.`,
        plan: () => {
          const p = base(`Our usual ${us === "atk" ? "attack" : "setup"}`);
          return putUsual(p, p.pages[0].id, m, us, usual("us", ours, 20));
        },
      });
    // retakes and post-plants from where the spike really went down
    const attacking = us === "atk" ? ours : rs;
    for (const s of M.sites) {
      const here = attacking.filter((r) => r.site === s && r.puv && r.pt !== null);
      if (here.length < 3) continue;
      list.push({
        name: us === "atk" ? `Post-plant on ${s}` : `Retake ${s}`,
        about: `Spike where ${us === "atk" ? "we" : "they"} put it down most, from ${plural(here.length, "plant")}, clock at 45 seconds.`,
        plan: () => {
          const u = median(here.map((r) => r.puv![0]))!;
          const v = median(here.map((r) => r.puv![1]))!;
          const near = here.reduce((a, b) => (Math.hypot(a.puv![0] - u, a.puv![1] - v) <= Math.hypot(b.puv![0] - u, b.puv![1] - v) ? a : b));
          const [x, y] = m.tf.boxToWorld([near.puv![0] * 1000, near.puv![1] * 1000]);
          const t = Math.round(median(here.map((r) => r.pt!))!);
          const p = base(us === "atk" ? `Post-plant ${s}` : `Retake ${s}`);
          const page = { ...newPage(us === "atk" ? "Post-plant" : "Retake", { start: t, end: t + SPIKE_TIME, plant: { t: t - PLANT_TIME, x, y } }), phases: [{ id: `p${s}`, t, name: us === "atk" ? "Post-plant" : "Retake" }] };
          return { ...p, pages: [page] };
        },
      });
    }
  }
  return (
    <div className="lib-starts">
      <button onClick={() => { desk.fresh(); done(); desk.line(us); desk.line(them); desk.drop(); }}>
        <b>Both fives at spawn</b>
        <span>Ten players lined up, barriers up. Drag them out from there.</span>
      </button>
      {list.map((x) => (
        <button key={x.name} onClick={() => { desk.addPlan(x.plan()); done(); }}>
          <b>{x.name}</b>
          <span>{x.about}</span>
        </button>
      ))}
      {!M && <p className="b2-fine">Starting points from real rounds show up on maps the opponent has played.</p>}
    </div>
  );
}
