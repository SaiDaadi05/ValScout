"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { VERDICT_ORDER, type Verdict } from "@/lib/playcall/cues";
import { clock, lower, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { noRead, type Read, type ReadData } from "@/lib/playcall/reads";
import { OUR } from "../colors";
import { Field, Formation, Moves } from "../field";
import {
  Agent,
  CueIcons,
  cx,
  Dots,
  Edit,
  Ends,
  endsAt,
  endsText,
  evidenceOf,
  Fit,
  Known,
  Pick,
  PlanButton,
  Range,
  readSite,
  Row,
  Seg,
  useSince,
  VerdictMark,
} from "../kit";
import { usePlaycall, type Call } from "../PlaycallContext";
import { Suggested } from "../Present";
import { Checks, five, later, quote, ReadMap, useReadData } from "../ReadMap";
import { useMapLeague } from "../useMapLeague";
import { OperatorCalls } from "./operator/Elsewhere";
import { Empty } from "./shared";

type Group = "phase" | "area" | "sure" | "caller" | "often";
type Line = { x: Read; d: ReadData };
const VERDICTS: Verdict[] = ["held", "lean", "few", "old", "gone", "none"];
const OFTEN = ["Often, 30 rounds or more", "Sometimes, 15 to 29", "Rare, under 15"];

/** Every read as one line: what you see, what they do, what we say. */
export function CallSheet() {
  const { M, Q, side, reads, focus, setFocus, calls } = usePlaycall();
  const dataOf = useReadData();
  const [by, setBy] = useState<Group>("phase");
  const [view, setView] = useState<"staff" | "team">("staff");
  const body = useRef<HTMLDivElement>(null);
  const list = reads
    .filter((x) => x.side === side)
    .map((x): Line => ({ x, d: dataOf(x) }))
    .filter((q) => q.d.judge.n)
    .sort((a, b) => VERDICT_ORDER[a.d.judge.verdict] - VERDICT_ORDER[b.d.judge.verdict] || b.d.judge.n - a.d.judge.n);
  const groups: Record<Group, { label: string; of: (q: Line) => string; order: string[] }> = {
    phase: { label: "Round phase", of: (q) => q.x.phase, order: ["Setup", "Utility", "First fight", "After the plant"] },
    area: {
      label: "Map area",
      of: (q) => (noRead(q.d) ? "No side" : `About ${q.x.z}`),
      order: [...M.zones, ...M.sites]
        .filter((z, i, a) => a.indexOf(z) === i)
        .map((z) => `About ${z}`)
        .concat("No side"),
    },
    sure: { label: "How sure", of: (q) => Q.verdictName(q.d.judge.verdict), order: VERDICTS.map((v) => Q.verdictName(v)) },
    caller: { label: "Who calls it", of: (q) => calls(q.x.id).to ?? "Nobody", order: [...M.us.lineup, "Nobody"] },
    often: { label: "How often", of: (q) => OFTEN[q.d.judge.n >= 30 ? 0 : q.d.judge.n >= 15 ? 1 : 2], order: OFTEN },
  };
  const open = focus.read;
  // bring an opened line into view, also when another page pointed at it
  useEffect(() => {
    const box = body.current;
    const line = open ? box?.querySelector(`[data-id="${CSS.escape(open)}"]`) : null;
    if (!box || !line) return;
    const scale = box.getBoundingClientRect().height / box.offsetHeight || 1;
    const [b, e] = [box.getBoundingClientRect(), line.getBoundingClientRect()];
    const top = (e.top - b.top) / scale - 34;
    const over = (e.bottom - b.bottom) / scale;
    if (top < 0 || top > box.clientHeight) box.scrollTop += top;
    else if (over > 0) box.scrollBy({ top: Math.min(top, over), behavior: "smooth" });
  }, [open, view]);
  const views = (
    <Seg
      value={view}
      on={setView}
      options={[
        ["staff", "Staff sheet"],
        ["team", "Team view"],
      ]}
    />
  );
  if (view === "team") return <TeamView views={views} />;
  if (!list.length) return <Empty>Too few rounds on this side for any read to count.</Empty>;
  const line = (q: Line) => <CallLine key={q.x.id} {...q} open={open === q.x.id} toggle={() => setFocus({ read: open === q.x.id ? null : q.x.id })} />;
  const spoken = list.filter((q) => !q.x.prep);
  const notes = list.filter((q) => q.x.prep);
  const g = groups[by];
  return (
    <div className="sheet-page">
      <Row justify="space-between">
        <h1>What you see, what they do, what we say</h1>
        <Row gap={18}>
          <Pick<Group> label="Group by" value={by} on={setBy} options={(Object.keys(groups) as Group[]).map((k) => [k, groups[k].label] as const)} />
          {views}
        </Row>
      </Row>
      <div className="sheet-head">
        <span>{side === "att" ? "You see" : "We do"}</span>
        <span>They do</span>
        <span>
          We say <em>suggested, click to edit</em>
        </span>
        <span>Who calls</span>
      </div>
      <div className="sheet-body" ref={body}>
        {g.order.map((name) => {
          const rows = spoken.filter((q) => g.of(q) === name);
          return (
            rows.length > 0 && (
              <Fragment key={name}>
                <div className="sheet-group">{name}</div>
                {rows.map(line)}
              </Fragment>
            )
          );
        })}
        {notes.length > 0 && (
          <>
            <div className="sheet-group notes-group">
              <b>Staff notes, not calls</b> Only the recording shows these. Nobody can see them in the round.
            </div>
            {notes.map(line)}
          </>
        )}
        <OperatorCalls />
      </div>
    </div>
  );
}

function CallLine({ x, d, open, toggle }: Line & { open: boolean; toggle: () => void }) {
  const { M, Q, calls, edit, open: show, frames } = usePlaycall();
  const { line } = useSince();
  const c = calls(x.id);
  const j = d.judge;
  const att = x.side === "att";
  const none = noRead(d);
  const T = M.them.name;
  return (
    <div className={cx("call", open && "open", (j.verdict === "gone" || j.verdict === "old") && "off", x.prep && "note")} data-id={x.id}>
      <div
        className="call-row"
        onClick={toggle}
        role="button"
        aria-expanded={open}
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && toggle()}
      >
        {x.prep ? <span /> : <PlanButton id={x.id} />}
        <div className="see">
          <b>{x.name}</b>
          <Row gap={9}>
            <CueIcons x={x} size={24} />
            <span className="mono cue-clock">{att ? Q.cueClock(x.cue) : d.fixed ? `at ${clock(d.t)}` : ""}</span>
            <Known k={d.know} />
          </Row>
        </div>
        <ReadMap x={x} d={d} w={118} h={96} box={frames.near} sigma={2.8} />
        <div className="outcome">
          {att ? (
            <Ends mix={d.mix} read={readSite(x, d)} h={26} width={350} onPick={(z) => show({ ...evidenceOf(x, d), hit: endsAt(z), sub: endsText(z) })} />
          ) : (
            <Range k={j.k} n={j.n} base={j.base} width={350} h={26} />
          )}
          <span>
            {none ? (
              <>
                <b>{att ? "No side stands out." : "No different from the rest."}</b> {T} won {d.mix.w} of {j.n}
              </>
            ) : (
              <>
                <b>
                  {j.k} of {j.n}
                </b>{" "}
                {att ? `plant ${x.z}, normally` : `${lower(x.want)}, otherwise`} {Math.round(j.base * 100)}%
              </>
            )}
          </span>
          <Row gap={12}>
            {!none && <span>{line(j)}</span>}
            <VerdictMark v={j.verdict} />
          </Row>
        </div>
        <div className="say-cell">
          <Edit
            label={x.prep ? "Note" : "Call"}
            className={x.prep ? "note-text" : cx("say-line", c.ok && "ok")}
            value={c.say}
            on={(say) => edit(x.id, { say })}
          />
          <Edit label="Action" className="action" value={c.act} on={(act) => edit(x.id, { act })} />
        </div>
        <div className="caller">
          {c.to ? (
            <>
              <Agent a={M.agentNow(M.us, c.to)} size={34} color={OUR} />
              <span>{c.to}</span>
            </>
          ) : (
            <span className="faint">{x.prep ? "Staff" : "Nobody"}</span>
          )}
        </div>
        <svg className="chev" width="14" height="9">
          <path d="M1 1l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </div>
      {open && <Detail x={x} d={d} c={c} />}
    </div>
  );
}

