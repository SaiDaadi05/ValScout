import { matchData } from "@/lib/playcall/server/load";

const TEAM = /^\d+$/;
const MAP = /^[a-z]+$/;

/** All rounds of two teams on one map, ready for the Playcall pages. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const [them, us, map] = [q.get("them") ?? "", q.get("us") ?? "", q.get("map") ?? ""];
  if (!TEAM.test(them) || !TEAM.test(us) || !MAP.test(map)) return Response.json({ error: "Pick two teams and a map." }, { status: 400 });
  try {
    return Response.json(await matchData(`${them}|${us}|${map}`), { headers: { "cache-control": "private, max-age=300" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "missing", hint: "Run the data pipeline first: npm run pipeline" }, { status: 404 });
  }
}
