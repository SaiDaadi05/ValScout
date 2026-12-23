import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY, withLineup, type BoardState, type Item, type Team } from "../src/lib/board.ts";

const item = (id: number, team: Team, agent: string, ability?: string): Item => ({ id, kind: ability ? "ability" : "agent", team, agent, ability, x: id, y: id, yaw: 0, vision: false });

const board: BoardState = {
  ...EMPTY,
  rosters: { atk: ["jett", "omen"], def: ["jett"] },
  items: [item(1, "atk", "jett"), item(2, "atk", "jett", "Cloudburst"), item(3, "atk", "omen"), item(4, "def", "jett")],
  strokes: [{ c: "#fff", pts: [[0, 0]] }],
};

test("an agent taken out of the lineup leaves the board with its abilities", () => {
  const next = withLineup(board, "atk", ["omen"]);
  assert.deepEqual(next.rosters, { atk: ["omen"], def: ["jett"] });
  assert.deepEqual(next.items.map((i) => i.id), [3, 4]);
  assert.equal(next.strokes, board.strokes);
});

test("adding an agent to the lineup moves nothing on the board", () => {
  assert.deepEqual(withLineup(board, "atk", ["jett", "omen", "sova"]).items, board.items);
});
