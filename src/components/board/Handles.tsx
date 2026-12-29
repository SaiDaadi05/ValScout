"use client";

import { abilitySpec } from "@/lib/abilityData";
import { useIcons } from "@/lib/icons";
import { legsOf, lifeOf, poseAt, walkTo } from "@/lib/plan/clock";
import { type P, along, dirOf, dist, heading, len } from "@/lib/plan/geo";
import type { PlanMap } from "@/lib/plan/maps";
import { casterOf, issuesOf, lengthRange, steerLimit, steers, turns } from "@/lib/plan/place";
import { type AbilityObj, type AgentObj, type Obj, PACE, type Page, type Plan } from "@/lib/plan/types";
import { DEEP, OUR } from "../playcall/colors";
import { desk } from "./desk";
import { draft } from "./drafts";
import { NS, pin } from "./MapArt";
import { Arrow, Reach, Token, Txt, colorOf } from "./marks";
import { useStore } from "./store";

const Dot = ({ p, h, r = 5.5, hollow, tip }: { p: P; h: string; r?: number; hollow?: boolean; tip: string }) => (
  <g style={pin(p)} data-h={h} className="b2-dot">
    <circle r={13} fill="transparent" />
    <circle r={r} fill={hollow ? DEEP : "#fff"} fillOpacity={hollow ? 0.7 : 1} stroke={hollow ? "#fff" : DEEP} strokeWidth={hollow ? 1.4 : 1.6} />
    <title>{tip}</title>
  </g>
);
const Turner = ({ p, h, tip }: { p: P; h: string; tip: string }) => (
  <g style={pin(p)} data-h={h} className="b2-dot">
    <circle r={14} fill="transparent" />
    <circle r={8} fill="#fff" stroke={DEEP} strokeWidth={2} />
    <path d="M-3-1a3.4 3.4 0 116 1.5M3.5-3v3.5h-3.2" fill="none" stroke={DEEP} strokeWidth={1.4} />
    <title>{tip}</title>
  </g>
);
const off = (p: P, h: number, d: number): P => {
  const [x, y] = dirOf(h);
  return [p[0] + x * d, p[1] + y * d];
};
const deg = (h: number) => `${Math.round(((h % 360) + 360) % 360)}°`;

function AgentHandles({ o, m, t, plan, k }: { o: AgentObj; m: PlanMap; t: number; plan: Plan; k: number }) {
  const icons = useIcons();
  const run = useStore(draft, (d) => (d?.kind === "run" ? d : null));
  const q = poseAt(o, m, t);
  const legs = legsOf(o, m);
  const cur = q.leg ? legs.indexOf(q.leg) : -1;
  const color = colorOf(o.team, plan);
  const base = legs[legs.length - 1];
  const from = q.moving || !base || base.t0 <= t ? q.p : base.path[base.path.length - 1];
  const to = run?.pts[run.pts.length - 1];
  const way = to && (run!.pts.length > 3 ? run!.pts : walkTo(m, from, to));
  return (
    <g>
      <Turner p={off(q.p, q.h, 44 * k)} h="yaw" tip="Drag to turn. Shift: steps of 15°" />
      {legs.map((l, i) => {
        if (len(l.path) < 1) return null;
        const mv = o.moves[l.i];
        const end = l.path[l.path.length - 1];
        const stops: P[] = [l.path[0], ...mv.to.map((x) => m.tf.worldToBox(x))];
        const soon = i === cur || i === cur + 1;
        const cutShort = legs[i + 1] && legs[i + 1].t0 < l.t1 + 0.01 && dist(stops[stops.length - 1], end) > 2;
        return (
          <g key={i}>
            {soon && q.moving !== (i < cur) && l.t1 > t && <Token x={end[0]} y={end[1]} src={icons.agent(o.agent)} color={color} r={11} dim={0.6} />}
            {mv.to.slice(0, -1).map((x, z) => !mv.free && <Dot key={z} p={m.tf.worldToBox(x)} h={`via:${l.i}-${z}`} r={4.5} tip="A spot they go past" />)}
            {!mv.free && soon && l.t1 > t && stops.slice(1).map((_, z) => {
              const a = stops[z];
              const b = stops[z + 1];
              const mid = z === stops.length - 2 && stops.length === 2 ? along(l.path, len(l.path) / 2).p : ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P);
              return dist(a, b) > 40 * k ? <Dot key={`b${z}`} p={mid} h={`bend:${l.i}-${z}`} r={3.6} hollow tip="Pull to lead them past a spot" /> : null;
            })}
            {!cutShort && <Dot p={end} h={`leg:${l.i}`} tip="Where they run to" />}
            <Txt p={end} size={12} dy={27} color="#BAE6FD">
              {desk.say2(l.t1).s}, {(l.t1 - l.t0).toFixed(1)} s
            </Txt>
          </g>
        );
      })}
      {way && way.length > 1 && (
        <>
          <Arrow pts={way} color={color} w={3} dash="7 6" />
          <Txt p={to} size={12.5} dy={26} color="#BAE6FD">
            {(len(way) / m.unit).toFixed(0)} m, {(len(way) / m.unit / PACE.run).toFixed(1)} s
          </Txt>
        </>
      )}
    </g>
  );
}

