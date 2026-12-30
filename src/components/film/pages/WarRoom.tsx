"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import type { Round } from "@/lib/playcall/model";
import { clock, count, gap, lower, median, ordinal, plural } from "@/lib/playcall/math";
import type { Fact } from "../analysis/facts";
import type { Kit } from "../analysis/economy";
import { ENOUGH, type Seen } from "../analysis/situation";
import { useFilm } from "../Film";
import { cx, Fit, useKeys, useKept, useSize } from "../ui/base";
import { Flow, MapView, useLook, useScale } from "../ui/map";
import { around, BigGun, cap, Face, Figure, Letters, next, Of, useGunFit, useGunName, useStage, useWhere, Walk } from "../kit";
import { PAGE_NAME } from "../names";
import { useChosen } from "../work";

type Tab = "threats" | "see";

export function WarRoom() {
  const { place, tune } = useFilm();
  const tab: Tab = place.params.key === "see" || place.params.situation ? "see" : "threats";
  const [box, W, H] = useSize();
  const pick = (key: Tab) => tune({ key, situation: undefined });
  return (
    <div className="a-wr">
      <div ref={box} className="a-fill">
        <Walk className="a-tabs" label="What to look at" value={tab} onPick={pick} items={[{ key: "threats", name: "What to prepare for" }, { key: "see", name: "What do you see?" }]} />
        {W > 10 && (tab === "see" ? <See W={W} /> : <Threats W={W} H={H} />)}
      </div>
    </div>
  );
}

// ---- a handful of threats, one at a time as large as a poster

/** What the fact is counted on, without repeating the number that stands next to it. */
function useWords() {
  const L = useFilm();
  const { M, R, T, fights } = L;
  return (f: Fact): { under: string; normal: string | null; why: ReactNode } => {
    const own = f.side === "def" ? M.them.r.filter((r) => r.s === 1) : M.them.r.filter((r) => r.s === 0);
    const cut = (s: string) => s.replace(new RegExp(`\\b(only )?${f.k} of (the )?${f.n}( of)? ?`), "").replace(/\s+/g, " ").trim();
    const won = (rs: Round[]) => rs.filter((r) => r.w).length;
    if (f.kind === "money") {
      const w = f.eco?.filter((r) => r.w).length ?? 0;
      return { under: `rounds on every map of the season`, normal: null, why: <>They win {w} of these {f.k}.</> };
    }
    if (f.kind === "strength" || f.kind === "weakness") return { under: `teams, all maps of the season`, normal: null, why: <>{f.line.split(",")[0]} of these rounds are won, the league average is {f.line.match(/average (\d+%)/)?.[1]}.</> };
    if (f.kind === "change") return { under: "recorded rounds here are from this lineup", normal: null, why: f.line.endsWith(".") ? f.line : `${f.line}.` };
    if (f.id.startsWith("first-")) {
      const a = fights.aftermath(own);
      return { under: "rounds won without the first kill", normal: `With it ${a.won.w} of ${a.won.n}.`, why: <>In {a.none} of {own.length} rounds nobody fell before the plant.</> };
    }
    if (f.id.startsWith("zone-")) return { under: "first fights won there", normal: f.line.replace(/^.*?, /, "").replace(/^./, (c) => c.toUpperCase()) + ".", why: <>{f.n} of their first fights happen there.</> };
    const rest = own.filter((r) => !f.rs.includes(r));
    const g = gap(won(f.rs), f.rs.length, won(rest), rest.length);
    const wins = f.rs.length && rest.length >= ENOUGH ? <>{T} win {won(f.rs)} of these {f.rs.length} rounds and {won(rest)} of the other {rest.length}{g.clear ? "." : ", no clear difference."}</> : null;
    if (f.kind === "player") return { under: lower(cut(f.line)).replace(/ of (attack|defense) rounds/, " in $1 rounds").replace(new RegExp(`^${f.player!.toLowerCase()}`, "i"), f.player!).replace(/^on (\w+) /, "On $1, "), normal: null, why: wins };
    if (f.side === "att" && f.site) {
      const n = own.filter((r) => r.site === f.site).length;
      const left = f.t === null ? null : median(f.rs.filter((r) => r.site === f.site && r.pt !== null).map((r) => r.pt! - f.t!));
      return { under: `of these rounds end with a plant at ${f.site}`, normal: `Normally ${n} of ${own.length}.`, why: <>{left !== null && left > 3 ? `Seen at ${clock(f.t!)}, it leaves about ${Math.round(left)} s until the spike is down. ` : ""}{wins}</> };
    }
    const rest2 = f.read ? R.byId.get(f.read)?.data(R.ATT, R.DEF).rest : null;
    return { under: /leaves for/.test(f.head) ? "of these rounds one does" : "of these rounds", normal: rest2 ? `Otherwise ${rest2[0]} of ${rest2[1]}.` : null, why: wins };
  };
}

