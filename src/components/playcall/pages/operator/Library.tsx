"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MOVE_NAME, type Move } from "@/lib/operator/movement";
import { HOW_NAME, type OpRound } from "@/lib/operator/ownership";
import { clock, count, day, pct, plural } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import { cx, Pick, Row, Seg, type Option } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Quiet, roundLine } from "./parts";
import { Beats, Controls, ReplayMap, Track, useReplay, useReplayKeys } from "./Replay";
import { BoardLink, Pair } from "./Setups";

/** What the library can be narrowed to, on top of the filters at the bottom. */
interface Facets {
  held: "op" | "two" | "later" | "taken" | "none" | "every";
  spot: string;
  help: string;
  fight: "any" | "first" | "hurt" | "none" | "early" | "opener";
  after: "any" | Move | "lives";
  setup: string;
  kept: boolean;
}
const ALL: Facets = { held: "op", spot: "any", help: "any", fight: "any", after: "any", setup: "any", kept: false };

/** Every round behind the other views, with its replay. */
export function LibraryView() {
  const { O, B, pick, set, saved } = useOperator();
  const { setups } = B.setups;
  const [facets, setFacets] = useState<Facets>(ALL);
  const [tail, setTail] = useState(false);
  const [part, setPart] = useState<"all" | "right" | "wrong">("all");
  const [beside, setBeside] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const from = pick.set;
  const change = (patch: Partial<Facets>) => setFacets({ ...facets, ...patch });
  const base = useMemo(() => (from ? [...from.right, ...from.wrong].flatMap((id) => O.H.byId.get(id) ?? []) : facets.held === "op" || facets.held === "two" ? B.op : B.rounds), [O, B, from, facets.held]);
  const facts = useMemo(() => new Map(base.map((o) => [o.id, factsOf(o, O)])), [O, base]);
  const fits = (o: OpRound, f: Facets) => {
    const x = facts.get(o.id)!;
    return (
      (from ? true : held(o, f.held)) &&
      (f.spot === "any" || x.spot === f.spot) &&
      (f.help === "any" || x.help.includes(f.help)) &&
      (f.fight === "any" || (f.fight === "first" ? x.contact?.won === true : f.fight === "hurt" ? x.contact?.won === false : f.fight === "none" ? !!o.lead && !x.contact : f.fight === "early" ? !!x.contact && x.contact.t <= 20 : x.opener)) &&
      (f.after === "any" || (f.after === "lives" ? !!o.lead && o.lead.end !== "died" : x.after === f.after)) &&
      (f.setup === "any" || !!setups.find((s) => s.name === f.setup)?.rounds.includes(o)) &&
      (!f.kept || !!saved.rounds[o.id]?.kept)
    );
  };
  const right = new Set(from?.right);
  const list = base.filter((o) => fits(o, facets) && (!from || part === "all" || right.has(o.id) === (part === "right"))).sort((a, b) => b.r.i - a.r.i);
  const o = list.find((x) => x.id === pick.round) ?? list[0] ?? null;
  const at = o ? list.indexOf(o) : -1;
  const second = beside ? O.H.byId.get(beside) : undefined;
  const choose = (x: OpRound) => {
    if (choosing) {
      if (x !== o) setBeside(x.id);
      setChoosing(false);
    } else set({ round: x.id });
  };
  // up and down go through the list
  const box = useRef<HTMLDivElement>(null);
  const [prev, next] = [at > 0 ? list[at - 1].id : null, at >= 0 && at < list.length - 1 ? list[at + 1].id : null];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(on.tagName) || on.isContentEditable || on.getAttribute("role") === "slider") return;
      const to = e.key === "ArrowDown" ? next : e.key === "ArrowUp" ? prev : null;
      if (!to) return;
      e.preventDefault();
      set({ round: to });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [prev, next, set]);
  useEffect(() => {
    void box.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }, [o]);

  // each choice says how many rounds it would leave
  const options = <K extends keyof Facets>(k: K, any: string, list: [Facets[K], string][]): Option<string>[] => [
    ["any", any],
    ...list.map(([v, text]) => [String(v), text, base.filter((x) => fits(x, { ...facets, [k]: v })).length] as const).filter(([, , n]) => n > 0),
  ];
  const spots = count([...facts.values()], (x) => x.spot);
  const helps = count(
    [...facts.values()].flatMap((x) => x.help),
    (a) => a,
  );
  // the other four stay in view while one of them is on
  const deep = (["help", "fight", "after", "setup"] as const).some((k) => facets[k] !== ALL[k]);
  const narrowed = (Object.keys(ALL) as (keyof Facets)[]).some((k) => facets[k] !== ALL[k]);
  return (
    <div className="op-library">
      <div className="op-lib-list">
        {from ? (
          <div className="op-lib-set">
            <Row justify="space-between" align="flex-start">
              <h2>{from.title}</h2>
              <button className="x" onClick={() => set({ set: null, round: null })} aria-label="Back to every round">
                ×
              </button>
            </Row>
            {from.wrong.length > 0 && (
              <Seg
                label="Rounds"
                value={part}
                on={setPart}
                options={[
                  ["all", `All ${from.right.length + from.wrong.length}`],
                  ["right", `Supports ${from.right.length}`],
                  ["wrong", `Contradicts ${from.wrong.length}`],
                ]}
              />
            )}
          </div>
        ) : null}
        <div className="op-facets">
          {!from && (
            <Pick
              label="Operator"
              value={facets.held}
              on={(v) => change({ held: v })}
              options={(
                [
                  ["op", "They have one"],
                  ["two", "They have two"],
                  ["later", "Got it in the round"],
                  ["taken", "The other side took it"],
                  ["none", "None"],
                  ["every", "Every round"],
                ] as const
              ).map(([k, t]) => [k, t, B.rounds.filter((x) => held(x, k)).length] as const)}
            />
          )}
          <Pick label="Opens" value={facets.spot} on={(v) => change({ spot: v })} options={options("spot", "Anywhere", spots.map(([p]) => [p, p]))} />
          {(tail || deep) && (
            <>
                <Pick label="Help" value={facets.help} on={(v) => change({ help: v })} options={options("help", "Any", helps.map(([a]) => [a, abilityName(a)]))} />
                <Pick
                  label="Fight"
                  value={facets.fight}
                  on={(v) => change({ fight: v as Facets["fight"] })}
                  options={options("fight", "Any", [
                    ["first", "Operator hits first"],
                    ["hurt", "Operator is hit first"],
                    ["opener", "In the first kill"],
                    ["early", "By 1:20"],
                    ["none", "No contact"],
                  ])}
                />
                <Pick
                  label="Then"
                  value={facets.after}
                  on={(v) => change({ after: v as Facets["after"] })}
                  options={options("after", "Any", [...(["stays", "repeeks", "back", "rotates", "dies"] as const).map((k): [Move, string] => [k, MOVE_NAME[k]]), ["lives", "Lives through the round"]])}
                />
                {setups.length > 0 && <Pick label="Set-up" value={facets.setup} on={(v) => change({ setup: v })} options={options("setup", "Any", setups.map((s) => [s.name, s.name]))} />}
            </>
          )}
        </div>
        <Row justify="space-between">
          <span className="small">
            {plural(list.length, "round")}
            {list.length > 0 && `, won ${list.filter((x) => x.r.w).length}`}
          </span>
          <Row gap={16}>
            <button className={cx("toggle", facets.kept && "on")} aria-pressed={facets.kept} onClick={() => change({ kept: !facets.kept })}>
              Bookmarked
            </button>
            {!deep && (
              <button className="link" aria-expanded={tail} onClick={() => setTail(!tail)}>
                {tail ? "Fewer filters" : "More filters"}
              </button>
            )}
            {narrowed && (
              <button className="link" onClick={() => setFacets(ALL)}>
                Clear
              </button>
            )}
          </Row>
        </Row>
        {choosing && <p className="op-choose">Pick the round to put beside it</p>}
        <div className="op-lib-rows" ref={box}>
          {list.map((x) => {
            const f = facts.get(x.id)!;
            return (
              <button key={x.id} className={cx(x === o && "on", x.id === beside && "two")} onClick={() => choose(x)}>
                {from ? <i className={cx(right.has(x.id) && "y")} data-tip={right.has(x.id) ? "Supports it" : "Contradicts it"} /> : <i className={cx(!!x.r.w && "y")} data-tip={x.r.w ? "They won" : "They lost"} />}
                <span>
                  {x.r.T.games[x.r.g].opp}
                  <em>
                    {day(x.r.T.games[x.r.g].date)} R{x.r.rn}
                  </em>
                </span>
                <span>{!x.row ? "Not known" : f.spot ?? (x.lead ? "Spot not read" : f.later ? "Got it later" : "No Operator")}</span>
                <em>{f.contact ? `${f.contact.won ? "hit" : "was hit"} ${clock(f.contact.t, x.r.pt)}` : ""}</em>
                <b>{saved.rounds[x.id]?.kept ? "★" : ""}</b>
              </button>
            );
          })}
          {!list.length && (
            <Quiet title="No rounds like this">{facets.kept ? "Bookmark a round and it stays here, on this device." : "Clear a filter here or at the bottom."}</Quiet>
          )}
        </div>
      </div>
      {!o ? (
        <Quiet title="Nothing to play" />
      ) : second && second !== o ? (
        <Two key={`${o.id}|${second.id}`} a={o} b={second} stop={() => setBeside(null)} />
      ) : (
        <Watch
          key={o.id}
          o={o}
          at={at}
          n={list.length}
          prev={prev ? () => set({ round: prev }) : null}
          next={next ? () => set({ round: next }) : null}
          choosing={choosing}
          compare={() => setChoosing(!choosing)}
        />
      )}
    </div>
  );
}

