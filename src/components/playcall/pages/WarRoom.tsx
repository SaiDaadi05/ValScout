"use client";

import { useMemo, useState } from "react";
import { clock, mean, median, plural } from "@/lib/playcall/math";
import type { Model, Round } from "@/lib/playcall/model";
import { atZone, inZone } from "@/lib/playcall/names";
import { DEEP } from "../colors";
import { Field, Moves } from "../field";
import { cx, Ends, endsAt, endsText, Fit, PlanButton, Row, Seg, useSince, VerdictMark } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { five, quote, useReadData } from "../ReadMap";

type Seen = Record<string, number | undefined>;
type FirstFight = "none" | "won" | "lost" | null;
interface Board {
  /** second of the round */
  t: number;
  /** at least this many around a zone; 0 means nobody */
  seen: Seen;
  fight: FirstFight;
}
const TIMES = [10, 15, 20, 25, 30];
/** Below this many rounds the board says so instead of giving a read. */
const ENOUGH = 8;
const SPAN = 15;

/** Does a round fit the board? `view` counts only players that a defender had a clear line to. */
function fitting(M: Model, r: Round, { seen, t, fight }: Board, view: boolean) {
  const number = view ? M.inView : M.near;
  if (!M.live(r, t)) return false;
  if (!M.zones.every((z) => seen[z] === undefined || (seen[z] ? number(r, t, z) >= seen[z]! : number(r, t, z) === 0))) return false;
  if (!fight) return true;
  const x = M.fight(r);
  return fight === "none" ? !x || x.t > t : !!x && x.t <= t && !!x.won === (fight === "won");
}

