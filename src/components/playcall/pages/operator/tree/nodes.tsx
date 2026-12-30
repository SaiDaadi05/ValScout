import type { NodeProps } from "@xyflow/react";
import { arc } from "d3";
import { memo, useMemo } from "react";
import type { Node } from "@/lib/operator/tree/nodes";
import type { TreeRound } from "@/lib/operator/tree/types";
import { Canvas, type Show } from "./Canvas";
import { BG, INK, OPP, OUR, rose, steel } from "./colors";
import { angle } from "./dial";
import type { Item } from "./director";
import { live, useRest } from "./live";
import { useNote } from "./notes";
import { Label, MapArt, Orb, Pins } from "./parts";
import { glow, useStore, type State } from "./store";
import { Ways } from "./ways";

type Data<T> = NodeProps & { data: T & { item: Item; node: Node } };
type Mark = "right" | "wrong" | "off" | "";
/** What the lit finding says about a node: supports it, speaks against it, or has nothing to do with it. */
export const markOf = (s: State, id: string): Mark => {
  if (!s.hot) return "";
  if (s.hot.right.has(id)) return "right";
  if (s.hot.wrong.has(id)) return "wrong";
  const deep = `${id}/`;
  for (const r of s.hot.right) if (r.startsWith(deep)) return "right";
  for (const r of s.hot.wrong) if (r.startsWith(deep)) return "wrong";
  return "off";
};
const useMark = (id: string) => useStore((s) => markOf(s, id));
const slice = arc<{ a0: number; a1: number; r0: number; r1: number }>().startAngle((d) => d.a0).endAngle((d) => d.a1).innerRadius((d) => d.r0).outerRadius((d) => d.r1).cornerRadius(4);
const ringPath = (from: number, to: number, r0: number, r1: number) => slice({ a0: from, a1: to, r0, r1 }) ?? "";

/** A font size in a circle of radius r that is never under the smallest size to read, --t in operator-tree.css. */
const readable = (size: number, r: number) => `max(${size}px, calc(var(--t) * ${100 / r}))`;
/** A name on one line, or on two where a small circle has no room for it. */
const lines = (name: string) => {
  const words = name.split(" ");
  if (words.length < 2 || name.length < 8) return [name];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const width = (c: string[]) => Math.max(...c.map((x) => x.length));
  return cuts.reduce((a, b) => (width(b) < width(a) ? b : a));
};

/** Team in the middle, or small at the root of the branch once a map is open. */
export const TeamNode = memo(function TeamNode({ id, data }: Data<{ big: boolean }>) {
  const { node, big, item } = data;
  const name = useStore((s) => s.team.name);
  const size = Math.min(44, 230 / Math.max(3, name.length));
  return (
    <>
      <Pins />
      <Orb className="team">
        <circle r={100} className="body" />
        <circle r={96} className="rim" />
        {big ? (
          <text y={-20} style={{ fontSize: readable(size, item.r) }} className="name">
            {name}
          </text>
        ) : (
          lines(name).map((line, i, l) => (
            <text key={i} dy={`${(i - (l.length - 1) / 2) * 1.05}em`} style={{ fontSize: readable(l.length > 1 ? Math.min(44, 230 / Math.max(3, ...l.map((x) => x.length))) : size * 1.25, item.r) }} className="name small">
              {line}
            </text>
          ))
        )}
        {big && (
          <>
            <text y={16} style={{ fontSize: readable(24, item.r) }} className="num">
              {node.n}
            </text>
            <text y={42} style={{ fontSize: readable(12.5, item.r) }} className="cap">
              Operator rounds
            </text>
          </>
        )}
      </Orb>
      {item.label && <Label id={id} spec={item.label} />}
    </>
  );
});

type MapMode = "bud" | "tiny" | "open";
export const MapNode = memo(function MapNode({ id, data }: Data<{ mode: MapMode; show: Show | null; ways: TreeRound[] | null; R: number }>) {
  const { node, mode, show, ways, R, item } = data;
  const map = node.part!.map;
  const mark = useMark(id);
  const dial = show?.kind === "dial";
  return (
    <>
      <Pins />
      <Orb className={`map ${mode} ${mark}`}>
        <circle r={100} className="body" />
        <g className="art">
          <MapArt map={map} full={mode === "open"} />
        </g>
        {mode === "bud" && (
          <>
            <text y={-6} className="name" style={{ fontSize: readable(Math.max(22, 1250 / R), R), strokeWidth: 330 / R }}>
              {node.name}
            </text>
            <text y={-6} dy="1.1em" className="num" style={{ fontSize: readable(Math.max(21, 1150 / R), R), strokeWidth: 330 / R }}>
              {node.n}
            </text>
          </>
        )}
        {!dial && <circle r={98.5} className="rim" style={{ strokeWidth: mode === "open" ? 0.5 : 2.4 }} />}
        {ways && <Ways map={map} rounds={ways} R={R} />}
      </Orb>
      {show && <Canvas id={id} map={map} show={show} R={R} />}
      {item.label && <Label id={id} spec={item.label} />}
    </>
  );
});

