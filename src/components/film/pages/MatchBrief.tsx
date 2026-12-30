"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { clock, day, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { abilityName, agentName, atZone } from "@/lib/playcall/names";
import { noRead, type Read } from "@/lib/playcall/reads";
import type { Path } from "../analysis/paths";
import { useFilm } from "../Film";
import { Edit, Face, Figure, Ground, next, Of, useStage, Walk } from "../kit";
import { useKeys, useSize } from "../ui/base";
import { AbilityIcon, AgentIcon } from "../ui/media";
import { usePrepared, useSay, useWork } from "../work";

const dot = (s: string) => (!s || /[.!?]$/.test(s) ? s : `${s}.`);

/** What the team sees before the match: a poster, the calls, and a card for each of our players. All of it prints. */
export function MatchBrief() {
  const { M, place, tune, plan, go } = useFilm();
  const five = M.us.lineup;
  const player = place.params.player && five.includes(place.params.player) ? place.params.player : null;
  const at = player ?? (place.params.key === "calls" ? "calls" : "team");
  const tabs = ["team", "calls", ...five];
  const pick = (k: string) => tune(k === "team" ? { key: undefined, player: undefined } : k === "calls" ? { key: "calls", player: undefined } : { key: undefined, player: k });
  const [sure, ask] = useState(false);
  const ref = useKeys((k) => {
    if (k === "ArrowRight" || k === "ArrowLeft") return (pick(next(tabs, at, k === "ArrowRight" ? 1 : -1)), true);
  });
  return (
    <div ref={ref} className="a-mb">
      <div className="a-mbbar no-print">
        <Walk label="Pages of the brief" value={at} onPick={pick} items={[{ key: "team", name: "For the team" }, { key: "calls", name: "Our calls" }, ...five.map((n) => ({ key: n, name: n }))]} />
        <nav>
          {sure ? (
            <span>Every edit, approval and added call goes. <button className="a-link" onClick={() => (plan.reset(), ask(false))}>Start over</button> <button className="a-link" onClick={() => ask(false)}>Keep them</button></span>
          ) : (
            <button className="a-link" onClick={() => ask(true)}>Reset</button>
          )}
          <button className="a-link" onClick={() => go("AN")}>Change what it says</button>
          <Link className="a-link" href="/brief/matchup">Matchup on all maps</Link>
          <button className="a-take" onClick={() => window.print()}>Print</button>
        </nav>
      </div>
      <div className="a-mbpage">{at === "team" ? <Team /> : at === "calls" ? <Calls /> : <Card key={at} name={at} />}</div>
      <Paper>{[<Team key="team" />, <Calls key="calls" />, ...five.map((n) => <Card key={n} name={n} />)]}</Paper>
    </div>
  );
}

/** Every page of the brief at the size of a sheet. It waits outside the window, so that it is drawn when somebody prints. */
function Paper({ children }: { children: ReactNode[] }) {
  const [on, set] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => set(true), 1200);
    return () => window.clearTimeout(id);
  }, []);
  if (!on) return null;
  return createPortal(
    <div className="film-paper" aria-hidden inert>
      {children.map((c, i) => <div key={i} className="film-sheet"><div className="film"><div className="a-mb"><div className="a-mbpage">{c}</div></div></div></div>)}
    </div>,
    document.body,
  );
}

/** What is counted, and how far staff have looked at it. */
function useFoot() {
  const { M, plan, T, mapName, V, R } = useFilm();
  const dates = M.them.games.map((g) => g.date).sort();
  const [a, b] = [dates[0], dates[dates.length - 1]];
  const n = plan.ids.length;
  const ok = plan.ids.filter((id) => plan.call(id).ok).length;
  return {
    range: `${plural(M.them.games.length, "map")}, ${a === b ? "" : `${day(a)}${a.slice(0, 4) === b.slice(0, 4) ? "" : ` ${a.slice(0, 4)}`} to `}${day(b)} ${b.slice(0, 4)}`,
    since: M.them.since ? `Same lineup ${M.them.since.text}` : null,
    text: `${!n ? "" : ok === n ? "Staff approved every call. " : `Staff approved ${ok} of ${plural(n, "call")}, the rest are suggestions. `}Counted on ${T} on ${mapName}, ${plural(M.them.r.length, "round")}, GRID data.${V.recorded(R.ATT[0] ?? M.them.r[0]) < 0.6 ? " Many positions are estimated between two records." : ""}`,
  };
}

// ---- the poster: who they are, and what to remember

