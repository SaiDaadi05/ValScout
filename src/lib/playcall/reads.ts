import type { CuePart, Cues, Judgement, Know, Tell } from "./cues.ts";
import { VERDICT_ORDER } from "./cues.ts";
import { clock, count, gap, lower, median, plural } from "./math.ts";
import type { Fight, Mix, Model, Round } from "./model.ts";
import type { Moves } from "./moves.ts";
import { abilityName, agentName, atZone, inZone, kindOf, roleOf } from "./names.ts";

export type AttDef = "att" | "def";
export type Phase = "Setup" | "First fight" | "After the plant" | "Utility";

/** Everything a page needs to draw one read on the rounds that the filters leave. */
export interface ReadData {
  rs: Round[];
  mix: Mix;
  z: string;
  t: number;
  /** true when the cue has a set second, false when every round brings its own */
  fixed: boolean;
  at: (r: Round) => number;
  judge: Judgement;
  hits: Round[];
  miss: Round[];
  know: Know;
  firm: [number, number] | null;
  lag: (number | null)[];
  full: [number, number] | null;
  /** the rounds without the cue: [hits, rounds] */
  rest: [number, number] | null;
}

export interface Read {
  id: string;
  side: AttDef;
  /** only the recording shows it: a note for staff, never a spoken call */
  prep: boolean;
  phase: Phase;
  name: string;
  /** the site or zone the read is about */
  z: string;
  cue: CuePart[];
  /** for our attack: what we want to see, and whether that is winning the round */
  want: string;
  wantIsWin: boolean;
  isHit: (r: Round) => boolean;
  /** suggestions, for staff to edit */
  say: string;
  act: string;
  to: string | null;
  /** what else could explain it */
  alt: string;
  own?: boolean;
  data: (att: Round[], def: Round[]) => ReadData;
}

/** A read that says nothing about what comes next. It still tells the team not to guess. */
export const noRead = (d: ReadData) => d.judge.verdict === "none" || d.judge.verdict === "gone";
const strong = (j: Judgement) => j.verdict === "held" || j.verdict === "lean";
export const inAt = (callout: string) =>
  /Lobby|Garage|Courtyard|Market|Kitchen|Cubby|Sewer|Nest|Hall|Cave|Tower|Tunnel|Library|Shops/.test(callout) ? "in" : "at";
const early = (t: number) => clock(t);
const others = (m: Mix, z: string) =>
  Object.entries(m.by)
    .filter(([s, n]) => s !== z && n)
    .sort((a, b) => b[1] - a[1])
    .map(([s, n]) => `${n} at ${s}`)
    .concat(m.no ? [`${m.no} without a plant`] : []);

