"use client";

import { useMemo } from "react";
import { clock, plural } from "@/lib/playcall/math";
import { agentName } from "@/lib/playcall/names";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import { VERDICT_ORDER } from "@/lib/playcall/cues";
import { useBriefing, useGoTo, useOperator, useOperatorHere } from "../../playcall/OperatorContext";
import { knowText } from "../analysis/paths";
import { useFilm } from "../Film";
import { Edit, Face, Ground, next, Of, useStage, Walk } from "../kit";
import { cx, useKept, useKeys, useSize } from "../ui/base";
import { AgentIcon } from "../ui/media";
import { useWork } from "../work";

type Tab = "plan" | "early" | "fight" | "plant" | "all";
interface Line { x: Read; d: ReadData; where: { name: string; u: number; v: number } }
const TAB_OF: Record<Read["phase"], Tab> = { Setup: "early", Utility: "early", "First fight": "fight", "After the plant": "plant" };
const dot = (s: string) => (!s || /[.!?]$/.test(s) ? s : `${s}.`);
/** as many calls as fit around a map */
const AROUND = 6;

/** Every call of a side with the rounds behind it. */
function useLines() {
  const { reads, side, readData, paths, plan } = useFilm();
  return useMemo(() => {
    const all = reads
      .filter((x) => x.side === side)
      .map((x): Line => ({ x, d: readData(x), where: paths.placeOf(x) }))
      .filter((q) => q.d.judge.n)
      .sort((a, b) => VERDICT_ORDER[a.d.judge.verdict] - VERDICT_ORDER[b.d.judge.verdict] || b.d.judge.n - a.d.judge.n);
    const spoken = all.filter((q) => !q.x.prep);
    return {
      all, spoken,
      /** what only the recording shows, so nobody can call it in the round */
      notes: all.filter((q) => q.x.prep),
      planned: plan.ids.flatMap((id) => spoken.find((q) => q.x.id === id) ?? []),
    };
  }, [reads, side, readData, paths, plan.ids]);
}
/** "They plant C in 21 of 35", or that nothing follows. */
function useDoes() {
  const { paths } = useFilm();
  return ({ x, d }: Line) => (noRead(d) ? (x.side === "att" ? `No site stands out: ${paths.ends(d.rs)}` : `No different from other rounds, ${d.judge.k} of ${d.judge.n}`) : `${x.want} in ${d.judge.k} of ${d.judge.n}`);
}
const whenOf = ({ x, d }: Line) => (x.phase === "After the plant" ? "After the plant" : x.cue.some((p) => p.k === "fight") || x.phase === "First fight" ? "First kill" : `${d.fixed ? "" : "about "}${clock(d.t)}`);

export function CallSheet() {
  const { place, tune, scope, side, T } = useFilm();
  const L = useLines();
  const [kept, keep] = useKept<Tab>(scope, `cs.${side}`, "plan");
  const asked = L.all.find((q) => q.x.id === place.params.read);
  const of = (tab: Tab) => (tab === "plan" ? L.planned : tab === "all" ? L.all : L.spoken.filter((q) => TAB_OF[q.x.phase] === tab));
  const start: Tab = L.planned.length ? "plan" : "early";
  let tab = (place.params.view as Tab | undefined) ?? (kept === "plan" ? start : kept);
  // a call another page points at decides what is open
  if (asked && !place.params.view && !of(tab).includes(asked)) tab = L.planned.includes(asked) ? "plan" : TAB_OF[asked.x.phase];
  if (!of(tab).length && tab !== "plan") tab = start;
  const items: { key: Tab; name: string }[] = [
    { key: "plan", name: "Our plan" }, { key: "early", name: side === "att" ? "Before the first fight" : "Going in" }, { key: "fight", name: "After the first kill" }, { key: "plant", name: "After the plant" }, { key: "all", name: "All as a list" },
  ];
  const pick = (k: Tab) => (keep(k), tune({ view: k, read: undefined }));
  if (!L.all.length) return <p className="a-nothing">Too few rounds of {T} under these filters for any call to count.</p>;
  return (
    <div className="a-cs">
      <Walk className="a-tabs" label="When it is said" value={tab} onPick={pick} items={items.filter((x) => x.key === "plan" || of(x.key).length)} />
      {tab === "all" ? <Table L={L} open={(q) => (keep(TAB_OF[q.x.phase]), tune({ view: undefined, read: q.x.id }))} at={asked?.x.id} /> : of(tab).length ? <Field key={`${tab}${side}`} list={of(tab)} asked={asked} /> : (
        <div className="a-noplan">
          <h1>No call in the plan for our {side === "att" ? "defense" : "attack"} yet.</h1>
          <p>Open a call and put it in the plan. The brief shows the calls of the plan.</p>
          <button className="a-take" onClick={() => pick("early")}>See the calls</button>
        </div>
      )}
    </div>
  );
}

