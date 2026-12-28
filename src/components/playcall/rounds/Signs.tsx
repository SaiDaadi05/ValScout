"use client";

import { useCallback, useMemo, useState } from "react";
import { useScale } from "../field";
import { OperatorTells } from "../pages/operator/Elsewhere";
import { usePlaycall, useRounds } from "../PlaycallContext";
import type { Round } from "@/lib/playcall/model";
import { clock, median, plural } from "@/lib/playcall/math";
import { abilityName, agentName, inZone } from "@/lib/playcall/names";
import { inAt } from "@/lib/playcall/reads";
import { AbilityRow, castCond, castOf, Throws, useAbilities } from "./Abilities";
import { FEW, useSigns, zoneSpot, type Sign } from "./facts";
import { useKept } from "./kept";
import { Field, Fit, Icon, Lit, MapText, Names, OPP, Person, RoundRows, Sites, Slider, Trust, cx, usePopover, useRem } from "./kit";
import { useCuts, type Cond, type Pile } from "./cuts";
import { DotField, stack, type Dot } from "./Dots";
import { AddToPlan, type Planned } from "./Plan";
import { Hint, Trail, useEscape, Watch, Ways } from "./Side";

interface Step {
  cond: Cond;
  pile: Pile;
}
const LAST = 30;

