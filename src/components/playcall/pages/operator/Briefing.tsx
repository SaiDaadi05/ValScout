"use client";

import { title } from "@/lib/format";
import { LEVEL_NAME } from "@/lib/operator/evidence";
import type { Finding } from "@/lib/operator/findings";
import { pct } from "@/lib/playcall/math";
import { Edit, Fit } from "../../kit";
import { useBriefing, useOperator } from "../../OperatorContext";
import { usePlaycall } from "../../PlaycallContext";
import { Slides, Suggested } from "../../Present";
import { captionOf, FindingMap } from "./FindingMap";

/** The Operator for the players: one map, one number and one line a slide, from the same findings the staff see. */
export function OperatorBrief({ close }: { close: () => void }) {
  const { M, side, map } = usePlaycall();
  const { B, saved } = useOperator();
  const { list, line, write } = useBriefing();
  const T = M.them.name;
  const first = B.op.length ? `They have one in ${B.op.length} of ${B.all.length} ${side === "def" ? "defense" : "attack"} rounds` : `No Operator on ${side === "def" ? "defense" : "attack"} in these ${B.all.length} rounds`;
  return (
    <Slides count={list.length + 1} close={close} label="Player brief" print>
      {(i, set) => {
        const f: Finding | undefined = list[i - 1];
        return !f ? (
          <div className="slide-first op-slide-first">
            <Fit>{(w, h) => <FindingMap f={null} os={B.op} w={w} h={h} />}</Fit>
            <div>
              <span className="side-note">{side === "def" ? "We attack" : "We defend"}</span>
              <h1>
                {T} Operator, {title(map ?? "")}
              </h1>
              <p className="op-slide-sub">{first}</p>
              <ol>
                {list.map((x, k) => (
                  <li key={x.key}>
                    <button onClick={() => set(k + 1)}>{line(x).replace(/\.$/, "")}</button>
                  </li>
                ))}
              </ol>
              {!list.length && <p className="op-slide-sub">No finding is reliable enough to brief. Pick some on the other views.</p>}
            </div>
          </div>
        ) : (
          <div className="slide op-slide" key={f.key}>
            <div className="op-map">
              <Fit>{(w, h) => <FindingMap f={f} os={B.op} w={w} h={h} />}</Fit>
              <p className="op-caption">{captionOf(f, B.op.length, "")}</p>
            </div>
            <div>
              <h1>{f.text}</h1>
              <div className="slide-count">
                {f.k}
                <i> of {f.n}</i>
              </div>
              <p>
                {pct(f.k, f.n)}%{f.against && `, ${f.against}`}. {LEVEL_NAME[f.level]}
              </p>
              <div className="say">
                <Edit value={line(f)} on={(v) => write(f.key, v)} label="Line for the players" tag="div" />
              </div>
              <p>
                <Suggested ok={!!saved.lines[f.key]} />
              </p>
            </div>
          </div>
        );
      }}
    </Slides>
  );
}
