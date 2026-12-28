"use client";

import type { ReactNode } from "react";
import { inZone } from "@/lib/playcall/names";
import { count, pct, plural } from "@/lib/playcall/math";
import { OPP } from "../../colors";
import { Agent, cx, Edit, Range } from "../../kit";
import { useBriefing, useGoTo, useOperator, useOperatorHere } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Suggested } from "../../Present";
import { Icon } from "../../rounds/kit";
import { FindingMap } from "./FindingMap";
import { LevelMark, Scope, useProof } from "./parts";

/** What other pages say about the Operator. All of it comes from the Operator section and leads there. */

/** The player with the Operator on top of the list of players to know, which stays as long as it was. */
export function OperatorToKnow({ others }: { others: ReactNode[] }) {
  return useOperatorHere().O ? <ToKnow others={others} /> : others;
}
function ToKnow({ others }: { others: ReactNode[] }) {
  const { M } = usePlaycall();
  const { O, B, show } = useOperator("def");
  const { list, line } = useBriefing("def");
  const [who] = O.H.players(B.op);
  if (!who || B.op.length < 6) return others;
  const [zone] = count(
    B.op.flatMap((o) => (o.lead ? (O.P.openingZone(o, o.lead) ?? []) : [])),
    (z) => z,
  );
  const tip = list.find((f) => f.topic !== "spot") ?? list[0];
  return [
    <button key="operator" className="watch" onClick={() => show("overview")}>
      <span className="op-face">
        <Agent a={M.agentNow(M.them, who[0])} size={44} color={OPP} />
        <i>
          <Scope size={13} />
        </i>
      </span>
      <span>
        <b>{who[0]}, Operator</b>
        In {B.op.length} of {B.all.length} defense rounds{zone && `, most ${inZone(zone[0])}`}
        {tip && <em>{line(tip).replace(/^Expect an Operator/, "Expect it")}</em>}
      </span>
    </button>,
    ...others.slice(0, 2),
  ];
}

/** The lines of the player brief as rows of the call sheet. */
export function OperatorCalls() {
  return useOperatorHere().O ? <Calls /> : null;
}
function Calls() {
  const { M, side } = usePlaycall();
  const { B, saved } = useOperator();
  const { list, line, write } = useBriefing();
  const goTo = useGoTo();
  const proof = useProof();
  if (!list.length) return null;
  return (
    <>
      <div className="sheet-group">
        {M.them.name} Operator, {B.op.length} of {B.all.length} {side === "def" ? "defense" : "attack"} rounds
      </div>
      {list.map((f) => (
        <div key={f.key} className="call">
          <div className="call-row op-call">
            <span className="op-call-mark">
              <Scope size={18} />
            </span>
            <button className="see" onClick={() => goTo(f)}>
              <b>{f.text}</b>
            </button>
            <FindingMap f={f} os={B.op} w={118} h={96} small />
            <button className="outcome" onClick={() => proof(f.text, f.right, f.wrong, { base: f.base ?? undefined })}>
              <Range k={f.k} n={f.n} base={f.base ?? undefined} width={350} h={26} />
              <span>
                <b>
                  {f.k} of {f.n}
                </b>{" "}
                {pct(f.k, f.n)}%{f.against && `, ${f.against}`}
              </span>
              <LevelMark level={f.level} />
            </button>
            <div className="say-cell">
              <Edit label="Line for the players" className={cx("say-line", saved.lines[f.key] && "ok")} value={line(f)} on={(v) => write(f.key, v)} />
              <span className="action">
                In the player brief <Suggested ok={!!saved.lines[f.key]} />
              </span>
            </div>
            <span className="faint caller">Everyone</span>
          </div>
        </div>
      ))}
    </>
  );
}

/** Way into the signs of the Operator from the list with all the others. */
export function OperatorTells() {
  const { O } = useOperatorHere();
  return O ? <TellsLink /> : null;
}
function TellsLink() {
  const { B, show } = useOperator();
  const n = B.tells.tells.length;
  return n ? (
    <button className="more" onClick={() => show("tells")}>
      {n === 1 ? "The sign" : `${n} signs`} of their Operator
      <Icon name="right" size={0.8} />
    </button>
  ) : null;
}

/** Rounds in which a player starts with the Operator, for their page. */
export function OperatorRounds({ name }: { name: string }) {
  return useOperatorHere().O ? <RoundsLink name={name} /> : null;
}
function RoundsLink({ name }: { name: string }) {
  const { O, B, show } = useOperator();
  const n = B.op.filter((o) => o.start.some((c) => O.H.name(o, c) === name)).length;
  return n ? (
    <button className="more" onClick={() => show("positions", { player: name, spot: null })}>
      With the Operator, {plural(n, "round")}
      <Icon name="right" size={0.8} />
    </button>
  ) : null;
}