function AbilityHandles({ o, m, page, k }: { o: AbilityObj; m: PlanMap; page: Page; k: number }) {
  const spec = abilitySpec(o.ability);
  if (!spec || o.thrown) return null;
  const p = m.tf.worldToBox([o.x, o.y]);
  const h = m.tf.yawToMapHeading(o.yaw);
  const c = casterOf(page.objs, o);
  const from = c ? poseAt(c, m, lifeOf(o, spec).cast).p : null;
  const cw = from && m.tf.boxToWorld(from);
  const bad = issuesOf(spec, o, cw ? { x: cw[0], y: cw[1], name: desk.nameOf(c!) } : null, m);
  const range = lengthRange(spec);
  const g = spec.zones[0]?.geo;
  const start = g?.type === "rect" ? (g.start?.v ?? 0) : 0;
  const full = g && (g.type === "rect" || g.type === "wall") ? (g.length?.v ?? 0) : 0;
  const L = (o.len ?? full) + start;
  const path = (o.path ?? []).map((x) => m.tf.worldToBox(x));
  const can = steers(spec);
  const last = path[path.length - 1] ?? p;
  const next = path.length ? off(last, heading(path[path.length - 2] ?? p, last), 40 * k) : off(p, h, 90 * k);
  const most = steerLimit(spec);
  const way = path.length ? len([p, ...path]) / m.unit : 0;
  return (
    <g>
      {from && spec.cast.mode !== "self" && <Reach m={m} from={from} range={spec.cast.range?.v} fixed={spec.cast.fixed?.v} />}
      {from && dist(from, p) > 12 * k && (
        <>
          <Arrow pts={[from, p]} color="#FDE68A" w={1.3} dash="5 5" head={false} casing={false} />
          <Txt p={[(from[0] + p[0]) / 2, (from[1] + p[1]) / 2]} color="#FDE68A" size={12} dy={-8}>
            {(dist(from, p) / m.unit).toFixed(1)} m
          </Txt>
        </>
      )}
      {turns(spec) && !path.length && (
        <>
          <circle cx={p[0]} cy={p[1]} r={62 * k} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.2} strokeDasharray="3 5" style={NS} pointerEvents="none" />
          <Turner p={off(p, h, 62 * k)} h="yaw" tip="Drag to turn. Shift: steps of 15°" />
          <Txt p={off(p, h, 62 * k)} size={12.5} dx={15} dy={4} anchor="start">
            {deg(h)}
            {full ? `, ${o.len ?? full} m` : ""}
          </Txt>
        </>
      )}
      {range && !path.length && <Dot p={off(p, h, L * m.unit)} h="len" tip={`Drag to change the length, ${range[0]} to ${range[1]} m`} />}
      {can && path.map((q, i) => <Dot key={i} p={q} h={`way:${i}`} tip="The way it goes" />)}
      {can && <Dot p={next} h={`way:${path.length}`} hollow r={4.5} tip="Pull to steer it" />}
      {path.length > 0 && (
        <Txt p={last} size={12} dy={-14} color={most !== null && way > most ? "#FCA5A5" : undefined}>
          {way.toFixed(0)} m{most !== null ? ` of ${most}` : ""}
        </Txt>
      )}
      {bad[0] && (
        <Txt p={p} color="#FCA5A5" size={12.5} dy={34}>
          {bad[0]}
        </Txt>
      )}
    </g>
  );
}

