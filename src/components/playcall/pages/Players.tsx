"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { clock, count, lower, mean, median, pct } from "@/lib/playcall/math";
import type { CastRow, Round, Team } from "@/lib/playcall/model";
import { EVERY_ROUND } from "@/lib/playcall/engine";
import type { Profile } from "@/lib/playcall/moves";
import { abilityName, agentName, roleOf } from "@/lib/playcall/names";
import { OPP, OUR } from "../colors";
import { Field, Formation, Moves, Util, type HeatLayer } from "../field";
import { Ability, Agent, cx, Fit, Pick, Row, Seg, Slider } from "../kit";
import { usePlaycall } from "../PlaycallContext";
import { useMapLeague } from "../useMapLeague";
import { OperatorRounds } from "./operator/Elsewhere";
import { Empty } from "./shared";

type Layer = "spot" | "mate" | "fight" | "util" | "death" | "loss" | "plant";
type Context = "all" | "full" | "mate" | "post";
const EARLY = 30;

/** One player: a short brief on the left, one big map that shows whichever line of it is picked. */
export function Players() {
  const { M, V, side, filter, roundsOf, focus, setFocus, open, frames } = usePlaycall();
  const [who, setWho] = useState<"them" | "us">("them");
  const [agent, setAgent] = useState("all");
  const [context, setContext] = useState<Context>("all");
  const [layer, setLayer] = useState<Layer>("spot");
  const [second, setSecond] = useState<number | null>(null);
  const [ability, setAbility] = useState<string | null>(null);
  const s = side === "att" ? 0 : 1;
  const T: Team = M[who];
  const color = who === "them" ? OPP : OUR;
  const name = focus.player && T.roster.includes(focus.player) ? focus.player : T.lineup[0];
  const buy = context === "full" ? "full" : filter.buy;

  const { P, agents, team } = useMemo(() => {
    const from = who === "them" ? roundsOf("them", s, { ...filter, buy }) : roundsOf("us", s, { ...EVERY_ROUND, buy, op: filter.op });
    const slot = (r: Round) => V.slotOf(r, name);
    const mine = from.filter((r) => slot(r) >= 0);
    const agents = count(mine, (r) => r.ag[slot(r)]);
    const share = (p: Profile) => (p.known ? p.alone / p.known : null);
    return {
      agents,
      P: V.profile(name, T, agent === "all" ? mine : mine.filter((r) => r.ag[slot(r)] === agent)),
      team: mean(T.lineup.map((p) => share(V.profile(p, T, from))).filter((x): x is number => x !== null)),
    };
  }, [V, T, who, roundsOf, s, filter, buy, name, agent]);

  const pickPlayer = (p: string) => {
    setFocus({ player: p });
    setAgent("all");
    setSecond(null);
    setAbility(null);
  };
  const top = (
    <Row justify="space-between" className="player-top">
      <Row gap={6}>
        <Seg
          label="Team"
          value={who}
          on={(w) => {
            setWho(w);
            setAgent("all");
          }}
          options={[
            ["them", M.them.name],
            ["us", M.us.name],
          ]}
        />
        {T.roster.map((p) => (
          <button key={p} className={cx("person", "plain", p === name && "on")} onClick={() => pickPlayer(p)}>
            <Agent a={M.agentNow(T, p)} size={28} />
            {p}
          </button>
        ))}
      </Row>
      <Row gap={18}>
        {agents.length > 1 && (
          <Pick label="Agent" value={agent} on={setAgent} options={[["all", "All"], ...agents.map(([a, n]) => [a, agentName(a), n] as const)]} />
        )}
        <Pick
          label="Round"
          value={context}
          on={(c) => {
            setContext(c);
            setLayer("spot");
            setSecond(c === "all" || c === "full" ? null : 5);
          }}
          options={[
            ["all", "All rounds"],
            ["full", "Full buys"],
            ["mate", "After a teammate dies"],
            ["post", side === "att" ? "After the plant" : "Spike down"],
          ]}
        />
      </Row>
    </Row>
  );
  const n = P.rs.length;
  const habit = V.habit(P);
  if (!n)
    return (
      <div className="player">
        <div className="player-left" />
        <div className="player-main">
          {top}
          <Empty inline>
            {name} did not play these rounds.{" "}
            {agent !== "all" && (
              <button className="link" onClick={() => setAgent("all")}>
                Clear the agent
              </button>
            )}
          </Empty>
        </div>
      </div>
    );

  const main = count(P.rs, (r) => r.ag[P.slot(r)])[0][0];
  const T0 = second ?? habit?.t ?? 15;
  const at =
    context === "mate"
      ? (r: Round) => {
          const k = r.K.find((q) => q[2] < 5 && q[2] !== P.slot(r));
          return k ? k[0] + Math.max(0, T0 - 5) : null;
        }
      : context === "post"
        ? (r: Round) => (r.pt === null ? null : r.pt + T0)
        : T0;

  const casts = P.casts.filter((c) => c.r.pt === null || c.t < c.r.pt);
  const early = casts.filter((c) => c.t <= EARLY);
  const byAbility = count(
    early.filter((c, i) => early.findIndex((x) => x.r === c.r && x.a === c.a) === i),
    (c) => c.a,
  )
    .slice(0, 4)
    .map(([a, k]) => ({ a, k, t: median(early.filter((c) => c.a === a).map((c) => c.t)) ?? 0 }));
  const calloutOf = (u: number, v: number) => M.names[M.floor.calloutAt(u, v)];
  const deaths = count(P.deaths, (d) => calloutOf(d.u, d.v));
  const traded = P.deaths.filter((d) => d.traded).length;
  const stays = P.mateDies.filter((x) => x.a === x.b).length;
  const lossAt = new Map(P.mateDies.map((x) => [x.r.id, x.t]));
  const survived = P.rs.filter((r) => r.pt !== null && r.dur > r.pt + 8 && M.aliveAt(r, P.slot(r), r.pt + 8));
  const after = count(survived, (r) => {
    const p = M.at(r, P.slot(r), r.pt! + 8);
    return p && calloutOf(p.u, p.v);
  });
  const mate = P.mates[0];
  const duelZones = M.zones.flatMap((z) => {
    const q = P.duels.filter((r) => {
      const f = M.fight(r)!;
      return f.zone === z || (z === "Mid" && f.zone === "Spawn");
    });
    return q.length >= 3 ? [`${z} ${q.filter((r) => M.fight(r)!.won).length} of ${q.length}`] : [];
  });

  const lines: { k: Layer; label: string; head: string; sub: string }[] = [
    {
      k: "spot",
      label: "Usual spot",
      head: habit ? `${habit.callout} at ${clock(habit.t)}` : "No fixed spot",
      sub: habit ? `${habit.k} of ${habit.n} rounds${habit.second ? `, else ${habit.second[0]}` : ""}` : "too few rounds alive that early",
    },
    {
      k: "mate",
      label: "Teammate",
      head: mate ? `Next to ${mate[0]}` : "Alone",
      sub: `${mate ? mate[1] : 0} of ${P.known} moments. Alone in ${pct(P.alone, P.known)}%, team ${Math.round(team * 100)}%`,
    },
    {
      k: "fight",
      label: "First contact",
      head: `First fight in ${P.duels.length} of ${n}`,
      sub: `${P.duelsWon.length} won${duelZones.length ? `. ${duelZones.join(", ")}` : ""}`,
    },
    { k: "util", label: "Utility by 1:10", head: "", sub: "" },
    {
      k: "death",
      label: "Deaths",
      head: deaths[0] ? `Dies ${/^(A|B|C) Site$/.test(deaths[0][0]) ? "on" : "at"} ${deaths[0][0]}` : "No deaths",
      sub: `${deaths[0]?.[1] ?? 0} of ${P.deaths.length} deaths, traded in ${pct(traded, P.deaths.length)}%`,
    },
    { k: "loss", label: "After a loss", head: `Stays put ${stays} of ${P.mateDies.length}`, sub: "times when a teammate dies, 12 s later" },
    {
      k: "plant",
      label: side === "att" ? "After the plant" : "Spike down",
      head: after[0]?.[0] ?? "Rarely alive",
      sub: `${after[0]?.[1] ?? 0} of ${survived.length} plants survived, 8 s after`,
    },
  ];
  const utility = early.filter((c) => !ability || c.a === ability);
  const loss = P.mateDies.map((x) => x.r);
  return (
    <div className="player">
      <div className="player-left">
        <Row gap={16}>
          <Agent a={main} size={78} color={color} />
          <div>
            <h1>{name}</h1>
            <p>
              {agentName(main)}, {roleOf(main).toLowerCase()}. {n} {side === "att" ? "attack" : "defense"} rounds
            </p>
          </div>
        </Row>
        <div className="player-facts">
          {lines.map((q) => (
            <button
              key={q.k}
              className={cx(layer === q.k && "on")}
              onClick={() => {
                setLayer(q.k);
                setAbility(q.k === "util" ? (byAbility[0]?.a ?? null) : null);
                if (q.k === "spot") {
                  setSecond(null);
                  if (context !== "full") setContext("all");
                }
              }}
            >
              <span>{q.label}</span>
              {q.k === "util" ? (
                <Row gap={13}>
                  {byAbility.map((x) => (
                    <span
                      key={x.a}
                      className="expected"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLayer("util");
                        setAbility(x.a);
                      }}
                    >
                      <Ability
                        a={x.a}
                        size={36}
                        on={ability === x.a}
                        tip={`${abilityName(x.a)}|By 1:10 in ${x.k} of ${n} rounds, usually around ${clock(x.t)}`}
                      />
                      <em>{clock(x.t)}</em>
                    </span>
                  ))}
                  {!byAbility.length && <em>none</em>}
                </Row>
              ) : (
                <b>
                  {q.head}
                  <em>{q.sub}</em>
                </b>
              )}
            </button>
          ))}
        </div>
        {who === "them" && <Prepare P={P} team={team} onWhy={setLayer} />}
        <Row gap={18} style={{ fontSize: 14, marginTop: who === "them" ? 0 : "auto" }}>
          <Link className="link" href="/players/stats">
            Full stats of every player
          </Link>
          {who === "them" && <OperatorRounds name={name} />}
        </Row>
      </div>
      <div className="player-main">
        {top}
        <div className="player-map">
          <Fit>
            {(w, h) => (
              <PlayerField
                w={w}
                h={h}
                layer={layer}
                P={P}
                color={color}
                at={at}
                T0={T0}
                early={early}
                utility={utility}
                ability={ability}
                survived={survived}
                loss={loss}
                lossAt={lossAt}
                moving={context === "all" || context === "full"}
                labels={
                  layer === "spot" && habit && second === null
                    ? [habit.callout, habit.second?.[0] ?? ""]
                    : layer === "death"
                      ? deaths.slice(0, 2).map((d) => d[0])
                      : []
                }
                box={frames.full}
              />
            )}
          </Fit>
          <Percentiles P={P} who={who} name={name} color={color} />
        </div>
        <Row gap={16}>
          {layer === "spot" || layer === "mate" ? (
            <>
              <span className="mono round-clock">{context === "mate" || context === "post" ? `+${T0} s` : clock(T0)}</span>
              <Slider value={T0} on={setSecond} max={context === "post" ? 25 : 45} step={2.5} />
            </>
          ) : (
            <span className="small" style={{ flex: 1 }}>
              {layer === "death"
                ? "White cross: not traded. Gray: a teammate got the killer within 5 s."
                : layer === "fight"
                  ? "Filled: won. Hollow: lost. The line runs to the other player."
                  : layer === "util"
                    ? ability
                      ? `${abilityName(ability)}, where it was cast from.`
                      : "Every cast in the first 30 s. Pick an ability on the left."
                    : layer === "loss"
                      ? "Position 12 s after a teammate dies. Arrows show the way there."
                      : "Position 8 s after the spike goes down."}
            </span>
          )}
          <Rounds
            layer={layer}
            P={P}
            habit={habit?.rs}
            survived={survived}
            loss={loss}
            title={`${name}: ${lower(lines.find((q) => q.k === layer)!.head || "utility")}`}
            t={layer === "spot" || layer === "mate" ? T0 : 20}
            open={open}
          />
        </Row>
      </div>
    </div>
  );
}

