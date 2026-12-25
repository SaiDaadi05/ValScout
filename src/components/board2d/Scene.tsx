"use client";

import { memo, useMemo, type ReactNode } from "react";
import { AGENT_FOV } from "@/lib/board";
import { abilitySpec } from "@/lib/abilityData";
import { useIcons } from "@/lib/icons";
import { agentName } from "@/lib/playcall/names";
import { SOON, downAt, leftAt, legsOf, lifeOf, measure, phaseAt, poseAt, stageAt, type Pose } from "@/lib/plan/clock";
import { type Blockers, type P, curved, dist, len, lerp, path, rest, rounded, sees } from "@/lib/plan/geo";
import { nameSides, toPx, widthOf } from "@/lib/plan/labels";
import type { PlanMap } from "@/lib/plan/maps";
import { blockersAt, casterOf, hides, issuesOf } from "@/lib/plan/place";
import { type AbilityObj, type AgentObj, type CircleObj, type LineObj, type MarkObj, type MeasureObj, type Obj, type Page, type Plan, type SightObj, type TextObj } from "@/lib/plan/types";
import { DEEP, INK } from "../playcall/colors";
import type { Shown } from "./desk";
import { NS, pin } from "./MapArt";
import { Arrow, Cone, Cover, GOLD, SpikeIcon, Token, Txt, UtilIcon, colorOf, dashOf, seen, unsure } from "./marks";

const FATTER = { fill: "none", stroke: "transparent", strokeWidth: 14, pointerEvents: "stroke" as const, style: NS };