function DrawnHandles({ o, m }: { o: Obj; m: PlanMap }) {
  const b = m.tf.worldToBox.bind(m.tf);
  if (o.kind === "line") {
    const pts = o.pts.map(b);
    if (o.made === "pen" && pts.length > 12) return <path d={`M${pts.map((p) => p.join(" ")).join("L")}`} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1} strokeDasharray="3 4" style={NS} pointerEvents="none" />;
    const n = pts.length;
    return (
      <g>
        {pts.map((p, i) => (
          <Dot key={i} p={p} h={`pt:${i}`} tip="Drag this point" />
        ))}
        {pts.map((p, i) => {
          const q = i + 1 < n ? pts[i + 1] : o.closed ? pts[0] : null;
          return q && <Dot key={`m${i}`} p={[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]} h={`add:${i}`} r={3.6} hollow tip="Pull to add a point" />;
        })}
      </g>
    );
  }
  if (o.kind === "circle") {
    const c = b([o.x, o.y]);
    const r = (o.r / 100) * m.unit;
    return (
      <g>
        <Dot p={[c[0] + r, c[1]]} h="r" tip="Drag to change the size" />
        <Txt p={[c[0], c[1] - r]} size={12} dy={-8}>
          {(o.r / 100).toFixed(1)} m
        </Txt>
      </g>
    );
  }
  if (o.kind === "measure" || o.kind === "sight")
    return (
      <g>
        <Dot p={b(o.a)} h="a" tip="Drag this end" />
        <Dot p={b(o.b)} h="b" tip="Drag this end" />
      </g>
    );
  return null;
}

/** Frame around several things, in the map's own directions. */
function Together({ objs, m, t, k }: { objs: Obj[]; m: PlanMap; t: number; k: number }) {
  const b = (x: [number, number]) => m.tf.worldToBox(x);
  const pts = objs.flatMap((o): P[] => (o.kind === "agent" ? [poseAt(o, m, t).p] : o.kind === "line" ? o.pts.map(b) : "x" in o ? [b([o.x, o.y])] : [b(o.a), b(o.b)]));
  if (!pts.length) return null;
  const pad = 26 * k;
  const x0 = Math.min(...pts.map((p) => p[0])) - pad;
  const x1 = Math.max(...pts.map((p) => p[0])) + pad;
  const y0 = Math.min(...pts.map((p) => p[1])) - pad;
  const y1 = Math.max(...pts.map((p) => p[1])) + pad;
  return (
    <g>
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={OUR} fillOpacity={0.05} stroke="#fff" strokeWidth={1.4} strokeDasharray="5 4" style={NS} pointerEvents="none" />
      <line x1={(x0 + x1) / 2} x2={(x0 + x1) / 2} y1={y1} y2={y1 + 24 * k} stroke="#fff" strokeWidth={1.4} style={NS} pointerEvents="none" />
      <Turner p={[(x0 + x1) / 2, y1 + 28 * k]} h="turn-all" tip="Drag to turn them together" />
    </g>
  );
}

/** What can be grabbed on the selection. */
export function Handles({ m, page, sel, t, plan, zoom }: { m: PlanMap; page: Page; sel: ReadonlySet<number>; t: number; plan: Plan; zoom: number }) {
  const objs = page.objs.filter((o) => sel.has(o.id) && !o.hide);
  const k = 1 / zoom;
  if (!objs.length) return null;
  if (objs.length > 1) return <Together objs={objs} m={m} t={t} k={k} />;
  const o = objs[0];
  if (o.lock) return null;
  if (o.kind === "agent") return <AgentHandles o={o} m={m} t={t} plan={plan} k={k} />;
  if (o.kind === "ability") return <AbilityHandles o={o} m={m} page={page} k={k} />;
  return <DrawnHandles o={o} m={m} />;
}
