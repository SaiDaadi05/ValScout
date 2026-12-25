"use client";

import { useMemo, useState } from "react";
import { count, gap, median, pct, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import type { Moves as MovesEngine } from "@/lib/playcall/moves";
import { INK, OPP } from "../colors";
import { Field, Moves } from "../field";
import { Agent, cx, Dots, Ends, endsAt, endsText, Fit, Row, Seg, Slider } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { Empty, Versus } from "./shared";

type Pair = [a: string, b: string | null, name: string, about: string];
interface Half {
  key: string;
  label: string;
  rows: { r: Round; t: number }[];
  after: ReturnType<MovesEngine["after"]>;
  time: Map<string, number>;
}
/** Both sides of these splits can hold the same round, or hold the plant itself, so a gap between them means nothing. */
const NO_GAPS: Record<string, string> = {
  up: "A round can be on both sides, so gaps are not marked.",
  hitok: "A plant is part of how the two sides are split, so gaps are not marked.",
};
const SPAN = 15;

/** One event, both ways it can go, and what the team does in the seconds after it. */
export function Explorer() {
  const { M, V, side, focus, setFocus, open } = usePlaycall();
  const { pool } = useRounds();
  const [zone, setZone] = useState("all");
  const [seconds, setSeconds] = useState(12);
  const [player, setPlayer] = useState<string | null>(null);
  const att = side === "att";
  const T = M.them.name;
  const pairs = useMemo((): Pair[] => {
    const other = att ? "defenders" : "attackers";
    const all: Pair[] = [
      ["won", "lost", "First fight", att ? "What a win or a loss does to the round" : `${T} win or lose the first one`],
      ...(att ? [] : [["noanchor", "anchor", "Site anchor", "First death: elsewhere, or on a site"] as Pair]),
      ["up", "down", "Player count", "One up against one down"],
      ...(att
        ? [
            ["hitok", "hitfail", "First site hit", "Two on a site: plant in 15 s, or not"] as Pair,
            ...M.sites.map((z): Pair => [`gain${z}`, `nogain${z}`, `${z} Site early`, `Someone on ${z} Site by 1:10`]),
            ...(M.zones.includes("Mid") ? [["gainMid", "nogainMid", "Mid at 1:20", "Two or more, or not"] as Pair] : []),
            ["spend", "save", "Their utility", "Full buys, spent by 1:20"] as Pair,
          ]
        : []),
      ["quiet", "pressed", "Utility against them", `What ${other} spent by 1:20`],
      ...(att ? [["opdead", null, "Lost Operator", "Before the plant"] as Pair] : []),
    ];
    return all.filter(([a, b]) => V.when(a, pool).length || (b && V.when(b, pool).length));
  }, [M, V, pool, att, T]);
  const pair = pairs.find(([a, b]) => a === focus.moment || b === focus.moment) ?? pairs[0];
  const fights = pair?.[0] === "won";
  const [A, B] = useMemo(() => {
    const half = (key: string | null | undefined): Half | null => {
      if (!key) return null;
      const rows = V.when(key, pool).filter(({ r }) => {
        if (!fights || zone === "all") return true;
        const z = M.fight(r)?.zone;
        return z === zone || (zone === "Mid" && z === "Spawn");
      });
      const label = key === "won" ? "After winning the first fight" : key === "lost" ? "After losing the first fight" : V.momentOf(key).label;
      return { key, label, rows, after: V.after(rows, SPAN, att ? M.attackers : M.defenders), time: new Map(rows.map((x) => [x.r.id, x.t])) };
    };
    return [half(pair?.[0]), half(pair?.[1])];
  }, [M, V, pool, pair, zone, fights, att]);
  if (!pair || !A) return <Empty>Too few rounds under these filters.</Empty>;
  const zones = M.zones.filter((z) => pool.filter((r) => M.fight(r)?.zone === z).length >= 6);
  const wins = (x: Half) => `${x.after.mix.w} of ${x.after.n}`;
  return (
    <div className="explorer">
      <div className="explorer-nav">
        {pairs.map((p) => (
          <button
            key={p[2]}
            className={cx(p === pair && "on")}
            onClick={() => {
              setFocus({ moment: p[0] });
              setZone("all");
              setPlayer(null);
            }}
          >
            <b>{p[2]}</b>
            <span>{p[3]}</span>
          </button>
        ))}
      </div>
      <div className="explorer-main">
        <Row justify="space-between">
          <h1>{B ? `${A.label}, ${T} win ${wins(A)}. ${fights ? "After losing it" : B.label}, ${wins(B)}.` : `${A.label}: ${plural(A.after.n, "round")}.`}</h1>
          {fights && zones.length > 1 && (
            <Seg
              label="Where"
              value={zone}
              on={setZone}
              options={[["all", "Anywhere"], ...zones.map((z) => [z, z === "Mid" ? "In Mid" : `At ${z}`] as const)]}
            />
          )}
        </Row>
        <div className={cx("explorer-grid", !B && "solo")}>
          <Side x={A} seconds={seconds} player={player} setPlayer={setPlayer} />
          {B ? (
            <div className="explorer-table">
              <Table a={A} b={B} note={zone === "all" ? "" : zone} />
              <Row gap={12} className="explorer-time">
                <span className="mono">+{seconds} s</span>
                <Slider value={seconds} on={setSeconds} max={20} step={1} label="Seconds after" />
              </Row>
              <p className="small">
                Maps show {att ? T : "their five"} this long after{fights ? " the fight" : ""}.{" "}
                {NO_GAPS[pair[0]] ?? "A clear gap is not proof that one caused the other."}
              </p>
            </div>
          ) : (
            <div className="explorer-table">
              {A.rows.length < 8 ? (
                <div className="few">
                  {A.rows.length === 1 ? "It happened once in these rounds." : `It happened ${A.rows.length} times.`} That is not enough to say anything about
                  what {T} do. The rounds are here to watch.
                </div>
              ) : (
                <button
                  className="act"
                  onClick={() =>
                    open({
                      title: A.label,
                      sub: `${T} win the round`,
                      rs: A.after.rs,
                      hit: (r) => !!r.w,
                      base: M.mix(pool).w / pool.length,
                      t: (r) => A.time.get(r.id) ?? 0,
                    })
                  }
                >
                  Open {plural(A.rows.length, "round")}
                </button>
              )}
            </div>
          )}
          {B && <Side x={B} seconds={seconds} player={player} setPlayer={setPlayer} second />}
        </div>
      </div>
    </div>
  );
}

function Table({ a, b, note }: { a: Half; b: Half; note: string }) {
  const { M, side, open } = usePlaycall();
  const who = side === "att" ? M.them.name : "They";
  const team = side === "att" ? M.attackers : M.defenders;
  const all = (x: Half) => x.after.rs;
  const moves = (x: Half) => x.after.rows.map((q) => q.r);
  /** label, rounds it is true in, out of which rounds */
  const rows: [string, (x: Half) => Round[], (x: Half) => Round[]][] = [
    [`${M.them.name} win the round`, (x) => all(x).filter((r) => r.w), all],
    ...M.sites.map((z): [string, (x: Half) => Round[], (x: Half) => Round[]] => [`${who} plant ${z}`, (x) => all(x).filter(endsAt(z)), all]),
    ["No plant", (x) => all(x).filter(endsAt("no")), all],
    [
      "Plant away from where most stood",
      (x) => x.after.rows.filter((q) => q.r.site && q.m.from !== "Mid" && q.r.site !== q.m.from).map((q) => q.r),
      (x) => x.after.rows.filter((q) => q.m.from !== "Mid").map((q) => q.r),
    ],
    [`Someone changes area in ${SPAN} s`, (x) => x.after.rows.filter((q) => q.m.moved.length).map((q) => q.r), moves],
    [
      `More of them together ${SPAN} s later`,
      (x) => x.after.rows.filter((q) => (M.crowd(q.r, Math.min(q.t + SPAN, q.r.dur), team(q.r))?.n ?? 0) > q.m.n).map((q) => q.r),
      moves,
    ],
  ];
  const show = (x: Half, label: string, hits: Round[], of: Round[], base: number) =>
    open({ title: note ? `${x.label}, ${note}` : x.label, sub: label, rs: of, hit: (r) => hits.includes(r), base, t: (r) => x.time.get(r.id) ?? 0 });
  const seconds = (list: number[]) => (list.length ? Math.round(median(list) ?? 0) : "–");
  return (
    <table>
      <tbody>
        {rows.map(([label, f, of]) => {
          const [ha, hb] = [f(a), f(b)];
          const [na, nb] = [of(a), of(b)];
          const clear = !NO_GAPS[a.key] && gap(ha.length, na.length, hb.length, nb.length).clear;
          return (
            <tr key={label} className={clear ? "clear" : ""}>
              <td>
                <button onClick={() => show(a, label, ha, na, pct(hb.length, nb.length) / 100)}>
                  {ha.length}
                  <i>/{na.length}</i>
                </button>
              </td>
              <td className="mid">
                <span>{label}</span>
                <Versus a={[ha.length, na.length]} b={[hb.length, nb.length]} />
              </td>
              <td>
                <button onClick={() => show(b, label, hb, nb, pct(ha.length, na.length) / 100)}>
                  {hb.length}
                  <i>/{nb.length}</i>
                </button>
              </td>
              <td className="clear-word" data-tip={clear ? "The 90% range of the gap leaves out zero" : "With this many rounds the gap could be chance"}>
                {clear ? "Clear" : ""}
              </td>
            </tr>
          );
        })}
        {(
          [
            ["From there to the plant, median", "toPlant"],
            ["First player to leave, median", "first"],
          ] as const
        ).map(([label, k]) => (
          <tr key={k}>
            <td>
              {seconds(a.after[k])}
              <i> s</i>
            </td>
            <td className="mid">
              <span>{label}</span>
            </td>
            <td>
              {seconds(b.after[k])}
              <i> s</i>
            </td>
            <td />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Side({
  x,
  seconds,
  player,
  setPlayer,
  second,
}: {
  x: Half;
  seconds: number;
  player: string | null;
  setPlayer: (n: string | null) => void;
  second?: boolean;
}) {
  const { M, H, side, open, go, frames } = usePlaycall();
  const color = second ? INK : OPP;
  const layer = useMemo(() => {
    const team = side === "att" ? M.attackers : M.defenders;
    const who = player ? (r: Round) => team(r).filter((j) => r.pn[j] === player) : team;
    const at = (r: Round) => x.time.get(r.id) ?? 0;
    const rs = x.rows.map((q) => q.r);
    return {
      rs,
      who,
      from: at,
      to: (r: Round) => Math.min(at(r) + Math.max(5, seconds), r.dur),
      heat: {
        a: H.density(
          H.points(
            rs.filter((r) => r.dur > at(r) + seconds),
            (r) => at(r) + seconds,
            { who },
          ),
          2.4,
        ),
        color,
        opacity: second ? 0.8 : 1,
      },
    };
  }, [M, H, side, x, seconds, player, color, second]);
  const movers = x.after.who.filter(([n]) => M.them.roster.includes(n)).slice(0, 4);
  return (
    <section className="explorer-side">
      <div className="explorer-head">
        <h2>
          <i style={{ background: color }} />
          {x.label}
        </h2>
        <span>{plural(x.after.n, "round")}</span>
      </div>
      <Fit>
        {(w, h) => (
          <Field w={w} h={h} box={frames.near} heat={layer.heat}>
            <Moves rs={layer.rs} from={layer.from} to={layer.to} who={layer.who} cap={3} min={0.4} />
          </Field>
        )}
      </Fit>
      <Ends
        mix={x.after.mix}
        h={28}
        color={(k) => (second ? (k === "no" ? "#1E2D47" : "#5B7296") : k === "no" ? "#3A1F2C" : "#B34A5C")}
        onPick={(z) => open({ title: x.label, sub: endsText(z), rs: x.after.rs, hit: endsAt(z), t: layer.from })}
      />
      <div className="movers">
        <span>Who moves</span>
        {movers.map(([n, k]) => {
          const [way, times] = count(
            x.after.movers.filter((q) => q.name === n),
            (q) => `${q.from} to ${q.to}`,
          )[0];
          return (
            <button
              key={n}
              className={cx(player === n && "on")}
              onClick={() => setPlayer(player === n ? null : n)}
              data-tip={`${n} changes area ${k} times in the next ${SPAN} s|Most often ${way}, ${times} times. Click to show only ${n}`}
            >
              <Agent a={M.agentMost(M.them, n)} size={34} color={OPP} />
              <b>{k}</b>
              <em>{way}</em>
            </button>
          );
        })}
        {!movers.length && <em>Nobody we can name</em>}
      </div>
      <div className="watch-rounds">
        <span>Watch</span>
        <Dots rs={x.after.rs} size={11} max={50} on={(r) => go("/round", { round: { id: r.id, t: x.time.get(r.id) ?? 0 } })} />
      </div>
    </section>
  );
}
