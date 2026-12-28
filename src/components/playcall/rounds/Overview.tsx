"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import type { Round } from "@/lib/playcall/model";
import { clock, count, plural } from "@/lib/playcall/math";
import { OperatorRounds } from "../pages/operator/Elsewhere";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { FEW, useSigns, useTurned } from "./facts";
import { Field, Fit, Icon, Names, RoundRows, Sites, Spots, cx, useRem } from "./kit";
import { useKept } from "./kept";
import { DotField, shelves, type Dot } from "./Dots";
import { ApartList, Hint, Team, TooFew, Trail, useEscape, Watch, Ways } from "./Side";
import { playerOf, useSplits, type By, type Step } from "./split";

const NONE: Round[] = [];
/** Which rounds are there, and what do they have in common? One split at a time. */
export function Overview() {
  const { M, H, frames, focus, go } = usePlaycall();
  const { pool } = useRounds();
  const S = useSplits();
  const signs = useSigns();
  const turned = useTurned();
  const rem = useRem();
  const [steps, setSteps] = useKept<Step[]>("steps", () => []);
  const [by, setBy] = useKept<By>("by", () => (focus.player ? `player:${focus.player}` : "finish"));
  const [pick, setPick] = useKept<string | null>("pick", () => (focus.player ? null : focus.finish));
  const [watch, setWatch] = useState<Round | null>(null);

  // ---- the rounds left after every step, and the groups they fall into
  const trail = useMemo(() => S.follow(steps, pool), [S, steps, pool]);
  const scope = trail.at(-1)?.rs ?? pool;
  const groups = useMemo(() => S.groups(by, scope), [S, by, scope]);
  const finding = useMemo(() => S.finding(by, groups, scope, steps), [S, by, groups, scope, steps]);
  const picked = groups.find((g) => g.key === pick) ?? null;
  const shown = picked?.rs ?? S.among(by, scope);
  const about = picked?.key ?? finding.key;
  const player = playerOf(by);
  const used = [...steps.map((s) => s.by), by];
  const other = useMemo(
    () => (picked ? S.among(by, scope).filter((r) => !picked.rs.includes(r)) : pool.filter((r) => !scope.includes(r))),
    [picked, S, by, scope, pool],
  );
  const apart = useMemo(
    () =>
      picked || steps.length
        ? S.apart(shown, other, by === "finish" || picked ? [...steps.map((s) => s.by), ...(picked ? [by] : [])] : steps.map((s) => s.by))
        : [],
    [S, picked, steps, shown, other, by],
  );

  // what the other team could buy only says something once their own buy is set
  const options = S.options.filter(([b]) => b !== "foe" || steps.some((s) => s.by === "buy"));
  const next = by === "buy" ? "foe" : options.find(([b]) => !used.includes(b))?.[0];
  const choose = (b: By) => {
    setBy(b);
    setPick(null);
    setWatch(null);
  };
  const deeper = () => {
    if (!picked) return;
    if (!next) return;
    setSteps([...steps, { by, key: picked.key }]);
    choose(next);
  };
  const cut = (i: number) => {
    // the split that was taken off comes back, so a wrong turn costs nothing
    setBy(steps[i].by);
    setPick(null);
    setWatch(null);
    setSteps(steps.slice(0, i));
  };
  useEscape(() => {
    if (watch) setWatch(null);
    else if (pick) setPick(null);
    else if (steps.length) cut(steps.length - 1);
  });
  const onDot = (r: Round) => {
    const g = groups.find((x) => x.rs.includes(r));
    if (!g) return;
    if (picked === g || g.rs.length < 3) {
      setPick(g.key);
      setWatch(r);
    } else setPick(g.key);
  };

  const sign = signs.works.find((s) => s.z === (by === "finish" ? about : M.topSite(M.mix(shown))));
  const few = shown.length < FEW;
  const heat = useMemo(() => (player && !few ? { points: H.points(shown, S.T0, { names: [player] }), sigma: 2.6 } : null), [player, few, H, shown, S.T0]);
  const mix = useMemo(() => M.mix(shown), [M, shown]);
  // no counts on the map when every round there ends the same way, when it is about one player, or where defenders stand on the sites
  const counts = S.att && !player && by !== "finish" && !steps.some((s) => s.by === "finish");
  // the player's portrait covers the spot they use most, so the names start at the second
  const spots = useMemo(
    () =>
      player
        ? count(shown, (r) => M.spotOf(r, S.T0, r.pn.indexOf(player)))
            .slice(1)
            .filter(([n, k]) => !!n && !n.endsWith("Site") && k >= Math.max(3, shown.length * 0.12))
            .map(([n]) => n!)
        : [],
    [player, shown, M, S.T0],
  );
  // the lineup of today can differ from the season
  const flip = !picked && !steps.length && (by === "finish" ? turned.finish : by === "start" ? turned.start : null);
  const won = shown.filter((r) => r.w).length;
  const later = useCallback((r: Round) => Math.min(S.T0 + 15, r.pt ?? r.dur, r.dur), [S.T0]);

  return (
    <div className={cx("rounds-page", watch && "watching")}>
      <section className="stage-side">
        <Trail steps={trail} onRemove={cut} />
        {/* the headline is about what is picked */}
        <h1>
          {picked && !few
            ? by === "result"
              ? `${picked.label} ${plural(shown.length, "round")}`
              : `${picked.label}: ${S.T} win ${won} of ${shown.length}`
            : picked
              ? `${picked.label}: only ${plural(shown.length, "round")}`
              : finding.text}
        </h1>
        <p className="lead">
          {!picked && finding.n >= FEW && (
            <>
              <b>
                {finding.k} of {finding.n}
              </b>{" "}
              {finding.of}.{" "}
            </>
          )}
          {flip && `${flip}. `}
          {picked && !few && by !== "result" && (
            <>
              Across {steps.length ? "these" : "all"} {scope.length} rounds it is{" "}
              <b>
                {scope.filter((r) => r.w).length} of {scope.length}
              </b>
              .
            </>
          )}
        </p>
        <div className="group-by" role="group" aria-label="Group the rounds by">
          <span>Group by</span>
          {options
            .filter(([b]) => !steps.some((s) => s.by === b))
            .map(([b, name]) => (
              <button key={b} aria-pressed={by === b} onClick={() => choose(b)} data-tip={S.about[b]}>
                {name}
              </button>
            ))}
          {player && (
            <button aria-pressed onClick={() => choose("finish")} data-tip={`Where ${player} is at ${clock(S.T0)}. Click to group by finish again`}>
              {player}
            </button>
          )}
        </div>
        <Fit>
          {(w, h) => {
            const { list, pitch } = shelves(
              groups.map((g) => ({
                key: g.key,
                rs: [...g.rs].sort((a, b) => Number(finding.says(b)) - Number(finding.says(a))),
                label: Math.max(5.5, g.label.length * 0.54 + 2.2, g.sub.length * 0.44),
              })),
              w,
              h,
              rem,
            );
            const dots: Dot[] = list.flatMap((p) =>
              p.dots.map((d) => ({
                ...d,
                d: pitch * 0.82,
                tone: picked ? (p.key === picked.key ? "say" : "quiet") : finding.says(d.r) ? "say" : "plain",
                // the first click on a pile picks the pile, so that is what the pointer says
                tip:
                  p.key === picked?.key || p.rs.length < 3
                    ? undefined
                    : `${groups.find((x) => x.key === p.key)!.label}|${plural(p.rs.length, "round")}. Click to pick them`,
              })),
            );
            return (
              <>
                <DotField w={w} h={h} dots={dots} onPick={onDot} picked={watch?.id}>
                  {list.map((p) => (
                    <rect
                      key={p.key}
                      x={p.x - 8}
                      y={p.y - 8}
                      width={p.w + 16}
                      height={p.h + 16}
                      className="can"
                      fill="transparent"
                      onClick={() => setPick(p.key)}
                    />
                  ))}
                </DotField>
                {list.map((p) => {
                  const g = groups.find((x) => x.key === p.key)!;
                  return (
                    <button
                      key={p.key}
                      className={cx("group-label", p.key === pick && "on", picked && p.key !== pick && "quiet")}
                      style={{ transform: `translate(${p.lx}px, ${p.ly}px)` }}
                      aria-pressed={p.key === pick}
                      onClick={() => setPick(p.key === pick ? null : p.key)}
                    >
                      <b>{g.label}</b> <i>{g.rs.length}</i>
                      <small>{g.sub}</small>
                    </button>
                  );
                })}
              </>
            );
          }}
        </Fit>
        <Hint>
          {watch
            ? "Pick another dot to watch that round."
            : picked || scope.length < FEW
              ? "Pick a dot to watch that round."
              : "Pick a group to see what sets it apart."}
        </Hint>
      </section>

      <aside className="map-side">
        {watch ? (
          <Watch key={watch.id} r={watch} start={S.T0} onClose={() => setWatch(null)} />
        ) : (
          <>
            <h2>
              {picked
                ? `${picked.label}, ${plural(picked.rs.length, "round")}`
                : player
                  ? `Where ${player} plays at ${clock(S.T0)}`
                  : steps.length
                    ? `${trail.at(-1)!.label}, ${plural(scope.length, "round")}`
                    : `Where they stand at ${clock(S.T0)}`}
            </h2>
            <Fit>
              {(w, h) => (
                <Field w={w} h={h} box={frames.full} siteSize={0} heat={heat}>
                  {!player && shown.length >= FEW && <Ways rs={shown} from={S.T0} to={later} />}
                  <Sites mix={counts ? mix : undefined} read={by === "finish" && about && about !== "no" ? about : undefined} size={1.375} />
                  {player && <Names list={spots} />}
                  {few && <Spots rs={shown} at={() => S.T0} />}
                  <Team rs={few ? NONE : shown} t={S.T0} only={player} onPick={(name) => choose(player === name ? "finish" : `player:${name}`)} />
                </Field>
              )}
            </Fit>
            {shown.length < FEW ? (
              <div className="so-few scroll">
                <TooFew n={shown.length} />
                <RoundRows g={{ rs: shown, hit: (r) => !!r.w, at: () => S.T0 }} onPick={setWatch} first={3} />
              </div>
            ) : picked || steps.length ? (
              <ApartList list={apart} />
            ) : (
              <Hint>{player ? `Pick ${player} again to go back to the team.` : "Pick a player to see where they play."}</Hint>
            )}
            <div className="next">
              {picked && picked.rs.length >= 3 && next && (
                <button className="do" onClick={deeper}>
                  Split these {picked.rs.length} again
                </button>
              )}
              {/* the page with every number behind this grouping, or the sign that comes before these rounds */}
              {player && <OperatorRounds name={player} />}
              {player || by === "buy" || by === "foe" || by === "match" ? (
                <Link className="more" href={player ? "/players/stats" : by === "match" ? "/veto" : "/economy"}>
                  {player ? `Every number for ${player}` : by === "match" ? "Their record on every map" : "Every buy against every buy"}
                  <Icon name="right" size={0.8} />
                </Link>
              ) : (
                sign && (
                  <button className="more" onClick={() => go("/signs", { read: sign.id })}>
                    {S.att ? `What gives ${sign.z} away early` : "What moves their defenders"}
                    <Icon name="right" size={0.8} />
                  </button>
                )
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