/** The evidence behind a line, opened in place. */
function Detail({ x, d, c }: Line & { c: Call }) {
  const { M, H, open, go, edit, frames } = usePlaycall();
  const league = useMapLeague();
  const j = d.judge;
  const att = x.side === "att";
  const none = noRead(d);
  const T = M.them.name;
  const miss = M.mix(d.miss);
  const spot = att ? x.cue.find((p) => p.k === "spot") : undefined;
  const heat = { points: H.points(d.rs, d.at), sigma: 2 };
  const [early, mid, late] = d.lag;
  return (
    <div className="call-detail">
      <Field w={330} h={290} box={frames.near} heat={heat}>
        <Moves rs={d.hits.length ? d.hits : d.rs} from={d.at} to={later(d.at)} who={att ? undefined : five} cap={3} />
        <Formation rs={d.rs} t={d.at} names={M.them.lineup} r={30} min={0.25} second={false} labels={false} />
      </Field>
      <div className="d2">
        <h3>Does it hold?</h3>
        <Checks x={x} d={d} league={league} />
        {att && !none && (
          <p className="expect">
            Expect about <b>{Math.round(j.next * 10)} in 10</b> next time (open circle): the count pulled toward their normal rate.
          </p>
        )}
      </div>
      <div className="d3">
        {att ? (
          <>
            <h3>{none ? "Where they went" : `When it was wrong, ${plural(d.miss.length, "time")}`}</h3>
            {(none || d.miss.length > 0) && <Ends mix={none ? d.mix : miss} h={24} width={270} />}
            <p className="small">
              {T} won {d.mix.w} of all {j.n}
              {none ? "" : `, and ${miss.w} of the ${miss.n} where the read was wrong`}.
            </p>
            <h3 style={{ marginTop: 14 }}>Time you have</h3>
            <p className="lead-time">
              <b>{mid === null ? "–" : Math.round(mid)} s</b> from cue to plant
              {early !== null && late !== null ? `, half of them ${Math.round(early)} to ${Math.round(late)} s` : ""}
            </p>
            {spot && spot.k === "spot" && (
              <p className="small">
                A defender had a clear line to {spot.c[0]} in only {M.lineTo(d.rs, spot.c, spot.t)} of these {j.n} rounds. Somebody has to go and look, and that
                may change what they do.
              </p>
            )}
          </>
        ) : (
          <>
            <h3>When it did not happen, {plural(d.miss.length, "time")}</h3>
            <p className="small">
              {T} won {d.miss.filter((r) => r.w).length} of those rounds.
            </p>
          </>
        )}
        <h3 style={{ marginTop: 14 }}>Rounds</h3>
        <Dots rs={d.rs} hit={x.isHit} size={12} on={(r: Round) => go("/round", { round: { id: r.id, t: d.at(r) } })} />
      </div>
      <div>
        {x.prep ? (
          <>
            <h3>Staff note</h3>
            <p className="small">Use it in review and set plays. It is not a call, because nobody on the server can see it for sure.</p>
          </>
        ) : (
          <>
            <h3>Our call</h3>
            <p className="small">A suggestion from the numbers. Staff decide.</p>
            <Row gap={8} wrap style={{ margin: "10px 0" }}>
              {M.us.lineup.map((n) => (
                <button key={n} className={cx("person", c.to === n && "on")} aria-pressed={c.to === n} onClick={() => edit(x.id, { to: n })}>
                  <Agent a={M.agentNow(M.us, n)} size={26} />
                  {n}
                </button>
              ))}
            </Row>
            <button className={cx("approve", c.ok && "on")} aria-pressed={c.ok} onClick={() => edit(x.id, { ok: !c.ok })}>
              {c.ok ? "✓ Approved" : "Approve this call"}
            </button>
          </>
        )}
        <Row gap={16} style={{ marginTop: 12 }}>
          <button className="link" onClick={() => open(evidenceOf(x, d))}>
            All {plural(j.n, "round")}
          </button>
          {/* signs of the first 30 seconds have a page, a fight and what follows have another */}
          {x.phase === "Setup" || x.phase === "Utility" ? (
            <button className="link" onClick={() => go("/signs", { read: x.id })}>
              Open in Early-Round Signs
            </button>
          ) : (
            <button className="link" onClick={() => go("/mid-round", { moment: "won" })}>
              Open in Mid-Round Decisions
            </button>
          )}
        </Row>
      </div>
    </div>
  );
}

