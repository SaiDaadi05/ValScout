"use client";

import { useMemo, useState } from "react";
import type { OpRound } from "@/lib/operator/ownership";
import type { Fact } from "@/lib/operator/players";
import { title } from "@/lib/format";
import { gap, plural } from "@/lib/playcall/math";
import { agentName } from "@/lib/playcall/names";
import { GRAY, OPP } from "../../colors";
import { Field } from "../../field";
import { Agent, cx, Pick, Row, type Option } from "../../kit";
import { useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { More, Share, SpotNames, Spots, useProof } from "./parts";

interface Version {
  key: string;
  label: string;
  player: string;
  keep: (o: OpRound) => boolean;
}

/** One player with the Operator, and the same player or another one to hold them against. */
export function useVersions() {
  const { O, B, pick } = useOperator();
  const [against, setAgainst] = useState("none");
  const players = O.H.players(B.op);
  const player = players.some(([n]) => n === pick.player) ? pick.player! : (players[0]?.[0] ?? "");
  const all = useMemo(() => {
    const mine = (o: OpRound) => o.start.find((c) => O.H.name(o, c) === player);
    const forward = (o: OpRound) => {
      const c = mine(o);
      const at = c ? O.P.openingCallout(o, c) : -1;
      return at < 0 ? null : O.X.forwardOf(at, o.r.s);
    };
    const alone = (o: OpRound) => {
      const l = o.lead && O.H.name(o, o.lead) === player ? O.S.company(o, 15) : null;
      return l ? l[0].d > 20 : null;
    };
    const agents = O.Y.profile(player, B.op).agents;
    const pairs: { key: string; label: string; a: Version; b: Version }[] = [];
    const own = (key: string, label: string, keep: Version["keep"]): Version => ({ key, label, player, keep });
    for (const [n] of players.filter(([x]) => x !== player))
      pairs.push({ key: `p.${n}`, label: n, a: own("all", player, () => true), b: { key: n, label: n, player: n, keep: () => true } });
    if (agents.length > 1 && agents[1][1] >= 3) {
      const on = (agent: string) => own(agent, `On ${agentName(agent)}`, (o) => O.H.agent(o, mine(o)!) === agent);
      pairs.push({ key: "agent", label: `${agentName(agents[0][0])} and ${agentName(agents[1][0])}`, a: on(agents[0][0]), b: on(agents[1][0]) });
    }
    pairs.push({ key: "forward", label: "Forward and back", a: own("fwd", "Opens forward", (o) => forward(o) === true), b: own("back", "Opens back", (o) => forward(o) === false) });
    pairs.push({ key: "alone", label: "Alone and helped", a: own("alone", "Alone at 1:25", (o) => alone(o) === true), b: own("help", "Teammate close", (o) => alone(o) === false) });
    return pairs;
  }, [O, B, player, players]);
  const pair = all.find((x) => x.key === against);
  const a: Version = useMemo(() => pair?.a ?? { key: "all", label: player, player, keep: () => true }, [pair, player]);
  const b = pair?.b ?? null;
  return { players, player, a, b, all, against, setAgainst };
}
type Versions = ReturnType<typeof useVersions>;

export function VersionPicker({ versions: { players, player, all, against, setAgainst } }: { versions: Versions }) {
  const { set } = useOperator();
  return (
    <div>
      <div className="op-list" role="radiogroup" aria-label="Player">
        {players.map(([n, k]) => (
          <button
            key={n}
            role="radio"
            aria-checked={n === player}
            className={cx(n === player && "on")}
            onClick={() => {
              set({ player: n });
              setAgainst("none");
            }}
          >
            {n}
            <em>{k}</em>
          </button>
        ))}
      </div>
      <h3 style={{ marginTop: 22 }}>Compare</h3>
      <Pick value={against} on={setAgainst} options={[["none", "Nobody"], ...all.map((x): Option<string> => [x.key, x.label])]} />
    </div>
  );
}

function useMarks(v: Version | null) {
  const { O, B } = useOperator();
  return useMemo(
    () =>
      v
        ? B.op.flatMap((o) => {
            const c = o.start.find((x) => O.H.name(o, x) === v.player);
            const m = c && v.keep(o) ? O.P.opening(o, c) : null;
            return m ? [m] : [];
          })
        : [],
    [O, B, v],
  );
}

export function VersionMap({ versions: { a, b }, w, h }: { versions: Versions; w: number; h: number }) {
  const { frames } = usePlaycall();
  const { O } = useOperator();
  const [ma, mb] = [useMarks(a), useMarks(b)];
  const [ga, gb] = useMemo(() => [O.P.groups(ma, 7, 1), O.P.groups(mb, 7, 1)], [O, ma, mb]);
  const heat = useMemo(() => ({ points: ma, sigma: 2.4, opacity: 0.75 }), [ma]);
  const max = Math.max(1, ...[...ga, ...gb].map((g) => g.marks.length));
  return (
    <Field w={w} h={h} box={frames.full} heat={heat}>
      {b && <Spots groups={gb} total={mb.length} max={max} color={GRAY} quiet />}
      <Spots groups={ga} total={ma.length} max={max} />
      <SpotNames groups={ga} max={max} />
    </Field>
  );
}

/** What tells most about how somebody plays the Operator. The rest opens below. */
const MAIN = ["forward", "first", "won", "company", "rotates", "kill", "lives", "wins"];

const valueOf = (f: Fact) => (f.k !== undefined ? `${f.k}/${f.n}` : f.value == null ? "none" : f.unit === "s" ? `${Math.round(f.value)} s in` : `${Math.round(f.value)} ${f.unit}`);

/** The short brief on one player, or on two next to each other. */
export function Profile({ versions: { player, a, b } }: { versions: Versions }) {
  const { M, map } = usePlaycall();
  const { O, B } = useOperator();
  const proof = useProof();
  const A = useMemo(() => O.Y.profile(a.player, B.op, a.keep), [O, B, a]);
  const other = useMemo(() => (b ? O.Y.profile(b.player, B.op, b.keep) : null), [O, B, b]);
  const maps = useMemo(() => O.Y.everywhere(player), [O, player]);
  const top = A.spots[0];
  const [tail, setTail] = useState(false);
  const known = A.facts.filter((f) => f.n > 0);
  const facts = known.filter((f) => tail || MAIN.includes(f.key));
  const agent = A.agents[0]?.[0] ?? M.agentNow(M.them, a.player);
  const from = (f: Fact) => other?.facts.find((x) => x.key === f.key);
  return (
    <>
      <Row gap={12}>
        <Agent a={agent} size={40} color={OPP} />
        <div style={{ minWidth: 0 }}>
          <h2>{b ? `${a.label} and ${b.label[0].toLowerCase() === b.label[0] || b.player !== a.player ? b.label : b.label.toLowerCase()}` : player}</h2>
          <p className="small op-one-line">
            {plural(A.rounds.length, "Operator round")}
            {other ? ` against ${other.rounds.length}` : top ? `, most at ${O.H.place(top.callout)} (${top.rounds.length})` : ""}
          </p>
        </div>
      </Row>
      <div className={cx("op-profile", other && "two")}>
        {other && (
          <div className="op-profile-head">
            <span />
            <b className="op">{a.label}</b>
            <b>{b!.label}</b>
          </div>
        )}
        {facts.map((f) => {
          const o = from(f);
          const clear = !!o && f.k !== undefined && o.k !== undefined && gap(f.k, f.n, o.k, o.n).clear;
          return (
            <button key={f.key} data-tip={`${f.label}|${f.about}${clear ? ". The difference is clear" : ""}`} onClick={() => proof(`${a.player}: ${f.label.toLowerCase()}`, f.rounds, f.k !== undefined ? A.rounds.filter((r) => !f.rounds.includes(r)) : [])}>
              <span>{f.label}</span>
              {!other && (f.k !== undefined ? <Share k={f.k} n={f.n} width="100%" /> : <span />)}
              <b className={cx(f.n < 5 && "few-rounds")}>{valueOf(f)}</b>
              {other && <b className={cx("against", clear && "clear", o && o.n < 5 && "few-rounds")}>{o && o.n ? valueOf(o) : "none"}</b>}
            </button>
          );
        })}
        <More n={known.filter((f) => !MAIN.includes(f.key)).length} open={tail} set={setTail} />
      </div>
      <p className="small">
        {other
          ? "White: a clear difference. The rest could be chance."
          : `Every map: ${maps
              .slice(0, 5)
              .map((m) => `${title(m.map)} ${m.n}`)
              .join(", ")}${map && maps[0] ? `. On ${title(map)}: ${maps.find((m) => m.map === map)?.att ?? 0} on attack` : ""}.`}
      </p>
    </>
  );
}
