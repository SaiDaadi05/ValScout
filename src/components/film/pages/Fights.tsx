"use client";

import { useMemo, useState, type ReactNode } from "react";
import { clock, count, interval, lower, median, plural } from "@/lib/playcall/math";
import { abilityName, agentName, atZone } from "@/lib/playcall/names";
import type { Round } from "@/lib/playcall/model";
import { CLOSE, RANGE_NAME, rangeOf, type Duel, type Range } from "../analysis/fights";
import { useFilm } from "../Film";
import { cx, Fit, useDrag, useKeys, useKept, usePlay, useSize } from "../ui/base";
import { MapView, useLook, type Box } from "../ui/map";
import { AbilityIcon } from "../ui/media";
import { around, BigGun, Block, Face, Figure, fitBlocks, Key, Letters, next, Of, onControl, Scene, useGunName, useStage, useStands, Walk, WORD } from "../kit";
import { DuelMark, Marks, Split } from "./PlayerStats";

type Tab = "first" | "duels" | "trades" | "multi" | "pairs";
const TABS: { key: Tab; name: string }[] = [
  { key: "first", name: "First fights" },
  { key: "duels", name: "Who against whom" },
  { key: "trades", name: "Who answers" },
  { key: "multi", name: "Three or more" },
  { key: "pairs", name: "In pairs" },
];
const FEW = 8;
const ALL = "Everywhere";
const known = (n: string) => !/^Player \d+$/.test(n);
const mid = (L: Duel[], k: "u" | "v") => L.reduce((s, d) => s + d[k], 0) / Math.max(1, L.length);
const wonOf = (L: Duel[]) => L.filter((d) => d.won).length;
const s1 = (x: number) => x.toFixed(1).replace(/\.0$/, "");
/** Won, lost or neither, by a rule that needs a clear majority. */
const goes = (k: number, n: number) => (interval(k, n)[0] > 0.5 ? "win" : interval(k, n)[1] < 0.5 ? "lose" : null);

function useOpen() {
  const { show } = useStage();
  return (L: Duel[], title: string, line?: string) =>
    show({ title, line: line ?? `${wonOf(L)} of ${plural(L.length, "fight")} won`, rs: L.map((d) => d.r), t: (r: Round) => Math.max(0, (L.find((d) => d.r === r)?.t ?? 3) - 1.5) });
}

export function Fights() {
  const L = useFilm();
  const { place, tune } = L;
  const tab = TABS.find((x) => x.key === place.params.key)?.key ?? (place.params.player && !place.params.zone ? "duels" : "first");
  const r = place.params.round ? L.M.byId(place.params.round) : undefined;
  const own = r && r.team === "them" && L.pool.includes(r) ? L.fights.of(r) : [];
  const one = own.find((d) => String(d.i) === place.params.duel) ?? (r ? own[0] : undefined);
  const [box, W, H] = useSize();
  const ref = useKeys((k) => {
    if (one || !/^[1-5]$/.test(k)) return;
    return (tune({ key: TABS[+k - 1].key, round: undefined, duel: undefined }), true);
  });
  return (
    <div ref={ref} className="a-ft">
      <div ref={box} className="a-fill">
        {W > 10 && (one ? <OneFight key={one.id} d={one} tab={tab} W={W} H={H} /> : (
          <>
            <Walk className="a-tabs" label="What about the fights" value={tab} onPick={(key) => tune({ key, round: undefined, duel: undefined })} items={TABS} />
            {tab === "first" ? <First W={W} H={H} /> : tab === "duels" ? <Duels W={W} H={H} /> : tab === "trades" ? <Trades W={W} H={H} /> : tab === "multi" ? <Multi W={W} H={H} /> : <Pairs W={W} H={H} />}
          </>
        ))}
      </div>
    </div>
  );
}

// ---- the ring: two who face each other, what is between them, and the row to walk along

interface Corner { agent: string; name: ReactNode; line?: ReactNode; theirs?: boolean; dark?: number; onClick?: () => void; tip?: string }
function Ring({ W, H, head, line, number, left, right, guns, children, track, still }: {
  W: number; H: number; head: ReactNode; line?: ReactNode; number?: ReactNode; left?: Corner | null; right?: Corner | null; guns?: ReactNode; children?: ReactNode; track: ReactNode; still?: boolean;
}) {
  const size = H * 1.06;
  const y = H * 0.36;
  const side = (c: Corner, away: boolean) => (
    <div className={cx("a-namecard", away && "a-away", c.theirs ? "a-theirs" : "a-others")}>
      {c.onClick ? <button onClick={c.onClick} data-tip={c.tip}><h2>{c.name}</h2></button> : <h2>{c.name}</h2>}
      {c.line && <p>{c.line}</p>}
    </div>
  );
  return (
    <>
      <div className="a-crowd">
        {right && <Figure agent={right.agent} x={W * 0.86} y={y + H * 0.02} size={size * 0.94} flip dark={right.dark} className="a-step" key={`r${right.agent}`} />}
        {left && <Figure agent={left.agent} x={W * 0.13} y={y} size={size} dark={left.dark} className="a-step" key={`l${left.agent}`} />}
      </div>
      <header className="a-fhead">
        <div>
          <h1>{head}</h1>
          {line && <p>{line}</p>}
        </div>
        {number}
      </header>
      {left && side(left, false)}
      {right && side(right, true)}
      <section className={cx("a-between", still && "a-still")}>
        {children}
        {guns}
      </section>
      <footer className="a-ftrack">{track}</footer>
    </>
  );
}
/** Two guns, muzzle to muzzle. The closer the fight, the smaller the gap. */
function Guns({ a, b, m, usual, w }: { a: string; b: string; m: number; usual?: boolean; w: number }) {
  const { set } = useFilm();
  const gunName = useGunName();
  const gap = 78 + Math.min(m, 45) * 2.6;
  const each = (w - gap) / 2;
  const len = (g: string) => { const s = set.art.guns[g]?.size; return s ? Math.min(each * (505 / s[0]), 68 * (505 / s[1]), 330) : 0; };
  const L = Math.min(...[a, b].filter((g) => set.art.guns[g]).map(len));
  if (!Number.isFinite(L)) return null;
  return (
    <div className="a-guns2" data-tip={usual ? "Guns and distance|The guns they hold most in these fights, and the distance in the middle of all of them" : undefined}>
      <span>{set.art.guns[a] ? <BigGun gun={a} length={L} flip /> : <em>{gunName(a)}</em>}</span>
      <i style={{ width: gap }}><b>{Math.round(m)} m</b></i>
      <span>{set.art.guns[b] ? <BigGun gun={b} length={L} /> : <em>{gunName(b)}</em>}</span>
    </div>
  );
}

