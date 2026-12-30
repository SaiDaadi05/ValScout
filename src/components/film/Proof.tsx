"use client";

import { useMemo, useState } from "react";
import { day, clock, plural } from "@/lib/playcall/math";
import type { Round } from "@/lib/playcall/model";
import { CHOICE_NAME, type EcoGame, type EcoRound } from "./analysis/economy";
import { useSheetFocus } from "../sheetFocus";
import { useFilm } from "./Film";
import { cx, Fit } from "./ui/base";
import { MapView, RoundLayer } from "./ui/map";
import { cap, Key, useStands, type Evidence } from "./kit";

/** Every match on this map as one line of rounds. Rounds that belong are blocks, the others only keep their place. */
export function Wall({ rs, chosen, onPick, onLook }: { rs: Round[]; chosen?: string | null; onPick: (r: Round) => void; onLook?: (r: Round) => void }) {
  const { M } = useFilm();
  const by = useMemo(() => {
    const m = new Map<number, Round[]>();
    for (const r of rs) m.set(r.g, [...(m.get(r.g) ?? []), r]);
    return [...m].sort((a, b) => b[0] - a[0]);
  }, [rs]);
  const last = Math.max(24, ...rs.map((r) => r.rn));
  const T = rs[0]?.T ?? M.them;
  const cols = `minmax(150px, 190px) repeat(12, minmax(0, 1fr)) 14px repeat(${last - 12}, minmax(0, 1fr))`;
  return (
    <div className="a-wall">
      <div className="a-wallrow a-head" style={{ gridTemplateColumns: cols }}>
        <span />
        {Array.from({ length: last }, (_, i) => <i key={i} style={{ gridColumn: i + 2 + (i >= 12 ? 1 : 0) }}>{i + 1}</i>)}
      </div>
      {by.map(([g, L]) => (
        <div key={g} className="a-wallrow" style={{ gridTemplateColumns: cols }}>
          <span>{T.games[g].opp} <em>{day(T.games[g].date)}</em></span>
          {L.map((r) => (
            <button
              key={r.id} className={cx("a-cell", !!r.w && "a-won", !r.site && "a-low", chosen === r.id && "a-on")} style={{ gridRow: 1, gridColumn: r.rn + 1 + (r.rn > 12 ? 1 : 0) }}
              onClick={() => onPick(r)} onMouseEnter={() => onLook?.(r)} onFocus={() => onLook?.(r)} aria-label={`${M.roundName(r)}, ${r.w ? "won" : "lost"}`}
              data-tip={`Round ${r.rn}, ${r.sc[0]}:${r.sc[1]}|${r.w ? "Won" : "Lost"}${r.site ? `, plant at ${r.site}` : ", no plant"}`}
            >
              {r.site ?? ""}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Reads the wall: the colors, the letter and the frame. */
export const WallKey = ({ T, on }: { T: string; on: string }) => <><Key items={[["won", `${T} won`], ["lost", `${T} lost`], ["low", "Dark: no plant"], ["on", on]]} /><p className="a-soft">The letter is the site of the plant.</p></>;

/** The rounds behind a statement: a picture of one, and all of them to choose from. */
export function Proof({ e, close }: { e: Evidence; close: () => void }) {
  const { M, V, T, go, mapName } = useFilm();
  const stands = useStands();
  const box = useSheetFocus();
  const rs = useMemo(() => [...new Set(e.rs ?? [])], [e.rs]);
  const [look, setLook] = useState<Round | null>(() => V.example(rs) ?? null);
  const second = (r: Round) => {
    const t = typeof e.t === "function" ? e.t(r) : e.t;
    return Math.min(r.dur - 0.5, Math.max(0, t ?? M.fight(r)?.t ?? 15));
  };
  const won = rs.filter((r) => r.w).length;
  return (
    <section className="a-over a-proof" role="dialog" aria-label="The rounds behind it" ref={box} tabIndex={-1}>
      <button className="a-x" onClick={close}>Close</button>
      <div className="a-prooftext">
        <h2>{e.title}</h2>
        {e.line && <p>{e.line}</p>}
        {rs.length > 0 && <p className="a-soft">{plural(rs.length, "round")} on {mapName}, {T} won {won}. Press one to watch it.</p>}
        {look && (
          <button className="a-look" onClick={() => go("MV", { ...e.params, round: look.id, t: second(look).toFixed(1) })} data-tip="Watch this round">
            <Fit>
              {(w, h) => (
                <MapView w={w} h={h} label={stands(look, second(look))}>
                  <RoundLayer r={look} t={second(look)} names="none" size={24} trails={12} />
                </MapView>
              )}
            </Fit>
            <span><b>{M.roundName(look)}</b> at {clock(second(look), look.pt)}, {look.w ? "won" : "lost"}</span>
          </button>
        )}
      </div>
      <div className="a-prooflist">
        {rs.length > 0 && (
          <>
            <Wall rs={rs} chosen={look?.id} onLook={setLook} onPick={(r) => go("MV", { ...e.params, round: r.id, t: second(r).toFixed(1) })} />
            <WallKey T={T} on="On the map" />
          </>
        )}
        {e.eco && <EcoList list={e.eco} />}
      </div>
    </section>
  );
}

/** Rounds of the money file, by match. They can lie on any map, so they open the buys of both teams. */
export function EcoList({ list }: { list: EcoRound[] }) {
  const { go, T } = useFilm();
  const by = useMemo(() => {
    const m = new Map<EcoGame, EcoRound[]>();
    for (const r of list) m.set(r.g, [...(m.get(r.g) ?? []), r]);
    return [...m].sort((a, b) => b[0].date.localeCompare(a[0].date));
  }, [list]);
  return (
    <>
      <p className="a-soft">{plural(list.length, "round")} on every map, {T} won {list.filter((r) => r.w).length}. Press one to see what both teams held.</p>
      <Key items={[["won", `${T} won`], ["lost", `${T} lost`]]} />
      <div className="a-ecolist">
        {by.map(([g, L]) => (
          <div key={g.i}>
            <span>{g.opp} <em>{day(g.date)}, {cap(g.map)}</em></span>
            <div>
              {L.map((r) => (
                <button key={r.id} className={cx("a-cell", r.w && "a-won")} onClick={() => go("EC", { room: "match", round: r.id })} data-tip={`Round ${r.rn}, ${r.sc[0]}:${r.sc[1]}|${CHOICE_NAME[r.choice]}, ${r.w ? "won" : "lost"}`} aria-label={`Round ${r.rn} against ${g.opp}, ${r.w ? "won" : "lost"}`}>
                  {r.rn}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
