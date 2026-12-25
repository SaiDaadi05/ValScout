"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";
import { clamp, clock, lower, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { atZone } from "@/lib/playcall/names";
import { noRead } from "@/lib/playcall/reads";
import { useBring } from "../../board2d/bring";
import { INK, OPP, OUR } from "../colors";
import { Face, Field, Moves } from "../field";
import { cx, Edit, evidenceOf, Fit, PlanButton, Range, Row, Seg } from "../kit";
import { usePlaycall, useRounds } from "../PlaycallContext";
import { five, useReadData } from "../ReadMap";
import { Empty, Versus } from "./shared";

/** What has worked against them, and a plan built on it. */
export function Counters() {
  return usePlaycall().side === "att" ? <Defend /> : <Attack />;
}

/** The numbered steps of a plan, the reads behind it, and the way into the brief. */
function Suggestion({ id, title, steps, ids, onBoard }: { id: string; title: string; steps: [number, string][]; ids: string[]; onBoard?: (steps: [number, string][]) => void }) {
  const { readById, open, go, plan, toggle, notes, note } = usePlaycall();
  const dataOf = useReadData();
  return (
    <div className="counters-plan">
      <h2>{title}</h2>
      <p className="small">Suggested. Edit any line.</p>
      <ol className="steps">
        {steps.map(([t, text], i) => (
          <li key={i}>
            <span className="mono">{clock(t)}</span>
            <Edit label={`Step ${i + 1}`} value={notes[`${id}.${i}`] ?? text} on={(v) => note(`${id}.${i}`, v)} />
          </li>
        ))}
      </ol>
      <h3>Calls it leans on</h3>
      {ids.map((k) => {
        const x = readById(k);
        if (!x) return null;
        const d = dataOf(x);
        return (
          <div key={k} className="leans">
            <PlanButton id={k} />
            <button onClick={() => open(evidenceOf(x, d))}>
              <b>{x.name}</b>
              <span>{noRead(d) ? "No read, hold" : `${d.judge.k} of ${d.judge.n}, ${x.side === "att" ? `plant ${x.z}` : lower(x.want)}`}</span>
            </button>
          </div>
        );
      })}
      <Row gap={8} style={{ marginTop: "auto" }}>
        <button
          className="act"
          onClick={() => {
            for (const k of ids) if (!plan.includes(k)) toggle(k);
            go("/brief");
          }}
        >
          Add to brief
        </button>
        {onBoard && (
          <button className="act quiet" onClick={() => onBoard(steps.map(([t, text], i) => [t, notes[`${id}.${i}`] ?? text]))}>
            Edit on the board
          </button>
        )}
      </Row>
    </div>
  );
}

/** They attack: what defenders did against an opening, and where our five could stand. */
function Defend() {
  const { M, H, P, focus, open, frames, spots, move } = usePlaycall();
  const { pool } = useRounds();
  const openings = M.openings.filter((o) => o.key !== "over" && pool.some((r) => r.opening === o.key));
  const [picked, setPicked] = useState<string | null>(() => openings.find((o) => o.name === focus.path[0])?.key ?? null);
  const [option, setOption] = useState(0);
  const count = (k: string) => pool.filter((r) => r.opening === k).length;
  const now = openings.find((o) => o.key === picked) ?? [...openings].sort((a, b) => count(b.key) - count(a.key))[0];
  const key = now?.key ?? "";
  const rs = useMemo(() => pool.filter((r) => r.opening === key), [pool, key]);
  const plan = useMemo(() => (key ? P.against(key) : null), [P, key]);
  const tried = useMemo(() => P.tried(rs), [P, rs]);
  const heat = useMemo(() => ({ points: H.points(rs, 20), sigma: 2.2, opacity: 0.8 }), [H, rs]);
  const map = useRef<HTMLDivElement>(null);
  const bring = useBring();
  const dragged = useRef<string | null>(null);
  if (!now || !plan) return <Empty>Too few rounds under these filters.</Empty>;
  const T = M.them.name;
  const [x0, y0, bw, bh] = frames.full;
  const drag = (e: PointerEvent, name: string) => {
    if (dragged.current !== name) return;
    const b = map.current?.querySelector("svg")?.getBoundingClientRect();
    if (!b) return;
    const s = Math.min(b.width / bw, b.height / bh);
    const u = ((e.clientX - b.left - (b.width - bw * s) / 2) / s + x0) / 1000;
    const v = ((e.clientY - b.top - (b.height - bh * s) / 2) / s + y0) / 1000;
    move(`${key}.${name}`, { u: clamp(u, x0 / 1000, (x0 + bw) / 1000), v: clamp(v, y0 / 1000, (y0 + bh) / 1000) });
  };
  const cur = tried[option] ?? tried[0];
  const ALIKE = 10;
  return (
    <div className="counters">
      <div className="counters-left">
        <h1>Against {now.name}</h1>
        <Seg
          label="Opening"
          value={key}
          options={openings.map((o) => [o.key, o.name] as const)}
          on={(k) => {
            setPicked(k);
            setOption(0);
          }}
        />
        <p className="small">
          {now.about}. {rs.length} of {pool.length} rounds, {T} won {rs.filter((r) => r.w).length}.
        </p>
        <h3 style={{ marginTop: 14 }}>How often {T} won, by what defenders did</h3>
        {tried.length > 0 ? (
          <>
            <div className="pairs-key">
              <span>
                <i style={{ background: OPP }} />
                when they did it
              </span>
              <span>
                <i style={{ background: INK }} />
                when they did not
              </span>
            </div>
            <div className="pairs">
              {tried.slice(0, 7).map((x, i) => {
                const enough = Math.min(x.yes.length, x.no.length) >= ALIKE;
                return (
                  <button key={x.label} className={cx(x === cur && "on")} onClick={() => setOption(i)}>
                    <span>
                      {x.label}
                      <em>
                        {x.a.join(" of ")}, against {x.b.join(" of ")}
                        {enough && x.clear ? `. ${T} won ${x.d < 0 ? "less" : "more"}` : ""}
                      </em>
                    </span>
                    {enough ? (
                      <Versus a={x.a} b={x.b} width={172} />
                    ) : (
                      <span className="faint" style={{ fontSize: 12.5, textAlign: "right" }}>
                        too few to draw
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              className="link"
              onClick={() =>
                open({
                  title: `${now.name}: ${lower(cur.label)}`,
                  sub: `${T} win the round`,
                  rs: cur.yes,
                  hit: (r) => !!r.w,
                  base: cur.b[0] / cur.b[1],
                  t: cur.t,
                })
              }
            >
              Open those {plural(cur.yes.length, "round")}
            </button>
          </>
        ) : (
          <div className="few">Too few of these rounds to split by what defenders did.</div>
        )}
        <p className="alt">Dots are drawn only with ten or more rounds on each side. Good teams also win more, so a gap is a hint, not proof.</p>
      </div>
      <div className="counters-map" ref={map}>
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={frames.full} heat={heat}>
              <Moves rs={rs} from={12.5} to={(r) => Math.min(35, r.pt || r.dur, r.dur)} cap={3} min={0.35} opacity={0.9} />
              {M.us.lineup.map((n) => (
                <g
                  key={n}
                  style={{ cursor: "grab", touchAction: "none" }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragged.current = n;
                  }}
                  onPointerMove={(e) => drag(e, n)}
                  onPointerUp={() => {
                    dragged.current = null;
                  }}
                >
                  <Face p={spots[`${key}.${n}`] ?? plan.at[n]} agent={M.agentNow(M.us, n)} color={OUR} r={25} name={n} />
                </g>
              ))}
            </Field>
          )}
        </Fit>
        <p className="small">Pink: {T} at 1:20. White: where they go next. Blue: our suggested spots. Drag to change them.</p>
      </div>
      <Suggestion key={key} id={`against.${key}`} title={plan.title} steps={plan.steps} ids={plan.ids} onBoard={(steps) => void bring.answer({ name: `Against ${now.name}`, rs, steps, at: (n) => spots[`${key}.${n}`] ?? plan.at[n] })} />
    </div>
  );
}

/** They defend: which way of attacking has worked. */
function Attack() {
  const bring = useBring();
  const { M, H, V, P, open, frames } = usePlaycall();
  const { pool } = useRounds();
  const [picked, setSite] = useState(P.hit.go[0]);
  const T = M.them.name;
  const lost = (L: Round[]) => L.filter((r) => !r.w).length;
  const base = lost(pool) / Math.max(1, pool.length);
  const sites = M.sites.map((z) => ({ z, rs: pool.filter((r) => r.site === z) }));
  const rs = useMemo(() => pool.filter((r) => r.site === picked), [pool, picked]);
  const heat = useMemo(() => ({ points: H.points(rs, (r) => r.pt), sigma: 2.3 }), [H, rs]);
  const fights = M.zones.map((z) => ({ z, rs: pool.filter((r) => M.fight(r)?.won === 0 && M.fight(r)?.zone === z) })).filter((x) => x.rs.length);
  const setups = V.children(pool, []).slice(0, 4);
  const bar = (L: Round[]) => (
    <>
      <Range k={lost(L)} n={L.length} width={150} />
      <b>
        {lost(L)}
        <i>/{L.length}</i>
      </b>
    </>
  );
  const show = (title: string, L: Round[], t: number) => open({ title, sub: "Attackers win the round", rs: L, hit: (r) => !r.w, base, t });
  return (
    <div className="counters">
      <div className="counters-left">
        <h1>Where to hit {T}</h1>
        <h3 style={{ marginTop: 10 }}>After the plant, attackers win</h3>
        <div className="options situations">
          {sites.map((x) => (
            <button key={x.z} className={cx(picked === x.z && "on")} disabled={!x.rs.length} onClick={() => setSite(x.z)}>
              <span>Plant at {x.z}</span>
              {x.rs.length ? bar(x.rs) : <span className="faint">never</span>}
            </button>
          ))}
        </div>
        <h3 style={{ marginTop: 16 }}>Attackers win when their first kill is</h3>
        <div className="options situations">
          {fights.map((x) => (
            <button key={x.z} onClick={() => show(`First kill ${atZone(x.z)} against ${T}`, x.rs, 20)}>
              <span>{x.z === "Mid" ? "In Mid" : `At ${x.z}`}</span>
              {bar(x.rs)}
            </button>
          ))}
        </div>
        <h3 style={{ marginTop: 16 }}>Against their set-up at 1:30</h3>
        <div className="options situations">
          {setups.map((k) => (
            <button key={k.k} onClick={() => show(`${k.k} at 1:30`, k.rs, 10)}>
              <span>{k.k}</span>
              {bar(k.rs)}
            </button>
          ))}
        </div>
        <Row gap={18}>
          <button className="link" onClick={() => show(`Plants at ${picked} against ${T}`, rs, 60)}>
            Open the {plural(rs.length, "plant")} at {picked}
          </button>
        </Row>
      </div>
      <div className="counters-map">
        <Fit>
          {(w, h) => (
            <Field w={w} h={h} box={frames.full} heat={heat}>
              <Moves rs={rs} from={(r) => r.pt ?? 0} to={(r) => Math.min((r.pt ?? 0) + 15, r.dur)} who={five} cap={3} />
            </Field>
          )}
        </Fit>
        <p className="small">
          Pink: where {T} stand when the spike goes down at {picked}. White: where they come from in the next 15 s.
        </p>
      </div>
      <Suggestion id="attack" title={P.hit.title} steps={P.hit.steps} ids={P.hit.ids} onBoard={(steps) => void bring.answer({ name: `Attack against ${T}`, rs: pool, steps, at: () => undefined })} />
    </div>
  );
}
