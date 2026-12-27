import { treeHead, treePart } from "@/lib/operator/server/tree";

const TEAM = /^\d+$/;
const MAP = /^[a-z]+$/;
/** The feed calls a player it cannot place "Player 1". */
const plain = (_: string, v: unknown) => (typeof v === "string" && /^Player \d+$/.test(v) ? "Unnamed" : v);

/** The Operator map: a team first, then its maps one by one, so the page can say how far it is and nothing else has to wait. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const [team, us, map] = [q.get("team") ?? "", q.get("us") ?? "", q.get("map")];
  if (!TEAM.test(team) || !TEAM.test(us) || (map !== null && !MAP.test(map))) return Response.json({ error: "Pick two teams." }, { status: 400 });
  try {
    const found = map === null ? await treeHead(team) : await treePart(team, us, map);
    return new Response(JSON.stringify(found, plain), { headers: { "content-type": "application/json", "cache-control": "private, max-age=300" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "missing", hint: "Run the data pipeline first: npm run pipeline" }, { status: 404 });
  }
}
