"use client";

import { title } from "@/lib/format";
import { useMemo, useState } from "react";
import { clock, day, lower, mean, median, pct, plural } from "@/lib/playcall/math";
import type { Round, Team } from "@/lib/playcall/model";
import { OPP, OUR } from "../colors";
import { Field, Formation } from "../field";
import { endsAt, Ends, Fit, Row, Slider } from "../kit";
import { usePlaycall } from "../PlaycallContext";
import { useMapLeague } from "../useMapLeague";
import { clearGap, Empty, Versus } from "./shared";

/** Both teams on the same map and side, at the same second. */
export function Teams() {
  const { M, R, Q, side, open, map } = usePlaycall();
  const [t, setT] = useState(15);
  const s = side === "att" ? 0 : 1;
  const A = s ? R.DEF : R.ATT;
  const B = useMemo(() => Q.pool(M.us, s), [Q, M, s]);
  const [them, us] = [M.them.name, M.us.name];
  const fought = (rs: Round[]) => rs.filter((r) => M.fight(r));
  const won = (rs: Round[]) => rs.filter((r) => M.fight(r)?.won === 1);
  const lost = (rs: Round[]) => rs.filter((r) => M.fight(r)?.won === 0);
  const win = (r: Round) => !!r.w;
  const rows: { label: string; from: (rs: Round[]) => Round[]; hit: (r: Round) => boolean }[] = [
    { label: "Rounds won", from: (rs) => rs, hit: win },
    ...M.sites.map((z) => ({ label: s ? `Attackers plant ${z}` : `Plant ${z}`, from: (rs: Round[]) => rs, hit: endsAt(z) })),
    { label: "First fight won", from: fought, hit: (r) => M.fight(r)?.won === 1 },
    { label: "Won after winning it", from: won, hit: win },
    { label: "Won after losing it", from: lost, hit: win },
  ];
  const middle = (rs: Round[], f: (r: Round) => number | null | undefined) => {
    const x = median(rs.map(f));
    return x === null ? "–" : clock(x);
  };
  const numbers: [string, (rs: Round[]) => string][] = [
    ["First fight, median", (rs) => middle(rs, (r) => M.fight(r)?.t)],
    ["Spike down, median", (rs) => middle(rs, (r) => r.pt)],
    ["Abilities by 1:20, average", (rs) => (rs.length ? mean(rs.map((r) => M.spent(r, 20))).toFixed(1) : "–")],
  ];
  /** the site a team goes to most, when that is not a coin flip between sites */
  const lean = (rs: Round[]) => {
    const m = M.mix(rs);
    const [a, b] = [...M.sites].sort((x, y) => m.by[y] - m.by[x]);
    return rs.length >= 20 && m.by[a] >= m.by[b] * 1.2 ? a : null;
  };
  const [la, lb] = [lean(A), lean(B)];
  const range = (T: Team) =>
    T.games.length
      ? `${plural(T.r.filter((r) => r.s === s).length, "round")}, ${plural(T.games.length, "map")}, ${day(T.games[0].date)}${T.games.length > 1 ? ` to ${day(T.games[T.games.length - 1].date)}` : ""}`
      : "no maps";
  const headline = s
    ? B.length
      ? "Both teams on defense"
      : `${them} on defense`
    : la && lb && la !== lb
      ? `${them} lean ${la}. ${us} lean ${lb}.`
      : la && la === lb
        ? `Both teams lean ${la}.`
        : la && !B.length
          ? `${them} lean ${la}.`
          : B.length
            ? "Both teams on attack"
            : `${them} on attack`;
  return (
    <div className="teams">
      <TeamColumn T={M.them} rs={A} color={OPP} t={t} s={s} />
      <div className="teams-middle">
        <h1>{headline}</h1>
        <p className="small">
          {them}: {range(M.them)}. {us}: {range(M.us)}.
        </p>
        <table className="teams-table">
          <tbody>
            {rows.map((q) => {
              const [ra, rb] = [q.from(A), q.from(B)];
              const a = [ra.filter(q.hit).length, ra.length] as const;
              const b = [rb.filter(q.hit).length, rb.length] as const;
              const cell = (x: readonly [number, number], rs: Round[], name: string, other: readonly [number, number]) =>
                x[1] ? (
                  <button
                    onClick={() => open({ title: `${name}, ${lower(q.label)}`, sub: q.label, rs, hit: q.hit, base: other[1] ? other[0] / other[1] : 0.5 })}
                  >
                    {pct(...x)}%
                    <i>
                      {x[0]}/{x[1]}
                    </i>
                  </button>
                ) : (
                  "–"
                );
              return (
                <tr key={q.label} className={clearGap(a, b).clear ? "clear" : ""}>
                  <td>{cell(a, ra, them, b)}</td>
                  <td
                    className="mid"
                    data-tip={
                      clearGap(a, b).clear ? "Clear gap|The 90% range of the gap leaves out zero" : `Could be chance|With this many rounds the gap is not clear`
                    }
                  >
                    <span>{q.label}</span>
                    {b[1] > 0 && <Versus a={a} b={b} width={250} colorB={OUR} />}
                  </td>
                  <td>{cell(b, rb, us, a)}</td>
                </tr>
              );
            })}
            {numbers.map(([label, f]) => (
              <tr key={label}>
                <td>{f(A)}</td>
                <td className="mid">
                  <span>{label}</span>
                </td>
                <td>{f(B)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!s && <Readable />}
        <Row gap={12}>
          <span className="mono round-clock">{clock(t)}</span>
          <Slider value={t} on={setT} max={45} step={2.5} />
        </Row>
      </div>
      {B.length ? (
        <TeamColumn T={M.us} rs={B} color={OUR} t={t} s={s} />
      ) : (
        <section>
          <h2 style={{ color: OUR }}>{us}</h2>
          <Empty inline>No rounds on {title(map ?? "this map")} in the data.</Empty>
        </section>
      )}
    </div>
  );
}

function TeamColumn({ T, rs, color, t, s }: { T: Team; rs: Round[]; color: string; t: number; s: 0 | 1 }) {
  const { M, H, frames } = usePlaycall();
  const heat = useMemo(() => ({ points: H.points(rs, t), sigma: 2.2, color, opacity: 0.9 }), [H, rs, t, color]);
  const m = M.mix(rs);
  return (
    <section>
      <h2 style={{ color }}>{T.name}</h2>
      <Fit>
        {(w, h) => (
          <Field w={w} h={h} box={frames.full} heat={heat}>
            <Formation rs={rs} t={t} names={T.lineup} r={27} color={color} second={false} everyone />
          </Field>
        )}
      </Fit>
      <Ends mix={m} read={M.topSite(m)} h={30} color={(k, z) => (k === z ? color : k === "no" ? "#1E2C44" : "#4B6187")} />
      <p className="small">{s ? "What attackers did against them" : "Where the round ended"}</p>
    </section>
  );
}

/** How often positions alone name the plant site, for every team of the circuit on this map. */
function Readable() {
  const { M } = usePlaycall();
  const league = useMapLeague();
  const [W, H0] = [430, 104];
  const list = (league?.commit ?? []).filter((c) => c.points.length > 2).map((c) => ({ ...c, points: c.points.map((p) => ({ ...p, share: p.right / p.n })) }));
  if (list.length < 3) return null;
  const every = list.flatMap((c) => c.points);
  const [t0, t1] = [Math.min(...every.map((p) => p.t)), Math.max(...every.map((p) => p.t))];
  const x = (v: number) => 18 + (312 * (v - t0)) / (t1 - t0 || 1);
  const y = (v: number) => 84 - (78 * (Math.min(0.95, Math.max(0.3, v)) - 0.3)) / 0.65;
  const line = (c: (typeof list)[number]) => c.points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.share).toFixed(1)}`).join("");
  const named = [
    { c: list.find((c) => c.id === M.them.id), color: OPP, name: M.them.name },
    { c: list.find((c) => c.id === M.us.id), color: OUR, name: M.us.name },
  ].flatMap((q) => (q.c ? [{ ...q, c: q.c, end: q.c.points[q.c.points.length - 1], at: y(q.c.points[q.c.points.length - 1].share) }] : []));
  if (named.length === 2 && Math.abs(named[0].at - named[1].at) < 16) {
    const [up, down] = named[0].at <= named[1].at ? [named[0], named[1]] : [named[1], named[0]];
    const m = (up.at + down.at) / 2;
    up.at = m - 8;
    down.at = m + 8;
  }
  return (
    <div>
      <h3>How often the recording alone names the site</h3>
      <svg width={W} height={H0}>
        {list
          .filter((c) => c.id !== M.them.id && c.id !== M.us.id)
          .map((c) => (
            <path key={c.id} d={line(c)} fill="none" stroke="#33476A" strokeWidth="1.5" data-tip={c.name} />
          ))}
        {named.map(({ c, color, name, end, at }) => (
          <g key={c.id}>
            <path d={line(c)} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
            {c.points.map((p) => (
              <circle
                key={p.t}
                cx={x(p.t)}
                cy={y(p.share)}
                r="6"
                fill="transparent"
                data-tip={`${name}, ${clock(p.t)}|Right in ${p.right} of ${p.n} rounds. A guess gets ${p.guess}`}
              />
            ))}
            <text x={x(end.t) + 9} y={at + 4} fontSize="13" fontWeight="640" fill={color}>
              {name} {Math.round(end.share * 100)}%
            </text>
          </g>
        ))}
        {[t0, (t0 + t1) / 2, t1].map((v) => (
          <text key={v} x={x(v)} y={H0 - 3} textAnchor="middle" fontSize="12" fill="#8195B3" className="mono">
            {clock(v)}
          </text>
        ))}
      </svg>
    </div>
  );
}
