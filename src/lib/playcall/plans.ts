import { VERDICT_ORDER, type Cues } from "./cues.ts";
import { count, gap, interval, pct, quantile } from "./math.ts";
import type { Model, Round } from "./model.ts";
import type { Moves } from "./moves.ts";
import { atZone, inZone } from "./names.ts";
import type { AttDef, Read, Reads } from "./reads.ts";

/** What to do against something they like to do. Suggestions that staff edit, not findings. */
export interface Plan {
  title: string;
  /** where our five stand */
  at: Record<string, { u: number; v: number }>;
  /** [second, what to do] */
  steps: [number, string][];
  /** ids of the reads the plan leans on */
  ids: string[];
}
export interface Post {
  callout: string;
  zone: string;
  /** rounds they stood there at 1:30, out of the rounds they defended. Zero when they have not played the map. */
  k: number;
  n: number;
}

export function createPlans(M: Model, Q: Cues, V: Moves, R: Reads) {
  const five = M.us.lineup;
  const T = M.them.name;
  const strong = (r: Read) => ["held", "lean"].includes(r.data(R.ATT, R.DEF).judge.verdict);
  const point = (callout: string) => {
    const [u, v] = M.map.cen[M.names.indexOf(callout)];
    return { u, v };
  };
  const listed = (a: string[]) => a.join(" or ");

  const EARLY = [10, 15, 20];
  /** Rounds in which attackers and defenders stood on each callout early. Attackers' ground is where they come more often. */
  const ground = M.names.map((c, i) => {
    const stood = (who: (r: Round) => number[]) => R.ATT.filter((r) => EARLY.some((t) => who(r).some((j) => M.spotOf(r, t, j) === c))).length;
    return { c, z: M.map.reg[i], own: stood(M.defenders), foe: stood(M.attackers) };
  });

  /** Where each of our five usually stands on defense here. Without rounds on the map the sites are shared out. */
  const posts: Record<string, Post> = {};
  {
    const taken = new Set<string>();
    for (const h of [...R.homes].sort((a, b) => b.share - a.share)) {
      const own = h.callouts.find(([c]) => !taken.has(c) && !c.endsWith("Spawn"));
      if (!own) continue;
      taken.add(own[0]);
      posts[h.name] = { callout: own[0], zone: M.map.reg[M.names.indexOf(own[0])], k: own[1], n: h.n };
    }
    const near = (z: string) =>
      count(R.ATT, (r) => M.spotOf(r, 10, M.defenders(r).find((j) => M.zoneOf(r, 10, j) === z && !taken.has(M.spotOf(r, 10, j) ?? "")) ?? -1)).map(([c]) => c);
    five
      .filter((n) => !posts[n])
      .forEach((n, i) => {
        const z = M.sites[i % M.sites.length];
        const site = `${z} Site`;
        const callout = !taken.has(site) ? site : (near(z)[0] ?? site);
        taken.add(callout);
        posts[n] = { callout, zone: z, k: 0, n: 0 };
      });
  }
  /** A free spot near a site for the player who comes to help: where defenders stood most, off the attackers' ground. */
  function helpSpot(z: string) {
    const taken = new Set(Object.values(posts).map((p) => p.callout));
    const spots = count(
      [...R.ATT, ...Q.pool(M.us, 1)].flatMap((r) =>
        M.defenders(r)
          .filter((j) => M.zoneOf(r, 20, j) === z)
          .map((j) => M.spotOf(r, 20, j)),
      ),
      (c) => c,
    );
    const theirs = new Set(ground.filter((g) => g.foe > g.own).map((g) => g.c));
    return spots.find(([c]) => !taken.has(c) && !theirs.has(c) && !c.endsWith("Spawn"))?.[0] ?? `${z} Site`;
  }

  const look = R.byId.get("look");
  const start: [number, string] =
    look && R.look
      ? [R.look.t, `${look.to ?? "Somebody"} calls ${R.look.callout}: someone there, or clear`]
      : [15, "Everyone calls what they see before anybody moves"];
  const spoken = (z: string) =>
    R.reads
      .filter((r) => r.side === "att" && !r.prep && r.z === z && strong(r))
      .sort((a, b) => VERDICT_ORDER[a.data(R.ATT, R.DEF).judge.verdict] - VERDICT_ORDER[b.data(R.ATT, R.DEF).judge.verdict]);
  const known = (ids: string[]) => [...ids, ...R.top.att].filter((id, i, a) => R.byId.has(id) && a.indexOf(id) === i).slice(0, 2);

  /** Our defense against one of their openings. */
  function against(key: string): Plan {
    const opening = M.openings.find((o) => o.key === key)!;
    const rs = R.ATT.filter((r) => r.opening === key);
    const top = M.topSite(M.mix(rs));
    const verdict = Q.judge(rs, (r) => r.site === top, Q.share(R.ATT, top), R.ATT).verdict;
    const site = M.sites.includes(key) ? key : null;
    const leans = site ?? (verdict === "held" || verdict === "lean" ? top : null);
    const at: Plan["at"] = Object.fromEntries(five.map((n) => [n, point(posts[n].callout)]));
    const twins = new Set<string>();
    for (const n of five) {
      const k = `${at[n].u},${at[n].v}`;
      if (twins.has(k)) at[n] = { u: at[n].u + 0.05, v: at[n].v + 0.02 };
      twins.add(k);
    }
    const helper = leans
      ? R.flex && posts[R.flex].zone !== leans
        ? R.flex
        : (five.find((n) => posts[n].zone !== leans && posts[n].zone === "Mid") ?? null)
      : null;
    const spot = leans && helper ? helpSpot(leans) : null;
    if (helper && spot) at[helper] = point(spot);
    if (site) {
      const others = M.sites.filter((z) => z !== site);
      const stays = five.find((n) => n !== helper && others.includes(posts[n].zone));
      if (look && look.z === site)
        return {
          title: `Stack ${site} once ${R.look!.callout} is called`,
          at,
          ids: known([look.id, ...spoken(site).map((r) => r.id)]),
          steps: [
            start,
            [start[0] + 5, `Someone there: ${helper ? `${helper} joins, ` : ""}three on ${site}`],
            [30, "Hold the crossfire, do not chase"],
            [40, stays ? `${stays} stays on ${posts[stays].zone} until the spike is seen` : "One player stays away until the spike is seen"],
          ],
        };
      return {
        title: `Meet ${site} together, late`,
        at,
        ids: known(spoken(site).map((r) => r.id)),
        steps: [
          start,
          [20, helper && spot ? `${helper} moves to ${spot}` : `Nobody leaves ${site}`],
          [25, `Nobody takes the first duel ${atZone(site)} alone`],
          [35, "If the first kill is ours, stay put and make them walk"],
        ],
      };
    }
    const mid = key === "Mid";
    return {
      title: leans ? `${opening.name} leans ${leans}, get ready there` : mid ? "Do not guess against Mid" : "Hold the default and win a fight",
      at,
      ids: known(leans ? spoken(leans).map((r) => r.id) : ["busy", "quiet", "look"]),
      steps: mid
        ? [
            start,
            [20, helper && spot ? `${helper} moves to ${spot}` : "Stay spread. Three in Mid is not a read"],
            [35, "Rotate on contact, not on noise"],
            [50, "Keep one smoke for a late plant"],
          ]
        : [
            start,
            [20, helper && spot ? `${helper} moves to ${spot}` : "No three together means no read yet"],
            [35, "Fight in pairs, the first kill decides most rounds"],
            [50, "Two keep a smoke or flash for the retake"],
          ],
    };
  }

  /** Our attack against their defense. */
  const hit = (() => {
    const hold = R.byId.get("hold");
    const d = hold?.data(R.ATT, R.DEF);
    const avoid = hold && d && strong(hold) && d.judge.rate > d.judge.base ? hold.z : null;
    // sites that were planted on, the one that worked most often first
    const won = (z: string) => {
      const L = R.DEF.filter((r) => r.site === z);
      return { z, n: L.length, p: interval(L.filter((r) => !r.w).length, L.length)[0] };
    };
    const used = M.sites
      .filter((z) => z !== avoid)
      .map(won)
      .sort((a, b) => b.p - a.p)
      .filter((x, _, all) => x.n || all.every((y) => !y.n));
    const go = used.map((x) => x.z);
    const firstAt = R.byId.get("firstAt");
    const ids = ["first", "hold", ...R.reads.filter((r) => r.id.startsWith("show")).map((r) => r.id), "empty"].filter((id) => R.byId.has(id)).slice(0, 3);
    const steps: [number, string][] = [
      [5, "Take space in twos, nobody dies alone"],
      [20, `Look for one fight you can trade${firstAt ? `, best ${atZone(firstAt.z)}` : ""}`],
      [30, `Up one: go together to ${listed(go)}`],
      [45, avoid && d ? `Not ${avoid}: ${T} took it back in ${d.judge.k} of ${d.judge.n}` : "Plant where two can cover it"],
    ];
    return { title: `Win one, then take ${listed(go)}`, steps, ids, avoid, go };
  })();

  /** Things defenders did by 1:20, each with how often they won when it happened and when it did not. */
  const options = (() => {
    const def = (r: Round, z: string) => M.nearDef(r, 20, z);
    const forward = ground
      .filter((x) => x.z !== "Spawn" && !x.c.endsWith("Site") && x.foe > 1.5 * x.own && x.own >= 8)
      .sort((a, b) => b.own - a.own)
      .slice(0, 2);
    return [
      ...M.sites
        .filter((z) => M.zones.includes(z))
        .flatMap((z): [string, (r: Round) => boolean, number][] => [
          [`Three or more ${inZone(z)} at 1:20`, (r) => def(r, z) >= 3, 20],
          [`One or none ${inZone(z)} at 1:20`, (r) => def(r, z) <= 1, 20],
        ]),
      ...M.sites
        .filter((z) => !M.zones.includes(z))
        .map((z): [string, (r: Round) => boolean, number] => [`Somebody on ${z} at 1:20`, (r) => def(r, z) >= 1, 20]),
      ...forward.map(({ c }): [string, (r: Round) => boolean, number] => [
        `Pushed into ${c} by 1:20`,
        (r) => EARLY.some((t) => M.defenders(r).some((j) => M.spotOf(r, t, j) === c)),
        15,
      ]),
      ["Five or more abilities by 1:20", (r) => M.spent(r, 20, 5) >= 5, 20],
      ["Won the first fight", (r) => M.fight(r)?.won === 0, 25],
    ] as [string, (r: Round) => boolean, number][];
  })();
  function tried(rs: Round[]) {
    const wins = (L: Round[]) => [L.filter((r) => r.w).length, L.length] as const;
    return options
      .map(([label, f, t]) => {
        const L = rs.filter((r) => M.live(r, 20));
        const yes = L.filter(f);
        const no = L.filter((r) => !f(r));
        const [a, b] = [wins(yes), wins(no)];
        return { label, t, yes, no, a, b, ...gap(...a, ...b) };
      })
      .filter((x) => x.yes.length >= 4 && x.no.length >= 4)
      .sort((x, y) => Number(y.clear) - Number(x.clear) || x.d - y.d);
  }

  /** What one of our players meets where they usually stand on defense. */
  function meets(name: string) {
    const post = posts[name];
    const z = post.zone === "Spawn" ? M.sites[0] : post.zone;
    const fights = R.ATT.flatMap((r) =>
      r.K.filter((k) => k[0] <= 45 && (r.pt === null || k[0] < r.pt)).flatMap((k) => {
        const [u, v] = [(k[4] + k[6]) / 2, (k[5] + k[7]) / 2];
        return M.floor.zoneAt(u, v) === z ? [{ r, t: k[0], u, v, name: r.pn[k[1] < 5 ? k[1] : k[2]] }] : [];
      }),
    );
    const who = count(fights, (f) => f.name).filter(([n]) => M.them.lineup.includes(n));
    if (!who.length) return { post, z, fights, meet: null };
    const [player, k] = who[0];
    const rs = R.ATT.filter((r) => V.slotOf(r, player) >= 0 && [10, 15, 20].some((t) => M.zoneOf(r, t, V.slotOf(r, player)) === z));
    const company = V.company(rs, 15, player).near.filter(([n]) => M.them.lineup.includes(n))[0];
    const latest = R.ATT.filter((r) => r.recent);
    const thrown = V.thrown(latest, 0, 30)
      .map((x) => ({ a: x.a, n: new Set(x.cs.filter((c) => M.floor.zoneAt(c.u, c.v) === z).map((c) => c.r.id)).size }))
      .filter((x) => x.n)
      .sort((a, b) => b.n - a.n);
    const times = fights.map((f) => f.t);
    return {
      post,
      z,
      fights,
      meet: {
        player,
        k,
        n: who.reduce((s, x) => s + x[1], 0),
        rs,
        mate: company ? { name: company[0], n: company[1].length } : null,
        when: [quantile(times, 0.25)!, quantile(times, 0.75)!] as const,
        where: count(fights, (f) => M.names[M.floor.calloutAt(f.u, f.v)]),
        thrown: thrown.slice(0, 4),
        latest: latest.length,
      },
    };
  }

  /** Three of their players to know: who fights first, who stands alone, and the strongest habit. */
  function watch(side: AttDef) {
    const all = M.them.lineup
      .map((n) => ({ n, P: V.profile(n, M.them, side === "att" ? R.ATT : R.DEF) }))
      .filter((x) => x.P.rs.length >= 6)
      .map((x) => ({ ...x, habit: V.habit(x.P) }));
    const out: { name: string; line: string; habit: ReturnType<Moves["habit"]> }[] = [];
    const take = (score: (x: (typeof all)[number]) => number, line: (x: (typeof all)[number]) => string) => {
      const best = all.filter((x) => !out.some((o) => o.name === x.n)).sort((a, b) => score(b) - score(a))[0];
      if (best && score(best) > 0) out.push({ name: best.n, line: line(best), habit: best.habit });
    };
    take(
      (x) => x.P.duels.length / x.P.rs.length,
      (x) => `In the first fight ${x.P.duels.length} of ${x.P.rs.length} rounds`,
    );
    take(
      (x) => (x.P.known >= 10 ? x.P.alone / x.P.known : 0),
      (x) => `No teammate within 20 m ${pct(x.P.alone, x.P.known)}% of the time`,
    );
    take(
      (x) => x.habit?.share ?? 0,
      () => "The most regular of the rest",
    );
    return out;
  }

  return { posts, against, hit, tried, meets, watch };
}
export type Plans = ReturnType<typeof createPlans>;