/** Makes the words of a column smaller, step by step, until its last part ends inside it. */
function useFitDown() {
  const ref = useRef<HTMLElement>(null);
  const fit = () => {
    const e = ref.current;
    const last = e?.lastElementChild as HTMLElement | null | undefined;
    if (!e || !last) return;
    for (let k = 1; k >= 0.6; k -= 0.04) {
      e.style.setProperty("--fit", k.toFixed(2));
      if (last.offsetTop + last.offsetHeight <= e.clientHeight) return;
    }
  };
  useLayoutEffect(fit);
  useEffect(() => void document.fonts.ready.then(fit), []);
  return ref;
}

function Threats({ W, H }: { W: number; H: number }) {
  const { facts, side, place, tune, go, T, U, filter, scope, plan } = useFilm();
  const { show } = useStage();
  const words = useWords();
  const chosen = useChosen();
  const column = useFitDown();
  const list = useMemo(() => {
    const top = facts.top(5, side);
    const asked = place.params.fact ? facts.byId.get(place.params.fact) : undefined;
    return asked && !top.includes(asked) && (asked.side === side || asked.side === "both") ? [asked, ...top.slice(0, 4)] : top;
  }, [facts, side, place.params.fact]);
  const [kept, keep] = useKept<string>(scope, `wr.at.${side}`, "");
  const f = list.find((x) => x.id === (place.params.fact ?? kept)) ?? list[0];
  const pick = (x: Fact) => (keep(x.id), tune({ fact: x.id, key: undefined }));
  const ref = useKeys((k) => {
    if (!f) return;
    if (k === "ArrowRight" || k === "ArrowLeft") return (pick(next(list, f, k === "ArrowRight" ? 1 : -1)), true);
    if (/^[1-5]$/.test(k) && list[+k - 1]) return (pick(list[+k - 1]), true);
  });
  if (!f) return <p className="a-nothing">Nothing stands out clearly in these rounds of {T}.</p>;
  const w = words(f);
  const under = w.under.replace(/\.$/, "");
  const league = f.kind === "strength" || f.kind === "weakness";
  const evidence = f.rs.length > 0 || !!f.eco?.length;
  const open = () => (evidence ? show({ title: f.head, line: f.line.endsWith(".") ? f.line : `${f.line}.`, rs: f.rs.length ? f.rs : undefined, eco: f.eco, t: f.t }) : go(f.page, f.params));
  const long = f.head.length;
  const size = Math.min(W * 0.092, H * 0.165) * (long > 62 ? 0.62 : long > 44 ? 0.72 : long > 30 ? 0.84 : 1);
  const on = chosen.has(f.id);
  // some answers of the call sheet are a count, not something to do. The call itself is
  const idea = f.read && /won \d+ of \d+/.test(f.answer ?? "") ? plan.call(f.read).say : f.answer;
  return (
    <div ref={ref}>
      <Poster key={f.id} f={f} W={W} H={H} />
      <article ref={column} className="a-threat" key={`t${f.id}`}>
        <h1 style={{ fontSize: `calc(${size}px * var(--fit, 1))`, maxWidth: (f.kind === "habit" || f.kind === "fight") && !f.player && !f.id.startsWith("first-") ? W * 0.46 : undefined }}>{f.head}</h1>
        <div>
          <button className="a-num" onClick={open} data-tip={evidence ? "Show the rounds" : `Open ${PAGE_NAME[f.page]}`}><Of k={league ? ordinal(f.k) : f.k} n={f.n} /></button>
          <p><b>{f.player && under.startsWith(f.player) ? under : cap(under)}.</b>{w.normal && <> {w.normal}</>}<br />{w.why}</p>
        </div>
        {idea && <p className="a-ourmove"><span>Our idea</span><b>{idea}</b></p>}
        <nav aria-label="What next">
          <button className={cx("a-take", on && "a-on")} aria-pressed={on} onClick={() => chosen.toggle(f.id)}>{on ? `${U} prepare for it` : "Prepare for it"}</button>
          <button className="a-link" onClick={() => go("CT", { fact: f.id, read: f.read, site: f.site, player: f.player })}>Our counter</button>
          {evidence && <button className="a-link" onClick={open}>See the rounds</button>}
          <button className="a-link" onClick={() => go(f.page, f.params)}>More in {PAGE_NAME[f.page]}</button>
        </nav>
      </article>
      <footer className="a-posters">
        {list.map((x, i) => (
          <button key={x.id} aria-pressed={x === f} onClick={() => pick(x)}>
            <Small f={x} />
            <span><b>{x.head.replace(/\.$/, "")}</b>{chosen.has(x.id) && <em>We prepare for it</em>}</span>
            <kbd aria-hidden>{i + 1}</kbd>
          </button>
        ))}
      </footer>
      {(filter.era !== "all" || filter.buy !== "all" || filter.opp !== "all" || filter.op !== "all") && <p className="a-allrounds">These five come from every recorded round, whatever is filtered.</p>}
    </div>
  );
}
/** Players a sentence is about. */
function useAbout() {
  const { M } = useFilm();
  return (f: Fact) => (f.player ? [f.player] : M.them.roster.filter((n) => f.head.split(/[\s,:]+/).includes(n)).slice(0, 2));
}
function useAgentOf() {
  const { M } = useFilm();
  return (n: string, rs: Round[]) => count(rs, (r) => { const j = r.pn.indexOf(n); return j >= 0 && j < 5 ? r.ag[j] : null; })[0]?.[0] ?? M.agentNow(M.them, n);
}
const gunOf = (f: Fact) => count(f.eco?.flatMap((r) => r.own.filter((k): k is Kit => !!k)) ?? [], (k) => k.gun || k.sidearm || null)[0]?.[0] ?? "";