/** The fights themselves, earliest on the left. One of them steps forward when it is pressed. */
function Blocks({ L, W, tab }: { L: Duel[]; W: number; tab: Tab }) {
  const { tune, M } = useFilm();
  const list = useMemo(() => [...L].sort((a, b) => a.t - b.t), [L]);
  const { size, rows } = fitBlocks([list.length], W - 88, 40, 0, [34, 30, 26, 22, 19, 17, 13, 11, 9]);
  return (
    <div className="a-blocks" style={{ gridTemplateRows: `repeat(${rows}, ${size}px)`, gridAutoColumns: size }}>
      {list.map((d) => (
        <Block key={d.id} size={size} won={d.won} onClick={() => tune({ key: tab, round: d.r.id, duel: String(d.i) })} tip={`${d.won ? `${d.player} kills ${d.rival}` : `${d.rival} kills ${d.player}`}|${d.callout} at ${clock(d.t, d.r.pt)}. ${M.roundName(d.r)}`} />
      ))}
    </div>
  );
}
const Places = ({ items, value, onPick, label }: { items: { key: string; name: ReactNode; k: number; n: number; tip?: string }[]; value: string; onPick: (k: string) => void; label: string }) => (
  <Walk className="a-stops" label={label} value={value} onPick={onPick} items={items.map((x) => ({ key: x.key, tip: x.tip, name: <>{x.name}<em>{x.k} of {x.n}</em></> }))} />
);

// ---- what a group of fights is made of