function Rounds({
  layer,
  P,
  habit,
  survived,
  loss,
  title,
  t,
  open,
}: {
  layer: Layer;
  P: Profile;
  habit?: Round[];
  survived: Round[];
  loss: Round[];
  title: string;
  t: number;
  open: ReturnType<typeof usePlaycall>["open"];
}) {
  const { M } = usePlaycall();
  const rs = { spot: habit ?? P.rs, mate: P.rs, util: P.rs, fight: P.duels, death: [...new Set(P.deaths.map((d) => d.r))], loss, plant: survived }[layer];
  if (!rs.length) return null;
  return (
    <button className="act" onClick={() => open({ title, sub: `${rs[0].T.name === M.them.name ? M.them.name : M.us.name} win the round`, rs, base: 0.5, t })}>
      Open {rs.length} {rs.length === 1 ? "round" : "rounds"}
    </button>
  );
}

function PlayerField({
  w,
  h,
  box,
  layer,
  P,
  color,
  at,
  T0,
  early,
  utility,
  ability,
  survived,
  loss,
  lossAt,
  moving,
  labels,
}: {
  w: number;
  h: number;
  box: readonly [number, number, number, number];
  layer: Layer;
  P: Profile;
  color: string;
  at: number | ((r: Round) => number | null);
  T0: number;
  early: CastRow[];
  utility: CastRow[];
  ability: string | null;
  survived: Round[];
  loss: Round[];
  lossAt: Map<string, number>;
  moving: boolean;
  labels: string[];
}) {
  const { M, H, go } = usePlaycall();
  const own = useMemo(() => (r: Round) => [P.slot(r)], [P]);
  const heat = useMemo((): HeatLayer => {
    switch (layer) {
      case "death":
        return { points: P.deaths, sigma: 2.2, color };
      case "fight":
        return {
          sigma: 2.2,
          color,
          points: P.duels.map((r) => {
            const f = M.fight(r)!;
            const [u, v] = f.won ? f.from : f.to;
            return { u, v };
          }),
        };
      case "util":
        return { points: utility, sigma: 1.8, color };
      case "plant":
        return { points: H.points(survived, (r) => r.pt! + 8, { who: own }), sigma: 2.3, color };
      case "loss":
        return { points: H.points(loss, (r) => (lossAt.get(r.id) ?? 0) + 12, { who: own }), sigma: 2.3, color };
      default:
        return { points: H.points(P.rs, at, { who: own }), sigma: 2.3, color };
    }
    // every other input changes together with the profile or the picked second
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer, P, T0, ability, color, moving]);
  return (
    <Field w={w} h={h} box={box} heat={heat} labels={labels.filter(Boolean)}>
      {(layer === "spot" || layer === "mate") && moving && (
        <Moves rs={P.rs} from={T0} to={(r) => Math.min(T0 + 15, r.pt ?? r.dur, r.dur)} who={own} cap={3} min={0.4} />
      )}
      {layer === "mate" && <Formation rs={P.rs} t={T0} names={[P.name, ...P.mates.slice(0, 2).map((x) => x[0])]} r={27} second={false} color={color} />}
      {layer === "loss" && <Moves rs={loss} from={(r) => lossAt.get(r.id) ?? 0} to={(r) => (lossAt.get(r.id) ?? 0) + 12} who={own} cap={3} min={0.35} />}
      {layer === "death" &&
        P.deaths.map((d, i) => (
          <path
            key={i}
            d="M-7-7L7 7M7-7L-7 7"
            transform={`translate(${d.u * 1000} ${d.v * 1000})`}
            stroke={d.traded ? "#8FA6C6" : "#fff"}
            strokeWidth="4"
            strokeLinecap="round"
            style={{ cursor: "pointer" }}
            onClick={() => go("/round", { round: { id: d.r.id, t: Math.max(0, d.t - 5) } })}
            data-tip={`${M.roundTag(d.r)}, ${clock(d.t, d.r.pt)}|${d.traded ? "Traded within 5 s" : "Not traded"}. Click to watch`}
          />
        ))}
      {layer === "fight" &&
        P.duels.map((r) => {
          const f = M.fight(r)!;
          const [mine, theirs] = f.won ? [f.from, f.to] : [f.to, f.from];
          return (
            <g
              key={r.id}
              style={{ cursor: "pointer" }}
              onClick={() => go("/round", { round: { id: r.id, t: Math.max(0, f.t - 4) } })}
              data-tip={`${M.roundTag(r)}, ${clock(f.t)}|${f.won ? "Won" : "Lost"} the first fight. Click to watch`}
            >
              <line x1={mine[0] * 1000} y1={mine[1] * 1000} x2={theirs[0] * 1000} y2={theirs[1] * 1000} stroke="#EAF0F9" strokeWidth="2" opacity=".45" />
              <circle cx={mine[0] * 1000} cy={mine[1] * 1000} r="7" fill={f.won ? color : "#0A1220"} stroke={color} strokeWidth="2.5" />
            </g>
          );
        })}
      {layer === "util" &&
        (ability ? utility : early).map((c, i) =>
          ability ? (
            <Util
              key={i}
              u={c.u}
              v={c.v}
              ability={c.a}
              r={13}
              color={color}
              tip={`${abilityName(c.a)}, ${clock(c.t)}|${M.roundTag(c.r)}. Click to watch`}
              onClick={() => go("/round", { round: { id: c.r.id, t: Math.max(0, c.t - 2) } })}
            />
          ) : (
            <circle
              key={i}
              cx={c.u * 1000}
              cy={c.v * 1000}
              r="4.5"
              fill="#fff"
              opacity=".7"
              data-tip={`${abilityName(c.a)}, ${clock(c.t)}|${M.roundTag(c.r)}`}
            />
          ),
        )}
    </Field>
  );
}