/** The picture of a threat: the player, the gun, the place, or the five with the first one down. */
function Poster({ f, W, H }: { f: Fact; W: number; H: number }) {
  const { M, H: Heat, T, frames, mapName } = useFilm();
  const look = useLook();
  const where = useWhere();
  const about = useAbout()(f);
  const agentOf = useAgentOf();
  const fit = useGunFit();
  const gunName = useGunName();
  const operator = f.kind === "player" && /Operator/.test(f.head);
  const heat = useMemo(() => (f.site && !about.length ? { points: Heat.points(f.rs, f.t ?? 20), color: look.them, sigma: 2.4 } : null), [Heat, f, about.length, look.them]);
  if (f.kind === "money") {
    const gun = gunOf(f);
    if (!gun) return null;
    return (
      <div className="a-poster">
        <div className="a-postergun" style={{ top: H * 0.33 }}><BigGun gun={gun} length={fit(gun, W * 0.6, H * 0.36)} /><p>{gunName(gun)}, the gun they hold most in these rounds</p></div>
      </div>
    );
  }
  if (about.length)
    return (
      <>
      <div className="a-crowd a-poster">
        {about[1] && <Figure agent={agentOf(about[1], f.rs)} x={W * 0.9} y={H * 0.27} size={H * 1.24} flip dark={0.15} />}
        <Figure agent={agentOf(about[0], f.rs)} x={W * (about[1] ? 0.66 : 0.76)} y={H * 0.25} size={H * (about[1] ? 1.24 : 1.42)} flip={!about[1]} />
      </div>
      {operator && <div className="a-op a-poster" style={{ left: W * 0.47, top: H * 0.54 }}><BigGun gun="operator" length={W * 0.5} /></div>}
      </>
    );
  if (f.id.startsWith("first-")) {
    // the five as they last played here, the first of them already down
    const five = M.them.lineup;
    const firsts = count(f.rs, (r) => { const k = r.K.find((x) => x[2] < 5); return k ? r.pn[k[2]] : null; });
    const down = firsts.find(([n]) => five.includes(n))?.[0] ?? five[0];
    const row = [down, ...five.filter((n) => n !== down)];
    return (
      <div className="a-crowd a-poster">
        {row.map((n, i) => <Figure key={n} agent={agentOf(n, f.rs)} x={W * (0.56 + i * 0.098)} y={H * (i ? 0.2 + i * 0.015 : 0.42)} size={H * (i ? 0.92 : 1.02)} dark={i ? 0.25 : 0.72} z={i ? 5 - i : 9} flip={i > 1} />)}
      </div>
    );
  }
  if (f.kind === "change") {
    const last = M.them.r[M.them.r.length - 1];
    const five = M.them.lineup;
    return <div className="a-crowd a-poster">{five.map((n, i) => <Figure key={n} agent={last.ag[last.pn.indexOf(n)] ?? M.agentNow(M.them, n)} x={W * (0.56 + i * 0.098)} y={H * (0.24 + (i % 2) * 0.04)} size={H * 0.98} z={5 - i} dark={0.1} flip={i > 2} />)}</div>;
  }
  if (f.site || f.rs.length)
    return (
      <div className="a-poster a-postermap" style={{ width: W * 0.52 }}>
        <Fit style={{ position: "absolute", inset: 0 }}>
          {(w, h) => (
            <MapView w={w} h={h} label={heat ? `Where ${T} stand at ${clock(f.t ?? 20)} in ${plural(f.rs.length, "round")}, site ${f.site} marked. Recorded positions: ${where(heat.points)}.` : `Map of ${mapName}`} box={f.side === "def" ? frames.back : frames.close} letters={f.site ? 0 : 1} heat={heat}>
              {f.site && f.t !== null && f.side === "att" && <Flow rs={f.rs} from={f.t} to={(r: Round) => Math.min(r.pt ?? r.dur, f.t! + 20)} cap={3} color={look.ink} />}
              {M.map.sites.map((s) => <text key={s.name} x={s.u * 1000} y={s.v * 1000} dy=".36em" textAnchor="middle" fontSize={s.name === f.site ? 190 : 60} fontWeight="900" fontFamily="Sofia Sans Extra Condensed" fill={look.ink} opacity={s.name === f.site ? 1 : f.site ? 0.2 : 0} stroke={look.halo} strokeWidth={s.name === f.site ? 14 : 0} paintOrder="stroke" pointerEvents="none">{s.name}</text>)}
            </MapView>
          )}
        </Fit>
      </div>
    );
  return null;
}
function Small({ f }: { f: Fact }) {
  const about = useAbout()(f);
  const agentOf = useAgentOf();
  const { M } = useFilm();
  if (f.kind === "money") { const g = gunOf(f); return <i className="a-mini">{g && <BigGun gun={g} length={64} />}</i>; }
  if (about.length) return <Face agent={agentOf(about[0], f.rs)} w={64} h={64} head={0.52} />;
  if (f.id.startsWith("first-")) return <i className="a-mini a-numeral">1st</i>;
  if (f.kind === "change") return <Face agent={M.agentNow(M.them, M.them.lineup[0])} w={64} h={64} head={0.52} />;
  return <i className="a-mini a-numeral">{f.site ?? (f.kind === "strength" || f.kind === "weakness" ? ordinal(f.k) : f.params.zone ?? "")}</i>;
}