interface Remember { key: string; k: number; n: number; say: string; line: string; edit?: (v: string) => void; open?: () => void }
function useRemember(): { list: Remember[]; suggested: boolean } {
  const { facts, paths, att, def, side } = useFilm();
  const { show } = useStage();
  const { work } = useWork();
  const say = useSay();
  const of = (f: (typeof facts.list)[number], path: Path | null): Remember => {
    const c = path ? say(path) : null;
    return {
      key: f.id, k: f.k, n: f.n, say: dot(c?.say ?? f.answer ?? f.head), line: f.player && f.line.startsWith(f.player) ? dot(f.line) : `${dot(f.head)} ${dot(f.line)}`, edit: c ? (v) => c.edit({ say: v }) : undefined,
      open: f.rs.length || f.eco?.length ? () => show({ title: f.head, line: dot(f.line), rs: f.rs.length ? f.rs : undefined, eco: f.eco, t: f.t }) : undefined,
    };
  };
  const picked = work.filter((w) => w.done.brief);
  if (picked.length) return { list: picked.slice(0, 4).map((w) => of(w.f, w.path)), suggested: false };
  return { list: facts.top(9).filter((f) => f.answer).slice(0, 3).map((f) => of(f, paths.ofFact(f, att, def, side))), suggested: true };
}

function Team() {
  const { M, T, mapName, people, att, go, R } = useFilm();
  const [box, W, H] = useSize();
  const { list, suggested } = useRemember();
  const foot = useFoot();
  const five = M.them.lineup;
  const traits = new Map(five.map((n) => [n, people.traits(n, att)[0]]));
  // the one who stands out most stands in the middle
  const star = [...five].sort((a, b) => (traits.get(b)?.weight ?? 0) - (traits.get(a)?.weight ?? 0))[0];
  const rest = five.filter((n) => n !== star);
  const row = [rest[2], rest[0], star, rest[1], rest[3]].filter(Boolean);
  const slot = (W - 88) / row.length;
  const low = H < 640 ? 192 : 178;
  const names = H - low - 118;
  const first = (rs: Round[], won: 0 | 1) => { const L = rs.filter((r) => M.fight(r)?.won === won); return `${L.filter((r) => r.w).length} of ${L.length}`; };
  return (
    <div className="a-fill" ref={box}>
      {W > 10 && (
        <>
          <div className="a-poster5" style={{ height: names + 34 }}>
            {row.map((n, i) => {
              const mid = n === star;
              return <Figure key={n} agent={M.agentNow(M.them, n)} x={44 + slot * (i + 0.5)} y={(mid ? 0.33 : i === 1 || i === 3 ? 0.42 : 0.47) * names} size={H * (mid ? 1.02 : 0.92)} z={mid ? 5 : i === 1 || i === 3 ? 2 : 1} dark={mid ? 0 : 0.22} flip={i > 2} onClick={() => go("PS", { player: n })} tip={`${n}|Open the player`} />;
            })}
          </div>
          <h1 className="a-mbtitle">{T} on {mapName}</h1>
          <p className="a-mbmeta">
            {foot.range}{foot.since && <><br />{foot.since}</>}
            <span>With the first kill they win {first(R.ATT, 1)} attack and {first(R.DEF, 1)} defense rounds. Without it, {first(R.ATT, 0)} and {first(R.DEF, 0)}.</span>
          </p>
          <div className="a-mbnames" style={{ top: names, gridTemplateColumns: `repeat(${row.length}, 1fr)` }}>
            {row.map((n) => {
              const t = traits.get(n);
              return (
                <button key={n} className={n === star ? "a-star" : undefined} onClick={() => go("PS", { player: n })}>
                  <h1>{n}</h1>
                  <p>{agentName(M.agentNow(M.them, n))}. {t && <span>{t.head}, {t.k} of {t.n}{/moments/.test(t.line) ? " moments" : /deaths/.test(t.line) ? " deaths" : " rounds"}</span>}</p>
                </button>
              );
            })}
          </div>
          <div className="a-remember" style={{ height: low, gridTemplateColumns: `repeat(${Math.max(3, list.length)}, 1fr)` }}>
            {list.map((x) => (
              <section key={x.key}>
                <button className="a-num" disabled={!x.open} onClick={x.open} data-tip={x.open && "Show the rounds"}><Of k={x.k} n={x.n} /></button>
                <div>
                  <h2 className={x.say.length > 38 ? "a-longer" : undefined}>{x.edit ? <Edit label="What to remember" value={x.say} on={x.edit} /> : x.say}</h2>
                  <p>{x.line}</p>
                </div>
              </section>
            ))}
            {suggested && <p className="a-soft">{list.length ? "Suggested from what stands out most. " : "Nothing stands out clearly in these rounds. "}<button className="a-link no-print" onClick={() => go("AN")}>Choose your own</button></p>}
          </div>
        </>
      )}
    </div>
  );
}