/** Set what you know, read what usually follows. */
export function WarRoom() {
  const { M, H, Q, side, frames } = usePlaycall();
  const { pool } = useRounds();
  const att = side === "att";
  const [a, b] = useMemo(() => {
    const by = M.mix(pool).by;
    return M.zones.filter((z) => z !== "Mid").sort((x, y) => (by[y] ?? 0) - (by[x] ?? 0));
  }, [M, pool]);
  const mid = M.zones.includes("Mid");
  const presets: [string, Board][] = att
    ? [
        mid ? [`Two at ${a}, Mid quiet`, { seen: { [a]: 2, Mid: 0 }, t: 20, fight: null }] : [`Two at ${a}`, { seen: { [a]: 2 }, t: 20, fight: null }],
        [`Somebody at ${b}`, { seen: { [b]: 1 }, t: 25, fight: null }],
        ["Nobody seen yet", { seen: Object.fromEntries(M.zones.map((z) => [z, 0])), t: 15, fight: null }],
        [`We lost one at ${a}`, { seen: { [a]: 2 }, t: 25, fight: "won" }],
      ]
    : [
        [`Three at ${a}`, { seen: { [a]: 3 }, t: 15, fight: null }],
        [`Two at ${b}`, { seen: { [b]: 2 }, t: 15, fight: null }],
        ...(mid ? [["Two in Mid", { seen: { Mid: 2 }, t: 15, fight: null }] as [string, Board]] : []),
        ["First kill is ours", { seen: {}, t: 25, fight: "lost" }],
      ];
  // start on the first question these rounds can answer
  const [board, setBoard] = useState<Board>(() => (presets.find(([, b]) => pool.filter((r) => fitting(M, r, b, att)).length >= ENOUGH) ?? presets[0])[1]);
  const [source, setSource] = useState<"seen" | "all">("seen");
  const { t, seen, fight } = board;
  const fits = useMemo(() => (r: Round, s: Seen, f: FirstFight) => fitting(M, r, { seen: s, t, fight: f }, att && source === "seen"), [M, att, source, t]);
  const rs = useMemo(() => pool.filter((r) => fits(r, seen, fight)), [pool, fits, seen, fight]);
  const heat = useMemo(() => ({ points: H.points(rs, t), sigma: 2.3 }), [H, rs, t]);
  const n = rs.length;
  const set = (z: string, k: number) => setBoard({ ...board, seen: { ...seen, [z]: seen[z] === k ? undefined : k } });
  // with too few rounds: the one thing whose leaving out brings back the most
  const loosen = useMemo(() => {
    if (n >= ENOUGH) return null;
    const drop = M.zones.filter((z) => seen[z] !== undefined).map((z) => ({ what: z, board: { t, fight, seen: { ...seen, [z]: undefined } } as Board }));
    if (fight) drop.push({ what: "the first fight", board: { t, seen, fight: null } });
    return drop.map((d) => ({ ...d, n: pool.filter((r) => fits(r, d.board.seen, d.board.fight)).length })).sort((x, y) => y.n - x.n)[0] ?? null;
  }, [M, n, pool, fits, seen, fight, t]);
  const until = (r: Round) => Math.min(t + 12, 45, r.pt || r.dur, r.dur);
  const [left, , width] = frames.full;
  const hint = loosen && (
    <div className="few">
      {n ? "Too few to plan around." : "It never happened."} Leave out {loosen.what} and you get {plural(loosen.n, "round")}.
      <br />
      <button className="link" onClick={() => setBoard(loosen.board)}>
        Leave it out
      </button>
    </div>
  );
  return (
    <div className="war">
      <div className="war-ask">
        <h1>{att ? "What do you see?" : "What do we show?"}</h1>
        <div className="war-presets">
          {presets.map(([label, x]) => (
            <button key={label} onClick={() => setBoard(x)}>
              {label}
            </button>
          ))}
        </div>
        <div>
          <h3>Clock</h3>
          <Seg label="Clock" value={t} on={(s) => setBoard({ ...board, t: s })} options={TIMES.map((s) => [s, clock(s)] as const)} />
        </div>
        <div className="war-counts">
          {M.zones.map((z) => (
            <div key={z}>
              <h3>{att ? (z === "Mid" ? "In Mid" : `Around ${z}`) : `Ours ${inZone(z)}`}</h3>
              <div>
                {[0, 1, 2, 3].map((k) => {
                  const c = pool.filter((r) => fits(r, { ...seen, [z]: k }, fight)).length;
                  return (
                    <button
                      key={k}
                      className={cx(seen[z] === k && "on", !c && "nil")}
                      aria-pressed={seen[z] === k}
                      aria-label={`${k ? `${k} or more` : "Nobody"} ${inZone(z)}, ${plural(c, "round")}`}
                      onClick={() => set(z, k)}
                    >
                      <b>{k ? `${k}+` : 0}</b>
                      <span>{c}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div>
          <h3>First fight by then</h3>
          <Seg<FirstFight>
            label="First fight"
            value={fight}
            on={(f) => setBoard({ ...board, fight: fight === f ? null : f })}
            options={[
              ["none", "Not yet"],
              [att ? "won" : "lost", att ? "They won it" : "We won it"],
              [att ? "lost" : "won", att ? "We won it" : "They won it"],
            ]}
          />
        </div>
        {att && (
          <div>
            <h3>Count</h3>
            <Seg
              value={source}
              on={setSource}
              options={[
                ["seen", "What defenders could see"],
                ["all", "Everyone, recorded"],
              ]}
            />
          </div>
        )}
        <button className="link" style={{ alignSelf: "flex-start" }} onClick={() => setBoard({ t, seen: {}, fight: null })}>
          Clear the board
        </button>
      </div>
      <Fit>
        {(w, h) => (
          <Field w={w} h={h} box={frames.full} heat={n ? heat : null}>
            {n >= 3 && <Moves rs={rs} from={t} to={until} who={att ? undefined : five} cap={4} />}
            {att &&
              M.zones.map((z) => {
                if (seen[z] === undefined) return null;
                const [u, v] = M.zoneCenter(z);
                const x = z === "Mid" ? u * 1000 : u < 0.5 ? left + 42 : left + width - 42;
                return (
                  <g key={z} transform={`translate(${x} ${v * 1000 + (z === "Mid" ? 60 : 240)})`}>
                    <circle r="30" fill={DEEP} stroke="#fff" strokeWidth="4" />
                    <text dy=".36em" textAnchor="middle" fontSize="30" fontWeight="760" fill="#fff">
                      {seen[z] ? `${seen[z]}+` : 0}
                    </text>
                  </g>
                );
              })}
          </Field>
        )}
      </Fit>
      {att ? (
        <TheyAttack rs={rs} t={t} source={source} hint={hint} judgeOf={(z) => Q.judge(rs, endsAt(z), Q.share(pool, z), pool)} />
      ) : (
        <WeAttack rs={rs} t={t} seen={seen} hint={hint} />
      )}
    </div>
  );
}

/** Where rounds that looked like this ended, and the prepared call that fits. */
function TheyAttack({
  rs,
  t,
  source,
  hint,
  judgeOf,
}: {
  rs: Round[];
  t: number;
  source: "seen" | "all";
  hint: React.ReactNode;
  judgeOf: (z: string) => ReturnType<ReturnType<typeof usePlaycall>["Q"]["judge"]>;
}) {
  const { M, Q, reads, calls, open } = usePlaycall();
  const { pool } = useRounds();
  const { line } = useSince();
  const dataOf = useReadData();
  const n = rs.length;
  const mix = M.mix(rs);
  const z = M.topSite(mix);
  const j = judgeOf(z);
  const none = j.verdict === "none" || j.verdict === "gone";
  const inside = new Set(rs);
  const call = reads
    .filter((x) => x.side === "att" && !x.prep && x.z === z)
    .map((x) => ({ x, d: dataOf(x) }))
    .filter(({ d }) => d.judge.verdict === "held" || d.judge.verdict === "lean")
    .map((q) => ({ ...q, both: q.d.rs.filter((r) => inside.has(r)).length }))
    .filter((q) => n && q.both / n > 0.6)
    .sort((a, b) => b.both / b.d.judge.n - a.both / a.d.judge.n)[0];
  const plant = median(rs.map((r) => r.pt));
  const title = `This situation at ${clock(t)}`;
  return (
    <div className="war-answer">
      <div className="then">
        {n < ENOUGH ? (
          <>
            <span className="hero">
              {n}
              <i>{n === 1 ? " round" : " rounds"}</i>
            </span>
            <span className="reading">looked like this</span>
          </>
        ) : (
          <>
            <span className="hero">
              {j.k}
              <i> of {n}</i>
            </span>
            <span className="reading">
              plant {z}, {none ? "close to their normal" : "normally"} {Math.round(j.base * 100)}%
            </span>
            <Row gap={14}>
              {line(j) && <span className="small">{line(j)}</span>}
              <VerdictMark v={j.verdict} />
            </Row>
          </>
        )}
      </div>
      {n > 0 && (
        <Ends
          mix={mix}
          read={n < ENOUGH || none ? "" : z}
          h={36}
          fs={15}
          onPick={(k) => open({ title, sub: endsText(k), rs, hit: endsAt(k), base: Q.share(pool, k), t })}
        />
      )}
      {hint}
      {n >= ENOUGH && (
        <div className="war-call">
          {none ? (
            <>
              <div className="say">“No read, hold”</div>
              <p>This looks like any other round of theirs. Move on contact only.</p>
            </>
          ) : call ? (
            <>
              <div className="say">{quote(calls(call.x.id).say)}</div>
              <p>{calls(call.x.id).act}</p>
              <Row gap={12}>
                <PlanButton id={call.x.id} />
                <span className="small">Mostly the same rounds as “{call.x.name}”</span>
              </Row>
            </>
          ) : (
            <>
              <div className="say">Lean {z}.</div>
              <p>No prepared call covers this yet.</p>
            </>
          )}
        </div>
      )}
      {n > 0 && (
        <>
          <div className="facts narrow">
            <span>{M.them.name} won</span>
            <b>
              {mix.w} of {n}
            </b>
            <span>Plant comes at</span>
            <b>{plant === null ? "–" : clock(plant)}</b>
          </div>
          <button className="act" onClick={() => open({ title, sub: `Plants ${z}`, rs, hit: endsAt(z), base: j.base, t })}>
            Open {plural(n, "round")}
          </button>
        </>
      )}
      <p className="alt">
        {source === "seen"
          ? "Counts anyone a defender had a clear line to by then. Smokes and where people look are not in the data, so your players will often know less."
          : "Full information. Good for study, not for a mid-round call."}
      </p>
    </div>
  );
}

/** How their five answer what we show. */
function WeAttack({ rs, t, seen, hint }: { rs: Round[]; t: number; seen: Seen; hint: React.ReactNode }) {
  const { M, Q, open } = usePlaycall();
  const { pool } = useRounds();
  const T = M.them.name;
  const n = rs.length;
  const then = Math.min(t + SPAN, 45);
  const lasting = (L: Round[]) => L.filter((r) => M.live(r, t) && r.dur > then);
  const [here, normal] = [lasting(rs), lasting(pool)];
  const zones = [...M.sites, ...(M.zones.includes("Mid") ? ["Mid"] : [])];
  const alive = (r: Round, z: string) => M.defenders(r).filter((j) => M.zoneOf(r, then, j) === z && M.aliveAt(r, j, then)).length;
  const rows = zones.map((z) => ({ z, now: mean(here.map((r) => alive(r, z))), usual: mean(normal.map((r) => alive(r, z))) }));
  const empty = (L: Round[], z: string) => L.filter((r) => !alive(r, z)).length / Math.max(1, L.length);
  // the site they leave open more than usual, away from what we show
  const left =
    M.sites
      .filter((z) => !seen[z])
      .map((z) => ({ z, more: empty(here, z) - empty(normal, z) }))
      .sort((x, y) => y.more - x.more)[0]?.z ?? M.sites[0];
  const change = [...rows].sort((x, y) => Math.abs(y.now - y.usual) - Math.abs(x.now - x.usual))[0];
  const base = pool.filter((r) => !r.w).length / Math.max(1, pool.length);
  const j = Q.judge(rs, (r) => !r.w, base, pool);
  return (
    <div className="war-answer">
      <div className="then">
        {n < ENOUGH || !here.length ? (
          <>
            <span className="hero">
              {n}
              <i>{n === 1 ? " round" : " rounds"}</i>
            </span>
            <span className="reading">looked like this</span>
          </>
        ) : (
          <>
            <span className="hero">
              {here.filter((r) => !alive(r, left)).length}
              <i> of {here.length}</i>
            </span>
            <span className="reading">
              nobody on {left} at {clock(then)}, normally {Math.round(empty(normal, left) * 100)}%
            </span>
          </>
        )}
      </div>
      {hint}
      {here.length > 0 && (
        <div className="answers">
          <h3>
            {T} defenders at {clock(then)}, average
          </h3>
          {rows.map(({ z, now, usual }) => (
            <div key={z}>
              <span>{z === "Mid" ? "Mid" : `Around ${z}`}</span>
              <i>
                <u style={{ width: `${Math.min(100, (now / 3) * 100)}%` }} />
                <s style={{ left: `${Math.min(100, (usual / 3) * 100)}%` }} data-tip={`Normally ${usual.toFixed(1)}`} />
              </i>
              <b>{now.toFixed(1)}</b>
            </div>
          ))}
        </div>
      )}
      {n >= ENOUGH && here.length > 0 && (
        <div className="war-call">
          <div className="say">
            {Math.abs(change.now - change.usual) < 0.25 ? "They do not react." : `${change.now > change.usual ? "More" : "Fewer"} of them ${atZone(change.z)}.`}
          </div>
          <p>
            Attackers won {j.k} of {j.n}, normally {Math.round(base * 100)}%.
            {j.verdict === "none" || j.verdict === "few" ? " No proof that it wins rounds." : ""}
          </p>
        </div>
      )}
      {n > 0 && (
        <button className="act" onClick={() => open({ title: `We show this at ${clock(t)}`, sub: "Attackers win the round", rs, hit: (r) => !r.w, base, t })}>
          Open {plural(n, "round")}
        </button>
      )}
      <p className="alt">
        Attackers in these rounds were the teams {T} played, not {M.us.name}. The line on each bar is their normal number.
      </p>
    </div>
  );
}
