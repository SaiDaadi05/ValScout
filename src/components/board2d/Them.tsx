"use client";

import { memo, useMemo, type ReactNode } from "react";
import { useIcons } from "@/lib/icons";
import { calloutAt } from "@/lib/plan/maps";
import { type P, dist } from "@/lib/plan/geo";
import { fromPx, nameSides, spread, toPx, widthOf } from "@/lib/plan/labels";
import { type First, type Usual, crowdAt, endings, firstFights, helpAfter, hitsOn, other, putUsual, sideOf, spotsAt, usedAt, usualAt } from "@/lib/plan/scout";
import type { Plan } from "@/lib/plan/types";
import type { RoundFilter } from "@/lib/playcall/engine";
import { HEAT } from "@/lib/playcall/heat";
import { day, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { abilityName, agentName } from "@/lib/playcall/names";
import { DEEP, OPP } from "../playcall/colors";
import { Pick as Choose, cx } from "../playcall/kit";
import { useFrame } from "../playcall/PlaycallContext";
import { type Scout, desk } from "./desk";
import { Face } from "./Kit";
import { NS, floorClip, pin } from "./MapArt";
import { Arrow, GOLD, Token, UtilIcon } from "./marks";
import { useStore } from "./store";
import { Switch } from "./Top";

/** Scouting moves in steps, so it isn't worked out again on every frame of a playing clock. */
const STEP = 2.5;
/** Seconds around the clock in which utility counts as "now". */
const AROUND = 5;
const EMPTY: Round[] = [];

/** What the opponent does on this side of the map at the second on the clock. Null without match data for this map. */
export function useThem(on: boolean) {
  const { engine, map, filter } = useFrame();
  const doc = useStore(desk.doc, (d) => d);
  const v = useStore(desk.scout, (s) => s);
  const t = useStore(desk.clock, (c) => Math.max(0, Math.round(c.t / STEP) * STEP));
  const m = doc?.map === map ? doc?.m : undefined;
  const side = doc ? sideOf(other(doc.hist.now.us)) : 0;
  const rs = useMemo(() => {
    if (!engine || !on) return EMPTY;
    return engine.pool("them", side, filter).filter((r) => v.won === "all" || !!r.w === (v.won === "won"));
  }, [engine, side, filter, v.won, on]);
  const names = engine?.M.them.lineup;
  const usual = useMemo(() => (on && engine && m && names ? usualAt(engine.M, m, rs, t, names) : []), [engine, m, rs, t, names, on]);
  return on && engine && m ? { engine, M: engine.M, m, rs, t, usual, side, v } : null;
}
export type Them = NonNullable<ReturnType<typeof useThem>>;

/** Heat on the floor. It starts as a dark red, so rose never turns purple over the blue. */
const Heat = memo(function Heat({ g, clip, opacity }: { g: Float32Array; clip: string; opacity: number }) {
  const src = useMemo(() => {
    const S = 400;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const x = c.getContext("2d")!;
    const im = x.createImageData(S, S);
    let max = 0;
    for (const q of g) max = Math.max(max, q);
    max ||= 1;
    const [low, high] = [[64, 20, 27], [251, 113, 133]];
    for (let py = 0; py < S; py++) {
      const fy = Math.min(HEAT - 1.01, Math.max(0, (py * HEAT) / S - 0.5));
      const y0 = Math.floor(fy);
      const q = fy - y0;
      for (let px = 0; px < S; px++) {
        const fx = Math.min(HEAT - 1.01, Math.max(0, (px * HEAT) / S - 0.5));
        const x0 = Math.floor(fx);
        const a = fx - x0;
        const i = y0 * HEAT + x0;
        const val = ((g[i] * (1 - a) + g[i + 1] * a) * (1 - q) + (g[i + HEAT] * (1 - a) + g[i + HEAT + 1] * a) * q) / max;
        const t = val ** 0.55;
        if (t < 0.1) continue;
        const d = Math.min(1, t / 0.72) ** 1.3;
        const w = Math.max(0, t - 0.72) * 1.6;
        const o = (py * S + px) * 4;
        for (let k = 0; k < 3; k++) {
          const c0 = low[k] + (high[k] - low[k]) * d;
          im.data[o + k] = c0 + (255 - c0) * w;
        }
        im.data[o + 3] = Math.min(1, (t - 0.1) * 2.1) * 240;
      }
    }
    x.putImageData(im, 0, 0);
    return c.toDataURL();
  }, [g]);
  return (
    <g clipPath={`url(#${clip})`} pointerEvents="none">
      <image href={src} width={1000} height={1000} opacity={opacity} preserveAspectRatio="none" />
    </g>
  );
});

/** Drawn between the floor and the walls. */
export function ThemUnder({ s }: { s: Them }) {
  const { M, rs, t, v, engine, m } = s;
  const heat = useMemo(() => (v.heat ? engine.H.density(spotsAt(M, rs, t, v.who)) : null), [engine, M, rs, t, v.heat, v.who]);
  return heat && <Heat g={heat} clip={floorClip(m.key)} opacity={v.used || v.first || v.moves ? 0.45 : 0.8} />;
}

/** Drawn over the walls: usual spots, utility, first kills, plants, movement. */
export function ThemOver({ s, zoom, turn, faint }: { s: Them; zoom: number; turn: number; faint?: boolean }) {
  const { M, m, rs, t, v, engine, usual } = s;
  const icons = useIcons();
  const { open } = useFrame();
  const k = 1 / zoom;
  const used = useMemo(() => {
    if (!v.used || faint) return [];
    const list = usedAt(M, m, rs, Math.max(0, t - AROUND), t + AROUND, v.who).filter((x) => x.rs.length > 1);
    // the most common ones, each with room of its own
    const out: typeof list = [];
    for (const x of list) if (out.length < 10 && !out.some((y) => Math.hypot(x.u - y.u, x.v - y.v) * 1000 < 22 * k)) out.push(x);
    return out;
  }, [M, m, rs, t, v.used, v.who, faint, k]);
  const first = useMemo((): First[] => (v.first && !faint ? firstFights(M, m, rs).filter((f) => !v.who || f.r.pn[f.own] === v.who) : []), [M, m, rs, v.first, v.who, faint]);
  const arrows = useMemo(() => {
    if (!v.moves || faint) return [];
    const who = v.who ? (r: Round) => [0, 1, 2, 3, 4].filter((j) => r.pn[j] === v.who) : [0, 1, 2, 3, 4];
    const hits = v.site && s.side === 1 ? new Map(hitsOn(M, rs, v.site).map((h) => [h.r, h.t])) : null;
    const list = hits ? [...hits.keys()] : rs.filter((r) => r.dur > t + 10);
    const from = (r: Round) => hits?.get(r) ?? t;
    return engine.V.arrows(engine.V.flow(list, from, (r) => from(r) + 15, who).steps, 0.25, 6);
  }, [engine, M, rs, t, v.moves, v.who, v.site, s.side, faint]);
  const men = v.spots ? usual.filter((u) => !v.who || u.name === v.who) : [];
  // players who share a spot stand side by side, tied to where it really is
  const true1 = [...men, ...used].map((u): P => [u.u * 1000, u.v * 1000]);
  const size = [...men.map(() => 17), ...used.map((x) => 13 + 6 * Math.sqrt(x.rs.length / (rs.length || 1)))];
  const px = spread(true1.map((p) => toPx(p, k, turn)), size);
  const at = px.map((p) => fromPx(p, k, turn));
  const sides = nameSides(
    men.map((u, i) => ({ p: px[i], w: widthOf(`${u.name} ${u.rs.length} of ${u.of.length}`), r: 15, must: men.length === 1 })),
    px.slice(men.length).map(([x, y]) => ({ x: x - 22, y: y - 12, w: 44, h: 38 })),
  );
  const see = (title: string, list: Round[], hit?: (r: Round) => boolean, at: number | ((r: Round) => number | null) = t) => () => open({ title, rs: list, hit, t: at });
  return (
    <g data-ui="" className="b2-them">
      {arrows.map((a, i) => (
        <g key={i} pointerEvents="none">
          <Arrow pts={a.line.map(([x, y]): P => [x * 1000, y * 1000])} color={OPP} w={2 + 5 * a.weight} smooth />
        </g>
      ))}
      {v.plants &&
        !faint &&
        rs.map((r) =>
          r.puv && r.pt !== null ? (
            <g key={`p${r.id}`} style={pin([r.puv[0] * 1000, r.puv[1] * 1000])} onClick={see(`Plants on ${r.site}`, rs.filter((x) => x.site === r.site), undefined, (x) => x.pt)}>
              <path d="M0-7L4.2-2L2.5 6.5h-5L-4.2-2Z" fill={GOLD} stroke={DEEP} strokeWidth={1.3} />
              <title>{`${M.roundName(r)}, ${r.site}`}</title>
            </g>
          ) : null,
        )}
      {first.map((f) => (
        <g key={`f${f.r.id}`} style={pin([f.own2[0] * 1000, f.own2[1] * 1000])} onClick={see(`First kill around ${f.callout2}`, first.filter((x) => x.callout2 === f.callout2).map((x) => x.r), (r) => !!M.fight(r)?.won, (r) => M.fight(r)?.t ?? null)}>
          <circle r={5} fill={f.won ? OPP : DEEP} stroke={f.won ? DEEP : OPP} strokeWidth={1.8} />
          <title>{`${f.r.pn[f.own]} ${f.won ? "gets" : "gives up"} the first kill, ${M.roundName(f.r)}`}</title>
        </g>
      ))}
      {true1.map((p, i) =>
        dist(p, at[i]) > 4 * k ? (
          <g key={`q${i}`} pointerEvents="none">
            <path d={`M${p}L${at[i]}`} stroke={OPP} strokeWidth={1.3} style={NS} />
            <circle r={2.6} fill={OPP} stroke={DEEP} strokeWidth={0.8} style={pin(p)} />
          </g>
        ) : null,
      )}
      {used.map((x, i) => (
        <g key={x.key} onClick={see(`${abilityName(x.a)} from ${x.callout}`, x.rs, undefined, (r) => x.items.find((c) => c.r === r)?.t ?? null)}>
          <UtilIcon x={at[men.length + i][0]} y={at[men.length + i][1]} src={icons.ability(x.a)?.src ?? null} color={OPP} r={9 + 6 * Math.sqrt(x.rs.length / (rs.length || 1))} tag={`${x.rs.length} of ${rs.length}`} />
          <title>{`${x.player} uses ${abilityName(x.a)} from ${x.callout} in ${x.rs.length} of ${rs.length} rounds, within ${AROUND} s of this moment`}</title>
        </g>
      ))}
      {men.map((u, i) => (
        <g key={u.name} opacity={faint ? 0.7 : 1} onClick={see(`${u.name} at ${u.callout}`, u.of, (r) => u.rs.includes(r))}>
          <title>{`${u.name} at ${u.callout}, ${u.rs.length} of ${u.of.length} rounds`}</title>
          <Token x={at[i][0]} y={at[i][1]} src={icons.agent(u.agent)} color={OPP} name={sides[i] && u.name} tag={`${u.rs.length} of ${u.of.length}`} at={sides[i] ?? "b"} share={u.rs.length / u.of.length} />
        </g>
      ))}
    </g>
  );
}

const Num = ({ children, run }: { children: ReactNode; run: () => void }) => (
  <button className="b2-num" onClick={run}>
    {children}
  </button>
);

function Rows({ s }: { s: Them }) {
  const { M, m, rs, usual, t, v } = s;
  const { open } = useFrame();
  const at = desk.say2(t).s;
  const row = (u: Usual) => (
    <div key={u.name} className={cx("lay", v.who === u.name && "on")}>
      <button onClick={() => desk.scout.patch({ who: v.who === u.name ? null : u.name })} aria-pressed={v.who === u.name} data-tip={v.who === u.name ? "Show all five again" : `Only ${u.name} on the map`}>
        <Face agent={u.agent} size={24} color={OPP} />
        <span>
          {u.name}
          <em>
            {u.callout}
            {u.rest[0] ? `, then ${u.rest.map((r) => `${r.callout} ${r.n}`).join(", ")}` : ""}
          </em>
        </span>
      </button>
      <Num run={() => open({ title: `${u.name} at ${u.callout}, ${at}`, sub: "Rounds with a recorded spot at this second", rs: u.of, hit: (r) => u.rs.includes(r), t })}>
        {u.rs.length} of {u.of.length}
      </Num>
    </div>
  );
  const missing = M.them.lineup.filter((n) => !usual.some((u) => u.name === n));
  void m;
  return (
    <section>
      <h3>
        Usual spots at <span className="mono">{at}</span>
      </h3>
      {usual.map(row)}
      {missing.length > 0 && rs.length > 0 && <p className="b2-fine">No recorded spot at this second for {missing.join(", ")}.</p>}
    </section>
  );
}

const WORD = ["None", "One", "Two", "Three", "Four", "Five"];
/** Everything recorded about the opponent on this map and side. */
export function ThemPanel({ s, plan, pageId }: { s: Them | null; plan: Plan; pageId: string }) {
  const { engine, filter, setFilter, open, error, map } = useFrame();
  const doc = useStore(desk.doc, (d) => d);
  if (!s || !engine)
    return (
      <div className="b2-empty">
        <b>{error ? "The rounds didn't load" : map !== doc?.map ? "No rounds on this map" : "Loading the rounds"}</b>
        <span>{error ?? (map !== doc?.map ? `${plan.against?.name ?? "This team"} hasn't played this map in the data. Everything else on the board works.` : "")}</span>
      </div>
    );
  return <Known s={s} plan={plan} pageId={pageId} filter={filter} setFilter={setFilter} open={open} />;
}
function Known({ s, plan, pageId, filter, setFilter, open }: { s: Them; plan: Plan; pageId: string; filter: RoundFilter; setFilter: (f: RoundFilter) => void; open: ReturnType<typeof useFrame>["open"] }) {
  const { M, m, rs, t, v, usual, side } = s;
  const T = M.them;
  const them = other(plan.us);
  const at = desk.say2(t).s;
  const patch = (p: Partial<RoundFilter>) => setFilter({ ...filter, ...p });
  const show = (k: keyof Pick<Scout, "heat" | "spots" | "used" | "first" | "plants" | "moves">) => () => desk.scout.patch({ [k]: !v[k] });
  const ends = useMemo(() => endings(M, rs), [M, rs]);
  const n = useMemo(() => spotsAt(M, rs, t, v.who), [M, rs, t, v.who]);
  const heatRounds = useMemo(() => new Set(n.map((x) => x.r)).size, [n]);
  const fights = useMemo(() => firstFights(M, m, rs), [M, m, rs]);
  const planted = rs.filter((r) => r.pt !== null).length;
  // the site the plan is about, else the one they end on most
  const plant = plan.pages.find((g) => g.id === pageId)?.plant;
  const plantBox = plant && m.tf.worldToBox([plant.x, plant.y]);
  const planSite = plantBox && M.sites.find((q) => calloutAt(m, plantBox[0] / 1000, plantBox[1] / 1000).startsWith(`${q} `));
  const site = v.site ?? planSite ?? ends.filter((e) => e.site).sort((a, b) => b.rs.length - a.rs.length)[0]?.site ?? M.sites[0];
  const crowd = useMemo(() => crowdAt(M, m, rs, t, site), [M, m, rs, t, site]);
  const counts = [...crowd.by].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  const most = counts[0];
  const hits = useMemo(() => (side === 1 ? hitsOn(M, rs, site) : []), [M, rs, site, side]);
  const help = useMemo(() => (hits.length ? helpAfter(M, m, hits, site) : []), [M, m, hits, site]);
  const eras: [RoundFilter["era"], string][] = [["all", `All ${T.games.length} maps`]];
  if (T.since) eras.push(["now", T.since.label], ["old", T.since.before]);
  return (
    <div className="b2-thems">
      <div className="b2-title">
        <span>
          <b>
            {T.name} {them === "atk" ? "attack" : "defense"}
          </b>
          <em>{plural(rs.length, "round")}, recorded positions only</em>
        </span>
      </div>
      <div className="b2-filters">
        <Choose label="" value={filter.era} on={(era) => patch({ era })} options={eras} />
        <Choose label="" value={filter.buy} on={(buy) => patch({ buy })} options={[["all", "Any buy"], ["full", "Full buy"], ["half", "Half or eco"], ["pistol", "Pistol"]] as const} />
        <Choose label="" value={filter.opp} on={(opp) => patch({ opp })} options={[["all", "Any opponent"], ...T.games.map((g, i): [string, string] => [String(i), `${g.opp}, ${day(g.date)}`])]} />
        <Choose label="" value={v.won} on={(won) => desk.scout.patch({ won })} options={[["all", "Won and lost"], ["won", "They won"], ["lost", "They lost"]] as const} />
      </div>
      {rs.length > 0 && rs.length < 15 && <div className="few">Only {plural(rs.length, "round")}. Watch them, don&apos;t plan around them.</div>}
      {!rs.length && <p className="b2-fine">No rounds match these filters.</p>}
      <div>
        <Switch on={v.heat} set={show("heat")} n={`${n.length} spots, ${heatRounds} rounds`}>
          {v.who ? `Where ${v.who} stands` : "Where they stand"}
        </Switch>
        <Switch on={v.spots} set={show("spots")} n={`${usual.length} players`}>
          Usual spot of each player
        </Switch>
        <Switch on={v.used} set={show("used")} n={`within ${AROUND} s`}>
          Utility around <span className="mono">{at}</span>
        </Switch>
        <Switch on={v.moves} set={show("moves")} n={v.site && side === 1 ? `${hits.length} hits` : "next 15 s"}>
          {v.site && side === 1 ? `Rotation when ${v.site} is hit` : "Where they go next"}
        </Switch>
        <Switch on={v.first} set={show("first")} n={plural(fights.length, "round")}>
          First kills
        </Switch>
        <Switch on={v.plants} set={show("plants")} n={plural(planted, "round")}>
          {side === 1 ? "Plants against them" : "Where they plant"}
        </Switch>
      </div>
      <Rows s={s} />
      <section>
        <h3>Where rounds end</h3>
        <div className="b2-bars">
          {ends.map(
            (e, i) =>
              e.rs.length > 0 && (
                <button key={e.site ?? "no"} className={cx(e.site === site && "on", !e.site && "none")} style={{ flex: e.rs.length, "--i": i } as React.CSSProperties} onClick={() => open({ title: e.site ? `Planted on ${e.site}` : "No plant", rs: e.rs, t: (r) => r.pt ?? 20 })}>
                  {e.site ?? (e.rs.length / rs.length > 0.18 ? "No plant" : "")} {e.rs.length}
                </button>
              ),
          )}
        </div>
        {ends.map(
          (e) =>
            e.rs.length > 0 && (
              <div className="b2-line" key={e.site ?? "no"}>
                <span>{e.site ? `After a plant on ${e.site}` : "Without a plant"}</span>
                <span className="n">
                  <Num run={() => open({ title: `${T.name} win ${e.site ? `after a plant on ${e.site}` : "without a plant"}`, rs: e.rs, hit: (r) => !!r.w, t: (r) => r.pt ?? 20 })}>
                    {T.name} win {e.won.length} of {e.rs.length}
                  </Num>
                </span>
              </div>
            ),
        )}
      </section>
      <section>
        <h3>
          Around
          <span className="seg">
            {M.sites.map((q) => (
              <button key={q} className={q === site ? "on" : ""} aria-pressed={q === site} onClick={() => desk.scout.patch({ site: v.site === q ? null : q })}>
                {q}
              </button>
            ))}
          </span>
          at <span className="mono">{at}</span>
        </h3>
        {most ? (
          <div className="b2-big">
            <b>{most[0]}</b>
            <span>
              players in{" "}
              <Num run={() => open({ title: `${WORD[most[0]]} around ${site} at ${at}`, rs: crowd.of, hit: (r) => most[1].includes(r), t })}>
                {most[1].length} of {crowd.of.length}
              </Num>{" "}
              rounds with everyone recorded.{" "}
              {counts
                .slice(1, 3)
                .map(([c, list]) => `${WORD[c]} in ${list.length}`)
                .join(", ")}
              {counts.length > 1 ? "." : ""}
            </span>
          </div>
        ) : (
          <p className="b2-fine">No round has everyone recorded at this second.</p>
        )}
        {side === 1 && hits.length > 2 && help[0]?.seconds != null && (
          <div className="b2-line">
            <span>First help after {site} is hit</span>
            <span className="n">
              <Num run={() => open({ title: `${site} is hit`, rs: hits.map((h) => h.r), t: (r) => hits.find((h) => h.r === r)?.t ?? null })}>
                {help[0].seconds.toFixed(0)} s, {plural(help[0].rounds, "round")}
              </Num>
            </span>
          </div>
        )}
      </section>
      <div className="b2-acts">
        <button className="b2-btn" disabled={!usual.length} onClick={() => { desk.plan((p) => putUsual(p, pageId, m, them, usual)); desk.scout.patch({ spots: false }); desk.say(`${usual.length} usual spots of ${T.name} are on your plan`, true); }}>
          Put them on my plan
        </button>
        <button className="b2-btn b2-lite" onClick={() => desk.ui.patch({ over: "library", libTab: "rounds" })}>
          Open a round
        </button>
      </div>
      <p className="b2-fine">A usual spot is a habit, not a promise. Every number opens its rounds.</p>
    </div>
  );
}

/** "G2 do this too": how often the opponent uses the ability that is picked, for the card of an ability. */
export function UsedToo({ ability, agent, team, plan }: { ability: string; agent: string; team: "atk" | "def"; plan: Plan }) {
  const { engine, map, filter, open } = useFrame();
  const doc = useStore(desk.doc, (d) => d);
  if (!engine || !doc || doc.map !== map || team === plan.us) return null;
  const M = engine.M;
  const rs = engine.pool("them", sideOf(team), filter);
  const key = (a: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "");
  const list = usedAt(M, doc.m, rs, 0, 200).filter((x) => key(x.a) === key(ability));
  if (!list.length) return null;
  return (
    <div className="b2-cuts">
      <span>
        <b>{agentName(agent)} from these spots</b>
      </span>
      {list.slice(0, 3).map((x) => (
        <span key={x.key}>
          {x.callout}, by {x.player}
          <Num run={() => open({ title: `${ability} from ${x.callout}`, rs: x.rs, t: (r) => x.items.find((c) => c.r === r)?.t ?? null })}>
            {x.rs.length} of {rs.length}
          </Num>
        </span>
      ))}
    </div>
  );
}
