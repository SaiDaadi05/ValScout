"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { Finding } from "@/lib/operator/findings";
import type { Group } from "@/lib/operator/positions";
import { count, pct, plural } from "@/lib/playcall/math";
import { abilityName } from "@/lib/playcall/names";
import { Agent, cx, Fit } from "../../kit";
import { setOfFinding, useOperator, VIEWS } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { captionOf, FindingMap } from "./FindingMap";
import { Count, LevelMark, Quiet, useProof } from "./parts";

/** The scouting brief: who has it, when, where, and the few things that matter most. */
export function OverviewView() {
  const { M, side, setSide } = usePlaycall();
  const { O, B, other, pick, set, show } = useOperator();
  const [over, setOver] = useState<string | null>(null);
  const list = useMemo(() => O.F.pick(B.findings), [O, B]);
  const f = list.find((x) => x.key === (over ?? pick.finding)) ?? null;
  const players = O.H.players(B.op);
  const T = M.them.name;
  const [first, second] = players;
  const here = side === "def" ? "defense" : "attack";
  const normal = O.data.normal.rows[`${M.map.map}|${side === "def" ? 1 : 0}`];
  const zones = useMemo(() => count(B.op.flatMap((o) => (o.lead ? (O.P.openingZone(o, o.lead) ?? []) : [])), (z) => z), [O, B]);
  const support = useMemo(() => O.S.support(B.op), [O, B]);
  const help = useMemo(() => {
    const casts = B.op.flatMap((o) => {
      const seen = new Set<string>();
      return M.casts([o.r], (q) => q.own && q.t <= 25 && ["support", "near"].includes(O.U.relation(o, q))).filter((q) => !seen.has(q.a) && !!seen.add(q.a));
    });
    return count(casts, (q) => `${q.a}|${q.player}`)[0];
  }, [O, B, M]);
  const buy = useMemo(() => {
    const games = new Set(B.all.map((o) => o.game?.gid));
    return O.E.canPay(O.E.entries({ map: M.map.map, side: side === "def" ? 1 : 0 }).filter((e) => games.has(e.game.gid))).yes;
  }, [O, B, M, side]);
  const goTo = (x: Finding) => {
    const s = x.show;
    if (s.k === "tell") show("tells", { tell: s.tell.key });
    else if (s.k === "casts") show("utility", { part: "compare", ability: s.row.a });
    else if (s.k === "counter") show("counterplay", { counter: s.counter.key });
    else if (s.k === "open") show("positions", { spot: s.callout, player: null });
    else show(x.view);
  };
  const facts: [string, ReactNode, (() => void)?][] = [
    ["Carries it", <Who key="who" players={players} />, () => show("positions", { player: first?.[0] ?? null })],
    ...(normal
      ? [
          [
            "How often",
            <>
              {pct(B.op.length, B.all.length)}%<em>others here {pct(normal[1], normal[0])}%</em>
            </>,
            () => show("economy"),
          ] as [string, ReactNode, () => void],
        ]
      : []),
    [
      side === "def" ? "On attack" : "On defense",
      <>
        {other.op.length} of {other.all.length}
        <em>switch side</em>
      </>,
      () => setSide(side === "def" ? "att" : "def"),
    ],
    ["Opens", <>{zones.slice(0, 4).map(([z, n]) => `${z} ${n}`).join(", ")}</>, () => show("positions")],
    ...(support.of >= 5 && support.who[0]
      ? [
          [
            "Closest help",
            <>
              {support.who[0][0]}
              <em>
                close in {support.who[0][1]} of {support.of}
              </em>
            </>,
            () => show("utility", { part: "five" }),
          ] as [string, ReactNode, () => void],
        ]
      : []),
    ...(help
      ? [
          [
            "Its utility",
            <>
              {abilityName(help[0].split("|")[0])}
              <em>
                {help[0].split("|")[1]}, {help[1]} of {B.op.length}
              </em>
            </>,
            () => show("utility", { part: "compare" }),
          ] as [string, ReactNode, () => void],
        ]
      : []),
    ...(buy.n >= 4 && O.main
      ? [
          [
            "Buys one",
            <>
              {buy.k} of {buy.n}
              <em>when affordable</em>
            </>,
            () => show("economy"),
          ] as [string, ReactNode, () => void],
        ]
      : []),
  ];
  return (
    <div className="op-overview">
      <div className="op-map">
        <Fit>{(w, h) => <FindingMap f={f} os={B.op} w={w} h={h} onSpot={(g: Group) => show("positions", { spot: g.callout, player: null })} />}</Fit>
        <p className="op-caption">{captionOf(f, B.op.length, "")}</p>
      </div>
      <div className="op-brief">
        <h1>
          {first ? `${T} have an Operator in ${B.op.length} of ${B.all.length} ${here} rounds. ${second && second[1] >= first[1] * 0.35 ? `${first[0]} and ${second[0]} share it.` : `${first[0]} plays it.`}` : ""}
        </h1>
        <dl className="op-facts">
          {facts.map(([label, value, on]) => (
            <button key={label} onClick={on} disabled={!on}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </button>
          ))}
        </dl>
        <div className="op-findings">
          {list.map((x) => (
            <FindingRow key={x.key} f={x} on={pick.finding === x.key} set={() => set({ finding: pick.finding === x.key ? null : x.key })} hover={(h) => setOver(h ? x.key : null)} goTo={() => goTo(x)} />
          ))}
          {!list.length && <Quiet title="No reliable habit in these rounds">{plural(B.op.length, "Operator round")} is not enough to say more than where it stood. The rounds themselves are in the library.</Quiet>}
        </div>
      </div>
    </div>
  );
}

function Who({ players }: { players: [string, number][] }) {
  const { M } = usePlaycall();
  const { B } = useOperator();
  const [a, b] = players;
  if (!a) return null;
  return (
    <>
      <Agent a={M.agentNow(M.them, a[0])} size={22} color="transparent" />
      {a[0]} {a[1]}
      {b && (
        <em>
          then {b[0]} {b[1]}
        </em>
      )}
      {!b && <em>nobody else, of {B.op.length}</em>}
    </>
  );
}

function FindingRow({ f, on, set, hover, goTo }: { f: Finding; on: boolean; set: () => void; hover: (on: boolean) => void; goTo: () => void }) {
  const proof = useProof();
  const { show } = useOperator();
  const rounds = f.right.length + f.wrong.length > 0;
  return (
    <div className={cx("op-finding", on && "on")} onPointerEnter={() => hover(true)} onPointerLeave={() => hover(false)}>
      <button className="op-finding-main" onClick={set} aria-expanded={on}>
        <Count k={f.k} n={f.n} />
        <span>
          <b>{f.text}</b>
          <em>
            {pct(f.k, f.n)}%{f.against && `, ${f.against}`}
          </em>
        </span>
        <LevelMark level={f.level} word={false} size={13} />
      </button>
      {on && (
        <div className="op-finding-more">
          <LevelMark level={f.level} />
          {rounds && (
            <button className="link" onClick={() => proof(f.text, f.right, f.wrong, { base: f.base ?? undefined })}>
              See the rounds
            </button>
          )}
          {rounds && (
            <button className="link" onClick={() => show("rounds", { set: setOfFinding(f), round: null })}>
              In the library
            </button>
          )}
          <button className="link" onClick={goTo}>
            {`Open ${VIEWS.find((v) => v.key === f.view)!.label}`}
          </button>
        </div>
      )}
    </div>
  );
}