// ---- the calls of the plan, each with its map

function Calls() {
  const { M, plan, readById, T, P, tune, go } = useFilm();
  const [box, W, H] = useSize();
  const foot = useFoot();
  const reads = plan.ids.flatMap((id) => readById(id) ?? []);
  const [theirs, ours] = [reads.filter((x) => x.side === "att"), reads.filter((x) => x.side === "def")];
  const most = Math.max(3, Math.min(5, Math.max(theirs.length, ours.length)));
  const each = (H - 130) / 2;
  const block = (name: string, L: Read[], none: string) => (
    <section style={{ height: each }}>
      <h2>{name}{L.length > most && <button className="a-link" onClick={() => go("CS")}>{L.length - most} more in the Call Sheet</button>}</h2>
      {L.length ? (
        <div style={{ gridTemplateColumns: `repeat(${most}, 1fr)` }}>
          {L.slice(0, most).map((x) => <Planned key={x.id} x={x} w={(W - 88 - (most - 1) * 28) / most} h={each - 42} />)}
        </div>
      ) : (
        <p>{none} <button className="a-link no-print" onClick={() => go("CS")}>Open the Call Sheet</button></p>
      )}
    </section>
  );
  return (
    <div className="a-fill a-mbcalls" ref={box}>
      {W > 10 && (
        <>
          {block("When we defend", theirs, "No call in the plan yet.")}
          {block("When we attack", ours, `No call in the plan for when ${T} defend.`)}
          <footer>
            <div>
              {M.us.lineup.map((n) => {
                const own = plan.ids.find((id) => plan.call(id).to === n);
                const post = P.posts[n];
                return (
                  <button key={n} onClick={() => tune({ player: n, key: undefined })} data-tip="Open the card">
                    <Face agent={M.agentNow(M.us, n)} w={44} h={48} head={0.46} />
                    <span><b>{n}</b>{own ? `Calls “${plan.call(own).say.replace(/\.$/, "")}”` : post.n ? `Holds ${post.callout}` : "No rounds here yet"}</span>
                  </button>
                );
              })}
            </div>
            <p>{foot.text}</p>
          </footer>
        </>
      )}
    </div>
  );
}
function Planned({ x, w, h }: { x: Read; w: number; h: number }) {
  const { M, plan, readData, paths, frames, go } = useFilm();
  const { show } = useStage();
  const d = readData(x);
  const c = plan.call(x.id);
  const none = noRead(d);
  const does = none && x.side === "att" ? `No site stands out: ${paths.ends(d.rs)}` : `${x.want} in ${d.judge.k} of ${d.judge.n}`;
  const mapW = Math.min(w * (w < 340 ? 0.4 : 0.46), h * 1.05);
  return (
    <article className={w < 340 || h < 235 ? "a-tight" : undefined}>
      <button onClick={() => go("CS", { read: x.id })} data-tip="Open in the Call Sheet"><Ground w={mapW} h={h} label={`${x.name}: ${does}`} rs={d.rs} at={d.at} box={x.side === "att" ? frames.close : frames.back} letters={1.6} cap={2} /></button>
      <div>
        <p>{x.name}</p>
        <h1 className={c.say.length > 20 ? "a-longer" : undefined}><Edit label="What we say" value={c.say} on={(say) => plan.edit(x.id, { say })} /></h1>
        <p><Edit label="What we do" value={dot(c.act)} on={(act) => plan.edit(x.id, { act })} /></p>
        <p className="a-soft">
          <button onClick={() => show({ title: x.name, rs: d.rs, t: d.at })}>{does}</button>
        </p>
        <span className="a-by">{c.to && <AgentIcon agent={M.agentNow(M.us, c.to)} size={26} />}{c.to && <b>{c.to}</b>}<span>{c.ok ? "Approved" : "Suggested"}</span></span>
      </div>
    </article>
  );
}

// ---- one of ours: their jobs, whom they meet, and where

