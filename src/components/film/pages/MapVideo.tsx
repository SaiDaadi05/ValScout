"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { mapsPlayed } from "@/lib/filters";
import { clock, plural } from "@/lib/playcall/math";
import { abilityName, agentName } from "@/lib/playcall/names";
import type { Round } from "@/lib/playcall/model";
import { ARMOR_NAME, CHOICE_NAME, HOW_NAME, type EcoRound, type Kit } from "../analysis/economy";
import { useFilm, type FilmValue } from "../Film";
import { cx, Fit, useDrag, useKeys, useKept, usePlay, type Play } from "../ui/base";
import { isTheirs, MapView, RoundLayer, useLook } from "../ui/map";
import { AbilityIcon, Armor, Gun } from "../ui/media";
import { cap, Face, money, onControl, Scene, useGunName, usePlayed, useRounds, useSideOf, useStage, useStands, Walk, WORD } from "../kit";
import { Wall, WallKey } from "../Proof";

// ---- what happens in a round, in words

interface Stop {
  /** first second of it, the second it is named after, the last one */
  start: number;
  t: number;
  end: number;
  /** two or three words on the timeline */
  name: string;
  text: string;
  /** their chance before and after, 0 to 1 */
  from: number;
  to: number;
}
const RANK = { defuse: 6, plant: 5, turn: 4, fight: 3, switch: 2, hit: 1 } as const;

