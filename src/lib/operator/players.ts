import { count, median } from "../playcall/math.ts";
import type { Model } from "../playcall/model.ts";
import type { Movement } from "./movement.ts";
import type { Holders, OpRound } from "./ownership.ts";
import type { Positions } from "./positions.ts";
import type { Setups } from "./setups.ts";
import type { Structure } from "./structure.ts";
import type { Carry, OpData } from "./types.ts";
import { purposeOf } from "./utility.ts";

/** One line of a profile: a share with its rounds, or a middle value with how many it rests on. */
export interface Fact {
  key: string;
  label: string;
  about: string;
  k?: number;
  n: number;
  value?: number | null;
  unit?: string;
  rounds: OpRound[];
}

export interface Profile {
  name: string;
  rounds: OpRound[];
  agents: [string, number][];
  spots: { callout: number; rounds: OpRound[] }[];
  facts: Fact[];
}

export function createPlayers(M: Model, data: OpData, H: Holders, P: Positions, S: Structure, V: Movement, X: Setups) {
  /** Operator rounds of a player on every map, attack and defense. */
  function everywhere(player: string) {
    const out = new Map<string, [number, number]>();
    for (const g of data.games)
      for (const row of g.rounds)
        for (const c of row.carries) {
          if (c.from !== 0 || c.j > 4 || g.players[c.j] !== player) continue;
          const m = out.get(g.map) ?? [0, 0];
          m[row.s]++;
          out.set(g.map, m);
        }
    return [...out].map(([map, [att, def]]) => ({ map, att, def, n: att + def })).sort((a, b) => b.n - a.n);
  }

  /** Everything about one player with the Operator in these rounds. `keep` narrows it, for example to rounds without help. */
  function profile(name: string, os: OpRound[], keep: (o: OpRound, c: Carry) => boolean = () => true): Profile {
    const own = os.flatMap((o) => {
      const c = o.start.find((x) => H.name(o, x) === name);
      return c && keep(o, c) ? [{ o, c }] : [];
    });
    const rounds = own.map((x) => x.o);
    type Own = (typeof own)[number];
    const facts: Fact[] = [];
    const share = (key: string, label: string, about: string, f: (x: Own) => boolean | null) => {
      const read = own.flatMap((x) => {
        const y = f(x);
        return y === null ? [] : [{ x, y }];
      });
      const hit = read.filter((q) => q.y);
      facts.push({ key, label, about, k: hit.length, n: read.length, rounds: read.map((q) => q.x.o).filter((o) => hit.some((h) => h.x.o === o)) });
    };
    const middle = (key: string, label: string, about: string, unit: string, f: (x: Own) => (number | null)[]) => {
      const read = own.map((x) => ({ x, y: f(x).filter((v): v is number => v !== null) })).filter((q) => q.y.length);
      const all = read.flatMap((q) => q.y);
      facts.push({ key, label, about, value: median(all), n: all.length, unit, rounds: read.map((q) => q.x.o) });
    };
    const contact = (x: Own) => H.contact(x.o, x.c);
    const kills = (x: Own) => H.shotsOf(x.o, x.c).filter((s) => s.killed).length;
    share("forward", "Opens forward", "On ground the other side usually holds by 1:20", (x) => {
      const c = P.openingCallout(x.o, x.c);
      return c < 0 ? null : X.forwardOf(c, x.o.r.s);
    });
    share("first", "In the first fight", "They get the first kill of the round or are the first to die", (x) => {
      const k = x.o.r.K[0];
      return k ? k[1] === x.c.j || k[2] === x.c.j : null;
    });
    middle("when", "First contact", "Seconds after the barrier drop at which they first hit somebody or are hit", "s", (x) => [contact(x)?.t ?? null]);
    share("won", "Hits first", "Of the rounds with contact: they hit before they were hit", (x) => contact(x)?.won ?? null);
    middle("range", "Distance of a hit", "Metres between the Operator and the player it hit", "m", (x) =>
      H.shotsOf(x.o, x.c).map((s) => (s.from && s.to ? M.meters({ u: s.from[0], v: s.from[1] }, { u: s.to[0], v: s.to[1] }) : null)),
    );
    share("stays", "Same spot again", "Still there, or back there, 10 s after the first contact, of those who lived", (x) => {
      const m = V.react(x.o, x.c, "contact");
      return !m || m.move === "dies" || m.move === "drops" ? null : m.move === "stays" || m.move === "repeeks";
    });
    share("escape", "Escapes with an ability", "Uses their own movement ability within 4 s after the first contact", (x) => {
      const q = contact(x);
      const agent = x.o.r.ag[x.c.j];
      if (!q || !M.abilities.some(([a, , g]) => g === agent && purposeOf(a) === "move")) return null;
      return M.casts([x.o.r], (c) => c.j === x.c.j && c.t > q.t - 0.2 && c.t <= q.t + 4 && purposeOf(c.a) === "move").length > 0;
    });
    share("company", "Has a teammate close", "Somebody within 20 m at 1:25", (x) => {
      const l = x.o.lead === x.c ? S.company(x.o, 15) : null;
      return l ? l[0].d <= 20 : null;
    });
    share("rotates", "Changes area", "Alive and in another part of the map by 0:55", (x) => {
      if (x.o.r.dur < 45 || H.endOf(x.o, x.c) < 45) return null;
      const [a, b] = [P.openingZone(x.o, x.c), P.zoneAt(x.o, x.c, 45)];
      return a && b ? a !== b : null;
    });
    share("kill", "Gets a kill with it", "At least one kill with the Operator", (x) => kills(x) > 0);
    share("multi", "Two kills or more", "Two or more kills with the Operator in the round", (x) => kills(x) > 1);
    share("lives", "Lives", "Not killed with the Operator in hand", (x) => x.c.end !== "died");
    share("saves", "Saves it in a lost round", "Of the rounds they lost: still had it at the end", (x) => (x.o.r.w ? null : x.c.end === "kept"));
    share("pressed", "Hits first under utility", "A flash, stun or recon came at them in the 6 s before the first contact, and they still hit first", (x) => {
      const q = contact(x);
      if (!q || x.o.lead !== x.c) return null;
      const on = X.pressures.some((p) => (p.key === "flash" || p.key === "info") && p.f(x.o));
      return on ? q.won : null;
    });
    share("wins", "They win the round", "Rounds won with the Operator in this player's hands", (x) => x.o.r.w === 1);
    const spots = new Map<number, OpRound[]>();
    for (const x of own) {
      const c = P.openingCallout(x.o, x.c);
      if (c >= 0) spots.set(c, [...(spots.get(c) ?? []), x.o]);
    }
    return {
      name,
      rounds,
      agents: count(own, (x) => H.agent(x.o, x.c)),
      spots: [...spots].map(([callout, L]) => ({ callout, rounds: L })).sort((a, b) => b.rounds.length - a.rounds.length),
      facts,
    };
  }

  return { everywhere, profile };
}
export type Players = ReturnType<typeof createPlayers>;