function Card({ name }: { name: string }) {
  const { M, P, V, T, plan, readById, readData, paths, frames, go, att, def } = useFilm();
  const [box, W, H] = useSize();
  const { spots } = usePrepared();
  const { post, z, meet } = useMemo(() => P.meets(name), [P, name]);
  const agent = M.agentNow(M.us, name);
  const jobs = plan.ids.filter((id) => plan.call(id).to === name).flatMap((id) => readById(id) ?? []).slice(0, 3);
  const example = meet ? (V.example(meet.rs.filter((r) => r.site === z)) ?? meet.rs[0]) : undefined;
  /** the way they take when a call moves them */
  const move = useMemo(() => {
    for (const x of jobs) {
      if (x.side !== "att") continue;
      const p = paths.ofRead(x, att, def);
      const to = p && spots(p)[name];
      const from = paths.home[name];
      if (p && to && from && Math.hypot(to.u - from.u, to.v - from.v) > 0.06) return { p, to, x, spot: M.names[M.floor.calloutAt(to.u, to.v)] };
    }
    return null;
  }, [jobs, paths, att, def, name, M, spots]);
  const left = W * 0.365;
  const mapH = jobs.length > 1 ? Math.min(300, H * 0.36) : H * 0.52;
  const when = (x: Read) => (x.side === "def" ? "Attack" : x.phase === "First fight" ? "First kill" : clock(readData(x).t));
  return (
    <div className="a-fill a-mbcard" ref={box}>
      {W > 10 && (
        <>
          <div className="a-poster5 a-side" style={{ height: H, width: left + 40 }}><Figure agent={agent} x={left * 0.44} y={H * 0.27} size={H * 1.25} /></div>
          <div className="a-mbwho" style={{ width: left }}>
            <h1 style={{ fontSize: Math.min(190, (left / Math.max(3, name.length)) * 2.5) }}>{name}</h1>
            <p>{agentName(agent)}. {post.n ? `Holds ${post.callout}, as in ${post.k} of ${post.n} rounds we defended here.` : `Could hold ${post.callout}. We have no recorded round here.`}</p>
          </div>
          <div className="a-mbjobs" style={{ left: left + 24 }}>
            <h1>{jobs.length ? `${["", "One job", "Two jobs", "Three jobs"][jobs.length]} against ${T}` : `Your job against ${T}`}</h1>
            <ul>
              {jobs.map((x) => {
                const c = plan.call(x.id);
                const d = readData(x);
                return (
                  <li key={x.id}>
                    <span>{when(x)}</span>
                    <div>
                      <p>{x.name}</p>
                      <h2><Edit label="What to say" value={dot(c.say)} on={(say) => plan.edit(x.id, { say })} /></h2>
                      <p><Edit label="What to do" value={dot(c.act)} on={(act) => plan.edit(x.id, { act })} /> <span className="a-soft">{noRead(d) ? "No site stands out" : `${x.want} in ${d.judge.k} of ${d.judge.n}`}{c.ok ? "" : ". Suggested"}</span></p>
                    </div>
                  </li>
                );
              })}
              {!jobs.length && <li><span>1:25</span><div><p>No planned call is yours yet</p><h2>Hold {post.callout} and call what you see.</h2><p className="no-print"><button className="a-link" onClick={() => go("CS")}>Give {name} a call</button></p></div></li>}
            </ul>
            <div className="a-mbmeet" style={{ height: mapH }}>
              {move && (
                <Ground w={mapH * 1.12} h={mapH} label={`Your way to ${move.spot}. When: ${move.x.name}`} rs={move.p.rs} at={move.p.at} box={frames.close} spots={{ [name]: move.to }} home={{ [name]: paths.home[name] }} r={40} names={false} cap={2} />
              )}
              {!move && meet && <Ground w={mapH * 1.12} h={mapH} label={`You meet ${meet.player}, ${meet.k} of ${meet.n} early fights ${atZone(z)}. The map shows ${clock(10)}`} rs={meet.rs} at={() => 10} box={frames.close} spots={{ [name]: paths.home[name] }} r={40} names={false} cap={1} who={(r) => [r.pn.indexOf(meet.player)]} />}
              <div>
                {move && <p><b>Your way to {move.spot}</b>When: {move.x.name}.</p>}
                {meet ? (
                  <>
                    <p>
                      <b>You meet {meet.player}</b>
                      {meet.k} of {meet.n} early fights {atZone(z)}, usually {clock(meet.when[0])} to {clock(meet.when[1])}, {meet.where.slice(0, 2).map(([c]) => c).join(" or ")}.
                      {meet.mate && <> {meet.mate.name} is closest to {meet.player} in {meet.mate.n} of {plural(meet.rs.length, "round")}.</>}
                    </p>
                    {meet.thrown.length > 0 && <div className="a-mbexpect"><span>Expect</span>{meet.thrown.slice(0, 3).map((x) => <i key={x.a} data-tip={abilityName(x.a)}><AbilityIcon ability={x.a} size={28} color="var(--a-them)" />{x.n} of {meet.latest}</i>)}</div>}
                    <nav className="no-print">
                      {example && <button className="a-link" onClick={() => go("MV", { round: example.id, t: "5" })}>Watch a round like this</button>}
                      <button className="a-link" onClick={() => go("PS", { player: meet.player })}>Study {meet.player}</button>
                    </nav>
                  </>
                ) : (
                  <p>{T} had no early fight {atZone(z)} in these rounds.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
