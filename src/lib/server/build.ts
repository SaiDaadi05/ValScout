import { AsyncLocalStorage } from "node:async_hooks";
import { statSync } from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.SCOUT_DATA_DIR ?? path.join(process.cwd(), "data", "generated");

/** What one result was made from, so the results that use it know as well. */
interface Made {
  incomplete: boolean;
}

const caches: Map<string, unknown>[] = [];
const making = new AsyncLocalStorage<Made>();
let built: string | undefined;

const changed = (file: string) => statSync(path.join(DATA_DIR, file), { throwIfNoEntry: false })?.mtimeMs ?? null;

/**
 * Every pipeline step marks the end of its work: aggregate.py writes index.json after the teams and games, and the steps
 * after it touch the file "built" (mark_built in pipeline/common.py). A new modification time of either means new data.
 */
function checkBuild() {
  const now = `${changed("index.json")}|${changed("built")}`;
  if (now === built) return;
  built = now;
  for (const held of caches) held.clear();
}

/** Reads a file the app can do without: null when it cannot be read, and then the result being made is not kept. */
export const optional = <T>(read: Promise<T>): Promise<T | null> =>
  read.catch(() => {
    const made = making.getStore();
    if (made) made.incomplete = true;
    return null;
  });

/**
 * Remembers the last `size` results by key, until the pipeline has built new data. A failed result is not kept, nor one
 * that was made while an optional file was missing. Whoever asks while it is being made still shares it.
 */
export function perBuild(size: number) {
  const held = new Map<string, { p: Promise<unknown>; made: Made }>();
  caches.push(held);
  return <T>(key: string, make: () => Promise<T>): Promise<T> => {
    checkBuild();
    const outer = making.getStore();
    /** Registered before the caller can wait for p, so a result made from an incomplete one is incomplete in time. */
    const pass = (p: Promise<unknown>, made: Made) => {
      if (outer) p.then(() => void (outer.incomplete ||= made.incomplete), () => {});
    };
    const had = held.get(key);
    if (had) {
      held.delete(key);
      held.set(key, had);
      pass(had.p, had.made);
      return had.p as Promise<T>;
    }
    const made: Made = { incomplete: false };
    const p = making.run(made, make);
    held.set(key, { p, made });
    // after a new build the key may already belong to a newer result
    const drop = () => void (held.get(key)?.p === p && held.delete(key));
    p.then(() => void (made.incomplete && drop()), drop);
    pass(p, made);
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