/** Pick something on the map, and the rounds fall into two piles: with it and without it. */
export function Signs() {
  const { M, Q, frames, focus, go, plan, reads } = usePlaycall();
  const { pool } = useRounds();
  const C = useCuts();
  const signs = useSigns();
  const rem = useRem();
  const start = signs.all.find((s) => s.id === focus.read) ?? signs.works[0] ?? signs.all[0];
  const [steps, setSteps] = useKept<Step[]>("steps", () => []);
  const [cond, setCond] = useKept<Cond | null>("cond", () => (start ? C.fromSign(start) : null));
  const [t, setT] = useKept("t", () => cond?.t ?? 15);
  const [pile, setPile] = useKept<Pile>("pile", () => "yes");
  const [watch, setWatch] = useState<Round | null>(null);

  const kept = useMemo(
    () =>
      steps.reduce<{ key: string; label: string; rs: Round[] }[]>((out, s, i) => {
        const c = C.cut(s.cond, out.at(-1)?.rs ?? pool);
        return [...out, { key: `${i}`, label: `${c.name[s.pile]} ${c.when}`, rs: c[s.pile] }];
      }, []),
    [steps, pool, C],
  );
  const scope = kept.at(-1)?.rs ?? pool;
  const cut = useMemo(() => (cond ? C.cut(cond, scope) : null), [C, cond, scope]);
  const weight = useMemo(() => (cut ? C.weigh(cut, pile, scope) : null), [C, cut, pile, scope]);
  const worth = useMemo(() => C.worth(scope, t), [C, scope, t]);
  const cast = castOf(cond);
  const abilities = useAbilities(pool, LAST);
  // the ability that says most, or else the one they use most
  const useful = signs.works.map(C.fromSign).find(castOf);
  // rounds without its agent are on neither side
  const agent = cast ? M.abilityAgent(cast.a) : "";
  const benched = cast ? scope.filter((r) => !r.ag.slice(0, 5).includes(agent)).length : 0;
  const lit = fills(M, cast ? null : worth, cond, pile);
  const shown = cut ? cut[pile] : scope;

  const use = (c: Cond) => {
    setCond(c);
    setT(c.t);
    setPile("yes");
    setWatch(null);
  };
  const tick = (x: number) => {
    setT(x);
    if (cond) setCond(C.retime(cond, x));
  };
  const deeper = () => {
    if (!cond) return;
    setSteps([...steps, { cond, pile }]);
    setCond(null);
    setPile("yes");
    setWatch(null);
  };
  const take = (i: number) => {
    setCond(steps[i].cond);
    setT(steps[i].cond.t);
    setPile(steps[i].pile);
    setSteps(steps.slice(0, i));
    setWatch(null);
  };
  useEscape(() => {
    if (watch) setWatch(null);
    else if (steps.length) take(steps.length - 1);
    else if (pile === "no") setPile("yes");
  });

  const named = useCallback(
    (s: Sign, c: Cond): Idea => {
      if (C.att) return { key: s.id, c, name: s.title, when: s.when };
      const q = C.cut(c, pool);
      return { key: s.id, c, name: q.name.yes, when: q.when };
    },
    [C, pool],
  );
  // ---- other things worth trying on these rounds
  const more = useMemo(() => {
    const list = signs.works.map((s) => ({ s, c: C.fromSign(s) })).filter(({ c }) => !C.same(c, cond) && !steps.some((k) => C.same(k.cond, c)));
    if (!steps.length) return list.map(({ s, c }) => named(s, c));
    const spots = C.att
      ? Q.nextLook(scope, [10, 15, 20], 0.04)
          .slice(0, 2)
          .map((q): { key: string; c: Cond } => ({ key: q.callout, c: { k: "spot", c: q.callout, t: q.t } }))
          .filter(({ c }) => !C.same(c, cond) && !steps.some((k) => C.same(k.cond, c)))
      : [];
    return [...spots, ...list.map(({ s, c }) => ({ key: s.id, c }))].flatMap(({ key, c }) => {
      const q = C.cut(c, scope);
      return q.yes.length >= 4 && q.no.length >= 4 ? [{ key, c, name: q.name.yes, when: q.when }] : [];
    });
  }, [signs.works, C, cond, steps, scope, Q, named]);
  const silent = signs.rest.filter((s) => s.judge.verdict === "none" || s.judge.verdict === "gone").map((s) => named(s, C.fromSign(s)));

  const names = cut
    ? [
        ...steps.map((s, i) => (i ? low(kept[i].label.replace(/ (at|by) \d:\d\d$/, "")) : kept[i].label.replace(/ (at|by) \d:\d\d$/, ""))),
        steps.length ? low(cut.name[pile]) : cut.name[pile],
      ].join(" and ")
    : (kept.at(-1)?.label ?? "");
  const title = !cut
    ? !names
      ? "Pick a spot on the map"
      : `${names}: ${scope.length ? plural(scope.length, "round") : "no rounds left"}`
    : shown.length < FEW
      ? `${names}: ${shown.length ? `only ${plural(shown.length, "round")}` : "no rounds"}`
      : `${names}${steps.length ? "" : ` ${cut.when}`}: ${steps.length && (weight!.verdict === "none" || weight!.verdict === "gone") && C.att ? "it adds little" : weight!.text}`;
  const top = weight?.works && C.att ? weight.z : null;
  // a portrait or an ability icon needs the space where callout names would stand
  const marked = !!cast || (cond?.k === "sign" && cond.cue.some((p) => p.k === "man"));
  // ---- what this would be in the plan. A pattern that does not hold is no call, unless somebody planned it before
  const planned = ((): Planned | null => {
    if (!cond) return null;
    const known = signs.all.find((s) => {
      if (steps.length || pile === "no") return false;
      const c = C.fromSign(s);
      return s.read.side === "def" ? C.same(c, cond) : JSON.stringify(s.read.cue) === JSON.stringify(C.cueOf(cond, "yes"));
    });
    if (known) return weight?.works || plan.includes(known.id) ? { id: known.id } : null;
    const cues = [...steps.map((s) => C.cueOf(s.cond, s.pile)), C.cueOf(cond, pile)];
    if (!C.att || !weight?.works || cues.some((c) => !c)) return null;
    const cue = cues.flatMap((c) => c!);
    const own = reads.find((r) => r.own && JSON.stringify(r.cue) === JSON.stringify(cue));
    return own ? { id: own.id } : { name: `${names} ${cut!.when}`, cue, z: weight.z, n: weight.n };
  })();
  const later = useCallback((r: Round) => Math.min(t + 20, r.pt ?? r.dur, r.dur), [t]);

  return (
    <div className="signs-page">
      <header>
        <Trail steps={kept} onRemove={take} />
        <h1>{title}</h1>
        <p className="lead">
          {!cut ? (
            !names ? (
              "The rounds with someone there split from the others."
            ) : scope.length ? (
              "Pick a spot on the map to split these rounds again."
            ) : (
              "Take this step off, or use more rounds."
            )
          ) : shown.length < FEW ? (
            shown.length ? (
              `Too few to say anything. Watch ${shown.length === 1 ? "it" : "them"}.`
            ) : (
              "Pick another spot or another time."
            )
          ) : (
            <>
              {weight!.what}
              <b>
                {weight!.k} of {weight!.n}
              </b>{" "}
              rounds, {weight!.against}. <Trust v={weight!.verdict} />
            </>
          )}
        </p>
      </header>

      <section className="picker">
        {watch ? (
          <Watch key={watch.id} r={watch} start={t} onClose={() => setWatch(null)} />
        ) : (
          <>
            <div className="group-by" role="group" aria-label="What to notice">
              <span>Notice</span>
              <button aria-pressed={!cast} onClick={() => cast && (start && !castOf(C.fromSign(start)) ? use(C.fromSign(start)) : setCond(null))}>
                Where they stand
              </button>
              {abilities.length > 0 && (
                <button aria-pressed={!!cast} onClick={() => !cast && use(useful ?? castCond(abilities[0].a, Math.max(t, 20)))}>
                  What they use
                </button>
              )}
              {cast && <AbilityRow list={abilities} on={cast.a} onPick={(a) => use(castCond(a, t))} />}
            </div>
            <Fit>
              {(w, h) => (
                <Field
                  w={w}
                  h={h}
                  box={frames.full}
                  siteSize={0}
                  onPick={(i) => {
                    if (M.names[i].endsWith("Spawn")) return;
                    const z = M.map.reg[i];
                    // a second click on the same part of the map counts every throw again
                    use(cast ? castCond(cast.a, t, cast.z === z ? undefined : z) : { k: "spot", c: M.names[i], t });
                  }}
                  pickTip={(i) =>
                    cast
                      ? `${M.map.reg[i] === "Mid" ? "Mid" : `Around ${M.map.reg[i]}`}|Click to count only ${abilityName(cast.a)} used here`
                      : `${M.names[i]}|${plural(scope.filter((r) => M.live(r, t) && C.stands(r, M.names[i], t)).length, "round")} with someone here at ${clock(t)}. Click to split`
                  }
                >
                  <Lit areas={lit} />
                  {!cast && shown.length >= FEW && <Ways rs={shown} from={t} to={later} min={0.4} />}
                  <g pointerEvents="none">
                    <Sites read={top ?? undefined} size={1.5} />
                  </g>
                  <Man cond={cond} rs={cut?.yes ?? []} />
                  {cast && <Throws cast={cast} rs={scope} onPick={setWatch} />}
                  <Empty cond={cond} pile={pile} />
                  <g pointerEvents="none">
                    <Names
                      list={(marked ? [] : [...worth])
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 4)
                        .filter(([n, x]) => x > 0.2 && !n.endsWith("Site"))
                        .map(([n]) => n)
                        .concat(cond?.k === "spot" && !cond.c.endsWith("Site") ? [cond.c] : [])}
                      color="#EAF0F9"
                    />
                  </g>
                </Field>
              )}
            </Fit>
            <div className="clock-row">
              <time>{clock(t)}</time>
              <Slider value={t} min={0} max={LAST} step={2.5} on={tick} label="Second of the round" />
            </div>
            <Hint>
              {cast
                ? `A diamond is one throw, where the player stood. Pick a part of the map to count only those.${benched ? ` ${plural(benched, "round")} without ${agentName(agent)} left out.` : ""}`
                : `Pick any spot. Brighter spots say more about ${C.att ? "the finish" : "who wins"}.`}
            </Hint>
          </>
        )}
      </section>

      <section className="piles">
        <Fit>
          {(w, h) => {
            const piles = cut
              ? (["yes", "no"] as Pile[]).map((k) => ({
                  key: k,
                  name: cut.name[k],
                  rs: cut[k],
                  rows: cut.ends.map((e) => ({ key: e.key, label: e.label, rs: cut[k].filter(e.test) })),
                }))
              : [
                  {
                    key: "yes" as Pile,
                    name: "",
                    rs: scope,
                    rows: (C.att ? [...M.sites, "no"] : ["lost", "won"]).map((z) => ({
                      key: z,
                      label: z === "no" ? "No plant" : z === "lost" ? "Attackers win" : z === "won" ? `${C.T} win` : z,
                      rs: scope.filter((r) => (z === "lost" ? !r.w : z === "won" ? !!r.w : z === "no" ? !r.site : r.site === z)),
                    })),
                  },
                ];
            const lay = stack(piles, w, h, rem);
            const says = (p: string, row: string) => !!weight?.works && p === pile && row === weight.z;
            const dots: Dot[] = lay.rows.flatMap((q) =>
              q.dots.map((d) => ({
                ...d,
                d: lay.pitch * 0.82,
                tone: says(q.pile, q.key) ? "say" : "plain",
                tip: cut && q.pile !== pile ? `${cut.name[q.pile]}|${plural(cut[q.pile].length, "round")}. Click to look at these` : undefined,
              })),
            );
            return (
              <>
                <DotField
                  w={w}
                  h={h}
                  dots={dots}
                  picked={watch?.id}
                  onPick={(r) => {
                    const own: Pile = !cut || cut.yes.includes(r) ? "yes" : "no";
                    if (own !== pile) setPile(own);
                    else setWatch(r);
                  }}
                />
                {lay.heads.map((q) =>
                  q.name ? (
                    <button
                      key={q.key}
                      className={cx("pile-head", q.key === pile && "on")}
                      style={{ transform: `translateY(${q.y}px)` }}
                      aria-pressed={q.key === pile}
                      onClick={() => (setPile(q.key), setWatch(null))}
                    >
                      <b>{q.name}</b> {plural(q.n, "round")}
                    </button>
                  ) : null,
                )}
                {lay.rows.map((q) => (
                  <span
                    key={q.pile + q.key}
                    className={cx("row-label", says(q.pile, q.key) && "says")}
                    style={{ transform: `translateY(${q.y}px)`, lineHeight: `${lay.pitch}px` }}
                  >
                    {q.label}
                    <i style={{ left: q.end }}>{q.dots.length}</i>
                  </span>
                ))}
              </>
            );
          }}
        </Fit>
        <div className="after-piles">
          {cut && shown.length > 0 && shown.length < FEW && (
            <div className="so-few scroll">
              <RoundRows g={{ rs: shown, hit: (r) => !!r.w, at: () => t }} onPick={setWatch} first={3} />
            </div>
          )}
          {cut && shown.length >= FEW && (
            <div className="next">
              <button className="do" onClick={deeper}>
                Split these {shown.length} again
              </button>
              {planned && <AddToPlan x={planned} />}
              {cast && (
                <button className="more" onClick={() => go("/ability", { ability: cast.a })}>
                  {abilityName(cast.a)} all round long
                  <Icon name="right" size={0.8} />
                </button>
              )}
            </div>
          )}
          <Suggest list={more} silent={steps.length ? [] : silent} onPick={use} />
        </div>
      </section>
    </div>
  );
}

