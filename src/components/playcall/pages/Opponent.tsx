"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useMatch } from "../../MatchContext";
import { title } from "@/lib/format";
import { clock, count, day, mean, ordinal, pct } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { agentName, roleOf, shortTeam } from "@/lib/playcall/names";
import { VERDICT_ORDER } from "@/lib/playcall/cues";
import { INK3, OPP, OUR, STEEL } from "../colors";
import { Agent, Bar, cx, evidenceOf } from "../kit";
import { usePlaycall } from "../PlaycallContext";
import { listed } from "./shared";

/** The most matches the strip has room for. */
const SHOWN = 16;
const rate = (k: number, n: number) => (n ? `${pct(k, n)}%   ${k} of ${n}` : "none");

/** Who we face: their matches on this map, the five, what changed and how they compare with the rest of the league. */
export function Opponent() {
  const { M, V, R, side, map, go, open } = usePlaycall();
  const T = M.them;
  const s = side === "att" ? 0 : 1;
  const all = side === "att" ? R.ATT : R.DEF;
  const since = T.since;
  const games = useMemo(
    () =>
      T.games.map((g, i) => {
        const rs = T.r.filter((r) => r.g === i);
        const w = rs.filter((r) => r.w).length;
        return { ...g, i, rs, w, l: rs.length - w, agents: [...(rs[0]?.ag.slice(0, 5) ?? [])].sort() };
      }),
    [T],
  );
  const shown = games.slice(-SHOWN);
  const won = games.filter((g) => g.w > g.l).length;
  const recent = since ? games.length - since.from : games.length;
  const old = all.filter((r) => !r.recent);
  const now = all.filter((r) => r.recent);
  const five = T.lineup.map((name) => ({ name, agent: M.agentNow(T, name), habit: V.habit(V.profile(name, T, all)) }));
  const openings = [...new Set([...V.children(old, []), ...V.children(now, [])].map((k) => k.k))];
  const reads = R.reads
    .filter((x) => x.side === side && !x.prep)
    .map((x) => ({ x, d: x.data(R.ATT, R.DEF) }))
    .filter((q) => q.d.judge.n >= 8)
    .sort((a, b) => VERDICT_ORDER[a.d.judge.verdict] - VERDICT_ORDER[b.d.judge.verdict] || b.d.judge.n - a.d.judge.n)
    .slice(0, 5);
  const comp = (rs: typeof games) => listed((count(rs, (g) => g.agents.join("|"))[0]?.[0] ?? "").split("|").filter(Boolean).map(agentName));
  const before = since ? new Set(games.slice(0, since.from).flatMap((g) => g.rs[0]?.pn.slice(0, 5) ?? [])) : new Set<string>();
  const joined = since ? T.lineup.filter((p) => !before.has(p)) : [];
  const left = since ? [...before].filter((p) => !T.lineup.includes(p)) : [];
  const share = (rs: Round[], k: string) => rs.filter((r) => V.opening(r) === k).length;
  return (
    <div className="opponent">
      <div className="opponent-lineup">
        <h1>
          {T.name} won {won} of {games.length} on {title(map ?? "")}.
          {since && ` The lineup you face is only ${recent === 1 ? "one map" : `${recent} maps`} old.`}
        </h1>
        <div className="lineup">
          {five.map((p) => (
            <button key={p.name} onClick={() => go("/players", { player: p.name })}>
              <Agent a={p.agent} size={58} color={OPP} />
              <span>
                <b>{p.name}</b>
                <em>
                  {agentName(p.agent)}, {roleOf(p.agent).toLowerCase()}
                </em>
              </span>
              <span className="habit">
                {p.habit && (
                  <>
                    {p.habit.callout}
                    <em>
                      {clock(p.habit.t)}, {p.habit.k} of {p.habit.n}
                    </em>
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="opponent-year">
        <div className="matches" style={{ gridTemplateColumns: `repeat(${Math.max(8, shown.length)}, minmax(0, 1fr))` }}>
          {shown.map((g) => (
            <button
              key={g.gid}
              className={cx("match", since && g.i === since.from && "lineup-cut", g.oppId === M.us.id && "is-us")}
              data-tip={`${g.opp}, ${day(g.date)}|${g.event}`}
              onClick={() => open({ title: `${g.opp}, ${day(g.date)}`, sub: `${T.name} win the round`, rs: g.rs, base: 0.5 })}
            >
              <span className="match-opp">{g.opp}</span>
              <span className="match-date">{day(g.date)}</span>
              <div className="match-bars">
                <i style={{ height: Math.min(84, g.w * 6), background: OPP }} />
                <u style={{ height: Math.min(84, g.l * 6) }} />
              </div>
              <b>
                {g.w}
                <i>-{g.l}</i>
              </b>
              <div className="match-five">
                {g.agents.map((a) => (
                  <Agent key={a} a={a} size={16} />
                ))}
              </div>
            </button>
          ))}
        </div>
        <div className="lineup-note">
          {since ? (
            <>
              <span style={{ width: `${(100 * Math.max(1, since.from - (games.length - shown.length))) / Math.max(8, shown.length)}%` }}>
                {comp(games.slice(0, since.from))}
              </span>
              <span>
                {comp(games.slice(since.from))}
                {joined.length > 0 && left.length > 0 && `. ${listed(joined)} in for ${listed(left)}`}
              </span>
            </>
          ) : (
            <span>
              Most often {comp(games)}
              {games.length > shown.length && `. The last ${shown.length} of ${games.length} maps are drawn`}
            </span>
          )}
        </div>
        <div className="opponent-tables">
          <section>
            <h3>
              {since ? `What changed ${since.text}` : "How they start"}, {side === "att" ? "attack" : "defense"}
            </h3>
            <table className="changes">
              <Columns />
              {since && (
                <thead>
                  <tr>
                    <th />
                    <th>
                      {since.before}, {old.length}
                    </th>
                    <th>
                      {since.label}, {now.length}
                    </th>
                  </tr>
                </thead>
              )}
              <tbody>
                {openings.map((k) => (
                  <tr key={k} onClick={() => go("/tree", { path: [k] })}>
                    <td>{k}</td>
                    {since && (
                      <td>
                        <Bar value={share(old, k) / Math.max(1, old.length)} text={rate(share(old, k), old.length)} color={STEEL} />
                      </td>
                    )}
                    <td>
                      <Bar value={share(now, k) / Math.max(1, now.length)} text={rate(share(now, k), now.length)} color={OPP} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {reads.length > 0 && (
              <>
                <h3 style={{ marginTop: 20 }}>{since ? "Do the reads still work?" : "How often the reads come true."} The line is their normal rate</h3>
                <table className="changes">
                  <Columns />
                  <tbody>
                    {reads.map(({ x, d }) => (
                      <tr key={x.id} onClick={() => open(evidenceOf(x, d))}>
                        <td>{x.name}</td>
                        {since && (
                          <td>
                            <Bar value={d.judge.old[0] / Math.max(1, d.judge.old[1])} text={rate(...d.judge.old)} color={STEEL} base={d.judge.base} />
                          </td>
                        )}
                        <td>
                          <Bar value={d.judge.now[0] / Math.max(1, d.judge.now[1])} text={rate(...d.judge.now)} color={OPP} base={d.judge.baseNow} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
          <Styles key={s} />
        </div>
      </div>
    </div>
  );
}
const Columns = () => (
  <colgroup>
    <col style={{ width: 196 }} />
    <col />
    <col />
  </colgroup>
);

const STYLE: [string, string][] = [
  ["fk_atk", "First fights won, attack"],
  ["first_contact_atk", "Time of first contact"],
  ["plant_time", "Time of plant"],
  ["util_atk", "Abilities a round, attack"],
  ["trade_rate", "Deaths traded"],
  ["retake_wr", "Retakes won"],
  ["op_rate_def", "Operator rounds, defense"],
  ["post_plant_wr", "Rounds won after a plant"],
];

/** Both teams on the range of the whole league, over every map. */
function Styles() {
  const { M } = usePlaycall();
  const { league, us, them, index } = useMatch();
  if (!league || !them) return <section />;
  const names = new Map((index?.teams ?? []).map((t) => [t.id, shortTeam(t.name)]));
  const others = Object.keys(Object.values(league.metrics)[0]?.values ?? {}).filter((id) => id !== M.them.id).length;
  return (
    <section>
      <h3>Against the other {others} teams, all maps</h3>
      <div className="styles">
        {STYLE.filter(([k]) => league.metrics[k] && them.metrics[k] != null).map(([k, label]) => {
          const kind = them.metricInfo[k]?.[1];
          const text = (v: number) => (kind === "pct" ? `${Math.round(v * 100)}%` : kind === "sec" ? `${Math.round(v)} s` : v.toFixed(1));
          const values = Object.entries(league.metrics[k].values);
          const own = them.metrics[k]!;
          const ours = us?.metrics[k] ?? null;
          const every = [...values.map((v) => v[1]), own, ...(ours === null ? [] : [ours])];
          const [lo, hi] = [Math.min(...every), Math.max(...every)];
          const x = (v: number) => 9 + (178 * (v - lo)) / (hi - lo || 1);
          const rank = values.filter(([id, v]) => id !== M.them.id && v > own).length + 1;
          const average = mean(values.map((v) => v[1]));
          return (
            <div key={k}>
              <span>{label}</span>
              <svg width="196" height="30">
                <line x1="4" x2="192" y1="15" y2="15" stroke="#23324C" strokeWidth="1.5" />
                <line x1={x(average)} x2={x(average)} y1="7" y2="23" stroke={INK3} strokeWidth="1.5" data-tip={`League average ${text(average)}`} />
                {values
                  .filter(([id]) => id !== M.them.id && id !== M.us.id)
                  .map(([id, v]) => (
                    <circle key={id} cx={x(v)} cy="15" r="3.2" fill="#52688E" data-tip={`${names.get(id) ?? "Another team"}|${text(v)}`} />
                  ))}
                {ours !== null && <circle cx={x(ours)} cy="15" r="6" fill={OUR} stroke="#070B12" strokeWidth="2" data-tip={`${M.us.name}|${text(ours)}`} />}
                <circle cx={x(own)} cy="15" r="7" fill={OPP} stroke="#070B12" strokeWidth="2" data-tip={`${M.them.name}|${text(own)}`} />
              </svg>
              <b>{text(own)}</b>
              <em>{ordinal(rank)}</em>
            </div>
          );
        })}
      </div>
      <div className="key">
        <i style={{ background: OPP }} />
        {M.them.name}
        <i style={{ background: OUR }} />
        {M.us.name}
        <i style={{ background: "#52688E" }} />
        others
        <Link className="link" href="/opponent/metrics" style={{ marginLeft: "auto" }}>
          Every metric
        </Link>
      </div>
    </section>
  );
}