/** The plan in large type, for the players. */
function TeamView({ views }: { views: React.ReactNode }) {
  const { M, plan, readById, calls, frames } = usePlaycall();
  const dataOf = useReadData();
  return (
    <div className="team-view">
      <Row justify="space-between">
        <h1>Our calls</h1>
        {views}
      </Row>
      <div className="team-rows">
        {plan.map((id) => {
          const x = readById(id);
          if (!x) return null;
          const d = dataOf(x);
          const c = calls(id);
          const att = x.side === "att";
          return (
            <div key={id}>
              <Fit style={{ height: "100%" }}>{(w, h) => <ReadMap x={x} d={d} w={w} h={h} box={frames.near} />}</Fit>
              <div>
                <span className="side-note">{att ? "We defend" : "We attack"}</span>
                <h2>{x.name}</h2>
                <p>
                  {noRead(d)
                    ? att
                      ? "No side stands out"
                      : "No different from the rest"
                    : `${d.judge.k} of ${d.judge.n} ${att ? `plant ${x.z}` : lower(x.want)}`}
                </p>
              </div>
              <div>
                <div className="say">{quote(c.say)}</div>
                <p>
                  {c.act} <Suggested ok={c.ok} />
                </p>
              </div>
              <Row gap={10}>
                {c.to && (
                  <>
                    <Agent a={M.agentNow(M.us, c.to)} size={44} color={OUR} />
                    <b>{c.to}</b>
                  </>
                )}
              </Row>
            </div>
          );
        })}
        {!plan.length && <p className="empty">Nothing in the plan yet. Add calls from the staff sheet.</p>}
      </div>
    </div>
  );
}
