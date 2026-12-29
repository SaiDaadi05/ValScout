import { readFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

// Only serve files the pipeline writes: index, teams, league, games, loadouts, map images, icons and pictures of agents and guns.
const ALLOWED = /^(index\.json|teams\/\d+\.json|league\/(vct|gc)\.json|games\/[A-Za-z0-9-]+\.json|tracks\/\d+-[a-z]+\.json|patterns\/\d+\.json|loadouts\/\d+\.json|art\/(index\.json|(agent|gun|gear)\/[a-z0-9]+\.webp)|maps\/[a-z]+\.(json|png)|icons\/(index\.json|[a-z0-9]+(-[A-Z0-9_]+)?\.png))$/;

export async function GET(_req: Request, ctx: RouteContext<"/api/data/[...path]">) {
  const { path: parts } = await ctx.params;
  const rel = parts.join("/");
  if (!ALLOWED.test(rel)) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  try {
    const buf = await readFile(path.join(DATA_DIR, rel));
    const type = rel.endsWith(".png") ? "image/png" : rel.endsWith(".webp") ? "image/webp" : "application/json";
    return new Response(new Uint8Array(buf), {
      headers: { "content-type": type, "cache-control": /^(icons|art)\//.test(rel) ? "private, max-age=86400" : "private, max-age=300" },
    });
  } catch {
    return Response.json(
      { error: "missing", hint: "Run the data pipeline first: npm run pipeline" },
      { status: 404 },
    );
  }
}