/** What to do about this player. Each line names the fact on this page that it comes from. */
function Prepare({ P, team, onWhy }: { P: Profile; team: number; onWhy: (l: Layer) => void }) {
  const { V, side } = usePlaycall();
  const habit = V.habit(P);
  const alone = P.known >= 20 ? P.alone / P.known : null;
  const mate = P.mates[0];
  const duels = P.duels.length / Math.max(1, P.rs.length);
  const lines: { text: string; why: Layer; weight: number }[] = [];
  if (alone !== null && alone >= Math.max(0.2, team * 1.25))
    lines.push({ text: `Often far from help. Meet ${P.name} in twos.`, why: "mate", weight: alone / Math.max(0.05, team) });
  if (duels >= 0.24 && P.duels.length >= 10)
    lines.push({
      text:
        P.duelsWon.length * 2 >= P.duels.length
          ? `Takes the first fight and wins it. Do not peek ${P.name} dry.`
          : "Takes the first fight and often loses it. Be ready to trade.",
      why: "fight",
      weight: duels * 5,
    });
  if (mate && P.known >= 20 && mate[1] / P.known >= 0.45)
    lines.push({
      text: side === "att" ? `${mate[0]} is usually close. Expect the second player.` : `${mate[0]} is usually close. Clear both spots together.`,
      why: "mate",
      weight: (mate[1] / P.known) * 1.8,
    });
  if (habit && habit.share >= 0.4 && habit.n >= 8)
    lines.push({
      text:
        side === "att"
          ? `At ${habit.callout} by ${clock(habit.t)} more than anywhere. Look there first.`
          : `Holds ${habit.callout} at ${clock(habit.t)}. Clear it before you cross.`,
      why: "spot",
      weight: habit.share * 2,
    });
  const best = lines
    .sort((a, b) => b.weight - a.weight)
    .filter((x, i, a) => a.findIndex((y) => y.why === x.why) === i)
    .slice(0, 2);
  if (!best.length) return null;
  return (
    <div className="prep">
      <h3>Prepare for {P.name}, suggested</h3>
      {best.map((x) => (
        <p key={x.text}>
          {x.text}
          <button className="link" onClick={() => onWhy(x.why)}>
            why
          </button>
        </p>
      ))}
    </div>
  );
}