// ---- the map in the middle, and each call next to the place it is about

function Field({ list, asked }: { list: Line[]; asked?: Line }) {
  const { M, tune, frames, side, plan } = useFilm();
  const does = useDoes();
  const [box, W, H] = useSize();
  const shown = useMemo(() => (asked && !list.slice(0, AROUND).includes(asked) ? [asked, ...list.slice(0, AROUND - 1)] : list.slice(0, AROUND)), [list, asked]);
  const now = shown.find((q) => q === asked) ?? shown[0];
  /** left and right by where the place is, each side from top to bottom, so no two lines cross */
  const { left, right } = useMemo(() => {
    const byX = [...shown].sort((a, b) => a.where.u - b.where.u || a.where.v - b.where.v);
    const half = Math.ceil(byX.length / 2);
    const down = (L: Line[]) => [...L].sort((a, b) => a.where.v - b.where.v);
    return { left: down(byX.slice(0, half)), right: down(byX.slice(half)) };
  }, [shown]);
  const order = [...left, ...right];
  const pick = (q: Line) => tune({ read: q.x.id });
  const ref = useKeys((k) => {
    if (k === "ArrowDown" || k === "ArrowUp") return (pick(next(order, now, k === "ArrowDown" ? 1 : -1)), true);
    if (/^[1-6]$/.test(k) && order[+k - 1]) return (pick(order[+k - 1]), true);
  });
  const low = H < 600;
  const foot = low ? 150 : 168;
  const wide = Math.min(430, W * 0.268);
  const pad = 44;
  const gap = 14;
  const top = 46;
  const tall = H - foot - top - 10;
  const rows = Math.max(left.length, right.length, 2);
  const h = Math.min((tall - gap * (rows - 1)) / rows, 232);
  const view = side === "att" ? frames.close : frames.back;
  const rect = { x: pad + wide + 34, y: top - 8, w: W - 2 * (pad + wide + 34), h: tall + 14 };
  const s = Math.min(rect.w / view[2], rect.h / view[3]);
  const to = (u: number, v: number): [number, number] => [
    rect.x + (rect.w - view[2] * s) / 2 + (Math.min(view[0] + view[2], Math.max(view[0], u * 1000)) - view[0]) * s,
    rect.y + (rect.h - view[3] * s) / 2 + (Math.min(view[1] + view[3], Math.max(view[1], v * 1000)) - view[1]) * s,
  ];
  // calls about the same place get marks next to each other
  const marks = new Map<string, number>();
  const at = (L: Line[], i: number) => top + i * (h + gap) + (tall - (L.length * (h + gap) - gap)) / 2;
  const lines = [left, right].flatMap((L, b) =>
    L.map((q, i) => {
      const n = marks.get(q.where.name) ?? 0;
      marks.set(q.where.name, n + 1);
      const [px, py] = to(q.where.u, q.where.v);
      const p: [number, number] = [px + (n ? (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 30 : 0), py];
      const x = b ? W - pad - wide : pad + wide;
      const y = at(L, i) + h / 2;
      return { q, p, d: `M${x} ${y}H${b ? x - 26 : x + 26}L${p[0]} ${p[1]}`, right: !!b, y: at(L, i), key: order.indexOf(q) + 1 };
    }),
  );
  return (
    <div ref={ref}>
      <div ref={box} className="a-fill">
        {W > 10 && tall > 120 && (
          <>
            <div style={{ position: "absolute", left: rect.x, top: rect.y }}>
              <Ground w={rect.w} h={rect.h} label={`${now.x.name}: ${does(now)}`} rs={now.d.rs} at={now.d.at} box={view} letters={1.5} cap={3} />
            </div>
            <svg className="a-leads" width={W} height={H} aria-hidden>
              {[...lines].sort((a, b) => Number(a.q === now) - Number(b.q === now)).map(({ q, p, d }) => {
                const on = q === now;
                return (
                  <g key={q.x.id}>
                    <path d={d} stroke="var(--a-bg)" strokeWidth={on ? 9 : 6} />
                    <path d={d} stroke={on ? "var(--a-ink)" : "#8b8881"} strokeWidth={on ? 3.5 : 1.6} />
                    <circle cx={p[0]} cy={p[1]} r={on ? 12 : 8} fill={on ? "var(--a-ink)" : "var(--a-us)"} stroke="var(--a-bg)" strokeWidth="4" />
                  </g>
                );
              })}
            </svg>
            {lines.map(({ q, right: r, y, key }) => {
              const c = plan.call(q.x.id);
              const on = q === now;
              return (
                <button key={q.x.id} className={cx("a-call", on && "a-on", h < 150 && "a-low")} style={{ [r ? "right" : "left"]: pad, top: y, width: wide, height: h }} aria-pressed={on} onClick={() => pick(q)}>
                  <span className="a-cue"><b>{whenOf(q)}</b> {q.x.name}</span>
                  <h1 style={{ fontSize: (h < 150 ? 0.8 : 1) * (c.say.length > 27 ? 38 : c.say.length > 17 ? 46 : 56) }}>{c.say}</h1>
                  <span className="a-by">
                    {c.to && <AgentIcon agent={M.agentNow(M.us, c.to)} size={h < 150 ? 24 : 30} />}
                    {c.to && <b>{c.to}</b>}
                    <span>{does(q)}</span>
                  </span>
                  <kbd aria-hidden>{key}</kbd>
                </button>
              );
            })}
            <Now key={now.x.id} q={now} height={foot} more={list.length - AROUND} />
          </>
        )}
      </div>
    </div>
  );
}

/** The call that is open: the count behind it, what we do, who says it, and what staff can do with it. */
function Now({ q, height, more }: { q: Line; height: number; more: number }) {
  const { M, plan, go, tune, facts } = useFilm();
  const { show } = useStage();
  const does = useDoes();
  const { settled } = useWork();
  const { x, d } = q;
  const c = plan.call(x.id);
  const j = d.judge;
  const none = noRead(d);
  const fact = facts.list.find((f) => f.read === x.id);
  const few = j.n < 8;
  const [early, mid, late] = d.lag;
  const see = () => show({ title: x.name, line: dot(does(q)), rs: d.rs, t: d.at });
  return (
    <section className="a-nowcall" style={{ height }} aria-label={c.say}>
      <div className="a-why">
        <button className="a-num" onClick={see} data-tip="Show the rounds"><Of k={none && x.side === "att" ? j.n : j.k} n={none && x.side === "att" ? undefined : j.n} /></button>
        <div>
          <p><b>{dot(none ? does(q) : x.want)}</b> {!none && <>{x.side === "att" ? "Normally" : "Otherwise"} {d.rest && x.side === "def" ? `${d.rest[0]} of ${d.rest[1]}` : `${Math.round(j.base * 100)}%`}.</>}</p>
          <p className="a-soft">
            {few ? "Too few to count on. " : ""}
            {x.side === "att" && <span tabIndex={0} data-tip={knowText(d.know)}>{knowText(d.know).split("|")[0]}. </span>}
            {x.side === "att" && mid !== null && mid > 2 && <>About {Math.round(mid)} s until the spike is down{early !== null && late !== null && late - early > 8 ? `, often ${Math.round(early)} to ${Math.round(late)}` : ""}.</>}
          </p>
          <button className="a-link" onClick={see}>See the {plural(j.n, "round")}</button>
        </div>
      </div>
      <div className="a-what">
        <h2><Edit label="What we say" value={c.say} on={(say) => plan.edit(x.id, { say })} /></h2>
        <p><Edit label="What we do" value={dot(c.act)} on={(act) => plan.edit(x.id, { act })} /></p>
        <span className="a-soft">Our idea. Press the words to change them.</span>
      </div>
      <div className="a-who">
        <div role="group" aria-label="Who calls it">
          {M.us.lineup.map((n) => (
            <button key={n} aria-pressed={c.to === n} onClick={() => plan.edit(x.id, { to: c.to === n ? null : n })} data-tip={`${n}|${c.to === n ? "Calls it" : "Let them call it"}, on ${agentName(M.agentNow(M.us, n))}`}>
              <Face agent={M.agentNow(M.us, n)} w={46} h={50} head={0.46} dark={c.to !== n} />
              <span>{n}</span>
            </button>
          ))}
        </div>
        <nav>
          <button className={cx("a-take", c.ok && "a-on")} aria-pressed={c.ok} onClick={() => plan.approve(x.id, !c.ok)}>{c.ok ? "Approved" : "Approve"}</button>
          <button className={cx("a-take", plan.has(x.id) && "a-on")} aria-pressed={plan.has(x.id)} onClick={() => (plan.has(x.id) && tune({ read: x.id }), plan.toggle(x.id))}>{plan.has(x.id) ? "In our plan" : "Put it in our plan"}</button>
          <button className="a-link" onClick={() => go("CT", { read: x.id, fact: fact?.id })}>{fact && settled(fact.id) ? "Our counter" : "The counter"}</button>
          {more > 0 && <button className="a-link" onClick={() => tune({ view: "all", read: undefined })}>{more} more</button>}
        </nav>
      </div>
    </section>
  );
}

// ---- everything on one list

function Table({ L, open, at }: { L: ReturnType<typeof useLines>; open: (q: Line) => void; at?: string }) {
  const { M, plan, side } = useFilm();
  const { show } = useStage();
  const does = useDoes();
  const row = (q: Line) => {
    const c = plan.call(q.x.id);
    return (
      <li key={q.x.id} className={cx(at === q.x.id && "a-on")}>
        <button className="a-seeit" onClick={() => open(q)} data-tip="Show it on the map"><span>{whenOf(q)}</span><b>{q.x.name}</b></button>
        <button className="a-theydo" onClick={() => show({ title: q.x.name, line: dot(does(q)), rs: q.d.rs, t: q.d.at })} data-tip="Show the rounds">{does(q)}{q.d.judge.n < 8 && <em>Too few to count on</em>}</button>
        <div><h3><Edit label={q.x.prep ? "Note" : "What we say"} value={c.say} on={(say) => plan.edit(q.x.id, { say })} /></h3><p><Edit label="What we do" value={dot(c.act)} on={(act) => plan.edit(q.x.id, { act })} /></p></div>
        <span className="a-by">{c.to ? <><AgentIcon agent={M.agentNow(M.us, c.to)} size={28} /><b>{c.to}</b></> : <span>{q.x.prep ? "Staff" : "Nobody"}</span>}</span>
        {q.x.prep ? <span /> : (
          <span className="a-marks">
            <button className="a-link" aria-pressed={plan.has(q.x.id)} onClick={() => plan.toggle(q.x.id)}>{plan.has(q.x.id) ? "In our plan" : "Add to plan"}</button>
            <button className="a-link" aria-pressed={c.ok} onClick={() => plan.approve(q.x.id, !c.ok)}>{c.ok ? "Approved" : "Approve"}</button>
          </span>
        )}
      </li>
    );
  };
  const groups: [string, Line[]][] = (["Setup", "Utility", "First fight", "After the plant"] as const).map((p) => [{ Setup: side === "att" ? "Before the first fight" : "Going in", Utility: "Their utility", "First fight": "After the first kill", "After the plant": "After the plant" }[p], L.spoken.filter((q) => q.x.phase === p)]);
  return (
    <div className="a-list">
      <header><span>{side === "att" ? "We see" : "We do"}</span><span>They do</span><span>We say, our idea</span><span>Who</span><span /></header>
      <div>
        {groups.map(([name, rows]) => rows.length > 0 && <section key={name}><h2>{name}</h2><ul>{rows.map(row)}</ul></section>)}
        <Scoped />
        {L.notes.length > 0 && <section className="a-staff"><h2>Staff notes, not calls</h2><p>Only the recording shows these. Nobody can see them in the round.</p><ul>{L.notes.map(row)}</ul></section>}
      </div>
    </div>
  );
}

/** What the Operator section says to the players, so the sheet has every line there is. */
const Scoped = () => (useOperatorHere().O ? <OperatorLines /> : null);
function OperatorLines() {
  const { side, T } = useFilm();
  const { show } = useStage();
  const { B, saved } = useOperator();
  const { list, line, write } = useBriefing();
  const goTo = useGoTo();
  if (!list.length) return null;
  return (
    <section>
      <h2>Their Operator</h2>
      <p>{T} have one in {B.op.length} of {B.all.length} {side === "def" ? "defense" : "attack"} rounds.</p>
      <ul>
        {list.map((f) => (
          <li key={f.key}>
            <button className="a-seeit" onClick={() => goTo(f)} data-tip="Open in the Operator section"><span>Operator</span><b>{f.text}</b></button>
            <button className="a-theydo" onClick={() => show({ title: f.text, rs: [...new Set([...f.right, ...f.wrong].map((o) => o.r))] })} data-tip="Show the rounds">{f.k} of {f.n}{f.against && `, ${f.against}`}</button>
            <div><h3><Edit label="Line for the players" value={line(f)} on={(v) => write(f.key, v)} /></h3></div>
            <span className="a-by"><span>Everyone</span></span>
            <span className="a-marks"><span className="a-soft">{saved.lines[f.key] ? "Written by staff" : "Suggested"}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
