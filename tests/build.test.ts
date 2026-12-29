import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "scout-build-"));
after(() => rmSync(dir, { recursive: true, force: true }));
// the modules read the folder when they load
process.env.SCOUT_DATA_DIR = dir;
const { failed, perBuild } = await import("../src/lib/server/build.ts");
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
