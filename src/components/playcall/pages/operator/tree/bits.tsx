import { motion } from "motion/react";
import type { ReactNode } from "react";
import { LEVEL_NAME, LEVEL_TEXT, type Level } from "@/lib/operator/evidence";
import { roundId, type Node } from "@/lib/operator/tree/nodes";
import { pct } from "@/lib/playcall/math";
import { agentName } from "@/lib/playcall/names";
import { abilityIcon, agentIcon } from "./assets";
import { go, light, useStore } from "./store";

/** How far a count can be trusted, in three dots and in words. */
export const Proof = ({ level }: { level: Level }) => {
  const on = { strong: 3, moderate: 2, emerging: 1, thin: 0 }[level];
  return (
    <span className="proof" title={LEVEL_TEXT[level]}>
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < on ? "on" : ""} />
      ))}
      {LEVEL_NAME[level]}
    </span>
  );
};
/** Two counts on the same scale: with the thing, and without it. */
export function Pair({ a, b, la, lb }: { a: [number, number]; b: [number, number]; la: string; lb: string }) {
  return (
    <div className="pair">
      {[
        { x: a, l: la, c: "a" },
        { x: b, l: lb, c: "b" },
      ].map(({ x, l, c }) => (
        <div key={c}>
          <span>{l}</span>
          <div className="bar">
            <motion.i className={c} initial={{ width: 0 }} animate={{ width: `${pct(x[0], x[1])}%` }} transition={{ duration: 0.5, ease: "easeOut" }} />
          </div>
          <b>
            {x[0]} of {x[1]}
          </b>
        </div>
      ))}
    </div>
  );
}
export function Agent({ a, size = 22 }: { a: string; size?: number }) {
  const src = agentIcon(a);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="agent" src={src} alt={agentName(a)} title={agentName(a)} width={size} height={size} /> : <span className="agent" style={{ width: size, height: size }} title={agentName(a)} />;
}
export function Ability({ a }: { a: string }) {
  const src = abilityIcon(a);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="ability" src={src} alt="" width={20} height={20} /> : null;
}

/**
 * A line of the panel with rounds behind it. Pointing at it lights those rounds up in the picture, a click keeps them lit
 * and lists them, and each one opens its replay.
 */
export function Backed({ id, side, right, wrong = [], children }: { id: string; side: Node; right: number[]; wrong?: number[]; children: ReactNode }) {
  const open = useStore((s) => s.stuck?.key === id);
  const byId = useStore((s) => s.byId);
  const list = (l: number[]) => l.map((i) => byId.get(roundId(side, i))).filter((n): n is Node => !!n);
  const [yes, no] = [list(right), list(wrong)];
  const any = yes.length + no.length > 0;
  return (
    <div className={`backed ${open ? "open" : ""}`} onMouseEnter={() => any && light(id, side, right, wrong)} onMouseLeave={() => light(null)}>
      <div
        role="button"
        tabIndex={any ? 0 : -1}
        aria-expanded={open}
        onClick={() => any && light(id, side, right, wrong, true)}
        onKeyDown={(e) => {
          if (any && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            light(id, side, right, wrong, true);
          }
        }}
      >
        {children}
      </div>
      {open && (
        <motion.div className="behind" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} transition={{ duration: 0.25 }}>
          <Rounds title="Rounds behind it" list={yes} />
          {no.length > 0 && <Rounds title="Rounds against it" list={no} />}
        </motion.div>
      )}
    </div>
  );
}
function Rounds({ title, list }: { title?: string; list: Node[] }) {
  return (
    <div className="rounds">
      {title && (
        <h5>
          {title} <b>{list.length}</b>
        </h5>
      )}
      <div>
        {list.map((n) => (
          <button key={n.id} className={n.round!.won ? "won" : "lost"} onClick={() => go(n.id)} title={`Open round ${n.round!.rn} against ${n.part!.games[n.round!.g].opp}, ${n.round!.won ? "won" : "lost"}`}>
            <i />R{n.round!.rn} <span>{n.part!.games[n.round!.g].opp}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
export const Note = ({ children }: { children: ReactNode }) => <p className="note">{children}</p>;
export const Section = ({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) => (
  <section>
    <h4>
      {title}
      {more && <span>{more}</span>}
    </h4>
    {children}
  </section>
);