/** Drawn things that don't move with the clock. */
export const DrawnLine = memo(function DrawnLine({ o, m, dim = 1, hit }: { o: LineObj; m: PlanMap; dim?: number; hit?: boolean }) {
  const pts = useMemo(() => o.pts.map((p) => m.tf.worldToBox(p)), [o.pts, m]);
  const d = o.curve || o.made === "pen" ? curved(pts, o.closed) : path(pts, o.closed);
  const mid = o.closed ? pts.reduce((s, p): P => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0] as P) : pts[Math.floor((pts.length - 1) / 2)];
  return (
    <g data-id={o.id} opacity={o.alpha * dim}>
      {o.head && !o.closed ? (
        <Arrow pts={pts} color={o.color} w={o.width} dash={dashOf(o.dash, o.width)} smooth={o.curve || o.made === "pen"} />
      ) : (
        <path d={d} fill={o.closed ? o.color : "none"} fillOpacity={o.closed ? 0.16 : undefined} stroke={o.color} strokeWidth={o.width} strokeDasharray={dashOf(o.dash, o.width)} strokeLinecap="round" strokeLinejoin="round" style={NS} />
      )}
      {hit && <path d={d} {...FATTER} pointerEvents={o.closed ? "all" : "stroke"} />}
      {o.label && (
        <Txt p={mid} color={INK} size={12.5} dy={o.closed ? 5 : -10}>
          {o.label}
        </Txt>
      )}
    </g>
  );
});
export const DrawnCircle = memo(function DrawnCircle({ o, m, dim = 1 }: { o: CircleObj; m: PlanMap; dim?: number }) {
  const [x, y] = m.tf.worldToBox([o.x, o.y]);
  const r = (o.r / 100) * m.unit;
  return (
    <g data-id={o.id} opacity={o.alpha * dim}>
      <circle cx={x} cy={y} r={r} fill={o.color} fillOpacity={0.14} stroke={o.color} strokeWidth={o.width} strokeDasharray={dashOf(o.dash, o.width)} style={NS} />
      {o.label && (
        <Txt p={[x, y]} size={12.5} dy={5}>
          {o.label}
        </Txt>
      )}
    </g>
  );
});
export const DrawnText = memo(function DrawnText({ o, m, dim = 1, picked }: { o: TextObj; m: PlanMap; dim?: number; picked?: boolean }) {
  const lines = (o.text || " ").split("\n");
  const w = Math.max(...lines.map((l) => l.length)) * o.size * 0.56 + 22;
  const h = lines.length * o.size * 1.3 + 12;
  return (
    <g data-id={o.id} opacity={dim} style={pin(m.tf.worldToBox([o.x, o.y]))}>
      <rect x={0} y={-h / 2} width={w} height={h} rx={5} fill={DEEP} fillOpacity={0.94} stroke={picked ? "#fff" : "#33476A"} strokeWidth={picked ? 1.6 : 1} />
      <rect x={0} y={-h / 2} width={3} height={h} rx={1.5} fill={o.color} />
      {lines.map((l, i) => (
        <text key={i} x={12} y={-h / 2 + 6 + o.size * (1.3 * i + 0.98)} fontSize={o.size} fontWeight={640} fill={INK} pointerEvents="none">
          {l}
        </text>
      ))}
    </g>
  );
});
export const DrawnMark = memo(function DrawnMark({ o, m, dim = 1, picked }: { o: MarkObj; m: PlanMap; dim?: number; picked?: boolean }) {
  const light = o.color.toUpperCase() !== "#EAF0F9";
  return (
    <g data-id={o.id} opacity={dim} style={pin(m.tf.worldToBox([o.x, o.y]))}>
      {picked && <circle r={14.5} fill="none" stroke="#fff" strokeWidth={1.6} />}
      <circle r={10.5} fill={light ? DEEP : INK} stroke={light ? o.color : DEEP} strokeWidth={2} />
      <text y={4.5} textAnchor="middle" fontSize={13} fontWeight={760} fill={light ? o.color : DEEP} pointerEvents="none">
        {o.n}
      </text>
    </g>
  );
});
export const Tape = memo(function Tape({ o, m, dim = 1, hit }: { o: MeasureObj; m: PlanMap; dim?: number; hit?: boolean }) {
  const q = measure(m, o.a, o.b, o.walk);
  const d = o.walk ? rounded(q.path) : path(q.path);
  const at = o.walk ? q.path[Math.floor((q.path.length - 1) / 2)] : lerp(q.path[0], q.path[1], 0.5);
  const near = lerp(at, q.path[Math.min(q.path.length - 1, Math.floor((q.path.length - 1) / 2) + 1)], o.walk ? 0.5 : 0);
  return (
    <g data-id={o.id} opacity={dim}>
      <path d={d} fill="none" stroke="#FDE68A" strokeWidth={1.7} strokeDasharray={o.walk ? "2 5" : "6 4"} strokeLinecap="round" style={NS} />
      {hit && <path d={d} {...FATTER} />}
      {[q.path[0], q.path[q.path.length - 1]].map((p, i) => (
        <circle key={i} r={3} fill="#FDE68A" style={pin(p)} />
      ))}
      <Txt p={near} color="#FDE68A" size={13} dy={-9}>
        {q.metres.toFixed(1)} m, {q.run.toFixed(1)} s{o.walk ? "" : " straight"}
      </Txt>
    </g>
  );
});
export const Line2 = memo(function Line2({ o, m, b, dim = 1, hit }: { o: SightObj; m: PlanMap; b: Blockers; dim?: number; hit?: boolean }) {
  const p = m.tf.worldToBox(o.a);
  const q = m.tf.worldToBox(o.b);
  const open = sees(p, q, b);
  const bare = open || sees(p, q, m);
  const c = open ? "#4ADE80" : "#F87171";
  return (
    <g data-id={o.id} opacity={dim}>
      <path d={path([p, q])} fill="none" stroke={c} strokeWidth={2} strokeDasharray={open ? undefined : "6 5"} style={NS} />
      {hit && <path d={path([p, q])} {...FATTER} />}
      {[p, q].map((x, i) => (
        <circle key={i} r={3.4} fill={c} stroke={DEEP} strokeWidth={1} style={pin(x)} />
      ))}
      <Txt p={lerp(p, q, 0.5)} color={open ? "#86EFAC" : "#FCA5A5"} size={12.5} dy={-9}>
        {open ? "Clear" : bare ? "Cut by utility" : "Wall in the way"}, {(dist(p, q) / m.unit).toFixed(1)} m
      </Txt>
    </g>
  );
});

/** What is left of a run, starting clear of the token. */
const ahead = (pts: P[], from: number, gap: number) => {
  const p = rest(pts, from + gap);
  return len(p) > 3 ? p : [];
};

export interface SceneProps {
  plan: Plan;
  page: Page;
  m: PlanMap;
  t: number;
  /** pixels per box unit, for spacing */
  zoom: number;
  show: Shown;
  strength?: number;
  sel?: ReadonlySet<number>;
  /** can be clicked and dragged */
  live?: boolean;
  /** how far the map is turned, so names go where there is room on screen */
  turn?: number;
  /** size of players */
  r?: number;
  names?: boolean;
  /** only these, for a small picture */
  dim?: number;
  /** for the clip path of walls when two maps are on screen */
  id?: string;
  /** drawn between the areas and the players */
  under?: ReactNode;
}

export interface Now {
  o: AgentObj;
  q: Pose;
}
export const playersAt = (page: Page, m: PlanMap, t: number): Now[] => page.objs.filter((o): o is AgentObj => o.kind === "agent" && !o.hide).map((o) => ({ o, q: poseAt(o, m, t) }));

/** Recorded rounds hold positions, not where people looked: a direction is only shown while they run or once staff set one. */
const knows = (o: AgentObj, q: Pose) => o.basis !== "recorded" || q.moving || o.looks.length > 0;
/** The spot is worked out at this second, not recorded. */
const guessed = (o: AgentObj, t: number) => unsure(o.basis) || !!o.soft?.some(([a, b]) => t >= a - 0.25 && t <= b + 0.25);
/** Seconds a dead player stays on the map at full size. */
const GONE = 4;

