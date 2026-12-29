import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "scout-build-"));
after(() => rmSync(dir, { recursive: true, force: true }));
// the modules read the folder when they load
process.env.SCOUT_DATA_DIR = dir;
const { failed, optional, perBuild } = await import("../src/lib/server/build.ts");
const { operatorData } = await import("../src/lib/operator/server/load.ts");

/** Stands in for a pipeline run: the team first, index.json last. */
function build(name: string, second: number) {
  mkdirSync(path.join(dir, "teams"), { recursive: true });
  writeFileSync(path.join(dir, "teams", "1.json"), JSON.stringify({ team: { id: "1", name }, games: [] }));
  writeFileSync(path.join(dir, "index.json"), JSON.stringify({ teams: [] }));
  utimesSync(path.join(dir, "index.json"), second, second);
}
const errorOf = (p: Promise<unknown>) => p.then(() => assert.fail("it should fail"), (e: unknown) => e);

test("server results are kept within a build and made again after the next one", async () => {
  build("Alpha", 1000);
  const first = await operatorData("1");
  assert.equal(await operatorData("1"), first);
  build("Bravo", 2000);
  const second = await operatorData("1");
  assert.notEqual(second, first);
  assert.notEqual(second.name, first.name);
});

test("a failure of the old build does not drop the result of the new one", async () => {
  const once = perBuild(2);
  build("Alpha", 3000);
  let fail = (_: Error) => {};
  const old = once("k", () => new Promise<string>((_, no) => (fail = no)));
  build("Alpha", 4000);
  const now = once("k", async () => "new");
  fail(new Error("old"));
  await errorOf(old);
  assert.equal(once("k", async () => "again"), now);
});

test("a later pipeline step marks a new build without a new index.json", async () => {
  build("Alpha", 4500);
  const once = perBuild(2);
  const first = once("k", async () => "old");
  assert.equal(once("k", async () => "again"), first);
  writeFileSync(path.join(dir, "built"), "");
  assert.equal(await once("k", async () => "new"), "new");
  utimesSync(path.join(dir, "built"), 4600, 4600);
  assert.equal(await once("k", async () => "newer"), "newer");
});

test("a result made without an optional file is shared while it is made, but not kept", async () => {
  const inner = perBuild(2);
  const outer = perBuild(2);
  const gone = () => optional(Promise.reject(new Error("not there")));
  let made = 0;
  const part = () =>
    inner("k", async () => {
      await gone();
      return ++made;
    });
  const whole = () => outer("k", async () => [await part()]);

  const first = whole();
  assert.equal(whole(), first);
  assert.deepEqual(await first, [1]);
  assert.deepEqual(await whole(), [2], "neither the part nor what was made from it is kept");
  assert.deepEqual(await Promise.all([part(), whole()]), [3, [3]]);
  assert.deepEqual(await whole(), [4], "a part that somebody else asked for first counts as well");

  const full = outer("full", () => optional(Promise.resolve(1)));
  await full;
  assert.equal(outer("full", async () => 2), full);
});

test("Operator data that appears later is picked up", async () => {
  build("Alpha", 4700);
  writeFileSync(path.join(dir, "teams", "4.json"), JSON.stringify({ team: { id: "4", name: "Delta" }, games: [{ gid: "g1" }] }));
  assert.equal((await operatorData("4")).missing, 1);
  const players = Array.from({ length: 10 }, (_, i) => [`p${i}`, `P${i}`, "jett", i < 5 ? 0 : 1]);
  const game = { v: 1, gid: "g1", date: "2026-01-01", event: "VCT", map: "bind", patch: null, teams: [["4", "Delta"], ["5", "Echo"]], players, rounds: {} };
  mkdirSync(path.join(dir, "operator"), { recursive: true });
  writeFileSync(path.join(dir, "operator", "g1.json"), JSON.stringify(game));
  assert.equal((await operatorData("4")).missing, 0);
});

test("only a file that is not there counts as missing", async () => {
  build("Alpha", 5000);
  const missing = failed(await errorOf(operatorData("2")));
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, "missing");

  writeFileSync(path.join(dir, "teams", "3.json"), '{"team":');
  const broken = failed(await errorOf(operatorData("3")));
  assert.equal(broken.status, 500);
  assert.notEqual((await broken.json()).error, "missing");
  assert.equal(failed(new TypeError("a bug")).status, 500);
});
