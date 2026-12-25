"use client";

import { usePathname } from "next/navigation";
import { gap } from "@/lib/playcall/math";
import type { Mix, Round } from "@/lib/playcall/model";
import { pageFor } from "../../nav";
import { OPP } from "../colors";
import { cx, Ends } from "../kit";
import { usePlaycall } from "../PlaycallContext";

/** Four players or more to name in a sentence: "Yoru, Fade, Omen and Vyse". */
export const listed = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/** The site to color for a group of rounds: only when it stands out from all rounds of the page. */
export function useStandout() {
  const { M, Q } = usePlaycall();
  return (rs: Round[], all: Round[]) => {
    const z = M.topSite(M.mix(rs));
    const v = Q.judge(rs, (r) => r.site === z, Q.share(all, z), all).verdict;
    return v === "held" || v === "lean" ? z : "";
  };
}

export interface Branch {
  k: string;
  rs: Round[];
  n: number;
  mix: Mix;
}
/** Every opening as a bar: as wide as it is common, split by where the round ended. */
export function OpeningBars({ rs, on, width = 330 }: { rs: Round[]; on: (b: Branch) => void; width?: number }) {
  const { V } = usePlaycall();
  const standout = useStandout();
  const list = V.children(rs, []);
  return (
    <div className="opens">
      {list.map((b) => (
        <button key={b.k} onClick={() => on(b)}>
          <div className="open-head">
            <b>{b.k}</b>
            <span>{b.n}</span>
          </div>
          <Ends mix={b.mix} read={standout(b.rs, rs)} h={24} fs={13} width={Math.max(108, (width * b.n) / list[0].n)} />
        </button>
      ))}
    </div>
  );
}

/** Two shares on one line: the filled dot against the light one. */
export function Versus({
  a,
  b,
  width = 236,
  colorA = OPP,
  colorB = "#EAF0F9",
}: {
  a: readonly [number, number];
  b: readonly [number, number];
  width?: number;
  colorA?: string;
  colorB?: string;
}) {
  const x = ([k, n]: readonly [number, number]) => 7 + ((width - 14) * k) / Math.max(1, n);
  return (
    <svg width={width} height="18">
      <line x1="7" x2={width - 7} y1="9" y2="9" stroke="#23324C" strokeWidth="1.5" />
      <line x1={x(a)} x2={x(b)} y1="9" y2="9" stroke="#8195B3" strokeWidth="3" />
      <circle cx={x(b)} cy="9" r="6" fill={colorB} stroke="#070B12" strokeWidth="1.5" />
      <circle cx={x(a)} cy="9" r="6" fill={colorA} stroke="#070B12" strokeWidth="1.5" />
    </svg>
  );
}
export const clearGap = (a: readonly [number, number], b: readonly [number, number]) => gap(a[0], a[1], b[0], b[1]);

/** What a page, or with `inline` one part of it, says when there is nothing to count. */
export function Empty({ children, className, inline }: { children: React.ReactNode; className?: string; inline?: boolean }) {
  const page = pageFor(usePathname());
  return (
    <div className={cx("empty", className)}>
      {!inline && <h1>{page.title}</h1>}
      <p>{children}</p>
    </div>
  );
}