// ---- what do you see, where do they go

const FIGHTS: { key: string; v: Seen["fight"]; name: (att: boolean) => string }[] = [
  { key: "any", v: null, name: () => "Whatever happened" },
  { key: "none", v: "none", name: () => "No kill yet" },
  { key: "won", v: "won", name: () => "They have the first kill" },
  { key: "lost", v: "lost", name: () => "We have the first kill" },
];
function See({ W }: { W: number }) {
  const { M, R, pool, side, situations, scope, plan, go, T, frames, H: Heat, place, readData } = useFilm();
  const { show } = useStage();
  const look = useLook();
  const where = useWhere();
  const attack = side === "att";
  const presets = useMemo(() => situations.presets(pool, attack), [situations, pool, attack]);
  const [view, setView] = useKept<boolean>(scope, "wr.view", true);
  const first = useMemo(() => {
    const asked = presets.find((p) => p.name === place.params.situation);
    return (asked ?? presets.find((p) => situations.match(pool, p.s, true).length >= ENOUGH) ?? presets[0]).s;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [s, set] = useKept<Seen>(scope, `wr.seen.${side}`, first);
  const rs = useMemo(() => situations.match(pool, s, view), [situations, pool, s, view]);
  const a = useMemo(() => situations.answer(pool, rs), [situations, pool, rs]);
  const zones = situations.zones;
  const same = (p: Seen) => JSON.stringify([p.t, p.fight, zones.map((z) => p.near[z] ?? null)]) === JSON.stringify([s.t, s.fight, zones.map((z) => s.near[z] ?? null)]);
  const now = presets.find((p) => same(p.s))?.name ?? null;
  const ref = useKeys((k) => {
    const L = situations.times;
    if (k === "ArrowRight" || k === "ArrowLeft") return (set({ ...s, t: next(L, L.includes(s.t) ? s.t : 20, k === "ArrowRight" ? 1 : -1) }), true);
  });
  /** Nobody, one, two, three or more; then back to "not known". Counts that no round has are left out. */
  const steps = (z: string) => [undefined, 0, 1, 2, 3].filter((n) => n === undefined || situations.match(pool, { ...s, near: { ...s.near, [z]: n } }, view).length > 0 || s.near[z] === n);
  const turn = (z: string) => { const L = steps(z); return set({ ...s, near: { ...s.near, [z]: L[(L.indexOf(s.near[z]) + 1) % L.length] } }); };
  const alike = useMemo(() => {
    if (!rs.length || !attack) return null;
    const own = R.reads.filter((x) => x.side === side && !x.prep && x.z === a.z).map((x) => { const d = readData(x); const both = d.rs.filter((r) => rs.includes(r)).length; return { x, share: both / Math.max(rs.length, 1), back: both / Math.max(1, d.rs.length) }; });
    return own.filter((o) => o.share >= 0.6).sort((p, q) => q.share + q.back - p.share - p.back)[0]?.x ?? null;
  }, [R, rs, a.z, attack, side, readData]);
  const loose = !a.enough ? situations.loosen(pool, s, view) : null;
  const won = rs.filter((r) => r.w).length;
  const normal = pool.filter((r) => r.site === a.z).length;
  const parts = [...M.sites.map((z) => ({ k: z, n: a.mix.by[z] ?? 0 })), { k: "No plant", n: a.mix.no }];
  const heat = useMemo(() => { const p = Heat.points(rs, s.t); return p.length >= 20 ? { points: p, color: look.them, sigma: 2.4 } : null; }, [Heat, rs, s.t, look.them]);
  const words = zones.filter((z) => s.near[z] !== undefined).map((z) => `${s.near[z] ? `${["", "one", "two", "three"][s.near[z]!]} or more` : "nobody"} ${z === "Mid" ? "in Mid" : `around ${z}`}`);
  const said = [words.length ? words.join(", ") : "nothing known", s.fight ? lower(FIGHTS.find((f) => f.v === s.fight)!.name(attack)) : ""].filter(Boolean).join(", ");
  const call = alike ? plan.call(alike.id) : null;
  return (
    <div ref={ref} className="a-seeing">
      <div className="a-seemap" style={{ width: W * 0.5 }}>
        <Fit>
          {(w, h) => (
            <MapView w={w} h={h} interactive label={`${cap(said)} at ${clock(s.t)}: ${rs.length ? plural(rs.length, "round") : "no recorded round"}.${heat ? ` Recorded positions of ${T}: ${where(heat.points)}.` : ""}`} box={attack ? frames.close : frames.back} letters={0} heat={heat}>
              <ZoneAreas zones={zones} onPick={turn} tip={(z) => `${z === "Mid" ? "Mid" : `Around ${z}`}|Press to change how many you see`} />
              {rs.length > 0 && <g pointerEvents="none"><Flow rs={rs} from={s.t} to={(r: Round) => Math.min(r.pt ?? r.dur, s.t + 15)} cap={3} color={look.ink} /></g>}
              <Counters zones={zones} s={s} turn={turn} />
            </MapView>
          )}
        </Fit>
      </div>
      <section className="a-answer">
        <h1>{cap(said)} at {clock(s.t)}.</h1>
        {rs.length === 0 ? (
          <p className="a-claim">No recorded round looks like this.</p>
        ) : a.enough ? (
          <>
            <button className="a-num" onClick={() => show({ title: `${cap(said)} at ${clock(s.t)}`, rs, t: s.t })} data-tip="Show the rounds"><Of k={a.mix.by[a.z]} n={a.n} /></button>
            <p className="a-under"><b>{attack ? `plant at ${a.z}.` : `see a plant at ${a.z}.`}</b> Normally {normal} of {pool.length}. {a.none ? "No clear difference, so do not guess." : a.judge.verdict === "held" ? "It held up all season." : "It leans this way."}</p>
          </>
        ) : (
          <p className="a-under"><b>{plural(a.n, "round")} like this.</b> Look at {a.n === 1 ? "it" : "them"}:</p>
        )}
        {rs.length > 0 && a.enough && (
          <div className="a-goes" role="group" aria-label="Where these rounds end">
            {parts.filter((p) => p.n).map((p) => <button key={p.k} className={p.k === a.z ? "a-lead" : undefined} style={{ flexGrow: p.n }} onClick={() => show({ title: p.k === "No plant" ? "No plant" : `Plant at ${p.k}`, line: `${cap(said)} at ${clock(s.t)}: ${p.n} of ${a.n}`, rs: rs.filter((r) => (r.site ?? "No plant") === p.k), t: s.t })} data-tip="Show these rounds"><b>{p.k}</b> {p.n}</button>)}
          </div>
        )}
        {rs.length > 0 && !a.enough && (
          <ul className="a-fewlist">{rs.map((r) => <li key={r.id}><button onClick={() => go("MV", { round: r.id, t: String(s.t) })}><b>{M.roundName(r)}</b><span>{r.site ? `plant at ${r.site}` : "no plant"}, {r.w ? "won" : "lost"}</span></button></li>)}</ul>
        )}
        {rs.length > 0 && a.enough && <p className="a-soft">{T} win {won} of {a.n}.{a.plant !== null && ` The spike is usually down at ${clock(a.plant)}.`}</p>}
        {view && <p className="a-soft a-seenote">Counts only players a defender had a clear line to by then. Smokes and where people look are not in the records.</p>}
        {loose && loose.n > a.n && <button className="a-link" onClick={() => set(loose.s)}>Leave out {loose.what === "the first fight" ? loose.what : loose.what === "Mid" ? "Mid" : `${loose.what}`} and {loose.n} rounds fit</button>}
        {call && alike && a.enough && !a.none && (
          <div className="a-ourcall">
            <span>Our call</span>
            <h2>{call.say}</h2>
            <p>{call.act}</p>
            <button className="a-link" onClick={() => plan.toggle(alike.id)} aria-pressed={plan.has(alike.id)}>{plan.has(alike.id) ? "In our plan. Take it out" : "Put it in our plan"}</button>
          </div>
        )}
        {attack && !call && a.enough && <button className="a-link" onClick={() => go("CS")}>All our calls</button>}
      </section>
      <footer className="a-seefoot">
        <Walk label="Clock" value={String(s.t)} onPick={(k) => set({ ...s, t: +k })} items={situations.times.map((t) => ({ key: String(t), name: clock(t) }))} />
        <Walk label="First kill" value={FIGHTS.find((f) => f.v === s.fight)!.key} onPick={(k) => set({ ...s, fight: FIGHTS.find((f) => f.key === k)!.v })} items={FIGHTS.map((f) => ({ key: f.key, name: f.name(attack), off: situations.match(pool, { ...s, fight: f.v }, view).length === 0 }))} />
        <Walk label="Who counts" value={view ? "see" : "all"} onPick={(k) => setView(k === "see")} items={[{ key: "see", name: "Only who can be seen" }, { key: "all", name: "Everyone" }]} />
        <Walk className="a-presets" label="Start from" value={now} onPick={(k) => set(presets.find((p) => p.name === k)!.s)} items={presets.map((p) => ({ key: p.name, name: p.name, off: !situations.match(pool, p.s, view).length }))} />
        <button className="a-link" onClick={() => set({ t: 20, near: {}, fight: null })}>Forget all of it</button>
        
      </footer>
    </div>
  );
}
/** Whole zones to press, not single callouts. */
function ZoneAreas({ zones, onPick, tip }: { zones: string[]; onPick: (z: string) => void; tip: (z: string) => string }) {
  const { M } = useFilm();
  const s = useScale();
  return zones.map((z) => {
    const own = M.names.flatMap((n, i) => (M.map.reg[i] === z ? [i] : []));
    return <g key={z} className="a-zone" onClick={() => onPick(z)} data-tip={tip(z)}>{own.map((i) => <circle key={i} cx={M.map.cen[i][0] * 1000} cy={M.map.cen[i][1] * 1000} r={52 / Math.max(0.6, s)} fill="transparent" />)}</g>;
  });
}
function Counters({ zones, s, turn }: { zones: string[]; s: Seen; turn: (z: string) => void }) {
  const { M } = useFilm();
  const look = useLook();
  const k = useScale();
  const at = zones.map((z) => {
    const site = M.map.sites.find((q) => q.name === z);
    const own = M.names.flatMap((_, i) => (M.map.reg[i] === z ? [M.map.cen[i]] : []));
    const [u, v] = site ? [site.u, site.v] : [own.reduce((q, c) => q + c[0], 0) / own.length, own.reduce((q, c) => q + c[1], 0) / own.length];
    return { z, x: u * 1000, y: v * 1000 };
  });
  return (
    <>
      <Letters avoid={at.map((q) => around(q.x, q.y, 50))} />
      {at.map(({ z, x, y }) => {
        const n = s.near[z];
        const known = n !== undefined;
        return (
          <g key={z} transform={`translate(${x} ${y})`} className="a-counter" onClick={() => turn(z)} data-tip={`${z === "Mid" ? "Mid" : `Around ${z}`}|${known ? (n ? `${n} or more` : "Nobody") : "Not known"}. Press to change`} role="button" aria-label={`${z}: ${known ? n : "not known"}`}>
            <circle r="52" fill={known ? look.ink : look.token} stroke={known ? look.token : "#8b8881"} strokeWidth="4" strokeDasharray={known ? undefined : "9 8"} />
            <text dy={known ? "-.72em" : ".36em"} textAnchor="middle" fontSize={known ? Math.max(24, 10.7 / k) : 34} fontWeight="750" fill={known ? "#4c4a46" : look.label}>{z}</text>
            {known && <text dy=".6em" textAnchor="middle" fontSize="46" fontWeight="900" fontFamily="Sofia Sans Extra Condensed" fill={look.token}>{n ? `${n}+` : "0"}</text>}
          </g>
        );
      })}
    </>
  );
}