interface Bud {
  id: string;
  x: number;
  y: number;
  won: boolean;
  d: string;
}
const dots = (l: Bud[], r: number) => l.map((b) => `M${b.x - r} ${b.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`).join("");
/** The rounds of a map while it is closed: one thread and one bud each, as far out as the Operator lived. */
export const CanopyNode = memo(function CanopyNode({ data }: Data<{ buds: Bud[] }>) {
  const { buds, node } = data;
  const hot = useStore((s) => s.hot);
  const over = useStore((s) => s.hover === node.id);
  const groups = hot ? ([[1, hot.right], [0.34, hot.wrong]] as const).map(([o, ids]) => ({ o, lit: buds.filter((b) => ids.has(b.id)) })) : [];
  const rest = useMemo(() => ({ lines: buds.map((b) => b.d).join(""), won: dots(buds.filter((b) => b.won), 2.7), lost: dots(buds.filter((b) => !b.won), 2.3) }), [buds]);
  return (
    <Orb className={`canopy ${hot ? "quiet" : ""} ${over ? "over" : ""}`}>
      <path d={rest.lines} className="lines" />
      <path d={rest.won} className="won" />
      <path d={rest.lost} className="lost" />
      {groups.map(({ o, lit }) => (
        <g key={o} className="lit" opacity={o}>
          <path d={lit.map((b) => b.d).join("")} className="lines" />
          <path d={dots(lit.filter((b) => b.won), 3.6)} className="won" />
          <path d={dots(lit.filter((b) => !b.won), 3.3)} className="lost" />
        </g>
      ))}
    </Orb>
  );
});

export const SideNode = memo(function SideNode({ id, data }: Data<{ on: boolean; text?: boolean }>) {
  const { node, on, item, text } = data;
  const mark = useMark(id);
  const share = node.n ? node.won / node.n : 0;
  return (
    <>
      <Pins />
      <Orb className={`side ${on ? "on" : ""} ${mark}`}>
        <circle r={100} className="body" />
        <path d={ringPath(0, 2 * Math.PI, 86, 97)} fill={steel(0.25)} />
        <path d={ringPath(0, share * 2 * Math.PI, 86, 97)} fill={rose(0.9)} />
        <text className="num" style={{ fontSize: readable(66, item.r) }} y={2}>
          {text ? node.name[0] : node.n}
        </text>
      </Orb>
      {item.label && <Label id={id} spec={item.label} />}
    </>
  );
});

/** A position with its rounds around it. Filled buds were won, hollow ones lost. */
export const PosNode = memo(function PosNode({ id, data }: Data<{ R: number; buds: boolean; on: boolean }>) {
  const { node, R, buds, on, item } = data;
  const mark = useMark(id);
  const hot = useStore((s) => s.hot);
  const k = 100 / R;
  const reach = (R + 9) * k;
  return (
    <>
      <Pins />
      <Orb className={`pos ${on ? "on" : ""} ${mark}`}>
        <circle r={buds ? reach + 5 * k : Math.max(100, 1500 / R)} className="grab" />
        <circle r={100} className="body" />
        {R > 12 && (
          <text className="num" style={{ fontSize: `clamp(${Math.min(95, 1500 / R)}px, calc(1100px * var(--iz) / var(--r)), max(125px, calc(var(--t) * ${100 / R})))` }} y={2}>
            {node.n}
          </text>
        )}
        {buds &&
          node.children.map((c, i) => {
            const a = (i / node.n) * 2 * Math.PI - Math.PI / 2;
            const b = Math.min(3.6, (Math.PI * (R + 9)) / node.n - 1);
            return <circle key={c.id} cx={Math.cos(a) * reach} cy={Math.sin(a) * reach} r={b * k} fill={c.round!.won ? OPP : BG} stroke={OPP} strokeWidth={1.3 * k} opacity={glow(hot, c.id)} />;
          })}
      </Orb>
      {item.label && <Label id={id} spec={item.label} />}
    </>
  );
});

/** One round: the ring is the round clock, the arc how long the Operator lived, the dot its first fight. */
const RoundGlyph = memo(function RoundGlyph({ r, text, R }: { r: TreeRound; text: boolean; R: number }) {
  useRest();
  const zoom = live.dir ? (live.dir.flying ? live.dir.fitted : live.dir.view.zoom) : 1;
  // where the circle is too small for all of it, the number alone says enough
  const lived = angle(r, r.lost ?? r.dur);
  const c = r.contact ? angle(r, r.contact.t) - Math.PI / 2 : null;
  return (
    <>
      <circle r={100} fill={BG} />
      <circle r={91} fill="none" stroke={steel(0.28)} strokeWidth={12} />
      <path d={ringPath(0, Math.max(0.05, lived), 85, 97)} fill={OPP} />
      <circle r={72} fill={r.won ? OPP : "#0D1522"} />
      {c !== null && <circle cx={Math.cos(c) * 91} cy={Math.sin(c) * 91} r={11} fill={r.contact!.first ? "#fff" : OUR} stroke={BG} strokeWidth={5} />}
      {text && (
        <text className="num" style={{ fontSize: readable(r.rn > 9 ? 54 : 58, R), fill: r.won ? "#33101A" : INK }} y={2}>
          {R * zoom >= 14 && "R"}
          {r.rn}
        </text>
      )}
    </>
  );
});
export const RoundNode = memo(function RoundNode({ id, data }: Data<{ on: boolean; text: boolean }>) {
  const { node, on, text, item } = data;
  const mark = useMark(id);
  const pinned = useStore((s) => s.pinned === id);
  const { mark: saved } = useNote(node)[0];
  return (
    <>
      <Pins />
      <Orb className={`round ${on ? "on" : ""} ${mark}`}>
        <circle r={112} className="grab" />
        <g>
          {(on || pinned) && <circle r={118} fill="none" stroke={on ? INK : OUR} strokeWidth={7} />}
          <RoundGlyph r={node.round!} text={text} R={item.r} />
          {saved && <circle cx={74} cy={-74} r={16} fill={INK} stroke={BG} strokeWidth={6} />}
        </g>
      </Orb>
      {item.label && <Label id={id} spec={item.label} />}
    </>
  );
});