const held = (o: OpRound, k: Facets["held"]) =>
  k === "every"
    ? true
    : k === "op"
      ? o.start.length > 0
      : k === "two"
        ? o.start.length > 1
        : k === "later"
          ? o.own.some((c) => c.from > 0)
          : k === "taken"
            ? o.foe.some((c) => c.how === "enemy")
            : !!o.row && !o.own.length;

function factsOf(o: OpRound, O: ReturnType<typeof useOperator>["O"]) {
  const c = o.lead;
  const at = c ? O.P.openingCallout(o, c) : -1;
  const x = c ? O.H.contact(o, c) : null;
  return {
    spot: at >= 0 ? O.H.place(at) : null,
    contact: x,
    later: o.own.some((q) => q.from > 0),
    opener: !!c && !!o.r.K[0] && (o.r.K[0][1] === c.j || o.r.K[0][2] === c.j),
    after: c ? (O.V.react(o, c, "contact")?.move ?? null) : null,
    help: [...new Set(O.W.throws(o, 25).filter((q) => q.relation === "support" || q.relation === "near").map((q) => q.q.a))],
  };
}

function Watch({ o, at, n, prev, next, choosing, compare }: { o: OpRound; at: number; n: number; prev: (() => void) | null; next: (() => void) | null; choosing: boolean; compare: () => void }) {
  const { go } = usePlaycall();
  const { O, B, show, saved, save } = useOperator();
  const beats = O.W.beats(o);
  // start a little before the first thing that matters, so it can be seen coming
  const c = useReplay(o, Math.max(0, (o.lead ? (O.P.opening(o, o.lead)?.t ?? 8) : 8) - 4));
  const step = useReplayKeys(c, beats);
  const mark = saved.rounds[o.id] ?? { kept: false, note: "" };
  const keep = (patch: Partial<typeof mark>) => save((s) => ({ ...s, rounds: { ...s.rounds, [o.id]: { ...mark, ...patch } } }));
  const setup = B.setups.setups.find((s) => s.rounds.includes(o));
  const tells = B.tells.tells.filter((t) => t.right.includes(o) || t.wrong.includes(o)).slice(0, 2);
  return (
    <>
      <div className="op-map">
        <ReplayMap o={o} clock={c} focus={!!o.lead} />
        <Controls clock={c} o={o} step={step}>
          <BoardLink o={o} t={c.p.t} text="This moment on the board" />
        </Controls>
        <Track o={o} clock={c} />
      </div>
      <div className="op-inspect">
        <div>
          <Row justify="space-between">
            <h2>{roundLine(o)}</h2>
            <Row gap={6}>
              <button className="icon-btn" onClick={prev ?? undefined} disabled={!prev} aria-label="Previous round" data-tip="Previous round|Up arrow">
                ‹
              </button>
              <button className="icon-btn" onClick={next ?? undefined} disabled={!next} aria-label="Next round" data-tip="Next round|Down arrow">
                ›
              </button>
            </Row>
          </Row>
          <p className="small">
            {at + 1} of {n}. {o.r.T.name} {o.r.w ? "won" : "lost"} on {o.r.s ? "defense" : "attack"}
            {o.game?.patch && `, patch ${o.game.patch}`}
          </p>
        </div>
        <p className="op-holders">
          {o.own.length
            ? o.own.map((x) => `${o.r.pn[x.j]}: ${HOW_NAME[x.how].toLowerCase()}${x.from > 0 ? ` at ${clock(x.from, o.r.pt)}` : ""}`).join(". ")
            : o.row
              ? "Nobody on this team had an Operator"
              : "The feed has no inventories for this round, so nobody can say"}
        </p>
        <Beats o={o} clock={c} />
        {(setup || tells.length > 0) && (
          <div className="op-shows">
            {setup && (
              <button onClick={() => show("utility", { part: "setups", setup: setup.key })}>
                <em>Set-up</em>
                {setup.name}
              </button>
            )}
            {tells.map((t) => (
              <button key={t.key} onClick={() => show("tells", { tell: t.key })}>
                <em>{t.right.includes(o) ? "Supports" : "Contradicts"}</em>
                {t.cue.label}
              </button>
            ))}
          </div>
        )}
        <textarea key={o.id} className="op-note" aria-label="Note on this round" placeholder="Note for the staff" defaultValue={mark.note} onBlur={(e) => e.target.value !== mark.note && keep({ note: e.target.value })} />
        <Row gap={18}>
          <button className={cx("act", !mark.kept && "quiet")} aria-pressed={mark.kept} onClick={() => keep({ kept: !mark.kept })}>
            {mark.kept ? "★ Bookmarked" : "Bookmark"}
          </button>
          <button className={cx("link", choosing && "waiting")} onClick={compare}>
            {choosing ? "Cancel" : "Compare"}
          </button>
          <button className="link" onClick={() => go("/round", { round: { id: o.id, t: c.p.t } })}>
            All ten players
          </button>
        </Row>
      </div>
    </>
  );
}

function Two({ a, b, stop }: { a: OpRound; b: OpRound; stop: () => void }) {
  const name = (o: OpRound) => (o.r.w ? "They won" : "They lost");
  const { M } = usePlaycall();
  const at = [a, b].map((o) => pct(Math.round(M.chance(o.r, 20) * 100), 100));
  return (
    <div className="op-map op-two-rounds">
      <Row justify="space-between">
        <span className="small">
          Same clock, two rounds. Win chance at 1:20: {at[0]}% and {at[1]}%
        </span>
        <button className="link" onClick={stop}>
          Stop comparing
        </button>
      </Row>
      <Pair good={a} bad={b} names={[name(a), name(b)]} />
    </div>
  );
}