const low = (s: string) => (/^(Someone|Nobody|Three|Fewer|Early|No|Every|A) /.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

interface Idea {
  key: string;
  c: Cond;
  name: string;
  when: string;
}
/** One thing to try next, and everything else behind one button. */
function Suggest({ list, silent, onPick }: { list: Idea[]; silent: Idea[]; onPick: (c: Cond) => void }) {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>();
  if (!list.length) return null;
  const line = (q: Idea) => (
    <button key={q.key} onClick={() => (onPick(q.c), setOpen(false))}>
      <b>{q.name}</b> {q.when}
    </button>
  );
  return (
    <div className="suggest" ref={ref}>
      <span>Also try</span>
      {list.slice(0, 1).map(line)}
      {(list.length > 1 || silent.length > 0) && (
        <button className="more" aria-expanded={open} onClick={() => setOpen(!open)}>
          All signs
          <Icon name="down" size={0.75} />
        </button>
      )}
      {open && (
        <div className="pop up" role="dialog" aria-label="Every early sign">
          <div>
            <h4>These point somewhere</h4>
            {list.map(line)}
          </div>
          {silent.length > 0 && (
            <div>
              <h4>These say nothing, so ignore them</h4>
              {silent.map(line)}
            </div>
          )}
          <OperatorTells />
        </div>
      )}
    </div>
  );
}

/** What a condition says is empty, as places on the map: callouts by name, or whole areas. */
function nobody(cond: Cond | null, pile: Pile) {
  if (cond?.k === "spot") return pile === "no" ? [cond.c] : [];
  if (cond?.k === "open") return pile === "yes" ? [cond.z] : [];
  if (cond?.k !== "sign" || pile === "no") return [];
  return cond.cue.flatMap((p) =>
    p.k === "empty" || p.k === "none" ? [...("c" in p && p.c ? p.c : "z" in p && p.z ? [p.z] : [])] : p.k === "unseen" ? [p.z] : [],
  );
}
/** A dashed ring where nobody is. Color there would say the opposite. */
function Empty({ cond, pile }: { cond: Cond | null; pile: Pile }) {
  const { M } = usePlaycall();
  const rem = useRem();
  const s = useScale();
  return nobody(cond, pile).map((c) => {
    const i = M.names.indexOf(c);
    const [u, v] = i >= 0 ? M.map.cen[i] : zoneSpot(M, c);
    const r = (1.1 * rem) / s;
    return (
      <g key={c} pointerEvents="none">
        <circle
          cx={u * 1000}
          cy={v * 1000}
          r={r}
          fill="#070b12"
          fillOpacity=".6"
          stroke="#fff"
          strokeWidth={(0.14 * rem) / s}
          strokeDasharray={`${r * 0.42} ${r * 0.28}`}
        />
        <MapText u={u} v={v + (1.45 * r + (0.875 * rem) / s) / 1000} size={0.8125 * rem} color="#fff">
          {`Nobody ${i >= 0 ? `${inAt(c)} ${c}` : inZone(c)}`}
        </MapText>
      </g>
    );
  });
}
/** Soft light on spots that say something, and the picked one in color. */
function fills(M: ReturnType<typeof usePlaycall>["M"], worth: Map<string, number> | null, cond: Cond | null, pile: Pile) {
  const out: Record<number, { color: string; opacity: number }> = {};
  M.names.forEach((n, i) => {
    const x = worth?.get(n) ?? 0;
    if (x > 0.08) out[i] = { color: "#9FB6D8", opacity: 0.06 + x * 0.4 };
  });
  const none = nobody(cond, pile);
  const zones = (
    cond?.k === "sign"
      ? cond.cue.flatMap((p) => ("z" in p && p.z && p.k !== "man" ? [p.z] : []))
      : cond?.k === "show" || cond?.k === "open"
        ? [cond.z]
        : []
  ).filter((z) => !none.includes(z));
  const spots = (cond?.k === "spot" ? [cond.c] : cond?.k === "sign" ? cond.cue.flatMap((p) => ("c" in p && p.c ? p.c : [])) : []).filter(
    (c) => !none.includes(c),
  );
  M.names.forEach((n, i) => {
    if (none.includes(n)) delete out[i];
    else if (spots.includes(n)) out[i] = { color: OPP, opacity: 0.6 };
    else if (zones.includes(M.map.reg[i])) out[i] = { color: OPP, opacity: 0.32 };
  });
  return out;
}

/** The player a sign is about, where they stand. */
function Man({ cond, rs }: { cond: Cond | null; rs: Round[] }) {
  const { M } = usePlaycall();
  if (cond?.k !== "sign") return null;
  return cond.cue.map((p, i) => {
    if (p.k !== "man") return null;
    const at = rs.flatMap((r) => {
      const j = r.pn.indexOf(p.p);
      const q = j >= 0 ? M.at(r, j, cond.t) : null;
      return q ? [q] : [];
    });
    if (!at.length) return null;
    return <Person key={i} u={median(at.map((q) => q.u))!} v={median(at.map((q) => q.v))!} agent={M.agentNow(M.them, p.p)} label={p.p} />;
  });
}