type By = "where" | "who" | "far" | "guns" | "util" | "help";
const BYS: { key: By; name: string }[] = [
  { key: "where", name: "Where" }, { key: "who", name: "Who" }, { key: "far", name: "How far" }, { key: "guns", name: "With what" }, { key: "util", name: "Abilities" }, { key: "help", name: "Help" },
];
function boxOf(L: Duel[], full: Box): Box {
  if (!L.length) return full;
  const xs = L.flatMap((d) => [d.from.u, d.to.u]).map((x) => x * 1000);
  const ys = L.flatMap((d) => [d.from.v, d.to.v]).map((x) => x * 1000);
  const grow = (a: number, b: number, least: number) => { const m = (a + b) / 2; const h = Math.max((b - a) / 2 + 45, least / 2); return [m - h, 2 * h]; };
  const [x, w] = grow(Math.min(...xs), Math.max(...xs), 400);
  const [y, h] = grow(Math.min(...ys), Math.max(...ys), 340);
  return [x, y, w, h];
}
function Inside({ L, name, skip = [], tab }: { L: Duel[]; name: string; skip?: By[]; tab: Tab }) {
  const { fights, frames, scope, tune } = useFilm();
  const open = useOpen();
  const gunName = useGunName();
  const own = BYS.filter((b) => !skip.includes(b.key));
  const [by, setBy] = useKept<By>(scope, "ft.by", "where");
  const now = own.some((b) => b.key === by) ? by : own[0].key;
  const box = useMemo(() => boxOf(L, frames.full), [L, frames]);
  const row = (key: string, text: string, D: Duel[], more = text) => D.length > 0 && <Split key={key} name={text} k={wonOf(D)} n={D.length} onClick={() => open(D, `${name}: ${more}`)} />;
  const areas = fights.group(L, (d) => d.callout).slice(0, 9).map((a) => ({ name: a.key, u: mid(a.duels, "u"), v: mid(a.duels, "v"), k: a.k, n: a.n, duels: a.duels }));
  const single = L.length <= 14;
  const shown = (() => {
    switch (now) {
      case "who": return fights.group(L, (d) => d.player).filter((g) => known(g.key)).slice(0, 6).map((g) => row(g.key, g.key, g.duels));
      case "far": return (Object.keys(RANGE_NAME) as Range[]).map((g) => row(g, RANGE_NAME[g], L.filter((d) => rangeOf(d.dist) === g), lower(RANGE_NAME[g])));
      case "guns": return fights.group(L, (d) => d.held).slice(0, 5).map((g) => row(g.key, gunName(g.key), g.duels, `holding ${gunName(g.key)}`));
      case "util": {
        const [a, b] = [(d: Duel) => d.before.own.length > 0, (d: Duel) => d.before.foe.length > 0];
        return [
          row("o", "Only theirs", L.filter((d) => a(d) && !b(d)), "only they used an ability just before"),
          row("f", "Only the others'", L.filter((d) => !a(d) && b(d)), "only the other side used an ability just before"),
          row("b", "From both", L.filter((d) => a(d) && b(d)), "both used an ability just before"),
          row("n", "None", L.filter((d) => !a(d) && !b(d)), "no ability just before"),
        ];
      }
      case "help": {
        const K = L.filter((d) => d.mate);
        return [
          row("a", "Mate within 10 m", K.filter((d) => d.mate!.d <= 10), "a teammate within 10 m"),
          row("b", "10 to 20 m", K.filter((d) => d.mate!.d > 10 && d.mate!.d <= CLOSE), "the next teammate 10 to 20 m away"),
          row("c", "Over 20 m", K.filter((d) => d.mate!.d > CLOSE), "no teammate within 20 m"),
        ];
      }
      default: return null;
    }
  })();
  const note = { where: "", who: "", far: "", guns: "What their player held when the barriers dropped.", util: "Used in the 6 s before, within 20 m.", help: `How far the next teammate was, recorded in ${L.filter((d) => d.mate).length} of ${L.length}.` }[now];
  return (
    <div className="a-insides">
      <Walk down label="Look at" value={now} onPick={setBy} items={own} />
      {now === "where" ? (
        <Fit>
          {(w, h) => (
            <MapView w={w} h={h} interactive label={`${name}: ${wonOf(L)} of ${plural(L.length, "fight")} won. Most at ${areas.slice(0, 5).map((a) => `${a.name}, ${a.k} of ${a.n} won`).join("; ")}.`} box={box} letters={0}>
              {single ? (
                <>
                  <Letters move avoid={L.map((d) => around(d.from.u * 1000, d.from.v * 1000, 16))} />
                  {L.map((d) => <DuelMark key={d.id} d={d} onClick={() => tune({ key: tab, round: d.r.id, duel: String(d.i) })} />)}
                </>
              ) : <Marks list={areas} names={7} onPick={(key) => open(areas.find((a) => a.name === key)!.duels, `${name}: ${key}`)} />}
            </MapView>
          )}
        </Fit>
      ) : (
        <div className="a-splits">{shown}{note && <p>{note}</p>}</div>
      )}
    </div>
  );
}
/** Few fights are told one by one. */
function Few({ L, tab }: { L: Duel[]; tab: Tab }) {
  const { tune, M } = useFilm();
  const gunName = useGunName();
  return (
    <ul className="a-few">
      {[...L].sort((a, b) => a.t - b.t).map((d) => (
        <li key={d.id}>
          <button onClick={() => tune({ key: tab, round: d.r.id, duel: String(d.i) })} data-tip={`${M.roundName(d.r)}|Look at this fight`}>
            <b>{clock(d.t, d.r.pt)}</b>
            <span>{d.won ? `${d.player} kills ${d.rival}` : `${d.rival} kills ${d.player}`}<em>{d.callout}, {gunName(d.weapon)}, {Math.round(d.dist)} m. {d.round ? "Round won" : "Round lost"}</em></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
/** The most frequent of something, with how often. */
const most = (L: Duel[], f: (d: Duel) => string) => count(L.filter((d) => f(d)), f)[0]?.[0] ?? "";

// ---- first fights, place by place

function First({ W, H }: { W: number; H: number }) {
  const { fights, pool, place, tune, T, go, M } = useFilm();
  const open = useOpen();
  const list = useMemo(() => fights.openings(pool), [fights, pool]);
  const zones = useMemo(() => fights.group(list, (d) => d.zone).filter((z) => z.key !== "Spawn"), [fights, list]);
  const stops = [{ key: ALL, k: wonOf(list), n: list.length, duels: list }, ...zones];
  const on = stops.find((s) => s.key === place.params.zone) ?? stops[0];
  const L = on.duels;
  const ref = useWalk(stops.map((s) => s.key), on.key, (zone) => tune({ key: "first", zone }));
  if (!list.length) return <p className="a-nothing">No first fight before a plant is recorded in these rounds.</p>;
  const at = on.key === ALL ? "" : ` ${atZone(on.key)}`;
  const way = goes(on.k, on.n);
  const few = on.n < FEW;
  const who = fights.group(L.filter((d) => known(d.player)), (d) => d.player)[0];
  const head = few ? `${WORD[on.n]} first ${on.n === 1 ? "fight" : "fights"}${at}, ${on.k ? `${WORD[on.k].toLowerCase()} won` : "none won"}.` : way ? `They ${way} the first fight${at}.` : who && interval(who.n, on.n)[0] > 0.2 ? `${who.key} goes first${at}.` : `Anyone can go first${at}.`;
  const foe = fights.group(L, (d) => d.rivalAgent)[0];
  const [W1, L1] = [L.filter((d) => d.won), L.filter((d) => !d.won)];
  const after = (X: Duel[]) => X.filter((d) => d.round).length;
  return (
    <div ref={ref}>
      <Ring
        W={W} H={H} head={head}
        line={on.key === ALL ? `The first kill of a round, before the plant. In ${pool.length - list.length} of ${pool.length} rounds nobody fell before it.${way ? "" : " They win about half."}` : `${on.n} of their ${list.length} first fights before the plant happen here${way || few ? "" : ", and they win about half"}.`}
        number={<button className="a-num" onClick={() => open(L, `First fights${at}`)} data-tip="Show the rounds"><Of k={on.k} n={on.n} /><small>won by {T}</small></button>}
        left={who && { agent: most(who.duels, (d) => d.agent), name: who.key, theirs: true, line: <>takes {who.n} of these {on.n}, wins {who.k}</>, onClick: () => tune({ key: "duels", player: who.key, zone: undefined }), tip: `Who ${who.key} fights` }}
        right={foe && { agent: foe.key, name: agentName(foe.key), line: <>is met most, {foe.n} of {on.n}. {T} win {foe.k}</>, onClick: () => open(foe.duels, `First fights${at} against ${agentName(foe.key)}`), tip: "Show the rounds" }}
        guns={!few && <div className="a-facefoot"><Guns a={most(L, (d) => d.held)} b={most(L, (d) => d.rivalHeld)} m={median(L.map((d) => d.dist)) ?? 0} usual w={W * 0.42} />
          <p className="a-after">
            {W1.length > 0 && <>After a first kill they win <button className="a-link" onClick={() => open(W1, `Rounds after a won first fight${at}`, `${after(W1)} of ${plural(W1.length, "round")} won`)}>{after(W1)} of {plural(W1.length, "round")}</button>.</>}{" "}
            {L1.length > 0 && <>Without it <button className="a-link" onClick={() => open(L1, `Rounds after a lost first fight${at}`, `${after(L1)} of ${plural(L1.length, "round")} won`)}>{after(L1)} of {L1.length}</button>.</>}
          </p></div>}
        track={<><Blocks L={L} W={W} tab="first" /><Places label="Places" value={on.key} onPick={(zone) => tune({ key: "first", zone })} items={stops.map((s) => ({ key: s.key, name: s.key, k: s.k, n: s.n, tip: "Won first fights here" }))} /><Aside text={<Key items={[["won", "Fight won"], ["lost", "Fight lost"]]} />} act={["Counters", () => go("CT", { zone: on.key === ALL ? undefined : on.key, site: M.sites.includes(on.key) ? on.key : undefined })]} /></>}
      >
        {few ? <Few L={L} tab="first" /> : <Inside L={L} name={`First fights${at}`} tab="first" />}
      </Ring>
    </div>
  );
}
const Aside = ({ text, act }: { text: ReactNode; act?: [string, () => void] }) => <p className="a-aside">{text}{act && <button className="a-link" onClick={act[1]}>{act[0]}</button>}</p>;
/** Arrow keys walk along a row. */
function useWalk(keys: string[], now: string, on: (k: string) => void) {
  return useKeys((k) => {
    if (k !== "ArrowRight" && k !== "ArrowLeft") return;
    return (on(next(keys, now, k === "ArrowRight" ? 1 : -1)), true);
  });
}

// ---- one of theirs against one agent

function Duels({ W, H }: { W: number; H: number }) {
  const { fights, pool, place, tune, M, go } = useFilm();
  const open = useOpen();
  const five = M.them.roster.filter(known).filter((n) => pool.some((r) => r.pn.slice(0, 5).includes(n)));
  const all = useMemo(() => fights.list(pool), [fights, pool]);
  const name = place.params.player && five.includes(place.params.player) ? place.params.player : five[0];
  const own = useMemo(() => all.filter((d) => d.player === name), [all, name]);
  const foes = useMemo(() => fights.group(own, (d) => d.rivalAgent).slice(0, 8), [fights, own]);
  const on = foes.find((f) => f.key === place.params.agent) ?? foes[0];
  const ref = useKeys((k) => {
    if (k === "ArrowRight" || k === "ArrowLeft") return on ? (tune({ key: "duels", player: name, agent: next(foes, on, k === "ArrowRight" ? 1 : -1).key }), true) : undefined;
    if (k === "ArrowDown" || k === "ArrowUp") return (tune({ key: "duels", player: next(five, name, k === "ArrowDown" ? 1 : -1) }), true);
  });
  if (!on) return <p className="a-nothing">No fight of {name} is recorded in these rounds.</p>;
  const L = on.duels;
  const foe = agentName(on.key);
  const [k, n] = [wonOf(own), own.length];
  const way = goes(on.k, on.n);
  const few = on.n < FEW;
  return (
    <div ref={ref}>
      <Ring
        W={W} H={H}
        head={few ? `${name} meets ${foe} ${on.n === 1 ? "once" : `${WORD[on.n].toLowerCase()} times`}, wins ${on.k ? WORD[on.k].toLowerCase() : "none"}.` : way ? `${name} ${way === "win" ? "beats" : "loses to"} ${foe}.` : `${name} and ${foe}, no clear winner.`}
        line={<>Every fight that ended in a kill, all round long. Against all agents {name} wins {k} of {n}.</>}
        number={<button className="a-num" onClick={() => open(L, `${name} against ${foe}`)} data-tip="Show the rounds"><Of k={on.k} n={on.n} /><small>won by {name}</small></button>}
        left={{ agent: most(L, (d) => d.agent), name, theirs: true, line: <Walk label="Player" value={name} onPick={(player) => tune({ key: "duels", player })} items={five.map((x) => ({ key: x, name: x }))} /> }}
        right={{ agent: on.key, name: foe }}
        guns={!few && <div className="a-facefoot"><Guns a={most(L, (d) => d.held)} b={most(L, (d) => d.rivalHeld)} m={median(L.map((d) => d.dist)) ?? 0} usual w={W * 0.42} /></div>}
        track={<><Blocks L={L} W={W} tab="duels" />
          <div className="a-foes" role="group" aria-label="Agents they met">
            {foes.map((f) => (
              <button key={f.key} aria-pressed={f === on} onClick={() => tune({ key: "duels", player: name, agent: f.key })} data-tip={`${agentName(f.key)}|${name} wins ${f.k} of ${f.n}`}>
                <Face agent={f.key} w={44} h={44} head={0.6} flip /><b>{f.k} of {f.n}</b>
              </button>
            ))}
          </div>
          <Aside text={<Key items={[["won", "Fight won"], ["lost", "Fight lost"]]} />} act={[`Meet ${name}`, () => go("PS", { player: name })]} /></>}
      >
        {few ? <Few L={L} tab="duels" /> : <Inside L={L} name={`${name} against ${foe}`} skip={["who"]} tab="duels" />}
      </Ring>
    </div>
  );
}

// ---- deaths, and who answers them

function Trades({ W, H }: { W: number; H: number }) {
  const { fights, pool, place, tune, M, T } = useFilm();
  const open = useOpen();
  const five = M.them.roster.filter(known);
  const all = useMemo(() => fights.list(pool), [fights, pool]);
  const deaths = useMemo(() => all.filter((d) => !d.won), [all]);
  const stops = useMemo(() => [{ key: "Everyone", L: deaths }, ...five.map((n) => ({ key: n, L: deaths.filter((d) => d.player === n) })).filter((x) => x.L.length)], [deaths, M]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = stops.find((s) => s.key === place.params.player) ?? stops[0];
  const ref = useWalk(stops.map((s) => s.key), on.key, (player) => tune({ key: "trades", player }));
  if (!deaths.length) return <p className="a-nothing">Nobody of {T} dies in these rounds.</p>;
  const { answered, pairs, after } = fights.trades(on.L);
  const back = fights.trades(all).punished;
  const every = on.key === "Everyone";
  const top = pairs.filter(([a, b]) => known(a) && known(b))[0];
  const D = on.L.filter((d) => d.answer);
  const N = on.L.filter((d) => !d.answer);
  const near = on.L.filter((d) => d.mate);
  const has = (L: Duel[]) => L.filter((d) => d.answer).length;
  const agentOf = (n: string) => most(all.filter((d) => d.player === n), (d) => d.agent) || M.agentNow(M.them, n);
  const row = (name: string, L: Duel[]) => L.length > 0 && <Split key={name} name={name} k={has(L)} n={L.length} onClick={() => open(L.filter((d) => d.answer), `${every ? "Deaths" : `${on.key} dies`}: ${lower(name)}`, `${has(L)} of ${plural(L.length, "death")} answered`)} />;
  const fallen = every ? top?.[0] : on.key;
  return (
    <div ref={ref}>
      <Ring
        W={W} H={H}
        head={every ? "Most of their deaths go unanswered." : <>{on.key} dies, {top ? `${top[1]} answers most` : "nobody answers"}.</>}
        line={<>Answered means that the killer falls within 5 s.{after !== null && D.length >= FEW && <> It usually takes them {s1(after)} s.</>} {every && <>The other side answers {back.k} of their {back.n} kills.</>}</>}
        number={<button className="a-num" onClick={() => open(D, every ? "Answered deaths" : `${on.key}: answered deaths`, `${answered.k} of ${answered.n} deaths answered`)} data-tip="Show the rounds"><Of k={answered.k} n={answered.n} /><small>answered</small></button>}
        left={fallen ? { agent: agentOf(fallen), name: fallen, theirs: true, dark: 0.55, line: every ? "is the one they answer for most" : <>dies in {on.L.length} of these rounds</> } : null}
        right={top ? { agent: agentOf(top[1]), name: top[1], theirs: true, line: <>answers {top[2]} of {every ? `${on.L.filter((d) => d.player === top[0]).length} deaths of ${top[0]}` : `these ${on.L.length} deaths`}</>, onClick: () => open(D.filter((d) => d.player === top[0] && d.answer!.player === top[1]), `${top[1]} answers for ${top[0]}`, `${top[2]} times within 5 s`), tip: "Show the rounds" } : null}
        track={<><AnswerBlocks L={on.L} W={W} />
          <Places label="Who dies" value={on.key} onPick={(player) => tune({ key: "trades", player })} items={stops.map((s) => ({ key: s.key, name: s.key, k: has(s.L), n: s.L.length, tip: "Deaths answered within 5 s" }))} />
          <Aside text={<Key items={[["won", "Death answered"], ["lost", "Not answered"]]} />} /></>}
      >
        <div className="a-insides a-answers">
          <div className="a-splits">
            <h3>By how close the next teammate was</h3>
            {row("Within 10 m", near.filter((d) => d.mate!.d <= 10))}
            {row("10 to 20 m", near.filter((d) => d.mate!.d > 10 && d.mate!.d <= CLOSE))}
            {row("Over 20 m", near.filter((d) => d.mate!.d > CLOSE))}
            <p>The place of a teammate is recorded in {near.length} of {on.L.length} deaths.</p>
          </div>
          <div className="a-splits">
            <h3>Who answers</h3>
            {(every ? count(D, (d) => d.answer!.player) : pairs.map(([, b, n]) => [b, n] as const)).filter(([n]) => known(n)).slice(0, H < 660 ? 3 : 4).map(([n, x]) => (
              <button key={n} className="a-pair" onClick={() => open(D.filter((d) => d.answer!.player === n), `${n} answers${every ? "" : ` for ${on.key}`}`, plural(x, "time"))}><span>{n}</span><b>{x}</b></button>
            ))}
            {!D.length && <p>Nobody yet.</p>}
            <button className="a-link" onClick={() => open(N, every ? "Deaths nobody answered" : `${on.key}: nobody answered`, `${N.length} of ${on.L.length} deaths`)}>{N.length} deaths nobody answered</button>
          </div>
        </div>
      </Ring>
    </div>
  );
}
function AnswerBlocks({ L, W }: { L: Duel[]; W: number }) {
  const { tune, M } = useFilm();
  const list = useMemo(() => [...L].sort((a, b) => a.t - b.t), [L]);
  const { size, rows } = fitBlocks([list.length], W - 88, 44, 0, [26, 22, 19, 17, 13, 11, 8, 7]);
  return (
    <div className="a-blocks" style={{ gridTemplateRows: `repeat(${rows}, ${size}px)`, gridAutoColumns: size }}>
      {list.map((d) => <Block key={d.id} size={size} won={!!d.answer} onClick={() => tune({ key: "trades", round: d.r.id, duel: String(d.i) })} tip={`${d.rival} kills ${d.player}|${d.answer ? `${d.answer.player} answers after ${s1(d.answer.t - d.t)} s` : "Nobody answers"}. ${M.roundName(d.r)}`} />)}
    </div>
  );
}

// ---- rounds with three kills or more by one player

function Multi({ W, H }: { W: number; H: number }) {
  const { fights, pool, place, tune, M, T, go, scope } = useFilm();
  const { show } = useStage();
  const gunName = useGunName();
  const all = useMemo(() => {
    const three = fights.multi(pool, 3);
    return (three.length ? three : fights.multi(pool, 2)).filter((x) => known(x.player)).sort((a, b) => b.n - a.n || a.r.g - b.r.g);
  }, [fights, pool]);
  const least = all.some((x) => x.n >= 3) && all.every((x) => x.n >= 3) ? "three" : "two";
  const names = count(all, (x) => x.player);
  const who = names.some(([n]) => n === place.params.player) ? place.params.player! : ALL;
  const list = who === ALL ? all : all.filter((x) => x.player === who);
  const [at, setAt] = useKept<string>(scope, "ft.multi", "");
  const x = list.find((q) => `${q.r.id}${q.player}` === at) ?? list[0];
  const ref = useKeys((k) => {
    if (!x) return;
    if (k === "ArrowRight" || k === "ArrowLeft") { const q = next(list, x, k === "ArrowRight" ? 1 : -1); return (setAt(`${q.r.id}${q.player}`), true); }
  });
  if (!x) return <p className="a-nothing">No player of {T} gets two kills in one of these rounds.</p>;
  const L = x.duels;
  const span = L[L.length - 1].t - L[0].t;
  const won = list.filter((q) => q.r.w).length;
  const big = Math.min(190, (W * 0.71 - 44 - 14 * (L.length - 1)) / Math.max(4, L.length));
  const tall = Math.max(120, Math.min(big * 1.75, H - 470));
  const { size, rows } = fitBlocks([list.length], W - 88, 46, 0, [40, 34, 28, 24, 20]);
  return (
    <div ref={ref}>
      <Ring
        W={W} H={H} head={`${x.player} kills ${WORD[x.n].toLowerCase()} in ${span < 1.5 ? "a second" : `${Math.round(span)} s`}.`}
        line={<>{M.roundName(x.r)}. {T} {x.r.w ? "won" : "lost"} the round.</>}
        number={<button className="a-num" onClick={() => show({ title: `${who === ALL ? T : who}: ${least} kills or more by one player`, rs: list.map((q) => q.r) })} data-tip="Show the rounds"><Of k={won} n={list.length} /><small>rounds like this won</small></button>}
        left={{ agent: L[0].agent, name: x.player, theirs: true, line: agentName(L[0].agent) }}
        track={<>
          <div className="a-blocks a-counts" style={{ gridTemplateRows: `repeat(${rows}, ${size}px)`, gridAutoColumns: size }}>
            {list.map((q) => <Block key={`${q.r.id}${q.player}`} size={size} won={!!q.r.w} on={q === x} onClick={() => setAt(`${q.r.id}${q.player}`)} tip={`${q.player} kills ${WORD[q.n].toLowerCase()}|${M.roundName(q.r)}`}>{q.n}</Block>)}
          </div>
          <Walk className="a-stops" label="Player" value={who} onPick={(p) => tune({ key: "multi", player: p === ALL ? undefined : p })} items={[{ key: ALL, name: <>Everyone<em>{plural(all.length, "round")}</em></> }, ...names.map(([n, c]) => ({ key: n, name: <>{n}<em>{plural(c, "round")}</em></> }))]} />
          <Aside text={<Key items={[["won", "Round won"], ["lost", "Round lost"]]} />} act={["Watch it", () => go("MV", { round: x.r.id, t: Math.max(0, L[0].t - 3).toFixed(1) })]} /></>}
      >
        <ol className="a-fallen" style={{ gridTemplateColumns: `repeat(${L.length}, ${big}px)` }}>
          {L.map((d, i) => (
            <li key={d.id}>
              <button onClick={() => tune({ key: "multi", round: d.r.id, duel: String(d.i) })} data-tip="Look at this kill">
                <Face agent={d.rivalAgent} w={big} h={tall} head={0.42 * Math.min(1, (big * 1.24) / tall)} flip dark />
                <b>{d.rival}</b>
                <span>{i ? `+${s1(d.t - L[0].t)} s` : clock(d.t, d.r.pt)}, {Math.round(d.dist)} m<br />{gunName(d.weapon)}</span>
              </button>
            </li>
          ))}
        </ol>
      </Ring>
    </div>
  );
}

// ---- two of theirs in the same fight

function Pairs({ W, H }: { W: number; H: number }) {
  const { fights, pool, place, tune, M } = useFilm();
  const { show } = useStage();
  const all = useMemo(() => fights.together(pool).filter((x) => known(x.a) && known(x.b)).slice(0, 5), [fights, pool]);
  const chains = useMemo(() => fights.chains(pool, 5, CLOSE), [fights, pool]);
  const id = (x: { a: string; b: string }) => `${x.a} and ${x.b}`;
  const on = all.find((x) => id(x) === place.params.pair) ?? all[0];
  const ref = useWalk(all.map(id), on ? id(on) : "", (pair) => tune({ key: "pairs", pair }));
  if (!on) return <p className="a-nothing">No two players are recorded in one fight in these rounds.</p>;
  const own = chains.filter((c) => c.duels.some((d) => d.player === on.a) && c.duels.some((d) => d.player === on.b));
  const zones = count(own, (c) => c.zone).slice(0, 5);
  const agentOf = (n: string) => most(own.flatMap((c) => c.duels).filter((d) => d.player === n), (d) => d.agent) || M.agentNow(M.them, n);
  const ahead = own.filter((c) => c.net > 0);
  const D = own.flatMap((c) => c.duels);
  const dies = (n: string) => D.filter((d) => d.player === n && !d.won).length;
  const kills = (n: string) => D.filter((d) => d.player === n && d.won).length;
  const behind = own.filter((c) => c.net < 0).length;
  const way = goes(ahead.length, ahead.length + behind);
  const list = [...own].sort((a, b) => a.t - b.t);
  const { size, rows } = fitBlocks([list.length], W - 88, 40, 0, [34, 30, 26, 22, 19, 17]);
  return (
    <div ref={ref}>
      <Ring
        W={W} H={H} head={`${id(on)} ${way === "win" ? "come out ahead" : way === "lose" ? "fall behind" : "stay even"}.`}
        line={<>Fights both are in: a kill or a death of each within 5 s and 20 m. More kills than deaths in {ahead.length}, fewer in {behind}, the same in {own.length - ahead.length - behind}.</>}
        number={<button className="a-num" onClick={() => show({ title: `${id(on)} come out ahead`, rs: ahead.map((c) => c.r), t: (r) => Math.max(0, (ahead.find((c) => c.r === r)?.t ?? 2) - 1.5) })} data-tip="Show the rounds"><Of k={on.k} n={on.n} /><small>times ahead</small></button>}
        left={{ agent: agentOf(on.a), name: on.a, theirs: true, line: `${plural(kills(on.a), "kill")}, ${plural(dies(on.a), "death")} in them` }}
        right={{ agent: agentOf(on.b), name: on.b, theirs: true, line: `${plural(kills(on.b), "kill")}, ${plural(dies(on.b), "death")} in them` }}
        track={<>
          <div className="a-blocks" style={{ gridTemplateRows: `repeat(${rows}, ${size}px)`, gridAutoColumns: size }}>
            {list.map((c) => <Block key={c.id} size={size} won={c.net === 0 ? null : c.net > 0} onClick={() => tune({ key: "pairs", round: c.r.id, duel: String(c.duels.find((d) => d.player === on.a || d.player === on.b)!.i) })} tip={`${plural(c.duels.filter((d) => d.won).length, "kill")}, ${plural(c.duels.filter((d) => !d.won).length, "death")}|${c.zone} at ${clock(c.t, c.r.pt)}. ${M.roundName(c.r)}`} />)}
          </div>
          <Walk className="a-stops a-pairs" label="Pairs" value={id(on)} onPick={(pair) => tune({ key: "pairs", pair })} items={all.map((x) => ({ key: id(x), name: <>{x.a}, {x.b}<em>{x.k} of {x.n}</em></> }))} /><Aside text={<Key items={[["won", "More kills"], ["lost", "More deaths"], ["even", "Even"]]} />} act={["All these rounds", () => show({ title: `${id(on)} in one fight`, rs: own.map((c) => c.r), t: (r) => Math.max(0, (own.find((c) => c.r === r)?.t ?? 2) - 1.5) })]} /></>}
      >
        <div className="a-insides">
          <div className="a-splits">
            <h3>Where they fight together</h3>
            {zones.map(([z]) => { const L = own.filter((c) => c.zone === z); return <Split key={z} name={z} k={L.filter((c) => c.net > 0).length} n={L.length} onClick={() => show({ title: `${id(on)}, ${atZone(z)}`, rs: L.map((c) => c.r), t: (r) => Math.max(0, (L.find((c) => c.r === r)?.t ?? 2) - 1.5) })} />; })}
          </div>
        </div>
      </Ring>
    </div>
  );
}

// ---- one fight steps forward

const BEFORE = 6;
const AFTER = 6;
function OneFight({ d, tab, W, H }: { d: Duel; tab: Tab; W: number; H: number }) {
  const { fights, pool, tune, go, M, T, place, frames } = useFilm();
  const look = useLook();
  const stands = useStands();
  const gunName = useGunName();
  const r = d.r;
  const t0 = Math.max(0, d.t - BEFORE);
  const len = Math.min(r.dur, d.t + AFTER) - t0;
  const play = usePlay(len, d.t - t0 - 0.4, 1);
  const t = t0 + play.t;
  const p = place.params;
  // the row this fight stands in: the group someone came from
  const row = useMemo(() => {
    const L = tab === "first" ? fights.openings(pool).filter((x) => !p.zone || p.zone === ALL || x.zone === p.zone)
      : tab === "duels" ? fights.list(pool).filter((x) => x.player === d.player && x.rivalAgent === d.rivalAgent)
      : tab === "trades" ? fights.list(pool).filter((x) => !x.won && (!p.player || p.player === "Everyone" || x.player === p.player))
      : tab === "pairs" ? fights.of(r) : fights.of(r).filter((x) => x.won && x.player === d.player);
    return L.sort((a, b) => a.t - b.t);
  }, [fights, pool, tab, p.zone, p.player, d, r]);
  const i = row.findIndex((x) => x.id === d.id);
  const to = (x: Duel | undefined) => x && tune({ round: x.r.id, duel: String(x.i) });
  const leave = () => tune({ round: undefined, duel: undefined });
  const ref = useKeys((k, e) => {
    if (k === "Escape") return (leave(), true);
    if (k === " " && !onControl(e)) return (play.toggle(), true);
    if (i >= 0 && k === "ArrowRight") return (to(row[(i + 1) % row.length]), true);
    if (i >= 0 && k === "ArrowLeft") return (to(row[(i + row.length - 1) % row.length]), true);
  });
  const box = useMemo((): Box => {
    const [x, y] = [d.u * 1000, d.v * 1000];
    const half = Math.max(170, Math.hypot(d.from.u - d.to.u, d.from.v - d.to.v) * 620);
    const [fx, fy, fw, fh] = frames.full;
    const at = (c: number, a: number, w: number, h: number) => Math.min(Math.max(c - h, a), Math.max(a, a + w - 2 * h));
    return [at(x, fx, fw, half * 1.2), at(y, fy, fh, half), half * 2.4, half * 2];
  }, [d, frames]);
  /** the map is cut to the fight, so its label leaves out who stands outside the picture */
  const inside = (j: number) => {
    const q = M.at(r, j, t);
    return !!q && q.u * 1000 >= box[0] && q.u * 1000 <= box[0] + box[2] && q.v * 1000 >= box[1] && q.v * 1000 <= box[1] + box[3];
  };
  const done = t >= d.t;
  const [killer, victim] = d.won ? [d.player, d.rival] : [d.rival, d.player];
  const foe = r.T.games[r.g].opp;
  const X = (s: number) => `${(100 * (s - t0)) / len}%`;
  const drag = useDrag((x) => (play.stop(), play.set(x * len)));
  const casts = M.casts([r]).filter((c) => c.t >= t0 && c.t <= t0 + len && M.meters({ u: c.u, v: c.v }, d) <= 30);
  const kills = r.K.filter((k) => k[0] >= t0 && k[0] <= t0 + len);
  const near = d.mate ? `${d.mate.name} was ${Math.round(d.mate.d)} m away.` : "";
  const reply = d.answer ? `${d.won ? d.answer.rival : d.answer.player} answers after ${s1(d.answer.t - d.t)} s.` : `Nobody answers ${d.won ? `for ${d.rival}` : ""}`.trim() + ".";
  const [first, setFirst] = useState(true);
  if (first && play.on) setFirst(false);
  return (
    <div ref={ref}>
      <button className="a-link a-leave" onClick={leave}>{tab === "first" ? "All first fights" : tab === "trades" ? "All deaths" : tab === "duels" ? "All their fights" : "All rounds"}</button>
      <Ring
        W={W} H={H} still
        head={<>{killer} kills {victim}.</>}
        line={<>{d.callout}, {gunName(d.weapon)}, {Math.round(d.dist)} m. {near} {reply} {T} {r.w ? "won" : "lost"} the round.</>}
        number={<time className="a-num"><Of k={clock(t, r.pt)} /></time>}
        left={{ agent: d.agent, name: d.player, theirs: true, line: `${agentName(d.agent)}, ${T}`, dark: done && !d.won ? 0.72 : 0 }}
        right={{ agent: d.rivalAgent, name: d.rival, line: `${agentName(d.rivalAgent)}, ${foe}`, dark: done && d.won ? 0.72 : 0 }}
        guns={<div className="a-facefoot"><Guns a={d.won ? d.weapon : d.held} b={d.won ? d.rivalHeld : d.weapon} m={d.dist} w={W * 0.42} /></div>}
        track={
          <div className="a-story">
            <button className="a-play" aria-label={play.on ? "Pause" : "Play"} data-tip={`${play.on ? "Pause" : "Play"}|Space bar`} onClick={() => { if (first && !play.on) play.set(0); play.toggle(); }}>
              <svg viewBox="0 0 20 20">{play.on ? <path d="M4 2h4v16H4zM12 2h4v16h-4z" /> : <path d="M4 2l13 8-13 8z" />}</svg>
            </button>
            <div className="a-line" {...drag} data-tip="Drag through the fight">
              {casts.map((c, j) => <span key={j} className="a-used" style={{ left: X(c.t), color: c.own ? look.them : look.us }} data-tip={`${abilityName(c.a)}|${c.player} at ${clock(c.t, r.pt)}`}><AbilityIcon ability={c.a} size={22} color="currentColor" /></span>)}
              {kills.map((k) => { const own = k[2] < 5; return <span key={`${k[0]}${k[2]}`} className={cx("a-fell", k[0] > t && "a-later")} style={{ left: X(k[0]), borderColor: own ? look.them : look.us }} data-tip={`${r.pn[k[1]]} kills ${r.pn[k[2]]}|${clock(k[0], r.pt)}`}><Face agent={r.ag[k[2]]} w={36} h={36} head={0.66} /></span>; })}
              <i style={{ left: X(t) }} />
            </div>
            <p className="a-ends"><span>{clock(t0, r.pt)}</span><span>{clock(t0 + len, r.pt)}</span></p>
            <div className="a-tellall">
              {i >= 0 && row.length > 1 && <span>
                <button aria-label="Fight before" onClick={() => to(row[(i + row.length - 1) % row.length])}><svg viewBox="0 0 10 10"><path d="M7 1L3 5l4 4" /></svg></button>
                Fight {i + 1} of {row.length}
                <button aria-label="Next fight" onClick={() => to(row[(i + 1) % row.length])}><svg viewBox="0 0 10 10"><path d="M3 1l4 4-4 4" /></svg></button>
              </span>}
              <span>{M.roundName(r)}</span>
              <button className="a-link" onClick={() => go("MV", { round: r.id, t: t.toFixed(1) })}>Watch the whole round</button>
            </div>
          </div>
        }
      >
        <Fit className="a-close">
          {(w, h) => (
            <MapView w={w} h={h} label={`${d.callout} at ${clock(t, r.pt)}, where ${killer} kills ${victim} at ${clock(d.t, r.pt)}. ${stands(r, t, inside)}`} box={box} letters={0}>
              <Scene r={r} t={t} size={Math.max(12, box[2] / 32)} trails={5} util={6} />
            </MapView>
          )}
        </Fit>
      </Ring>
    </div>
  );
}

