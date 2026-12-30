"use client";

import { useEffect, useMemo, useState } from "react";
import { clock, count, day, gap, lower, median, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { ARMOR_NAME, CHOICE_NAME, HOW_NAME, HOW_SURE, SITUATIONS, type Choice, type EcoGame, type EcoRound, type Kit } from "../analysis/economy";
import { useFilm } from "../Film";
import { cx, Fit, useKeys, useKept, useSize } from "../ui/base";
import { Formation, MapView, useLook } from "../ui/map";
import { Armor, Gun } from "../ui/media";
import { around, BigGun, Block, cap, Face, Figure, fitBlocks, Hows, Letters, money, next, Of, useAside, useGunFit, useGunName, usePosts, useRounds, useSideOf, useStage, Walk } from "../kit";

type Room = "next" | "play" | "guns" | "match";
const ROOMS: { key: Room; name: string }[] = [
  { key: "next", name: "Next buy" },
  { key: "play", name: "How they play it" },
  { key: "guns", name: "The guns" },
  { key: "match", name: "One match" },
];
const DO: Record<Choice, string> = { full: "buy in full", force: "force", half: "buy half", save: "save", pistol: "play pistols" };
const held = (k: Kit) => k.gun || k.sidearm;

/** The money rounds that count: side and era from the frame, every map or only this one. */
function useMoney() {
  const { M, eco, side, filter, set, scope } = useFilm();
  const [where, setWhere] = useKept<"every" | "here">(scope, "ec.where", "every");
  const s = side === "att" ? 0 : 1;
  const base = useMemo(() => {
    const since = M.them.since ? M.them.games[M.them.since.from].date : null;
    const oppId = filter.opp === "all" ? null : (M.them.games[+filter.opp]?.oppId ?? null);
    return eco.pick({ map: where === "here" ? set.map : null, oppId }).filter((r) => !since || filter.era === "all" || (filter.era === "now" ? r.g.date >= since : r.g.date < since));
  }, [M, eco, filter.opp, filter.era, where, set.map]);
  const pool = useMemo(() => base.filter((r) => r.s === s), [base, s]);
  return { base, pool, s, where, setWhere, whose: useMemo(() => new Set(base.map((r) => r.g)).size, [base]) };
}
type Money = ReturnType<typeof useMoney>;

export function Economy() {
  const { eco, T } = useFilm();
  return eco.rounds.length ? <Money /> : <p className="a-nothing">The guns and credits of {T} have not been read from the match data yet.</p>;
}
function Money() {
  const { place, tune, mapName, scope } = useFilm();
  const [kept, keep] = useKept<Room>(scope, "ec.room", "next");
  const room = ROOMS.some((r) => r.key === place.params.room) ? (place.params.room as Room) : place.params.situation ? "next" : place.params.key ? "guns" : place.params.round ? "match" : kept;
  useEffect(() => void (room !== kept && keep(room)), [room, kept, keep]);
  const m = useMoney();
  return (
    <div className="a-ec">
      <div className="a-rooms">
        <Walk label="Rooms" value={room} onPick={(k) => tune({ room: k, round: undefined, situation: undefined, key: undefined })} items={ROOMS} />
        {room === "next" || room === "guns" ? (
          <Walk label="Which maps" value={m.where} onPick={m.setWhere} className="a-where" items={[{ key: "every", name: `Every map, ${m.where === "every" ? plural(m.whose, "match", "matches") : "whole season"}` }, { key: "here", name: `Only ${mapName}` }]} />
        ) : null}
      </div>
      {room === "next" ? <Next m={m} /> : room === "play" ? <PlayIt /> : room === "guns" ? <Wallof m={m} /> : <Facing />}
    </div>
  );
}

// ---- what just happened, and what they will hold

function headline(q: { n: number; by: { choice: Choice; n: number; share: number }[] }): string {
  const [a, b] = q.by;
  if (!a) return "";
  if (q.n < 8) return a.n === q.n ? `They ${DO[a.choice]} every time.` : `They ${DO[a.choice]} in ${a.n} of ${q.n}.`;
  if (a.share >= 0.9) return `They ${a.share === 1 ? "always" : "almost always"} ${DO[a.choice]}.`;
  if (a.share >= 0.65) return `They usually ${DO[a.choice]}.`;
  if (a.share > 0.55 || !b) return `Mostly they ${DO[a.choice]}.`;
  if (q.by.length === 2 || a.share + b.share > 0.9) return a.share <= 0.55 && a.share >= 0.45 ? `Half the time they ${DO[a.choice]}.` : `They ${DO[a.choice]} or ${DO[b.choice]}.`;
  return `Open. Most often they ${DO[a.choice]}.`;
}
const IDEA: Record<Choice, string> = {
  force: "Expect short-range guns. Hold long angles.", save: "Buy armor, keep your distance and give no gun away.", half: "Expect rifles without full utility. Take space early.", full: "Plan for a real round, with all of their utility.", pistol: "",
};

function Next({ m }: { m: Money }) {
  const { eco, side, place, tune, scope, M, mapName, go } = useFilm();
  const { show } = useStage();
  const { onMap } = useRounds();
  const gunName = useGunName();
  const fit = useGunFit();
  const [kept, keep] = useKept(scope, "ec.situation", "lostPistol");
  const S = SITUATIONS.find((x) => x.key === (place.params.situation ?? kept)) ?? SITUATIONS[0];
  useEffect(() => void (S.key !== kept && keep(S.key)), [S.key, kept, keep]);
  const q = useMemo(() => eco.next(m.pool, S), [eco, m.pool, S]);
  const [pick, setPick] = useState<Choice | null>(null);
  const c = q.by.find((x) => x.choice === pick) ?? q.top;
  const ref = useKeys((k) => {
    const i = SITUATIONS.indexOf(S);
    if (k === "ArrowDown" || k === "ArrowUp") return (setPick(null), tune({ situation: SITUATIONS[(i + (k === "ArrowDown" ? 1 : SITUATIONS.length - 1)) % SITUATIONS.length].key, room: "next" }), true);
    if ((k === "ArrowRight" || k === "ArrowLeft") && c) return (setPick(next(q.by, c, k === "ArrowRight" ? 1 : -1).choice), true);
  });
  const guns = useMemo(() => (c ? count(c.rs.flatMap((r) => r.own.filter((k): k is Kit => !!k)), held) : []), [c]);
  const total = guns.reduce((s, [, n]) => s + n, 0);
  const five = M.them.lineup.map((name) => {
    const own = (c?.rs ?? []).flatMap((r) => r.own.filter((k): k is Kit => k?.name === name));
    const [gun, n] = count(own, held)[0] ?? ["", 0];
    const armor = count(own, (k) => String(k.armor))[0];
    return { name, n: own.length, gun, k: n, armor: armor ? (+armor[0] as Kit["armor"]) : 0, left: median(own.map((k) => k.left)) };
  });
  const here = (c?.rs ?? []).map(onMap).filter((r): r is Round => !!r);
  const mix = M.mix(here);
  const known = useMemo(() => eco.predictable(m.pool), [eco, m.pool]);
  const back = useMemo(() => (S.key === "lostFull" ? eco.recovery(m.pool) : null), [eco, m.pool, S.key]);
  return (
    <div ref={ref} className="a-next">
      <div className="a-happened">
        <p className="a-soft">What just happened?</p>
        <Walk down label="What just happened" value={S.key} onPick={(k) => (setPick(null), tune({ situation: k, room: "next" }))} items={SITUATIONS.map((x) => ({ key: x.key, name: x.name }))} />
        {known.n >= 20 && (
          <p className="a-soft a-known" tabIndex={0} data-tip="Tested on matches left out of the count|Always naming their most common buy would be right that often too">
            The last result and their credits name the next buy in <b>{known.right} of {known.n}</b> rounds on {side === "att" ? "attack" : "defense"}. Always naming the same buy: {known.guess}.
          </p>
        )}
      </div>
      {!c ? (
        <div className="a-hero"><h1>That has not happened on {side === "att" ? "attack" : "defense"}{m.where === "here" ? ` on ${mapName}` : ""}.</h1></div>
      ) : (
        <div className="a-hero">
          <h1>{c === q.top ? headline(q) : `Otherwise they ${DO[c.choice]}.`}</h1>
          <div className="a-show" key={`${S.key}${c.choice}${side}`}>
            <Fit>{(w, h) => guns[0] && <BigGun gun={guns[0][0]} length={Math.min(fit(guns[0][0], w * 0.98, h), w * 1.24)} />}</Fit>
            <div>
              <button className="a-num" data-tip="Show the rounds" onClick={() => show({ title: `${S.after} they ${DO[c.choice]}`, line: `${c.n} of ${q.n} rounds on ${side === "att" ? "attack" : "defense"}`, eco: c.rs })}><Of k={c.n} n={q.n} /></button>
              <p className="a-claim">times they {DO[c.choice]}. They won {c.w} of the {c.n}.</p>
              <p className="a-claim a-soft">{guns.slice(0, 3).map(([g, n], i) => <span key={g}>{i ? ", " : ""}{n} {gunName(g)}</span>)} among {total} guns.</p>
            </div>
          </div>
          <ul className="a-five" aria-label="What each of the five carries">
            {five.map((p) => (
              <li key={p.name}>
                <button onClick={() => go("PS", { player: p.name, key: "guns" })} data-tip={p.n ? `${p.name}, ${ARMOR_NAME[p.armor].toLowerCase()} most often|About ${money(p.left ?? 0)} credits left after buying` : `${p.name}|Did not play in these rounds`}>
                  <span className="a-hung">{p.gun ? <Gun gun={p.gun} length={184} /> : null}</span>
                  <b>{p.name}</b>
                  <span className="a-small2">{p.n ? <><Armor kind={p.armor} size={14} color="currentColor" /> {gunName(p.gun)} {p.k} of {p.n}</> : "not in these rounds"}</span>
                </button>
              </li>
            ))}
          </ul>
          <Choices q={q} on={c.choice} onPick={setPick} />
          <div className="a-use">
            {here.length > 0 && (
              <p>
                <button className="a-link" onClick={() => show({ title: `${S.after} they ${DO[c.choice]}, on ${mapName}`, rs: here, t: 20 })}>Watch the {here.length} on {mapName}</button>
                {here.length >= 5 && mix.planted > 0 && <span className="a-soft"> {side === "att" ? "They planted" : "The plant was at"} {M.sites.filter((z) => mix.by[z]).sort((a, b) => mix.by[b] - mix.by[a]).map((z) => `${z} ${mix.by[z]}`).join(", ")} of {here.length}.</span>}
              </p>
            )}
            {back && back.n > 0 && <p className="a-soft">{back.straight} of {back.n} times the very next round is a full buy again.</p>}
            {IDEA[c.choice] && <p className="a-idea2"><span>Our idea</span> <b className="a-ours">{IDEA[c.choice]}</b></p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Every round of the situation as a block, grouped by what they bought. The groups are the buttons. */
function Choices({ q, on, onPick }: { q: ReturnType<ReturnType<typeof useFilm>["eco"]["next"]>; on: Choice; onPick: (c: Choice) => void }) {
  const { tune } = useFilm();
  const [ref, w] = useSize();
  const between = 28;
  const { size, rows } = fitBlocks(q.by.map((x) => x.n), Math.max(200, w - q.by.length * 24), 62, between);
  return (
    <div ref={ref} className="a-choices" style={{ gap: between }}>
      {w > 0 && q.by.map((x) => (
        <div key={x.choice} className={x.choice === on ? "a-on" : undefined}>
          <button onClick={() => onPick(x.choice)} aria-pressed={x.choice === on}><b>{CHOICE_NAME[x.choice]}</b> <span>{x.n}, won {x.w}</span></button>
          <div style={{ gridTemplateRows: `repeat(${rows}, ${size}px)`, gridAutoColumns: size }}>
            {[...x.rs].sort((a, b) => Number(b.w) - Number(a.w)).map((r) => (
              <Block key={r.id} won={r.w} size={size} dim={x.choice !== on} onClick={() => tune({ room: "match", round: r.id, situation: undefined })} tip={`${r.g.opp}, ${day(r.g.date)}, ${cap(r.g.map)}, round ${r.rn}|${CHOICE_NAME[r.choice]}, ${r.w ? "won" : "lost"}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---- how their play changes with the buy, on this map

const BUYS: { key: string; name: string; b: number[]; gun: string }[] = [
  { key: "full", name: "Full buy", b: [3], gun: "vandal" },
  { key: "less", name: "Half buy, force or save", b: [1, 2], gun: "stinger" },
  { key: "pistol", name: "Pistol round", b: [0], gun: "classic" },
];
function PlayIt() {
  const { pool, M, V, side, mapName, T, go, place, tune } = useFilm();
  const { show } = useStage();
  const { ecoOf } = useRounds();
  const gunName = useGunName();
  const look = useLook();
  const cols = useMemo(
    () =>
      BUYS.map((x) => {
        const rs = pool.filter((r) => x.b.includes(r.b));
        const guns = count(rs.flatMap((r) => ecoOf(r)?.own.filter((k): k is Kit => !!k) ?? []), held);
        const top = [...M.sites].map((z) => ({ z, n: rs.filter((r) => r.site === z).length })).sort((a, b) => b.n - a.n);
        return { ...x, rs, guns, top, planted: rs.filter((r) => r.site).length, w: rs.filter((r) => r.w).length, first: median(rs.map((r) => M.fight(r)?.t ?? null)), plant: median(rs.map((r) => r.pt)) };
      }),
    [pool, M], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [full, less] = cols;
  const aside = useAside();
  const posts = usePosts();
  /** room the five portraits take on the map */
  const stand = (rs: Round[], names: boolean) => (rs.length < 3 ? [] : V.formation(rs, 20, M.them.lineup, 0.2).flatMap((f) => (f.spots[0] ? [around(f.spots[0].u * 1000, f.spots[0].v * 1000, names ? 30 : 42, names ? 44 : 0)] : [])));
  const on = cols.find((c) => c.key === place.params.key) ?? full;
  const ref = useKeys((k) => {
    if (k === "ArrowRight" || k === "ArrowLeft") return (tune({ room: "play", key: next(cols, on, k === "ArrowRight" ? 1 : -1).key }), true);
  });
  const site = [...M.sites].map((z) => ({ z, a: full.rs.filter((r) => r.site === z).length, b: less.rs.filter((r) => r.site === z).length })).map((x) => ({ ...x, g: gap(x.a, full.rs.length, x.b, less.rs.length) })).filter((x) => x.g.clear).sort((a, b) => Math.abs(b.g.d) - Math.abs(a.g.d))[0];
  const wins = gap(full.w, full.rs.length, less.w, less.rs.length);
  const att = side === "att";
  const title =
    att && site ? `With less money they go ${site.z} ${site.g.d < 0 ? "more" : "less"} often.`
    : wins.clear ? `They win more ${wins.d > 0 ? "with a full buy" : "with less money"}.`
    : full.rs.length < 8 || less.rs.length < 8 ? `${plural(pool.length, "round")} on ${mapName}, by buy.`
    : "The buy changes little about where they go.";
  const line =
    att && site ? `Plants at ${site.z}: ${site.b} of ${less.rs.length} without a full buy, ${site.a} of ${full.rs.length} with one.`
    : wins.clear ? `They win ${full.w} of ${full.rs.length} with a full buy and ${less.w} of ${less.rs.length} with less.${att ? " No site stands out clearly." : ""}`
    : "No difference between the buys is clear in these rounds.";
  return (
    <div ref={ref} className="a-playit">
      <header>
        <h1>{title}</h1>
        <p>{line}</p>
      </header>
      <div className="a-three" style={{ gridTemplateColumns: cols.map((c) => (c === on ? "minmax(0, 2.7fr)" : "minmax(0, 1fr)")).join(" ") }}>
        {cols.map((c) => {
          const big = c === on;
          const pick = () => tune({ room: "play", key: c.key });
          const roams = big && c.rs.length >= 8 ? V.formation(c.rs, 20, M.them.lineup).filter((f) => !f.spots.length && f.n >= 8).map((f) => f.name) : [];
          const plants = c.top.filter((x) => x.n).map((x) => `${x.n} at ${x.z}`).join(", ");
          const says = `${c.name}, ${plural(c.rs.length, "round")}.${att && plants ? ` Plants: ${plants}.` : ""}${c.rs.length >= 3 ? ` Most often at ${clock(20)}: ${posts(c.rs, 20, M.them.lineup)}.` : ""}`;
          return (
            <section key={c.key} className={big ? "a-on" : undefined}>
              <div className="a-ground">
                <Fit>
                  {(w, h) => (
                    <MapView w={w} h={h} label={says} interactive={c.rs.length >= 3} letters={0} onPick={big ? undefined : pick} pickTip={() => `Show ${lower(c.name)} large`}>
                      {!att && <Letters move avoid={stand(c.rs, big)} />}
                      {c.rs.length >= 3 && <Formation rs={c.rs} t={20} names={M.them.lineup} r={big ? 25 : 36} labels={big} counts={false} />}
                      {att && c.top.map(({ z, n }) => {
                        const s = M.map.sites.find((q) => q.name === z)!;
                        const f = big ? 1 : 1.5;
                        const [x, y] = aside(s.u * 1000, s.v * 1000 - 14 * f, 36 * f, 52 * f, stand(c.rs, big), [40, 70, 100, 130]) ?? [s.u * 1000, s.v * 1000 - 14 * f];
                        return (
                          <g key={z} className="a-count" textAnchor="middle" fill={look.ink} stroke={look.halo} strokeWidth="12" paintOrder="stroke" pointerEvents="none">
                            {n > 0 ? <text x={x} y={y + 40 * f} fontSize={84 * f} fontWeight="900">{n}</text> : null}
                            <text x={x} y={y + (n > 0 ? -48 * f : 28 * f)} fontSize={36 * f} fontWeight="700" fill={look.label}>{z}</text>
                          </g>
                        );
                      })}
                    </MapView>
                  )}
                </Fit>
              </div>
              <div className="a-facts">
                <button aria-pressed={big} onClick={pick}>
                  {c.guns[0] && <Gun gun={c.guns[0][0]} length={big ? 290 : 150} title={`${gunName(c.guns[0][0])}|The gun they hold most in these rounds`} />}
                  <h2>{c.name}</h2>
                </button>
                {c.rs.length ? (
                  <>
                    <button className={big ? "a-num" : "a-link"} data-tip="Show the rounds" onClick={() => show({ title: `${c.name} on ${att ? "attack" : "defense"}`, rs: c.rs, t: 20 })}>{big ? <Of k={c.w} n={c.rs.length} /> : `Won ${c.w} of ${c.rs.length}`}</button>
                    {big && (
                      <>
                        <p>rounds won{c.first !== null ? `. First kill usually at ${clock(c.first)}` : ""}.</p>
                        <p className="a-soft">{c.plant !== null ? `Spike down in ${c.planted} of ${c.rs.length}, usually at ${clock(c.plant)}.` : "The spike never went down."}</p>
                        {roams.length > 0 && <p className="a-soft">{roams.join(" and ")} {roams.length > 1 ? "have" : "has"} no usual spot at 1:20.</p>}
                      </>
                    )}
                  </>
                ) : <p className="a-soft">No such round in this selection.</p>}
              </div>
            </section>
          );
        })}
      </div>
      <p className="a-soft a-foot">The portraits show where the five of {T} stand most often at 1:20{att ? ", the numbers how often they planted on a site" : ""}. <button className="a-link" onClick={() => go("MV")}>Watch rounds</button></p>
    </div>
  );
}

// ---- one gun, as large as the stage

function Wallof({ m }: { m: Money }) {
  const { place, tune, people, side, T, mapName } = useFilm();
  const { show } = useStage();
  const gunName = useGunName();
  const fit = useGunFit();
  const [box, W, H] = useSize();
  // a sidearm counts when it is all they have
  const all = useMemo(() => m.pool.flatMap((r) => r.own.filter((k): k is Kit => !!k).map((k) => ({ r, k }))), [m.pool]);
  const guns = useMemo(() => count(all, (x) => held(x.k)).filter(([g, n]) => g && g !== "melee" && n >= 3), [all]);
  const order = useMemo(() => {
    const rank = (g: string) => ["operator", "outlaw", "marshal", "vandal", "phantom", "warden", "guardian", "bulldog", "odin", "ares", "judge", "bucky", "spectre", "stinger", "sheriff", "ghost", "bandit", "frenzy", "shorty", "classic"].indexOf(g);
    return [...guns].sort((a, b) => rank(a[0]) - rank(b[0]));
  }, [guns]);
  const gun = order.some(([g]) => g === place.params.key) ? place.params.key! : order.some(([g]) => g === "operator") ? "operator" : (order[0]?.[0] ?? "");
  const ref = useKeys((k) => {
    const L = order.map(([g]) => g);
    if (k === "ArrowRight" || k === "ArrowLeft") return (tune({ room: "guns", key: next(L, gun, k === "ArrowRight" ? 1 : -1) }), true);
  });
  if (!gun) return <div ref={ref} className="a-guns"><h1>No recorded round fits these filters.</h1></div>;
  const own = all.filter((x) => held(x.k) === gun);
  const rounds = [...new Set(own.map((x) => x.r))];
  const won = rounds.filter((r) => r.w).length;
  const rest = m.pool.filter((r) => !rounds.includes(r));
  const restWon = rest.filter((r) => r.w).length;
  const who = count(own, (x) => x.k.name).slice(0, 4);
  const main = who[0];
  const agent = people.lineup.includes(main[0]) || people.roster.includes(main[0]) ? people.who(main[0]).agent : (count(own.filter((x) => x.k.name === main[0]), (x) => x.k.agent)[0]?.[0] ?? "");
  const sidearm = !own.some((x) => x.k.gun === gun);
  const bought = own.filter((x) => x.k.how === "bought" && x.k.had);
  const bank = median(bought.map((x) => x.k.had!.credits));
  const died = own.filter((x) => x.k.survived === false && x.r.next);
  const again = died.filter((x) => x.r.next!.own.some((k) => k?.gun === gun)).length;
  const kept = own.filter((x) => x.k.survived === true && x.r.next && !x.r.w);
  const keptOn = kept.filter((x) => x.r.next!.own.some((k) => k?.gun === gun && k.how !== "bought")).length;
  const clear = gap(won, rounds.length, restWon, rest.length);
  const name = gunName(gun);
  const share = main[1] / own.length;
  return (
    <div ref={ref} className="a-guns">
      <div ref={box} className="a-fill">
        {W > 10 && agent && (
          <div className="a-crowd"><Figure key={agent} className="a-step" agent={agent} x={W * 0.8} y={H * 0.2} size={H * 1.2} dark={0.12} /></div>
        )}
      </div>
      <h1 className="a-gunname">{name}</h1>
      <div className="a-gunstage">
        <Fit>{(w, h) => <BigGun key={gun} className="a-step" gun={gun} length={fit(gun, w, h)} />}</Fit>
      </div>
      <div className="a-gunfacts">
        <div>
          <button className="a-num" data-tip="Show the rounds" onClick={() => show({ title: `Rounds with ${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`, line: `${rounds.length} of ${m.pool.length} rounds on ${side === "att" ? "attack" : "defense"}${m.where === "here" ? `, ${mapName}` : ", every map"}`, eco: rounds })}><Of k={rounds.length} n={m.pool.length} /></button>
          <p className="a-claim">{side === "att" ? "attack" : "defense"} rounds. {T} won {won} of them{rest.length >= 8 ? `, and ${restWon} of the ${rest.length} without one` : ""}.{rest.length >= 8 && rounds.length >= 8 ? (clear.clear ? "" : " Too close to call that a difference.") : ""}</p>
        </div>
        <div>
          <h2>{share >= 0.6 ? `${main[0]} holds it` : who.length > 1 ? `${main[0]} and ${who[1][0]} share it` : main[0]}</h2>
          <ul className="a-rows">
            {who.map(([n, k]) => <li key={n}><button onClick={() => show({ title: `${n} with ${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}`, line: `${k} of ${own.length}`, eco: own.filter((x) => x.k.name === n).map((x) => x.r) })}><span>{n}</span><b>{k}</b></button></li>)}
          </ul>
        </div>
        <div>
          {!sidearm && <Hows list={own.map((x) => x.k.how)} />}
          <p className="a-note">
            {bank !== null && bought.length >= 5 && <>Bought with about {money(bank)} credits in hand. </>}
            {!sidearm && died.length >= 8 && <>After the holder dies, {T} have one again in the next round {again} of {died.length} times. </>}
            {!sidearm && kept.length >= 8 && <>Saved in a lost round, it comes back {keptOn} of {kept.length} times.</>}
            {sidearm && <>Counted when it is the only gun in hand.</>}
          </p>
        </div>
      </div>
      <div className="a-rack" role="group" aria-label="Guns">
        {order.map(([g, n]) => (
          <button key={g} aria-pressed={g === gun} onClick={() => tune({ room: "guns", key: g })} data-tip={`${gunName(g)}|In ${n} of ${all.length} hands`} aria-label={gunName(g)}>
            <Gun gun={g} length={Math.min(118, (W - 90) / (order.length + 1)) * (g === gun ? 1.75 : 1)} color="currentColor" />
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- one round, both teams, muzzle to muzzle

function Facing() {
  const { setMap, eco, place, tune, set, T, mapName, go, side } = useFilm();
  const { onMap } = useRounds();
  const [list, setList] = useState(false);
  const [box, , H] = useSize();
  const asked = useMemo(() => {
    const id = place.params.round;
    if (!id) return null;
    if (id.startsWith("e")) return eco.rounds.find((r) => r.id === id) ?? null;
    const r = set.E.M.byId(id);
    const g = r && set.E.M.them.games[r.g];
    return (g && eco.rounds.find((x) => x.g.gid === g.gid && x.rn === r.rn)) ?? null;
  }, [place.params.round, eco, set]);
  const e: EcoRound = asked ?? firstOf([...eco.games].reverse().find((g) => g.map === set.map) ?? eco.games[eco.games.length - 1], side === "att" ? 0 : 1);
  const at = (r: EcoRound) => tune({ room: "match", round: r.id });
  useSideOf(e.id, e.s, () => at(firstOf(e.g, side === "att" ? 0 : 1)));
  const ref = useKeys((k) => {
    const L = e.g.rounds;
    const i = L.indexOf(e);
    if (k === "Escape" && list) return (setList(false), true);
    if (k === "ArrowRight" && L[i + 1]) return (at(L[i + 1]), true);
    if (k === "ArrowLeft" && L[i - 1]) return (at(L[i - 1]), true);
    const G = eco.games;
    const g = G.indexOf(e.g);
    if (k === "ArrowDown" && G[g - 1]) return (at(firstOf(G[g - 1], e.s)), true);
    if (k === "ArrowUp" && G[g + 1]) return (at(firstOf(G[g + 1], e.s)), true);
  });
  const here = onMap(e);
  const why = !e.prev ? (e.rn > 24 ? "Overtime. The money starts over." : "A new half. The money starts over.") : e.prev.b === 0 ? `They ${e.prev.w ? "won" : "lost"} the pistol round and ${DO[e.choice]}.` : e.losses > 1 ? `${cap(["", "", "two", "three", "four", "five", "six", "seven", "eight"][e.losses] ?? String(e.losses))} losses in a row, and they ${DO[e.choice]}.` : `They ${e.prev.w ? "won" : "lost"} the last round and ${DO[e.choice]}.`;
  return (
    <div ref={ref} className="a-facing">
      <header>
        <Purse name={T} theirs score={e.sc[0]} choice={e.choice} value={e.value} other={e.foeValue} won={e.w} />
        <div className="a-mid">
          <h1>Round {e.rn}</h1>
          <p>{why}</p>
          <p className="a-soft">
            <button className="a-link" onClick={() => setList(true)}>{e.g.opp}, {day(e.g.date)}, {cap(e.g.map)}</button>
            {here ? <button className="a-link" onClick={() => go("MV", { round: here.id, t: "0.5" })}>Watch this round</button> : <button className="a-link" data-tip={`This round was not on ${mapName}|Loads ${cap(e.g.map)} on every page`} onClick={() => setMap(e.g.map)}>Load {cap(e.g.map)} to watch it</button>}
          </p>
        </div>
        <Purse name={e.g.opp} score={e.sc[1]} choice={e.foeChoice} value={e.foeValue} other={e.value} won={!e.w} />
      </header>
      <div ref={box} className="a-rows5">
        {H > 50 && [0, 1, 2, 3, 4].map((i) => (
          <div key={i}>
            <Hand k={e.own[i]} h={H / 5 - 1} home />
            <Hand k={e.foe[i]} h={H / 5 - 1} />
          </div>
        ))}
      </div>
      <Money24 rounds={e.g.rounds} on={e} onPick={at} />
      {list && <Matches now={e.g} close={() => setList(false)} onPick={(g) => (setList(false), at(firstOf(g, e.s)))} />}
    </div>
  );
}
/** The round after the pistol says most about their money. */
const firstOf = (g: EcoGame, s: 0 | 1): EcoRound => g.rounds.find((r) => r.s === s && r.prev) ?? g.rounds.find((r) => r.s === s) ?? g.rounds[0];

function Purse({ name, theirs, score, choice, value, other, won }: { name: string; theirs?: boolean; score: number; choice: Choice; value: number; other: number; won: boolean }) {
  return (
    <div className={cx("a-purse", theirs ? "a-theirs" : "a-others")}>
      <p><b>{name}</b> <span>{score}</span></p>
      <h2>{CHOICE_NAME[choice]}</h2>
      <i data-tip={`${money(value)} credits|Value of everything the five carry, the other side ${money(other)}`}><u style={{ width: `${Math.min(100, (value / 25000) * 100)}%` }} /></i>
      <p className="a-soft">{money(value)} in hand, {won ? "won the round" : "lost the round"}</p>
    </div>
  );
}
function Hand({ k, h, home }: { k: Kit | null; h: number; home?: boolean }) {
  const gunName = useGunName();
  const fit = useGunFit();
  if (!k) return <div className="a-hand"><p className="a-soft">Not recorded</p></div>;
  const gun = held(k);
  const how = k.gun ? k.how : null;
  const long = Math.min(310, (h - 6) * 3.8);
  return (
    <div className={cx("a-hand", home ? "a-home" : "a-guest", h < 72 && "a-short")}>
      <Face agent={k.agent ?? ""} w={74} h={Math.min(h, 100)} head={h < 72 ? 0.62 : 0.55} flip={!home} />
      <div className="a-purse2">
        <b>{k.name}</b>
        <span>{k.had ? `${money(k.had.credits)}, spent ${money(k.spent ?? 0)}` : `${money(k.left)} left`}</span>
        <span className="a-wear"><Armor kind={k.armor} size={17} color="currentColor" />{k.armor ? null : "no armor, "}{k.charges ? plural(k.charges, "ability", "abilities") + (h < 72 ? "" : " ready") : "no abilities"}</span>
      </div>
      <p className="a-label2"><b>{gunName(gun)}</b>{how ? <em className={HOW_SURE[how] === "recorded" ? "a-sure" : how === "unknown" ? "a-unsure a-none" : "a-unsure"}>{lower(HOW_NAME[how])}</em> : null}</p>
      <div className="a-barrel" style={{ width: long }}>
        {gun && <Gun gun={gun} length={Math.min(long, fit(gun, long, h - 6))} flip={home} title={`${gunName(gun)}${how ? `|${HOW_NAME[how]}${HOW_SURE[how] === "worked out" ? ", worked out from who had what" : ""}` : "|Sidearm, no other gun"}`} />}
      </div>
    </div>
  );
}

/** The match as one row: their equipment up, the other side's down. */
function Money24({ rounds, on, onPick }: { rounds: EcoRound[]; on: EcoRound; onPick: (r: EcoRound) => void }) {
  const { T } = useFilm();
  const n = Math.max(24, rounds[rounds.length - 1]?.rn ?? 24);
  return (
    <div className="a-money24">
      <div style={{ gridTemplateColumns: `repeat(12, 1fr) 18px repeat(${n - 12}, 1fr)` }}>
        {rounds.map((r) => (
          <button key={r.id} aria-pressed={r === on} onClick={() => onPick(r)} style={{ gridColumn: r.rn + (r.rn > 12 ? 1 : 0) }} aria-label={`Round ${r.rn}`} data-tip={`Round ${r.rn}, ${r.w ? "won" : "lost"}|${T} ${CHOICE_NAME[r.choice].toLowerCase()}, ${money(r.value)}. ${r.g.opp} ${CHOICE_NAME[r.foeChoice].toLowerCase()}, ${money(r.foeValue)}`}>
            <i className={cx("a-up", r.w && "a-won")}><u style={{ height: `${(r.value / 27000) * 100}%` }} /></i>
            <b>{r.rn}</b>
            <i className={cx("a-lo", !r.w && "a-won")}><u style={{ height: `${(r.foeValue / 27000) * 100}%` }} /></i>
          </button>
        ))}
      </div>
      <p className="a-soft">Up: what {T} carried. Down: what {on.g.opp} carried. Full color: won the round.</p>
    </div>
  );
}
function Matches({ now, close, onPick }: { now: EcoGame; close: () => void; onPick: (g: EcoGame) => void }) {
  const { eco, T } = useFilm();
  return (
    <section className="a-over a-pickround" aria-label="Pick a match">
      <button className="a-x" onClick={close}>Close</button>
      <h2>Every recorded match of {T}</h2>
      <div className="a-matches">
        {[...eco.games].reverse().map((g) => (
          <button key={g.i} aria-pressed={g === now} onClick={() => onPick(g)}>
            <b>{g.opp}</b> <span>{day(g.date)}, {cap(g.map)}</span> <em className={g.won ? "a-w" : undefined}>{g.score[0]}:{g.score[1]}</em>
          </button>
        ))}
      </div>
    </section>
  );
}