function useTelling() {
  const L = useFilm();
  const gunName = useGunName();
  return useMemo(() => {
    const { M, V, T } = L;
    const foeOf = (r: Round) => r.T.games[r.g].opp;
    const own = (r: Round) => (r.team === "them" ? T : L.U);
    const alive = (r: Round, t: number) => [0, 5].map((s) => 5 - r.K.filter((k) => k[0] <= t && k[2] >= s && k[2] < s + 5).length) as [number, number];
    const count = (r: Round, t: number) => {
      const [a, b] = alive(r, t);
      return `${a} against ${b}`;
    };
    const kill = (r: Round, i: number) => {
      const k = r.K[i];
      const gun = M.weapons[k[3]];
      return `${r.pn[k[1]]} kills ${r.pn[k[2]]}${gun && gun !== "melee" && L.set.art.guns[gun] ? ` with ${/^[aeiou]/i.test(gun) ? "an" : "a"} ${gunName(gun)}` : ""}.`;
    };
    const end = (r: Round) => {
      const [a, b] = alive(r, r.dur + 1);
      const winner = r.w ? own(r) : foeOf(r);
      const planted = r.pt !== null;
      const attWon = (r.s === 0) === !!r.w;
      const how = r.df !== null ? "The spike is defused." : (r.w ? b : a) === 0 ? "Nobody is left on the other side." : planted && attWon ? "The spike goes off." : !planted && !attWon ? "The time runs out." : "";
      return `${winner} win${/s$/.test(winner) ? "" : "s"} the round. ${how}`.trim();
    };
    /** Moments worth stopping at. Things within 2.5 s belong to one moment. */
    const stops = (r: Round): Stop[] => {
      const out: { t: number; end: number; L: ReturnType<typeof V.story> }[] = [];
      for (const s of V.story(r)) {
        const last = out[out.length - 1];
        if (last && s.t - last.end <= 2.5) {
          last.L.push(s);
          last.end = s.t;
        } else out.push({ t: s.t, end: s.t, L: [s] });
      }
      const att = r.s === 0 ? own(r) : foeOf(r);
      return out.map((g) => {
        const has = (k: string) => g.L.find((x) => x.k === k);
        const top = [...g.L].sort((a, b) => RANK[b.k] - RANK[a.k])[0];
        const name = has("defuse") ? "Defused" : has("plant") ? `Spike on ${r.site}` : has("fight") ? (has("turn") ? "First kill, biggest swing" : "First kill") : has("turn") ? "Biggest swing" : top.k === "hit" ? top.label.replace(" site", "") : "They switch";
        const parts: string[] = [];
        if (has("hit")) parts.push(`${att} ${/s$/.test(att) ? "have" : "has"} two on ${has("hit")!.label.replace("Two on ", "").replace(" site", "")} Site.`);
        if (has("switch")) parts.push(`${has("switch")!.label}.`);
        const ks = r.K.flatMap((k, i) => (k[0] >= g.t - 0.05 && k[0] <= g.end + 0.05 ? [i] : []));
        if (ks.length === 2 && r.K[ks[0]][1] === r.K[ks[1]][1]) parts.push(`${r.pn[r.K[ks[0]][1]]} kills ${r.pn[r.K[ks[0]][2]]} and ${r.pn[r.K[ks[1]][2]]}.`);
        else if (ks.length <= 2) for (const i of ks) parts.push(kill(r, i));
        else parts.push(`${WORD[ks.length] ?? ks.length} players fall within ${Math.max(1, Math.round(g.end - g.t))} s.`);
        if (has("plant")) parts.push(r.by === null ? `The spike is down on ${r.site}.` : `${r.pn[r.by]} plants ${r.site}.`);
        if (has("defuse")) parts.push("The spike is defused.");
        if (!has("defuse")) parts.push(`${count(r, g.end + 0.05)}.`);
        return { start: g.t, t: Math.min(top.t + 0.05, r.dur), end: g.end, name, text: parts.join(" "), from: M.chance(r, Math.max(0, g.t - 0.1)), to: M.chance(r, g.end + 0.1) };
      });
    };
    /** Where the attackers are, in one sentence. */
    const shape = (r: Round, t: number) => {
      const att = r.s === 0 ? own(r) : foeOf(r);
      const by = new Map<string, number>();
      for (const j of M.attackers(r)) {
        const z = M.zoneOf(r, t, j);
        if (z && M.aliveAt(r, j, t)) by.set(z, (by.get(z) ?? 0) + 1);
      }
      const say = [...by].sort((a, b) => b[1] - a[1]).map(([z, n]) => `${WORD[n].toLowerCase()} ${z === "Mid" ? "in Mid" : z === "Spawn" ? "at spawn" : `around ${z}`}`);
      return say.length ? `${att} ${/s$/.test(att) ? "have" : "has"} ${say.length > 1 ? `${say.slice(0, -1).join(", ")} and ${say[say.length - 1]}` : say[0]}.` : "";
    };
    /** The line under the map at any second. */
    const caption = (r: Round, t: number): string => {
      if (t >= r.dur - 0.3) return end(r);
      const i = r.K.findLastIndex((k) => k[0] <= t && t - k[0] < 3);
      if (r.df !== null && t >= r.df) return end(r);
      if (r.pt !== null && t >= r.pt && t - r.pt < 3) return `${r.by === null ? "The spike is down" : `${r.pn[r.by]} plants`}${r.by === null ? ` on ${r.site}` : ` ${r.site}`}. ${count(r, t)}.`;
      if (i >= 0) return `${kill(r, i)} ${count(r, t)}.`;
      if (r.pt !== null && t >= r.pt) return `Spike down on ${r.site} for ${plural(Math.round(t - r.pt), "second")}. ${count(r, t)}.`;
      return shape(r, t);
    };
    return { stops, caption, alive, foeOf, own, end };
  }, [L.M, L.V, L.T, L.U]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---- the page

/** Said in every view of a round here, because the name of the page could promise footage. */
const SOURCE = "Map replay from match data, not video";

const left = new Map<string, number>();
export interface Layers { names: boolean; trails: boolean; util: boolean; guess: boolean }
const ALL_LAYERS: Layers = { names: true, trails: true, util: true, guess: true };

/** The round the address asks for, or a well recorded one of the chosen side. */
function pickRound(L: FilmValue, kept: string | null): Round | null {
  const { M, V, place, pool, all } = L;
  const asked = place.params.round ? M.byId(place.params.round) : undefined;
  if (asked) return asked;
  const had = kept ? M.byId(kept) : undefined;
  if (had && pool.includes(had)) return had;
  const good = pool.filter((r) => r.b === 3 && r.o === 3 && r.pt !== null && r.K.length >= 6);
  return V.example(good.length ? good : pool) ?? all[0] ?? null;
}

export function MapVideo() {
  const L = useFilm();
  const [kept, keep] = useKept<string | null>(L.scope, "mv.round", null);
  const r = pickRound(L, kept);
  useEffect(() => {
    if (r && r.id !== kept) keep(r.id);
  }, [r, kept, keep]);
  useSideOf(r?.id ?? null, r?.s ?? null, () => (keep(null), L.tune({ round: undefined, t: undefined, vs: undefined, player: undefined })));
  if (!r)
    return (
      <div className="a-mv a-empty">
        <Filters />
        <p className="a-nothing">No recorded round fits these filters.</p>
      </div>
    );
  return <Broadcast key={`${r.id}|${L.place.params.t ?? ""}`} r={r} />;
}

/** Map, side and buy, always in sight. They decide which rounds can be picked. */
function Filters({ children }: { children?: ReactNode }) {
  const { them, set, setMap, side, setSide, filter, setFilter, pool, tune, T } = useFilm();
  const fresh = () => tune({ round: undefined, t: undefined, vs: undefined, player: undefined });
  return (
    <div className="a-filters">
      <label>
        Map
        <select value={set.map} onChange={(e) => (fresh(), setMap(e.target.value))} aria-label="Map">
          {mapsPlayed(them).map(([m, n]) => <option key={m} value={m}>{cap(m)}, {plural(n, "match", "matches")}</option>)}
        </select>
      </label>
      <Walk label="Side" value={side} onPick={setSide} items={[{ key: "att", name: `${T} attack` }, { key: "def", name: `${T} defend` }]} />
      <Walk label="Their buy" value={filter.buy} onPick={(buy) => (setFilter({ buy }), fresh())} items={[{ key: "all", name: "Any buy" }, { key: "full", name: "Full buy" }, { key: "half", name: "Half buy or less" }, { key: "pistol", name: "Pistol" }]} />
      <span className="a-soft">{plural(pool.length, "round")}</span>
      {children}
    </div>
  );
}

function Broadcast({ r }: { r: Round }) {
  const L = useFilm();
  const { M, tune, place, scope, go, V, toBoard } = L;
  const { quiet, setQuiet } = useStage();
  const tell = useTelling();
  const stands = useStands();
  const id = `${scope}|${r.id}|${place.params.t ?? ""}`;
  const start = left.get(id) ?? (place.params.t !== undefined ? Math.min(r.dur - 0.1, Math.max(0, +place.params.t || 0)) : 15);
  const play = usePlay(r.dur, Math.min(start, r.dur - 0.2), 2);
  useEffect(() => void left.set(id, play.t), [id, play.t]);
  const [layers, setLayers] = useKept<Layers>(scope, "mv.layers", ALL_LAYERS);
  const [who, setWho] = useState<number | null>(() => (place.params.player ? Math.max(-1, r.pn.indexOf(place.params.player)) : -1));
  const sel = who !== null && who >= 0 ? who : null;
  /** the wall of rounds is open, for this round or for the one next to it */
  const [list, setList] = useState<"this" | "other" | null>(null);
  const stops = useMemo(() => tell.stops(r), [tell, r]);
  const other = place.params.vs ? M.byId(place.params.vs) : undefined;
  const shot = usePlayed([r]);

  // jumping through the moments by itself: the clock of the round decides when the next one comes
  /* eslint-disable react-hooks/set-state-in-effect */
  const [tour, setTour] = useState<number | null>(null);
  const last = useRef(0);
  useEffect(() => {
    if (tour === null) return;
    const s = stops[tour];
    if (!s) return;
    if (play.t >= Math.min(r.dur - 0.1, s.end + 2.4)) {
      const n = stops[tour + 1];
      if (!n) {
        play.set(r.dur);
        setTour(null);
        play.stop();
      } else {
        if (n.start - 2.2 > play.t) play.set(n.start - 2.2);
        setTour(tour + 1);
      }
    } else if (!play.on && last.current !== tour) play.play();
    last.current = tour;
  }, [tour, play, stops, r.dur]);
  /* eslint-enable react-hooks/set-state-in-effect */
  const startTour = () => {
    if (tour !== null) return (setTour(null), play.stop());
    last.current = -1;
    play.set(Math.max(0, (stops[0]?.start ?? 0) - 2.2));
    play.setRate(1.5);
    setTour(0);
    play.play();
  };
  const seek = (t: number) => (setTour(null), play.set(t));
  const jump = (by: 1 | -1) => {
    const to = by > 0 ? stops.find((s) => s.t > play.t + 0.3)?.t ?? r.dur : [...stops].reverse().find((s) => s.t < play.t - 0.8)?.t ?? 0;
    seek(to);
  };
  const same = useMemo(() => r.T.r.filter((x) => x.g === r.g).sort((a, b) => a.rn - b.rn), [r]);
  const step = (by: number) => {
    const n = same[same.indexOf(r) + by];
    if (n) tune({ round: n.id, t: undefined, vs: undefined });
  };
  const ref = useKeys((k, e) => {
    if (k === "Escape" && list) return (setList(null), true);
    if (k === "Escape" && quiet) return (setQuiet(false), true);
    if (k === "Escape" && other) return (tune({ vs: undefined }), true);
    if (k === " " && !onControl(e)) return (setTour(null), play.toggle(), true);
    if (k === "ArrowRight") return (jump(1), true);
    if (k === "ArrowLeft") return (jump(-1), true);
    if (k === "ArrowDown") return (step(1), true);
    if (k === "ArrowUp") return (step(-1), true);
    if (k === "m" || k === "M") return (setQuiet(!quiet), true);
    if (k === "k" || k === "K") return (startTour(), true);
  });
  const stop = stops.findLast((s) => play.t >= s.start - 0.05 && play.t <= s.end + 3);
  const chance = M.chance(r, Math.min(play.t, r.dur));
  const g = r.T.games[r.g];
  const only = layers.guess ? undefined : (j: number) => (M.at(r, j, play.t)?.q ?? 0) < 2;
  const theirChance = Math.round((r.team === "them" ? chance : 1 - chance) * 100);
  const similar = useMemo(() => V.similar(r, L.pool.includes(r) ? L.pool : r.T.r, 6).map((x) => x.r), [V, r, L.pool]);

  const controls = (
    <div className="a-deck">
      <time>{clock(play.t, r.pt)}</time>
      <div>
        <button aria-label="Moment before" data-tip="Moment before|Left arrow" onClick={() => jump(-1)}><svg viewBox="0 0 20 20"><path d="M15 3v14L6 10zM4 3h2v14H4z" /></svg></button>
        <button className="a-play" aria-label={play.on ? "Pause" : "Play"} data-tip={`${play.on ? "Pause" : "Play"}|Space bar`} onClick={() => (setTour(null), play.toggle())}>
          <svg viewBox="0 0 20 20">{play.on ? <path d="M4 2h4v16H4zM12 2h4v16h-4z" /> : <path d="M4 2l13 8-13 8z" />}</svg>
        </button>
        <button aria-label="Next moment" data-tip="Next moment|Right arrow" onClick={() => jump(1)}><svg viewBox="0 0 20 20"><path d="M5 3v14l9-7zM14 3h2v14h-2z" /></svg></button>
        <button className="a-rate" data-tip="Speed" onClick={() => play.setRate(play.rate >= 4 ? 1 : play.rate >= 2 ? 4 : 2)}>{play.rate === 1.5 ? "1.5" : play.rate}x</button>
      </div>
    </div>
  );
  if (other)
    return (
      <div ref={ref} className="a-mv a-versus">
        <Versus r={r} q={other} play={play} seek={seek} similar={similar} layers={layers} pick={() => (setList("other"), play.stop())} />
        <footer className="a-bottom">
          {controls}
          <div className="a-tracks">
            <Track r={r} play={play} stops={stops} seek={seek} slim max={other.dur} />
            <Track r={other} play={play} stops={tell.stops(other)} seek={seek} slim max={r.dur} />
          </div>
        </footer>
        {list && <Rounds r={list === "other" ? other : r} other={list === "other"} close={() => setList(null)} />}
      </div>
    );
  return (
    <div ref={ref} className={cx("a-mv", quiet && "a-only")}>
      {!quiet && (
        <Filters>
          <span className="a-acts">
            <button className="a-link" onClick={() => (setList("other"), play.stop())} data-tip="Two rounds on one clock|Pick any recorded round to play next to this one">Compare with another round</button>
            <button className="a-link" onClick={() => toBoard({ name: M.roundName(r), round: { r, t: play.t } })} data-tip="Board|All ten players where they stand now, to move and draw on">Put it on the Board</button>
          </span>
        </Filters>
      )}
      {!quiet && <Team r={r} home t={play.t} sel={sel} onPick={(j) => setWho(sel === j ? null : j)} />}
      <section className="a-pitch">
        <div className="a-which">
          <button className="a-link" aria-expanded={!!list} onClick={() => (setList("this"), play.stop())} data-tip="Pick any recorded round">Round {r.rn}</button>
          <p>{g.opp}<br />{+g.date.slice(8)} {MONTH[+g.date.slice(5, 7) - 1]}</p>
          <div>
            <button onClick={() => step(-1)} disabled={same[0] === r} aria-label="Round before" data-tip="Round before|Up arrow"><svg viewBox="0 0 10 10"><path d="M7 1L3 5l4 4" /></svg></button>
            <button onClick={() => step(1)} disabled={same[same.length - 1] === r} aria-label="Round after" data-tip="Round after|Down arrow"><svg viewBox="0 0 10 10"><path d="M3 1l4 4-4 4" /></svg></button>
          </div>
        </div>
        <Fit>
          {(w, h) => (
            <MapView w={w} h={h} interactive label={`${M.roundName(r)} at ${clock(play.t, r.pt)}. ${stands(r, play.t, only)}`} box={shot} letters={0}>
              <Scene callouts={quiet} r={r} t={play.t} names={layers.names ? "all" : "none"} size={20} trails={sel !== null ? 100 : layers.trails ? 8 : 0} util={layers.util ? 9 : 0} selected={sel} focus={sel !== null} onSelect={(j) => setWho(j)} only={only} />
            </MapView>
          )}
        </Fit>
        <p className="a-source">{SOURCE}</p>
      </section>
      {!quiet && <Team r={r} t={play.t} sel={sel} onPick={(j) => setWho(sel === j ? null : j)} />}
      <footer className="a-bottom">
        {controls}
        <div className="a-tracks">
          <Track r={r} play={play} stops={stops} seek={seek} slim={quiet} sel={sel} />
          <div className="a-say">
            <p key={stop?.name ?? "now"} className={stop ? "a-on" : undefined}>{stop ? stop.text : tell.caption(r, play.t)}</p>
            <span tabIndex={0} data-tip="An estimate|From the time, players alive, the spike and the gap between both buys. Fitted on recorded pro rounds.">{L.T} win chance {theirChance}%, estimated</span>
          </div>
          <div className="a-tools">
            <button className="a-key" aria-pressed={tour !== null} onClick={startTour} data-tip="Jumps from one key moment to the next|K">{tour !== null ? `Moment ${tour + 1} of ${stops.length}. Stop` : "Play the key moments"}</button>
            <span role="group" aria-label="Show on the map">
              {([["names", "Names"], ["trails", "Trails"], ["util", "Abilities"], ["guess", "Estimated places"]] as [keyof Layers, string][]).map(([k, name]) => (
                <button key={k} aria-pressed={layers[k]} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>{name}</button>
              ))}
            </span>
            <span>
              {!quiet && similar.length > 0 && <button onClick={() => tune({ vs: (similar.find((x) => x.site !== r.site || x.w !== r.w) ?? similar[0]).id })}>Set a similar round beside it</button>}
              {!quiet && r.team === "them" && <button onClick={() => go("PS", { player: r.pn[sel !== null && sel < 5 ? sel : (r.by !== null && r.by < 5 ? r.by : 0)] })}>Meet {r.pn[sel !== null && sel < 5 ? sel : r.by !== null && r.by < 5 ? r.by : 0]}</button>}
              <button onClick={() => setQuiet(!quiet)} data-tip="M">{quiet ? "Bring the teams back" : "Map only"}</button>
            </span>
          </div>
        </div>
      </footer>
      {list && <Rounds r={r} other={list === "other"} close={() => setList(null)} />}
    </div>
  );
}
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---- the two teams at the edges of the picture

function Team({ r, home, t, sel, onPick }: { r: Round; home?: boolean; t: number; sel: number | null; onPick: (j: number) => void }) {
  const { T, U } = useFilm();
  const { ecoOf } = useRounds();
  const gunName = useGunName();
  const e: EcoRound | null = useMemo(() => ecoOf(r), [r]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = home ? 0 : 5;
  const theirs = isTheirs(r, first);
  const name = home ? (r.team === "them" ? T : U) : r.T.games[r.g].opp;
  const kits = home ? e?.own : e?.foe;
  const won = home ? r.w : 1 - r.w;
  const attack = (r.s === 0) === !!home;
  const alive = 5 - r.K.filter((k) => k[0] <= t && k[2] >= first && k[2] < first + 5).length;
  const over = t >= r.dur - 0.3;
  return (
    <aside className={cx("a-squad", theirs ? "a-theirs" : "a-others", !home && "a-away")} aria-label={name}>
      <header>
        <b>{r.sc[home ? 0 : 1]}</b>
        <div>
          <h2>{name}</h2>
          <p>{over ? (won ? "Won the round" : "Lost the round") : `${attack ? "Attack" : "Defense"}, ${e ? CHOICE_NAME[home ? e.choice : e.foeChoice].toLowerCase() : "buy not recorded"}`}</p>
        </div>
      </header>
      <ol aria-label={`${alive} alive`}>
        {[0, 1, 2, 3, 4].map((i) => {
          const j = first + i;
          const k: Kit | null | undefined = kits?.find((x) => x?.name === r.pn[j]);
          const dead = r.K.find((x) => x[2] === j && x[0] <= t);
          const hot = r.K.some((x) => x[1] === j && x[0] <= t && t - x[0] < 1.6);
          const gun = k ? k.gun || k.sidearm : "";
          return (
            <li key={j}>
              <button
                className={cx("a-man", dead && "a-out", hot && "a-hot", sel === j && "a-on")} aria-pressed={sel === j} onClick={() => onPick(j)}
                data-tip={k ? `${gunName(gun)}, ${ARMOR_NAME[k.armor].toLowerCase()}|When the barriers dropped. ${k.how ? `${HOW_NAME[k.how]}. ` : ""}${plural(k.charges, "ability charge")} ready, ${money(k.left)} credits left` : `${agentName(r.ag[j])}|Equipment not recorded`}
              >
                <Face agent={r.ag[j]} w={58} h={74} head={0.5} flip={!home} dark={!!dead} />
                <span className="a-who">
                  <b>{r.pn[j]}</b>
                  {dead ? <em>out {clock(dead[0], r.pt)}</em> : k && <em><Armor kind={k.armor} size={15} color="currentColor" />{money(k.left)}</em>}
                </span>
                <span className="a-what">{k && gun ? <Gun gun={gun} length={138} color={dead ? "#4a4844" : "#e4e1da"} flip={home} /> : <i>not recorded</i>}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

// ---- the round from left to right

/** Moves marks apart until none cover each other, keeping their order. */
function spread(xs: number[], widths: number[], max: number, space = 6): number[] {
  const out = [...xs];
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  let edge = 0;
  for (const i of order) {
    out[i] = Math.max(out[i], edge + widths[i] / 2);
    edge = out[i] + widths[i] / 2 + space;
  }
  edge = max;
  for (const i of [...order].reverse()) {
    out[i] = Math.min(out[i], edge - widths[i] / 2);
    edge = out[i] - widths[i] / 2 - space;
  }
  return out;
}

function Track({ r, play, stops, seek, slim, max, sel }: { r: Round; play: Play; stops: Stop[]; seek: (t: number) => void; slim?: boolean; max?: number; sel?: number | null }) {
  return (
    <div className={cx("a-track", slim && "a-slim")}>
      <Fit>{(w, h) => <TrackBody r={r} play={play} stops={stops} seek={seek} w={w} h={h} slim={slim} sel={sel ?? null} max={Math.max(max ?? 0, r.dur)} />}</Fit>
    </div>
  );
}
function TrackBody({ r, play, stops, seek, w, h, slim, max, sel }: { r: Round; play: Play; stops: Stop[]; seek: (t: number) => void; w: number; h: number; slim?: boolean; max: number; sel: number | null }) {
  const { M } = useFilm();
  const look = useLook();
  const drag = useDrag((x) => seek(x * max));
  const X = (t: number) => (Math.min(t, max) / max) * w;
  const top = slim ? 0 : 23;
  const low = slim ? 0 : 19;
  const H = h - top - low;
  const midY = H / 2;
  const theirs = (c: number) => (r.team === "them" ? c : 1 - c);
  const line = useMemo(() => {
    const p: [number, number][] = [];
    for (let t = 0; t <= r.dur; t += 0.25) p.push([t, theirs(M.chance(r, t))]);
    p.push([r.dur, r.w === 1 === (r.team === "them") ? 1 : 0]);
    return p;
  }, [M, r]); // eslint-disable-line react-hooks/exhaustive-deps
  const Y = (c: number) => H - c * H;
  const d = line.map(([t, c], i) => `${i ? "L" : "M"}${X(t).toFixed(1)} ${Y(c).toFixed(1)}`).join("");
  const size = slim ? 22 : Math.min(28, H * 0.38);
  const lane = (up: boolean) => {
    const L = r.K.filter((k) => isTheirs(r, k[1]) === up);
    const at = spread(L.map((k) => X(k[0])), L.map(() => size), w, 3);
    return L.map((k, i) => ({ k, x: at[i], up }));
  };
  const marks = [...lane(true), ...lane(false)];
  const names = spread(stops.map((s) => X(s.t)), stops.map((s) => s.name.length * 6.9 + 6), w, 12);
  const ticks = Array.from({ length: Math.floor(max / 10) }, (_, i) => (i + 1) * 10).filter((t) => X(t) < w - 36);
  const now = Math.min(play.t, max);
  return (
    <div className="a-trackin" style={{ width: w, height: h }}>
      {!slim && stops.map((s, i) => (
        <button key={i} className={cx("a-stop", play.t >= s.start - 0.05 && play.t <= s.end + 3 && "a-on")} style={{ left: names[i] }} onClick={() => seek(s.t)} data-tip={`${clock(s.t, r.pt)}|${s.text}`}>{s.name}</button>
      ))}
      <div className="a-graph" style={{ top, height: H }} {...drag} role="slider" tabIndex={0} aria-label="Time in the round" aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(now)}>
        <svg width={w} height={H}>
          <clipPath id={`up${r.id}`}><rect width={w} height={midY} /></clipPath>
          <clipPath id={`lo${r.id}`}><rect y={midY} width={w} height={midY} /></clipPath>
          <rect width={X(r.dur)} height={H} fill="#141415" />
          <path d={`${d}L${X(r.dur)} ${midY}L0 ${midY}Z`} fill={look.them} opacity=".3" clipPath={`url(#up${r.id})`} />
          <path d={`${d}L${X(r.dur)} ${midY}L0 ${midY}Z`} fill={look.us} opacity=".28" clipPath={`url(#lo${r.id})`} />
          <line x2={X(r.dur)} y1={midY} y2={midY} stroke="#4c4a46" />
          <path d={d} fill="none" stroke={look.ink} strokeWidth="1.6" opacity=".85" />
          {!slim && stops.map((s, i) => <path key={i} d={`M${names[i]} 0L${X(s.t)} 7V${H}`} fill="none" stroke={look.ink} opacity=".28" />)}
          {r.pt !== null && <path d={`M${X(r.pt)} 0V${H}`} stroke={look.ink} strokeWidth="2" strokeDasharray="3 3" />}
        </svg>
        {marks.map(({ k, x, up }) => (
          <span key={`${k[0]}${k[2]}`} className={cx("a-fell", k[0] > play.t && "a-later")} style={{ left: x - size / 2, [up ? "top" : "bottom"]: 2, borderColor: up ? look.us : look.them }} data-tip={`${r.pn[k[1]]} kills ${r.pn[k[2]]}|${clock(k[0], r.pt)}`}>
            <Face agent={r.ag[k[2]]} w={size - 4} h={size - 4} head={0.66} />
          </span>
        ))}
        {sel !== null && r.C.filter((c) => c[1] === sel && c[0] >= 0 && c[0] <= max).map((c, i) => (
          <span key={i} className="a-used" style={{ left: X(c[0]), color: isTheirs(r, sel) ? look.them : look.us }} data-tip={`${abilityName(M.abilityOf(c))}|${r.pn[sel]}, ${clock(c[0], r.pt)}`}><AbilityIcon ability={M.abilityOf(c)} size={19} color="currentColor" /></span>
        ))}
        <i className="a-now" style={{ left: X(now) }} />
      </div>
      {!slim && ticks.map((t) => <span key={t} className="a-tick" style={{ left: X(t) }}>{r.pt !== null && t > r.pt ? `+${Math.round(t - r.pt)} s` : clock(t)}</span>)}
    </div>
  );
}

// ---- every recorded round, without leaving

function Rounds({ r, other, close }: { r: Round; other?: boolean; close: () => void }) {
  const { all, att, def, T, tune, M } = useFilm();
  const stands = useStands();
  const [look, setLook] = useState<Round>(r);
  const [shown, setShown] = useState<"both" | "att" | "def">("both");
  const rs = shown === "both" ? all : shown === "att" ? att : def;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  const pick = (x: Round) => {
    close();
    if (x.id !== r.id) tune(other ? { vs: x.id } : { round: x.id, t: undefined, vs: undefined });
  };
  return (
    <section className="a-over a-proof a-pickround" aria-label="Pick a round" ref={box} tabIndex={-1}>
      <button className="a-x" onClick={close}>Close</button>
      <div className="a-prooftext">
        <h2>{other ? "Pick the round to put next to it" : "Every recorded round"}</h2>
        <WallKey T={T} on="The round you are watching" />
        <div className="a-walk a-down" role="group" aria-label="Side">
          {([["both", `Both sides, ${all.length}`], ["att", `They attack, ${att.length}`], ["def", `They defend, ${def.length}`]] as const).map(([k, n]) => <button key={k} aria-pressed={shown === k} onClick={() => setShown(k)}>{n}</button>)}
        </div>
        <button className="a-look" onClick={() => pick(look)} data-tip={other ? "Compare with this round" : "Watch this round"}>
          <Fit>{(w, h) => <MapView w={w} h={h} label={stands(look, Math.min(20, look.dur))}><RoundLayer r={look} t={Math.min(20, look.dur)} names="none" size={24} trails={20} /></MapView>}</Fit>
          <span><b>{M.roundName(look)}</b> at 1:20, {look.w ? "won" : "lost"}</span>
        </button>
      </div>
      <div className="a-prooflist">
        <Wall rs={rs} chosen={r.id} onLook={setLook} onPick={pick} />
      </div>
    </section>
  );
}

// ---- two rounds on one clock

function Versus({ r, q, play, seek, similar, layers, pick }: { r: Round; q: Round; play: Play; seek: (t: number) => void; similar: Round[]; layers: Layers; pick: () => void }) {
  const { M, tune, T } = useFilm();
  const stands = useStands();
  const zones = useMemo(() => [...new Set(M.map.reg)], [M]);
  /** first moment from which two or more attackers stand around another part of the map, for 5 s at least */
  const part = useMemo(() => {
    const off = (t: number) => zones.reduce((s, z) => s + Math.abs(M.near(r, t, z) - M.near(q, t, z)), 0) / 2;
    for (let t = 5; t < Math.min(r.pt ?? r.dur, q.pt ?? q.dur) - 2.5; t += 2.5) if (off(t) >= 2 && off(t + 2.5) >= 2) return t;
    return null;
  }, [M, r, q, zones]);
  const end = (x: Round) => `${x.site ? `${x.s === 0 ? "" : "Plant at "}${x.site}` : "No plant"}, ${x.w ? "won" : "lost"}`;
  const list = [q, ...similar.filter((x) => x !== q)].slice(0, 6);
  const shot = usePlayed([r, q]);
  const picture = (x: Round) => (
    <section className="a-pitch">
      <header><h2>{end(x)}</h2><p>{M.roundName(x)}</p></header>
      <Fit>
        {(w, h) => (
          <MapView w={w} h={h} label={`${M.roundName(x)} at ${clock(Math.min(play.t, x.dur), x.pt)}. ${stands(x, Math.min(play.t, x.dur))}`} box={shot} letters={0}>
            {play.t <= x.dur ? <Scene r={x} t={play.t} names={layers.names ? "theirs" : "none"} size={21} trails={layers.trails ? 10 : 0} util={layers.util ? 9 : 0} /> : <Scene r={x} t={x.dur} names="none" size={21} trails={0} util={0} />}
          </MapView>
        )}
      </Fit>
    </section>
  );
  return (
    <>
      {picture(r)}
      {picture(q)}
      <aside className="a-alike">
        <p className="a-soft">{SOURCE}</p>
        <h2>{part === null ? "They never part clearly" : `They part at about ${clock(part)}`}</h2>
        <p className="a-soft">{part === null ? "At no time do two or more attackers stand around different places before the first plant." : `From there two or more attackers are around another part of the map. What made ${r.s === 0 ? T : "the attackers"} choose is not in the records.`}</p>
        {part !== null && <button className="a-link" onClick={() => seek(part)}>Go to {clock(part)}</button>}
        <h3>Rounds that start most alike</h3>
        <ul>
          {list.map((x) => <li key={x.id}><button aria-pressed={x === q} onClick={() => tune({ vs: x.id })}><b>{M.roundTag(x)}</b> {end(x)}</button></li>)}
        </ul>
        <button className="a-link" onClick={pick}>Pick any other round</button>
        <button className="a-link" onClick={() => tune({ vs: undefined })}>Back to one round</button>
      </aside>
    </>
  );
}