export function createReads(M: Model, Q: Cues, V: Moves) {
  const ATT = Q.pool(M.them, 0);
  const DEF = Q.pool(M.them, 1);
  const letters = M.zones.filter((z) => z !== "Mid");
  const hasMid = M.zones.includes("Mid");
  const since = M.them.since;
  let tried = 0;

  // ---- where our five usually stand, to name who should make a call
  const usDef = Q.pool(M.us, 1);
  const homes = M.us.lineup.map((name) => {
    const rs = usDef.filter((r) => M.live(r, 10) && V.slotOf(r, name) >= 0);
    const z = count(rs, (r) => M.zoneOf(r, 10, V.slotOf(r, name)));
    const c = count(rs, (r) => M.spotOf(r, 10, V.slotOf(r, name)));
    return { name, n: rs.length, zone: z[0]?.[0] ?? null, share: z.length ? z[0][1] / rs.length : 0, zones: z, callouts: c };
  });
  /** Our player who usually holds a zone, and the one who most often moves between them. */
  const holder = (z: string) => homes.filter((h) => h.zone === z).sort((a, b) => b.share - a.share)[0]?.name ?? null;
  const flex = [...homes].filter((h) => h.n).sort((a, b) => a.share - b.share)[0]?.name ?? null;
  const starter = M.us.lineup.find((p) => roleOf(M.agentNow(M.us, p)) === "Duelist") ?? M.us.lineup[0] ?? null;
  const scout = (() => {
    const mine = Q.pool(M.us, 1).slice(-60);
    const top = count(
      M.casts(mine, (c) => c.own && kindOf(c.a) === "info" && c.t < 30),
      (c) => c.a,
    )[0];
    return top ? abilityName(top[0]) : null;
  })();

  // ---- their attack
  const reads: Read[] = [];
  const attack = (r: Pick<Read, "id" | "phase" | "name" | "cue" | "say" | "act" | "to" | "alt"> & { z: string; prep?: boolean; own?: boolean }): Read => {
    let memo: { key: Round[]; d: ReadData } | null = null;
    return {
      ...r,
      side: "att",
      prep: !!r.prep,
      want: `They plant ${r.z}`,
      wantIsWin: false,
      isHit: (x) => x.site === r.z,
      data: (att) => {
        if (memo?.key === att) return memo.d;
        const t = Q.tell(r.cue, att, r.z);
        const d: ReadData = { ...t, rest: null };
        memo = { key: att, d };
        return d;
      },
    };
  };
  const tell = (cue: CuePart[], z?: string): Tell => {
    tried++;
    return Q.tell(cue, ATT, z);
  };
  const usable = (x: Tell, min = 8) => x.judge.n >= min && strong(x.judge);
  const best = <T extends { x: Tell }>(list: T[]) =>
    list.sort((a, b) => VERDICT_ORDER[a.x.judge.verdict] - VERDICT_ORDER[b.x.judge.verdict] || b.x.judge.lo - b.x.judge.base - (a.x.judge.lo - a.x.judge.base));
  const away = (x: Tell) => {
    const o = others(x.mix, x.z);
    return o.length ? `The other ${x.miss.length} ended ${o.join(", ")}.` : "";
  };
  const mover = flex ? `${flex} ` : "The free player ";

  // the one early look that sharpens the read most, and what it means when nobody is there
  const looks = Q.nextLook(ATT, [10, 15], 0.02);
  tried += M.names.length * 2;
  const look = looks[0] ?? null;
  const three: string[] = [];
  if (look) {
    const [L, t] = [look.callout, look.t];
    const yes = tell([{ k: "spot", c: [L], t }]);
    const line = M.lineTo(yes.rs, [L], t);
    const stay = strong(yes.judge);
    reads.push(
      attack({
        id: "look",
        phase: "Setup",
        z: yes.z,
        name: `Someone ${inAt(L)} ${L}`,
        cue: yes.cue,
        say: stay ? `Contact ${L}, stay ${yes.z}.` : `Contact ${L}, no read yet.`,
        act: `Needs one look at ${early(t)}: ${scout ? `${scout} or ` : ""}a quick peek`,
        to: holder(M.map.reg[M.names.indexOf(L)]) ?? holder(yes.z),
        alt: `${away(yes)} A defender had a clear line to ${L} in only ${line} of these ${yes.judge.n} rounds, so this look is new and may change what they do.`,
      }),
    );
    const clearName = L.replace(/ Site$/, "");
    if (hasMid && M.map.reg[M.names.indexOf(L)] !== "Mid") {
      const quiet = tell([
        { k: "empty", c: [L], t },
        { k: "unseen", z: "Mid", t },
      ]);
      const busy = tell([
        { k: "empty", c: [L], t },
        { k: "seen", z: "Mid", n: 1, t },
      ]);
      const home = letters.find((z) => z !== quiet.z) ?? "";
      if (quiet.judge.n >= 5) {
        reads.push(
          attack({
            id: "clear",
            phase: "Setup",
            z: quiet.z,
            name: `${L} empty, Mid quiet`,
            cue: quiet.cue,
            say: strong(quiet.judge) ? `${clearName} clear, Mid quiet, lean ${quiet.z}.` : `${clearName} clear, hold.`,
            act: strong(quiet.judge) ? `${mover}moves toward ${quiet.z}, ${home} stays home` : "Stay in the default until there is contact",
            to: flex,
            alt: `A quiet Mid can also mean your watcher was smoked. The data cannot see that. ${away(quiet)}`,
          }),
        );
      }
      if (busy.judge.n >= 5) {
        // which rare site hides behind the unclear start
        const rare = M.sites
          .filter((s) => s !== busy.z)
          .map((s) => ({ s, k: busy.mix.by[s], all: ATT.filter((r) => r.site === s).length }))
          .filter((x) => x.all >= 4 && x.k / x.all >= 0.6)[0];
        reads.push(
          attack({
            id: "busy",
            phase: "Setup",
            z: busy.z,
            name: `${L} empty, Mid busy`,
            cue: busy.cue,
            say: strong(busy.judge) ? `Mid busy, lean ${busy.z}.` : "No read, hold.",
            act: rare
              ? `Nobody leaves ${rare.s}: ${rare.k} of their ${rare.all} ${rare.s} plants start like this`
              : strong(busy.judge)
                ? `${mover}leans ${busy.z}`
                : "Stay in the default and wait for contact",
            to: flex,
            alt: strong(busy.judge) ? away(busy) : `No site stands out. ${away(busy)}`,
          }),
        );
      }
    } else {
      const empty = tell([{ k: "empty", c: [L], t }]);
      const home = letters.find((z) => z !== empty.z) ?? "";
      reads.push(
        attack({
          id: "clear",
          phase: "Setup",
          z: empty.z,
          name: `${L} empty`,
          cue: empty.cue,
          say: strong(empty.judge) ? `${clearName} clear, lean ${empty.z}.` : `${clearName} clear, hold.`,
          act: strong(empty.judge) ? `${mover}moves toward ${empty.z}, ${home} stays home` : "Stay in the default until there is contact",
          to: flex,
          alt: away(empty),
        }),
      );
    }
    three.push(...["look", "clear", "busy"].filter((id) => reads.some((r) => r.id === id)));
  }
  if (hasMid) {
    const x = tell([{ k: "unseen", z: "Mid", t: 20 }]);
    if (x.judge.n >= 6) {
      reads.push(
        attack({
          id: "quiet",
          phase: "Setup",
          z: x.z,
          name: "Mid stays quiet",
          cue: x.cue,
          say: strong(x.judge) ? `Mid quiet, lean ${x.z}.` : "Mid quiet, hold.",
          act: strong(x.judge) ? `${mover}leans ${x.z}, the other site stays home` : "Stay in the default",
          to: holder("Mid") ?? flex,
          alt: "A quiet Mid can also mean your watcher was smoked. The data cannot see that.",
        }),
      );
    }
  }
  best(letters.map((z) => ({ z, x: tell([{ k: "seen", z, n: 1, t: 25 }], z) })).filter((q) => q.x.judge.n >= 6))
    .slice(0, 2)
    .forEach(({ z, x }) =>
      reads.push(
        attack({
          id: `seen${z}`,
          phase: "Setup",
          z,
          name: `Anyone in view around ${z}`,
          cue: x.cue,
          say: strong(x.judge) ? `Contact ${z}.` : `Contact ${z}, could be a lurk.`,
          act: "Stay in cover, the closest player gets ready to help",
          to: holder(z),
          alt: `One lurker at ${z} is enough to trip this read. ${away(x)}`,
        }),
      ),
    );
  const fightsAt = (z: string) => ATT.filter((r) => M.fight(r)?.zone === z).length;
  [...letters]
    .sort((a, b) => fightsAt(b) - fightsAt(a))
    .slice(0, 2)
    .forEach((z) => {
      const won = tell([{ k: "fight", z, won: 1 }], z);
      const lost = tell([{ k: "fight", z, won: 0 }], z);
      if (won.judge.n >= 4) {
        reads.push(
          attack({
            id: `won${z}`,
            phase: "First fight",
            z,
            name: `They win the first fight at ${z}`,
            cue: won.cue,
            say: strong(won.judge) ? `One down ${z}, help ${z}.` : `One down ${z}, no swings.`,
            act: strong(won.judge) ? `Nobody peeks again, help reaches ${z} together` : "Nobody peeks again, everyone else stays home",
            to: holder(z),
            alt: `Winning a fight ${atZone(z)} means they were already there. Most of the read is the place, not the win.`,
          }),
        );
      }
      if (lost.judge.n >= 4) {
        reads.push(
          attack({
            id: `lost${z}`,
            phase: "First fight",
            z,
            name: `They lose the first fight at ${z}`,
            cue: lost.cue,
            say: `Got one ${z}, hold.`,
            act: strong(lost.judge) ? `Stay ready at ${z}, they still come` : "Back to default spots, no pushes",
            to: holder(z),
            alt: `Lost fights at ${z} are often picks before a plan started. ${away(lost)}`,
          }),
        );
      }
    });

  // prep notes: the recording shows these, a player in the round cannot rely on them. No spoken call, no caller.
  const gone = (x: Tell) =>
    x.judge.verdict === "old" ? `Only seen with the lineup they dropped${since ? ` before ${since.text.replace("since ", "")}` : ""}` : null;
  for (const z of M.zones) {
    const x = tell([{ k: "near", z, n: 3, t: 20 }], z === "Mid" ? undefined : z);
    if (x.judge.n < 6) continue;
    reads.push(
      attack({
        id: `near${z}`,
        prep: true,
        phase: "Setup",
        z: x.z,
        name: `Three or more ${inZone(z)}`,
        cue: x.cue,
        say: strong(x.judge) ? `Three ${inZone(z)} means ${x.z}` : `Three ${inZone(z)} says nothing yet`,
        act: gone(x) ?? (strong(x.judge) ? "Use in review and for set plays" : "Stay in the default"),
        to: null,
        alt: z === "Mid" ? "Mid is where they wait before they choose." : `Three at ${z} also happens when they fake and walk back. ${away(x)}`,
      }),
    );
  }
  const five = M.them.lineup;
  const agent = (p: string) => agentName(M.agentNow(M.them, p));
  const men = best(five.flatMap((p) => letters.map((z) => ({ p, z, x: tell([{ k: "man", p, z, t: 20 }], z) }))).filter((q) => usable(q.x)));
  men.slice(0, 1).forEach(({ p, z, x }) =>
    reads.push(
      attack({
        id: `man${p}`,
        prep: true,
        phase: "Setup",
        z,
        name: `${p} sets up around ${z}`,
        cue: x.cue,
        say: `${roleOf(M.agentNow(M.them, p)) === "Controller" ? "The smokes player" : p} stands on their side`,
        act: gone(x) ?? `Watch where ${p} waits in review`,
        to: null,
        alt: `This is where ${p} stands, not what they plan. ${away(x)}`,
      }),
    ),
  );
  const pairs = best(
    five
      .flatMap((p, i) =>
        five.slice(i + 1).flatMap((q) =>
          letters.map((z) => ({
            p,
            q,
            z,
            x: tell(
              [
                { k: "man", p, z, t: 25 },
                { k: "man", p: q, z, t: 25 },
              ],
              z,
            ),
          })),
        ),
      )
      .filter((q) => usable(q.x)),
  );
  pairs.slice(0, 1).forEach(({ p, q, z, x }) =>
    reads.push(
      attack({
        id: `pair${z}`,
        prep: true,
        phase: "Setup",
        z,
        name: `${p} and ${q} go ${z} together`,
        cue: x.cue,
        say: `${agent(p)} and ${agent(q)} go up ${z} together`,
        act: gone(x) ?? `Expect two at the ${z} choke, never one`,
        to: null,
        alt: "They walk up together to take space first, and choose later.",
      }),
    ),
  );
  const early2 = best(
    five
      .flatMap((p) => M.names.filter((c) => !c.endsWith("Spawn")).map((c) => ({ p, c, x: tell([{ k: "man", p, c: [c], t: 10 }]) })))
      .filter((q) => usable(q.x)),
  );
  early2.slice(0, 1).forEach(({ p, c, x }) =>
    reads.push(
      attack({
        id: `early${p}`,
        prep: true,
        phase: "Setup",
        z: x.z,
        name: `${p} takes ${c}`,
        cue: x.cue,
        say: `${agent(p)} takes ${c} by 1:30`,
        act: gone(x) ?? `Do not dry peek ${c} early`,
        to: null,
        alt: `${p} also clears ${c} alone and leaves again, so watch who follows.`,
      }),
    ),
  );
  const thrownBy = count(
    M.casts(ATT, (c) => c.own && c.t >= 0 && c.t <= 25),
    (c) => `${c.a}|${M.floor.zoneAt(c.u, c.v)}`,
  ).filter(([k, n]) => n >= 8 && M.zones.includes(k.split("|")[1]));
  const throwers = best(
    thrownBy
      .map(([key]) => {
        const [a, z] = key.split("|");
        return { a, z, x: tell([{ k: "cast", a, z, t: 25 }]) };
      })
      .filter((q) => usable(q.x) || q.x.judge.verdict === "old"),
  );
  const thrown = new Set<string>();
  throwers
    .filter((q) => !thrown.has(q.a) && thrown.add(q.a))
    .slice(0, 3)
    .forEach(({ a, z, x }) =>
      reads.push(
        attack({
          id: `cast${a}`,
          prep: true,
          phase: "Utility",
          z: x.z,
          name: `${abilityName(a)} from ${z}`,
          cue: x.cue,
          say: `Early ${abilityName(a)} from ${z}`,
          act: gone(x) ?? `Treat it as a real ${x.z} sign in review`,
          to: null,
          alt: `${agentName(M.abilityAgent(a))} may stand at ${z} in most rounds anyway, so part of this is habit, not a plan. ${away(x)}`,
        }),
      ),
    );

  // ---- their defense. The question changes: what opens up for us?
  type Test = { among: (r: Round) => boolean; cue: (r: Round) => boolean; hit: (r: Round) => boolean; at: ((r: Round) => number) | number };
  const against = (r: Pick<Read, "id" | "phase" | "name" | "want" | "z" | "say" | "act" | "to" | "alt">, test: Test, know: Know = 4): Read => {
    let memo: { key: Round[]; d: ReadData } | null = null;
    return {
      ...r,
      side: "def",
      prep: false,
      cue: [],
      wantIsWin: r.want === "Attackers win the round",
      isHit: test.hit,
      data: (_, def) => {
        if (memo?.key === def) return memo.d;
        const d = weigh(test, def, r.z, know);
        memo = { key: def, d };
        return d;
      },
    };
  };
  function weigh(x: Test, from: Round[], z: string, know: Know = 4): ReadData {
    const rs = from.filter((r) => x.among(r) && x.cue(r));
    const rest = from.filter((r) => x.among(r) && !x.cue(r));
    const k = rest.filter(x.hit).length;
    const at = typeof x.at === "number" ? () => x.at as number : x.at;
    const judge = Q.judge(rs, x.hit, k / Math.max(1, rest.length), rest);
    // the rounds without the cue can be few as well, so the gap between the two has to be clear
    if (strong(judge) && !(rest.length && gap(judge.k, judge.n, k, rest.length).clear)) judge.verdict = "none";
    return {
      rs,
      mix: M.mix(rs),
      z,
      at,
      fixed: typeof x.at === "number",
      t: typeof x.at === "number" ? x.at : Math.round(median(rs.map(at)) ?? 25),
      judge,
      hits: rs.filter(x.hit),
      miss: rs.filter((r) => !x.hit(r)),
      know,
      firm: null,
      lag: [],
      full: null,
      rest: [k, rest.length],
    };
  }
  const attackersWin = (r: Round) => !r.w;
  const fightOf = (r: Round) => M.fight(r) as Fight;
  const three2: string[] = [];
  {
    const test: Test = { among: (r) => !!M.fight(r), cue: (r) => !fightOf(r).won, hit: attackersWin, at: (r) => fightOf(r).t };
    const d = weigh(test, DEF, letters[0]);
    if (d.judge.n >= 4) {
      reads.push(
        against(
          {
            id: "first",
            phase: "First fight",
            z: letters[0],
            name: "We win the first fight",
            want: "Attackers win the round",
            say: "Up one, go.",
            act: "Trade distance, plant, hold the crossfire",
            to: starter,
            alt: "The first kill decides many rounds for every team. What is useful is how much it is worth against this one.",
          },
          test,
        ),
      );
      three2.push("first");
    }
    const zone = letters
      .map((z) => ({ z, d: weigh({ ...test, among: (r) => !!M.fight(r) && !fightOf(r).won, cue: (r) => fightOf(r).zone === z }, DEF, z) }))
      .filter((q) => q.d.judge.n >= 5)
      .sort((a, b) => b.d.judge.rate - a.d.judge.rate)[0];
    if (zone) {
      const { z } = zone;
      reads.push(
        against(
          {
            id: "firstAt",
            phase: "First fight",
            z,
            name: `We win the first fight at ${z}`,
            want: "Attackers win the round",
            say: strong(zone.d.judge) ? `Up one at ${z}, take ${z}.` : `Up one at ${z}, same plan.`,
            act: strong(zone.d.judge) ? "Keep trade distance and plant before help arrives" : `Winning it ${atZone(z)} is worth no more than elsewhere`,
            to: holder(z) ?? starter,
            alt: `Picked because ${z} pays most of the ${letters.length} places, so expect it to be a little lower next time.`,
          },
          { ...test, among: (r) => !!M.fight(r) && !fightOf(r).won, cue: (r) => fightOf(r).zone === z },
        ),
      );
    }
  }
  {
    const make = (z: string): Test => ({ among: (r) => !!r.site, cue: (r) => r.site === z, hit: (r) => !!r.w, at: (r) => r.pt ?? 0 });
    const list = M.sites
      .map((z) => ({ z, d: weigh(make(z), DEF, z) }))
      .filter((q) => q.d.judge.n >= 5)
      .sort((a, b) => Math.abs(b.d.judge.rate - b.d.judge.base) - Math.abs(a.d.judge.rate - a.d.judge.base));
    if (list[0]) {
      const { z, d } = list[0];
      const up = d.judge.rate > d.judge.base;
      const clear = strong(d.judge);
      const rest = M.sites.filter((s) => s !== z).join(" or ");
      reads.push(
        against(
          {
            id: "hold",
            phase: "After the plant",
            z,
            name: `We plant at ${z}`,
            want: "They take it back",
            say: !clear ? "Plant where it opens." : up ? `Not ${z}.` : `Plant ${z}.`,
            act: !clear
              ? "No site is clearly easier to hold after the plant"
              : up
                ? `Take ${rest} when there is a choice`
                : `They win it back less often there than at ${rest}`,
            to: flex,
            alt: "Attackers in these rounds were the teams they played. Who was still alive at the plant matters more than the site.",
          },
          make(z),
        ),
      );
      three2.push("hold");
    }
  }
  {
    const make = (z: string): Test => ({ among: () => true, cue: (r) => M.live(r, 10) && M.nearDef(r, 10, z) === 0, hit: attackersWin, at: 10 });
    const list = M.sites
      .map((z) => ({ z, d: weigh(make(z), DEF, z) }))
      .filter((q) => q.d.judge.n >= 8 && q.d.rest![1] >= 8)
      .sort((a, b) => Math.abs(a.d.judge.n / DEF.length - 0.5) - Math.abs(b.d.judge.n / DEF.length - 0.5));
    if (list[0]) {
      const { z, d } = list[0];
      const pays = strong(d.judge) && d.judge.rate > d.judge.base;
      reads.push(
        against(
          {
            id: "empty",
            phase: "Setup",
            z,
            name: `Nobody on ${z} at 1:30`,
            want: "Attackers win the round",
            say: pays ? `${z} empty, go ${z}.` : `${z} empty, not free.`,
            act: pays ? `Take ${z} together before they move back` : "Take the space, keep the plan",
            to: flex,
            alt: "An empty site early often fills again by the time you arrive.",
          },
          make(z),
        ),
      );
      three2.push("empty");
    }
  }
  for (const z of letters) {
    const test: Test = {
      among: (r) => M.live(r, 15),
      cue: (r) => M.near(r, 15, z) >= 3,
      at: 15,
      hit: (r) =>
        M.defenders(r).some((j) => {
          const from = M.zoneOf(r, 15, j);
          return !!from && from !== z && from !== "Spawn" && [20, 25, 30].some((t) => M.zoneOf(r, t, j) === z);
        }),
    };
    const d = weigh(test, DEF, z);
    if (d.judge.n < 5) continue;
    const moves = strong(d.judge) && d.judge.rate > d.judge.base;
    const known = d.judge.n >= 10;
    const won = d.rs.filter(attackersWin).length;
    reads.push(
      against(
        {
          id: `show${z}`,
          phase: "Setup",
          z,
          name: `We show three at ${z} by 1:25`,
          want: `A defender leaves for ${z} within 15 s`,
          say: moves ? `Show ${z} as a fake.` : known ? `Showing ${z} changes little.` : `Showing ${z}, not known yet.`,
          act: moves
            ? `A player follows. Attackers won ${won} of ${d.rs.length} of these rounds`
            : known
              ? "Do not build a play on it"
              : "Too few rounds, try it in practice first",
          to: moves ? starter : null,
          alt: `Attackers won ${won} of these ${plural(d.rs.length, "round")}.`,
        },
        test,
      ),
    );
  }

  const byId = new Map(reads.map((r) => [r.id, r]));
  const fill = (ids: string[], side: AttDef) => {
    const rest = reads
      .filter((r) => r.side === side && !r.prep && !ids.includes(r.id))
      .sort((a, b) => VERDICT_ORDER[a.data(ATT, DEF).judge.verdict] - VERDICT_ORDER[b.data(ATT, DEF).judge.verdict]);
    return [...ids, ...rest.map((r) => r.id)].slice(0, 3);
  };
  const top: Record<AttDef, string[]> = { att: fill(three, "att"), def: fill(three2, "def") };
  /** The plan a new report starts with. Every line is a suggestion until staff approve it. */
  const starterPlan = [
    ...top.att,
    ...reads
      .filter((r) => r.id.startsWith("won"))
      .slice(0, 1)
      .map((r) => r.id),
    "first",
    "hold",
  ].filter((id, i, a) => byId.has(id) && a.indexOf(id) === i);

  /** A read a coach put together part by part. */
  const custom = (o: { id: string; name: string; z: string; cue: CuePart[]; say: string; act: string; to: string | null }): Read =>
    attack({
      ...o,
      own: true,
      phase: o.cue.some((p) => p.k === "fight") ? "First fight" : o.cue.some((p) => p.k === "cast") ? "Utility" : "Setup",
      alt: "Built by your staff. Every part you add makes luck more likely.",
    });

  return {
    reads,
    byId,
    top,
    starterPlan,
    tried,
    homes,
    holder,
    flex,
    starter,
    look,
    custom,
    weigh,
    ATT,
    DEF,
    wantText: (r: Read) => (r.side === "def" ? r.want : `They plant ${r.z}`),
    lower,
  };
}
export type Reads = ReturnType<typeof createReads>;