/** The same three habits for every player of the circuit with enough rounds on this map. */
function Percentiles({ P, who, name, color }: { P: Profile; who: "them" | "us"; name: string; color: string }) {
  const { M, V, R, Q, side } = usePlaycall();
  const league = useMapLeague();
  const s = side === "att" ? 0 : 1;
  const own = useMemo(() => V.profile(name, M[who], who === "them" ? (s ? R.DEF : R.ATT) : Q.pool(M.us, s)), [V, M, R, Q, who, name, s]);
  const others = league?.players.filter((p) => p.side === s && !(p.name === name)) ?? [];
  if (own.rs.length < 20 || others.length < 10 || !P.rs.length) return <span />;
  const rows = [
    { label: "Far from help", v: own.known ? own.alone / own.known : null, all: others.map((p) => p.alone) },
    { label: "Takes the first duel", v: own.duels.length / own.rs.length, all: others.map((p) => p.duel) },
    { label: "Wins it", v: own.duels.length >= 8 ? own.duelsWon.length / own.duels.length : null, all: others.map((p) => p.duelWon) },
  ].flatMap((q) => {
    const all = q.all.filter((x): x is number => x !== null);
    return q.v === null || !all.length ? [] : [{ label: q.label, v: q.v, p: Math.round((100 * all.filter((x) => x < q.v!).length) / all.length) }];
  });
  return (
    <div className="percentiles">
      <span>All rounds here, against {others.length} regulars on this map</span>
      {rows.map((q) => (
        <div key={q.label} data-tip={`${q.label}|${Math.round(q.v * 100)}%`}>
          <em>{q.label}</em>
          <svg width="110" height="14">
            <line x1="5" x2="105" y1="7" y2="7" stroke="#2A3B57" strokeWidth="2" />
            <line x1="55" x2="55" y1="2" y2="12" stroke="#6B7F9A" />
            <circle cx={5 + q.p} cy="7" r="5.5" fill={color} />
          </svg>
          <b>{q.p < 50 ? `less than ${100 - q.p}% of them` : `more than ${q.p}% of them`}</b>
        </div>
      ))}
    </div>
  );
}
