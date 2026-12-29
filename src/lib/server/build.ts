import { statSync } from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

const caches: Map<string, unknown>[] = [];
let built: number | null | undefined;

/** The pipeline writes index.json after the teams and games, so a new modification time means a new build. */
function checkBuild() {
  const now = statSync(path.join(DATA_DIR, "index.json"), { throwIfNoEntry: false })?.mtimeMs ?? null;
  if (now === built) return;
  built = now;
  for (const held of caches) held.clear();
}

/** Remembers the last `size` results by key, until the pipeline has built new data. A failed result is not kept. */
export function perBuild(size: number) {
  const held = new Map<string, Promise<unknown>>();
  caches.push(held);
  return <T>(key: string, make: () => Promise<T>): Promise<T> => {
    checkBuild();
    const had = held.get(key) as Promise<T> | undefined;
    if (had) {
      held.delete(key);
      held.set(key, had);
      return had;
    }
    const p = make();
    held.set(key, p);
    // after a new build the key may already belong to a newer result
    p.catch(() => held.get(key) === p && held.delete(key));
    if (held.size > size) held.delete(held.keys().next().value!);
    return p;
  };
}

/** True when a file is not there, as opposed to one that is broken or an error in the code. */
export const isMissing = (e: unknown) => (e as NodeJS.ErrnoException | null)?.code === "ENOENT";

/** The answer of a data route that failed: 404 only when the data has not been built, 500 for everything else. */
export const failed = (e: unknown) =>
  isMissing(e)
    ? Response.json({ error: "missing", hint: "Run the data pipeline first: npm run pipeline" }, { status: 404 })
    : Response.json({ error: "The data could not be read. The server log says why." }, { status: 500 });