const EMPTY: ReadonlySet<number> = new Set();
/** A page of a plan at one second. The same drawing is used to edit, play, present, compare and export. */
export function PlanScene({ plan, page, m, t, zoom, show, strength = 1, sel = EMPTY, live, turn = 0, r = 15, names = true, dim = 1, id = "", under }: SceneProps) {
  const icons = useIcons();
  const k = 1 / zoom;
  const color = (o: { team: "atk" | "def" }) => colorOf(o.team, plan);
  const phase = phaseAt(page, t);
  const utils = page.objs.filter((o): o is AbilityObj => o.kind === "ability" && !o.hide && (show.utility || sel.has(o.id)));

  // the standing smokes and walls: the same object while nothing goes up or down, so sightlines are only redone when they change
  const standing = utils.filter((o) => hides(abilitySpec(o.ability)) && stageAt(lifeOf(o), t) === "on").map((o) => o.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `standing` stands in for t
  const block = useMemo(() => blockersAt(page, m, t), [page, m, standing]);
  const bare: Blockers = m;

  const men = playersAt(page, m, t);
  const small = (o: AgentObj, q: Pose) => q.dead && t > o.out! + GONE;
  const nameOf = (o: AgentObj, q: Pose) => (names && show.names && !small(o, q) ? o.name || agentName(o.agent) : null);
  const tagOf = (o: AgentObj) => (o.often ? `${o.often[0]} of ${o.often[1]}` : null);
  // in steps of a few pixels, so names don't jump around while players run
  const sides = nameSides(
    men.map(({ o, q }) => {
      const [x, y] = toPx(q.p, k, turn);
      const n = nameOf(o, q);
      return { p: [Math.round(x / 5) * 5, Math.round(y / 5) * 5], w: n ? widthOf(tagOf(o) ? `${n} ${tagOf(o)}` : n) : 0, r: small(o, q) ? r * 0.55 : r, must: sel.has(o.id) };
    }),
  );
  const one = sel.size === 1 ? [...sel][0] : null;
  const down = downAt(page);
  const planted = page.plant && down !== null && t >= down;

  const covers = utils.map((o) => {
    const spec = abilitySpec(o.ability);
    const life = lifeOf(o, spec);
    const stage = stageAt(life, t);
    const picked = sel.has(o.id);
    const seenNow = show.all || stage === "on" || stage === "forming" || stage === "soon";
    if (!seenNow && !picked) return null;
    const mood = show.all || stage === "on" ? "on" : stage === "forming" ? "forming" : stage === "soon" ? "ghost" : "outline";
    const caster = casterOf(page.objs, o);
    const from = caster && poseAt(caster, m, Math.min(o.t, life.cast));
    const [cx, cy] = from ? m.tf.boxToWorld(from.p) : [0, 0];
    const bad = !!spec && !o.thrown && issuesOf(spec, o, from ? { x: cx, y: cy, name: "" } : null, m).length > 0;
    return { o, spec, life, mood, picked, bad, left: show.all ? null : leftAt(life, t) } as const;
  });
  const solid = (c: NonNullable<(typeof covers)[number]>) => c.spec && (hides(c.spec) || c.spec.category === "wall");
  const cover = (c: (typeof covers)[number]) =>
    c?.spec &&
    !c.o.thrown && (
      <Cover
        key={`c${c.o.id}`}
        o={c.o}
        spec={c.spec}
        m={m}
        b={c.spec.zones.some((z) => z.geo.type === "sight" || z.geo.type === "cone") ? block : bare}
        color={color(c.o)}
        mood={c.bad ? "bad" : c.mood}
        left={c.left === null ? null : Math.round(c.left * 90) / 90}
        strength={strength}
        ranges={(show.ranges && !c.o.quiet) || c.picked}
        id={id}
      />
    );

  const drawn = (o: Obj): ReactNode => {
    if (o.hide || !show.drawings || (o.only && o.only !== phase?.id && !sel.has(o.id))) return null;
    const p = sel.has(o.id);
    switch (o.kind) {
      case "line":
        return <DrawnLine key={o.id} o={o} m={m} hit={live} />;
      case "circle":
        return <DrawnCircle key={o.id} o={o} m={m} />;
      case "text":
        return <DrawnText key={o.id} o={o} m={m} picked={p} />;
      case "mark":
        return <DrawnMark key={o.id} o={o} m={m} picked={p} />;
      case "measure":
        return <Tape key={o.id} o={o} m={m} hit={live} />;
      case "sight":
        return <Line2 key={o.id} o={o} m={m} b={block} hit={live} />;
      default:
        return null;
    }
  };
  const flat = page.objs.filter((o) => o.kind === "line" || o.kind === "circle");
  const top = page.objs.filter((o) => o.kind !== "line" && o.kind !== "circle" && o.kind !== "agent" && o.kind !== "ability");

  return (
    <g opacity={dim}>
      {covers.map((c) => c && !solid(c) && cover(c))}
      {show.agents && men.map(({ o, q }) => !q.dead && knows(o, q) && (o.cone || (show.cones && o.team === plan.us) || o.id === one) && <Cone key={`v${o.id}`} d={seen(q.p, q.h, AGENT_FOV, block)} color={color(o)} opacity={o.id === one ? 0.15 : 0.11} />)}
      {covers.map((c) => c && solid(c) && cover(c))}
      {flat.map(drawn)}
      {under}
      {show.agents &&
        show.runs &&
        men.map(({ o, q }) => {
          if (q.dead) return null;
          const picked = sel.has(o.id);
          const legs = legsOf(o, m);
          const cur = q.leg ? legs.indexOf(q.leg) : -1;
          return legs.map((l, i) => {
            const past = l.t1 <= t;
            const now = i === cur && q.moving;
            // players see what comes next; the one picked shows the whole way
            if (!show.all && !picked && (past || i > cur + 1 || (l.t0 - t > SOON * 3 && i !== cur + 1))) return null;
            const done = now ? ((t - l.t0) / (l.t1 - l.t0)) * len(l.path) : 0;
            const pts = past ? l.path : ahead(l.path, done, i <= cur + 1 && !show.all ? 19 * k : 0);
            return <Arrow key={`r${o.id}-${i}`} pts={pts} color={color(o)} w={picked ? 3 : 2.2} dash={now ? undefined : "1 6"} opacity={past && !show.all ? 0.3 : sel.size && !picked ? 0.4 : now ? 1 : 0.85} head={!past || show.all} />;
          });
        })}
      {covers.map((c) => {
        if (!c) return null;
        const p = m.tf.worldToBox([c.o.x, c.o.y]);
        const on = men.some((x) => dist(x.q.p, p) < 20 * k);
        return (
          <g key={`u${c.o.id}`} data-id={c.o.id}>
            <UtilIcon x={p[0]} y={p[1]} src={icons.ability(c.o.ability)?.src ?? null} color={color(c.o)} picked={c.picked} dim={c.mood === "on" || c.picked ? 1 : 0.65} dx={on ? 23 : 0} dy={on ? -15 : 0} lock={c.o.lock} bad={c.bad} dash={unsure(c.o.basis) || c.o.thrown} />
          </g>
        );
      })}
      {planted && page.plant && (
        <g style={pin(m.tf.worldToBox([page.plant.x, page.plant.y]))} data-spike="">
          <SpikeIcon />
        </g>
      )}
      {!planted && page.plant && (live || show.all) && (
        <g style={pin(m.tf.worldToBox([page.plant.x, page.plant.y]))} data-spike="">
          <circle r={11} fill={DEEP} fillOpacity={0.6} stroke={GOLD} strokeWidth={2} strokeDasharray="4 3" />
          <circle r={2.4} fill={GOLD} />
        </g>
      )}
      {top.map(drawn)}
      {show.agents &&
        men.map(({ o, q }) => {
          const by = o.outBy !== undefined && o.out !== undefined && t >= o.out && t < o.out + 2 ? men.find((x) => x.o.id === o.outBy) : null;
          return by && <Arrow key={`k${o.id}`} pts={[by.q.p, q.p]} color={color(by.o)} w={1.8} opacity={1 - (t - o.out!) / 2.4} head={false} />;
        })}
      {show.agents &&
        men.map(({ o, q }, i) => (
          <g key={o.id} data-id={o.id}>
            {!sides[i] && <title>{nameOf(o, q) ?? agentName(o.agent)}</title>}
            <Token
              x={q.p[0]}
              y={q.p[1]}
              h={knows(o, q) ? q.h : null}
              src={icons.agent(o.agent)}
              color={color(o)}
              r={q.dead && t > o.out! + GONE ? r * 0.55 : r}
              name={sides[i] && nameOf(o, q)}
              tag={tagOf(o)}
              at={sides[i] ?? "b"}
              dash={guessed(o, t)}
              share={o.often ? o.often[0] / o.often[1] : null}
              picked={sel.has(o.id)}
              lock={o.lock}
              dead={q.dead}
              spike={!!page.plant && page.plant.by === o.id && !planted}
            />
          </g>
        ))}
      {page.plant && down !== null && t >= page.plant.t && t < down && (
        <Txt p={m.tf.worldToBox([page.plant.x, page.plant.y])} color={GOLD} dy={-26} size={12.5}>
          Planting, {(down - t).toFixed(1)} s
        </Txt>
      )}
    </g>
  );
}
