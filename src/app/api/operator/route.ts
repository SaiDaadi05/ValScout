import { operatorData } from "@/lib/operator/server/load";
import { failed } from "@/lib/server/build";

/** Who carried an Operator in every round of one team, how they got it and what they hit with it. */
export async function GET(req: Request) {
  const team = new URL(req.url).searchParams.get("team") ?? "";
  if (!/^\d+$/.test(team)) return Response.json({ error: "Pick a team." }, { status: 400 });
  try {
    return Response.json(await operatorData(team), { headers: { "cache-control": "private, max-age=300" } });
  } catch (e) {
    console.error(e);
    return failed(e);
  }
}
