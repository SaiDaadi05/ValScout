"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { title } from "@/lib/format";
import { clock, lower, monthOf, noDot, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { abilityName, agentName } from "@/lib/playcall/names";
import { noRead, type Read } from "@/lib/playcall/reads";
import { OPP, OUR } from "../colors";
import { Field, Formation, Moves } from "../field";
import { Ability, Agent, cx, Edit, evidenceOf, Fit, Row, Seg, useSince } from "../kit";
import { usePlaycall } from "../PlaycallContext";
import { Suggested } from "../Present";
import { ReadMap, useReadData } from "../ReadMap";
import { OperatorToKnow } from "./operator/Elsewhere";

/** The plan on one printable page, and one card for each of our players. */
export function Brief() {
  const { M, resetPlan } = usePlaycall();
  const [who, setWho] = useState("team");
  return (
    <div className="brief">
      <Row justify="space-between" className="no-print">
        <Seg label="Page" value={who} on={setWho} options={[["team", "Team page"], ...M.us.lineup.map((n) => [n, n] as const)]} />
        <Row gap={18}>
          <Link className="link" href="/brief/matchup">
            Matchup on all maps
          </Link>
          <button className="link" onClick={resetPlan} data-tip="Undo every edit, approval and added call">
            Reset
          </button>
          <button className="link" onClick={() => window.print()}>
            Print or save PDF
          </button>
        </Row>
      </Row>
      {who === "team" ? <TeamPage pick={setWho} /> : <PlayerCard key={who} name={who} />}
    </div>
  );
}

function TeamPage({ pick }: { pick: (name: string) => void }) {
  const { M, V, P, R, map, plan, calls, readById, go } = usePlaycall();
  const { since } = useSince();
  const T = M.them.name;
  const reads = plan.map(readById).filter((x): x is Read => !!x);
  const theirs = reads.filter((x) => x.side === "att");
  const ours = reads.filter((x) => x.side === "def");
  const approved = plan.filter((id) => calls(id).ok).length;
  const watch = useMemo(() => P.watch("att"), [P]);
  const withFirst = (rs: Round[], won: 0 | 1) => {
    const L = rs.filter((r) => M.fight(r)?.won === won);
    return `${L.filter((r) => r.w).length} of ${L.length}`;
  };
  const dates = M.them.games.map((g) => g.date).sort();
  const [from, to] = [dates[0], dates[dates.length - 1]];
  const columns = (n: number, least: number) => ({ gridTemplateColumns: `repeat(${Math.max(least, n)}, minmax(0, 1fr))` });
  return (
    <div className="brief-page">
      <div className="brief-head">
        <h1>
          {T} on {title(map ?? "")}
        </h1>
        <Row gap={5}>
          {M.them.lineup.map((n) => (
            <Agent key={n} a={M.agentNow(M.them, n)} size={38} color={OPP} tip={n} />
          ))}
        </Row>
        <p>
          Get the first kill. With it {T} win {withFirst(R.ATT, 1)} attack rounds and {withFirst(R.DEF, 1)} defense rounds. Without it, {withFirst(R.ATT, 0)}{" "}
          and {withFirst(R.DEF, 0)}.
        </p>
      </div>
      <div className="brief-defend">
        <h3>When we defend</h3>
        <div className="brief-calls" style={columns(theirs.length, 3)}>
          {theirs.map((x) => (
            <PlannedCall key={x.id} x={x} />
          ))}
          {!theirs.length && <p className="small">Nothing in the plan yet. Add a call from the call sheet.</p>}
        </div>
      </div>
      <div className="brief-rest">
        <div>
          <h3>When we attack</h3>
          <div className="brief-calls" style={columns(ours.length, 2)}>
            {ours.map((x) => (
              <PlannedCall key={x.id} x={x} />
            ))}
            {!ours.length && <p className="small">Nothing in the plan yet. Add a call with {T} defend picked at the top.</p>}
          </div>
        </div>
        <div>
          <h3>Players to know</h3>
          <OperatorToKnow
            others={watch.map((w) => (
              <button key={w.name} className="watch" onClick={() => go("/overview", { player: w.name, side: "att" })}>
                <Agent a={M.agentNow(M.them, w.name)} size={44} color={OPP} />
                <span>
                  <b>{w.name}</b>
                  {w.line}
                  {w.habit && (
                    <em>
                      {w.habit.callout} at {clock(w.habit.t)}, {w.habit.k} of {w.habit.n}
                    </em>
                  )}
                </span>
              </button>
            ))}
          />
        </div>
        <div>
          <h3>Who does what</h3>
          {M.us.lineup.map((n) => {
            const own = plan.find((id) => calls(id).to === n);
            const post = P.posts[n];
            return (
              <button key={n} className="job" onClick={() => pick(n)}>
                <Agent a={M.agentNow(M.us, n)} size={34} color={OUR} />
                <b>{n}</b>
                <span>{own ? `Calls “${noDot(calls(own).say)}”` : post.n ? `Holds ${post.callout}, calls what comes` : "No rounds here yet, pick a spot"}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="brief-foot">
        {approved === plan.length ? "All calls approved by staff." : `${approved} of ${plural(plan.length, "call")} approved. The rest are suggestions.`} All
        rounds counted: {T} on {title(map ?? "")}, {plural(M.them.games.length, "map")}, {monthOf(from)}
        {monthOf(from) === monthOf(to) && from.slice(0, 4) === to.slice(0, 4) ? "" : ` to ${monthOf(to)}`} {to.slice(0, 4)}, GRID data.
        {since ? ` “${since.label}” is the lineup you face.` : ""}
        {V.recorded(R.ATT[0] ?? M.them.r[0]) < 0.6 ? " Many positions are estimated between two records." : ""}
      </div>
    </div>
  );
}

function PlannedCall({ x }: { x: Read }) {
  const { M, calls, edit, open, frames } = usePlaycall();
  const { line } = useSince();
  const d = useReadData()(x);
  const c = calls(x.id);
  const none = noRead(d);
  return (
    <div className="brief-call">
      <Fit className="brief-map">{(w, h) => <ReadMap x={x} d={d} w={w} h={h} box={frames.near} />}</Fit>
      <b>{x.name}</b>
      <button className="brief-count" onClick={() => open(evidenceOf(x, d))}>
        {none && x.side === "att" ? (
          <>
            No read{" "}
            <span>
              {M.sites.map((z) => `${z} ${d.mix.by[z]}`).join(", ")}, none {d.mix.no}
            </span>
          </>
        ) : (
          <>
            {d.judge.k} of {d.judge.n}{" "}
            <span>
              {x.side === "att" ? `plant ${x.z}` : lower(x.want)}
              {line(d.judge) ? `. ${line(d.judge)}` : ""}
            </span>
          </>
        )}
      </button>
      <Edit label="Call" className={cx("say", c.ok && "ok")} value={c.say} on={(say) => edit(x.id, { say })} />
      <span className="action">
        <Edit label="Action" value={c.act} on={(act) => edit(x.id, { act })} /> <Suggested ok={c.ok} />
      </span>
    </div>
  );
}

/** For one of our players: who they meet, with whom, where, when, and their job. */
function PlayerCard({ name }: { name: string }) {
  const { M, V, P, H, map, plan, calls, edit, readById, go, frames } = usePlaycall();
  const T = M.them.name;
  const { post, z, fights, meet } = useMemo(() => P.meets(name), [P, name]);
  const heat = useMemo(() => ({ a: H.density(fights, 2) }), [H, fights]);
  const mine = plan.filter((id) => calls(id).to === name);
  const where = z === "Mid" ? "in Mid" : `around ${z}`;
  const example = meet ? (V.example(meet.rs.filter((r) => r.site === z)) ?? meet.rs[0]) : undefined;
  return (
    <div className="player-card">
      <Fit className="card-map">
        {(w, h) => (
          <Field
            w={w}
            h={h}
            box={frames.full}
            heat={fights.length ? heat : null}
            labels={[...new Set([post.callout, ...(meet?.where.slice(0, 2).map(([c]) => c) ?? [])])]}
          >
            {meet && (
              <>
                <Moves rs={meet.rs} from={2.5} to={25} who={(r) => [r.pn.indexOf(meet.player)]} cap={1} />
                <Formation rs={meet.rs} t={15} names={[meet.player, ...(meet.mate ? [meet.mate.name] : [])]} r={26} second={false} />
              </>
            )}
          </Field>
        )}
      </Fit>
      <div className="card-text">
        <Row gap={16}>
          <Agent a={M.agentNow(M.us, name)} size={72} color={OUR} />
          <div>
            <h1>{name}</h1>
            <p className="small">
              {T} attack, {title(map ?? "")}.{" "}
              {post.n ? `You usually hold ${post.callout}, ${post.k} of ${post.n} rounds` : `No rounds of yours here yet, so ${post.callout} is a guess`}
            </p>
          </div>
        </Row>
        {meet ? (
          <div className="card-facts">
            <span>You meet</span>
            <Row gap={10}>
              <Agent a={M.agentNow(M.them, meet.player)} size={46} color={OPP} />
              <b>
                {meet.player}, {agentName(M.agentNow(M.them, meet.player))}
                <em>
                  {meet.k} of {meet.n} early fights {where}
                </em>
              </b>
            </Row>
            <span>With</span>
            {meet.mate ? (
              <Row gap={10}>
                <Agent a={M.agentNow(M.them, meet.mate.name)} size={46} color={OPP} />
                <b>
                  {meet.mate.name}, {agentName(M.agentNow(M.them, meet.mate.name))}
                  <em>
                    closest teammate in {meet.mate.n} of {plural(meet.rs.length, "round")}
                  </em>
                </b>
              </Row>
            ) : (
              <b>Nobody close</b>
            )}
            <span>Where</span>
            <b>
              {meet.where
                .slice(0, 2)
                .map(([c]) => c)
                .join(", then ")}
              <em>
                {meet.where
                  .slice(0, 2)
                  .map(([, n]) => n)
                  .join(" and ")}{" "}
                of {plural(fights.length, "fight")}
              </em>
            </b>
            <span>When</span>
            <b>
              {clock(meet.when[0])} to {clock(meet.when[1])}
              <em>the middle half of fights here in the first 45 s</em>
            </b>
            {meet.thrown.length > 0 && (
              <>
                <span>Expect</span>
                <Row gap={16}>
                  {meet.thrown.map(({ a, n }) => (
                    <span key={a} className="expected">
                      <Ability a={a} size={40} />
                      <em>{abilityName(a)}</em>
                      <em>
                        {n} of {meet.latest}
                      </em>
                    </span>
                  ))}
                </Row>
              </>
            )}
          </div>
        ) : (
          <div className="few">
            {T} had no early fight {where} in these rounds.
          </div>
        )}
        <div className="card-job">
          <h3>Your job</h3>
          {mine.map((id) => {
            const c = calls(id);
            return (
              <div key={id}>
                <Edit label="Call" className="say" value={c.say} on={(say) => edit(id, { say })} />
                <p>
                  When: {lower(readById(id)?.name ?? "")}. <Edit label="Action" value={c.act} on={(act) => edit(id, { act })} /> <Suggested ok={c.ok} />
                </p>
              </div>
            );
          })}
          {!mine.length && <p>Hold {post.callout} and call what you see by 1:25. No planned call is yours yet.</p>}
        </div>
        {meet && example && (
          <Row gap={18} className="no-print">
            <button className="act" onClick={() => go("/round", { round: { id: example.id, t: 5 } })}>
              Watch a round like this
            </button>
            <button className="link" onClick={() => go("/overview", { player: meet.player, side: "att" })}>
              Study {meet.player}
            </button>
          </Row>
        )}
      </div>
    </div>
  );
}
