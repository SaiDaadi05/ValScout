import { z } from "zod";
import { mapLeague, teamCircuit } from "@/lib/playcall/server/load";
import { failed } from "@/lib/server/build";

const second = z.number().min(0).max(100);
const zone = z.string().max(8);
const callouts = z.array(z.string().max(40)).min(1).max(5);
const count = z.number().int().min(1).max(5);

const cue = z
  .array(
    z.discriminatedUnion("k", [
      z.object({ k: z.literal("near"), z: zone, n: count, t: second }),
      z.object({ k: z.literal("none"), z: zone, t: second }),
      z.object({ k: z.literal("seen"), z: zone, n: count, t: second }),
      z.object({ k: z.literal("unseen"), z: zone, t: second }),
      z.object({ k: z.literal("cast"), a: z.string().max(40), z: zone.optional(), t: second }),
      z.object({ k: z.literal("fight"), z: zone, won: z.union([z.literal(0), z.literal(1)]).optional() }),
      z.object({ k: z.literal("spot"), c: callouts, t: second, n: count.optional() }),
      z.object({ k: z.literal("empty"), c: callouts, t: second }),
      z.object({ k: z.literal("buy"), b: z.number().int().min(0).max(3) }),
      z.object({ k: z.literal("play"), o: zone }),
    ]),
  )
  .max(6);

const body = z.object({
  them: z.string().regex(/^\d+$/),
  map: z.string().regex(/^[a-z]+$/),
  cues: z.record(z.string().max(40), cue),
});

/** The same cues, counted for every other team of the opponent's circuit on this map. */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
  const { them, map, cues } = parsed.data;
  try {
    return Response.json(await mapLeague(map, await teamCircuit(them), them, cues));
  } catch (e) {
    console.error(e);
    return failed(e);
  }
}
