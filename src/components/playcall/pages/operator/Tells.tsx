"use client";

import { useMemo, useState } from "react";
import type { OpRound } from "@/lib/operator/ownership";
import { KINDS, SIGHT_NAME, SIGHT_TEXT, type Tell, type TellKind } from "@/lib/operator/tells";
import { clock, pct, plural } from "@/lib/playcall/math";
import { inZone } from "@/lib/playcall/names";
import { OPP } from "../../colors";
import { Field, MapText } from "../../field";
import { cx, Fit, Row, Seg } from "../../kit";
import { setOf, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { useOpenings } from "./FindingMap";
import { ByGame, Count, Cues, LevelMark, Marks, More, PinButton, Quiet, roundLine, Share, Throws, useProof, useZoneFill } from "./parts";
import { Controls, ReplayMap, Track, useReplay, useReplayKeys } from "./Replay";

/** Short name of what a tell says, for the list. */
const says = (x: Tell) => x.target.short;

/** What gives their Operator away: whether there is one, where it is, who is with it and what it does next. */
export function TellsView() {
  const { O, B, pick, set } = useOperator();
  const [kind, setKind] = useState<TellKind | "all">("all");
  const [tail, setTail] = useState(false);
  const { tells, tried } = B.tells;
  const has = KINDS.filter((k) => tells.some((x) => x.target.kind === k.key));
  const list = kind === "all" || !has.some((k) => k.key === kind) ? [...tells] : tells.filter((x) => x.target.kind === kind);
  // where it is matters most in the round, so that question comes first
  const order = (x: Tell) => KINDS.findIndex((k) => k.key === x.target.kind);
  list.sort((a, b) => order(a) - order(b) || b.score - a.score);
  const cur = list.find((x) => x.key === pick.tell);
  // one cue can answer two questions. The list names it once and keeps the rest back
  const short = (rows: Tell[], n: number) => {
    const once = rows.filter((x, i) => rows.findIndex((y) => y.cue.label === x.cue.label) === i).slice(0, n);
    return kind !== "all" || tail ? rows : cur && rows.includes(cur) && !once.includes(cur) ? [...once, cur] : once;
  };
  const live = short(list.filter((x) => x.sight !== "record"), 5);
  const record = short(list.filter((x) => x.sight === "record"), 3);
  const shown = cur ?? live[0] ?? record[0];
  const checks = useMemo(
    () =>
      (["location", "presence"] as const).flatMap((k) => {
        const v = O.T.validate(B.rounds, [k]);
        return v && v.n >= 8 ? [{ k, v }] : [];
      }),
    [O, B],
  );
  if (!shown)
    return (
      <Quiet title="No reliable tell in these rounds">
        {tried ? `${tried} possible cues were tried on ${plural(B.rounds.length, "round")}. None says clearly more than a guess.` : "There are too few Operator rounds to try any."} Clear a filter to look at more rounds.
      </Quiet>
    );
  return (
    <div className="op-tells">
      <div className="op-tell-list">
        <div className="op-words">
          {([["all", "All"], ...has.map((k) => [k.key, k.label])] as [TellKind | "all", string][]).map(([k, label]) => (
            <button key={k} className={cx("toggle", kind === k && "on")} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="op-tell-rows">
          {([[live, "Players can notice it"], [record, "Recording only, to prepare"]] as const).map(
            ([rows, label]) =>
              rows.length > 0 && (
                <div key={label}>
                  <h3>{label}</h3>
                  {rows.map((x) => (
                    <button key={x.key} className={cx(x === shown && "on")} aria-pressed={x === shown} onClick={() => set({ tell: x.key })}>
                      <Cues icons={x.cue.icons} size={24} />
                      <span>
                        <b>{x.cue.label}</b>
                        <em>{says(x)}</em>
                      </span>
                      <Count k={x.c.a.k} n={x.c.a.n} />
                      <LevelMark level={x.c.level} word={false} size={12} />
                    </button>
                  ))}
                </div>
              ),
          )}
          {kind === "all" && <More n={tail ? 1 : list.length - live.length - record.length} open={tail} set={setTail} />}
        </div>
        <p className="small" tabIndex={0} data-tip="How they were found|Every cue is tried on every question. The levels allow for the number of tries, so luck gets few through. Rounds in which the Operator had already shown itself do not count. For the check on later matches, tells are found again in the first half of the matches only.">
          {tried} cues tried, {tells.length} kept.
          {checks.length > 0 && " Checked on later matches: "}
          {checks.map(({ k, v }, i) => (
            <span key={k}>
              {i > 0 && ", "}
              {k === "location" ? "where it is" : "is there one"} {v.k} of {v.n} right, a guess {Math.round(v.base * 100)}%
            </span>
          ))}
          {checks.length > 0 && "."}
        </p>
      </div>
      <OneTell key={shown.key} x={shown} />
    </div>
  );
}

type Look = "map" | "right" | "wrong";

function OneTell({ x }: { x: Tell }) {
  const { M, frames } = usePlaycall();
  const { O, show } = useOperator();
  const proof = useProof();
  const fill = useZoneFill();
  const [look, setLook] = useState<Look>("map");
  const [ix, setIx] = useState(0);
  const all = useMemo(() => [...x.right, ...x.wrong], [x]);
  const marks = useOpenings(all);
  const right = useMemo(() => new Set(x.right.map((o) => o.id)), [x]);
  const casts = useMemo(() => all.flatMap((o) => x.cue.casts?.(o) ?? []), [all, x]);
  const at = (o: OpRound) => Math.max(0, x.cue.casts?.(o)[0]?.t ?? x.cue.t);
  const examples = look === "wrong" ? x.wrong : x.right;
  const o = examples[Math.min(ix, examples.length - 1)];
  const kind = KINDS.find((k) => k.key === x.target.kind)!;
  const about = x.target.kind === "presence" || x.target.kind === "economy";
  const own = x.cue.icons.some((i) => i.k === "ability") && casts.length > 0 && casts.filter((q) => O.H.byId.get(q.r.id)!.start.some((c) => c.j === q.j)).length > casts.length / 2;
  const holds = (k: "right" | "wrong") => (k === "right" ? x.right : x.wrong).length;
  return (
    <>
      <div className="op-map">
        <Row justify="space-between">
          <Seg
            label="Show"
            value={look}
            on={(v) => {
              setLook(v);
              setIx(0);
            }}
            options={[
              ["map", `All ${all.length} rounds`],
              ...(x.right.length ? [["right", `Right ${holds("right")}`] as const] : []),
              ...(x.wrong.length ? [["wrong", `Wrong ${holds("wrong")}`] as const] : []),
            ]}
          />
          {look !== "map" && o && (
            <Row gap={8}>
              <button className="icon-btn" onClick={() => setIx((ix + examples.length - 1) % examples.length)} aria-label="Previous example">
                ‹
              </button>
              <span className="small">
                {Math.min(ix, examples.length - 1) + 1} of {examples.length}: {roundLine(o)}
              </span>
              <button className="icon-btn" onClick={() => setIx((ix + 1) % examples.length)} aria-label="Next example">
                ›
              </button>
            </Row>
          )}
        </Row>
        {look === "map" || !o ? (
          <>
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full} fill={fill(x.target.z)}>
                  <Marks marks={marks.map((m) => ({ ...m, good: about || right.has(m.o.id) }))} on={(m) => proof(roundLine(m.o), [m.o], [], { t: at })} />
                  <Throws casts={casts} />
                  {x.cue.z && !casts.length && (
                    <MapText u={M.zoneCenter(x.cue.z)[0]} v={M.zoneCenter(x.cue.z)[1] + 0.08} size={13} color="#EAF0F9">
                      {x.cue.watch}
                    </MapText>
                  )}
                </Field>
              )}
            </Fit>
            <p className="op-caption">
              {marks.length ? `Dots: where the Operator opened in these rounds${about ? "" : `, filled when ${x.target.short}`}.` : "None of these rounds had an Operator whose spot can be read."}
              {casts.length > 0 && " Icons: where it was thrown from."}
            </p>
          </>
        ) : (
          <Example key={o.id} o={o} start={at(o)} />
        )}
      </div>
      <div className="op-inspect op-tell">
        <div>
          <p className="op-tell-ask">{kind.ask}</p>
          <h2>{x.cue.label}</h2>
          <Row gap={12}>
            <Cues icons={x.cue.icons} size={34} />
            <p className="small">
              {x.cue.watch}, {O.T.when(x)}
              {own && ". It is the Operator player's own utility"}
            </p>
          </Row>
        </div>
        <div className="op-ways">
          <Way
            title={`When you see it, ${x.target.short}`}
            k={x.c.a.k}
            n={x.c.a.n}
            k0={x.c.b.k}
            n0={x.c.b.n}
            other="without it"
            on={() => proof(`${x.cue.label}: ${x.target.short}`, x.right, x.wrong, { base: Math.round(x.base * 100), t: at })}
          />
          <Way
            title={`When ${x.target.short}, you see it`}
            k={x.back.k}
            n={x.back.n}
            k0={x.back.k0}
            n0={x.back.n0}
            other="when not"
            on={() => proof(`${x.target.label}: ${x.cue.label}`, x.right, x.missed, { t: at })}
          />
        </div>
        <ByGame right={x.right} wrong={x.wrong} on={(q) => proof(roundLine(q), [q], [], { t: at })} />
        <dl className="op-rows">
          <div>
            <dt>Evidence</dt>
            <dd>
              <LevelMark level={x.c.level} />
            </dd>
          </div>
          <div>
            <dt>Who sees it</dt>
            <dd tabIndex={0} data-tip={`${SIGHT_NAME[x.sight]}|${SIGHT_TEXT[x.sight]}`}>
              {SIGHT_NAME[x.sight]}
              {x.sight !== "record" && x.noticed < 1 && `, in ${pct(Math.round(x.noticed * all.length), all.length)}% of these`}
            </dd>
          </div>
          {x.now && M.them.since && (
            <div>
              <dt>{M.them.since.label}</dt>
              <dd>{x.now[1] ? `${x.now[0]} of ${x.now[1]}` : "has not come up"}</dd>
            </div>
          )}
          {x.open && x.open.n > x.c.a.n && (
            <div>
              <dt>Every round</dt>
              <dd tabIndex={0} data-tip="Every round with this cue|Also those without an Operator, which nobody can tell apart unless the Operator is known">
                {x.open.k} of {x.open.n}, also counting rounds with no Operator
              </dd>
            </div>
          )}
        </dl>
        <div className="op-answer">
          <h3>What to do, general principle</h3>
          <p>{x.response}</p>
        </div>
        <Row gap={18}>
          <button className="act" onClick={() => proof(`${x.cue.label}: ${x.target.short}`, x.right, x.wrong, { base: Math.round(x.base * 100), t: at })}>
            Open {plural(all.length, "round")}
          </button>
          <PinButton k={`tell.${x.key}`} />
          <button className="link" onClick={() => show("rounds", { set: setOf(`${x.cue.label}: ${x.target.short}`, x.right, x.wrong), round: null })}>
            Library
          </button>
        </Row>
      </div>
    </>
  );
}

/** One direction of a tell, against the rounds it is compared with. */
function Way({ title, k, n, k0, n0, other, on }: { title: string; k: number; n: number; k0: number; n0: number; other: string; on: () => void }) {
  return (
    <button onClick={on}>
      <span className="op-way-title">{title}</span>
      <span className="hero">
        {pct(k, n)}
        <i>%</i>
      </span>
      <Share k={k} n={n} base={n0 ? k0 / n0 : null} width="100%" color={OPP} />
      <em>
        {k} of {n}, {other} {k0} of {n0}
      </em>
    </button>
  );
}

function Example({ o, start }: { o: OpRound; start: number }) {
  const { O } = useOperator();
  const c = useReplay(o, start);
  const step = useReplayKeys(c, O.W.beats(o));
  return (
    <>
      <ReplayMap o={o} clock={c} focus />
      <Controls clock={c} o={o} step={step}>
        <span className="small" style={{ marginLeft: "auto" }}>
          The cue is there at {clock(start)}
          {o.lead && O.P.openingZone(o, o.lead) ? `. The Operator opened ${inZone(O.P.openingZone(o, o.lead)!)}` : ""}
        </span>
      </Controls>
      <Track o={o} clock={c} />
    </>
  );
}
