import assert from "node:assert/strict";
import fs from "node:fs";
import { campaign, verifyPlan } from "./campaign.js";
import { sources } from "./boards.js";

const plan = JSON.parse(fs.readFileSync("bench/fixtures/seeds.json"));
verifyPlan(plan, sources);
const expected = Object.entries(plan).flatMap(([repo, rows]) =>
  Object.entries(rows).flatMap(([kind, list]) =>
    list.map((_, i) => repo + "#" + kind + "-" + (i + 1)),
  ),
);
const recorded = fs
  .readFileSync("bench/fixtures/observations.tsv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1);
assert.deepEqual(
  recorded.map((line) => {
    const [repo, id, location, actual, broken, fixed, fp] = line.split("\t");
    assert.ok(location && broken.split(",").includes(id));
    assert.equal(broken, fixed);
    assert.equal(fp, "false");
    if (id.startsWith("cross-")) {
      const [left, right] = JSON.parse(actual);
      assert.notEqual(left, right);
      assert.ok(location.includes(" + "));
    }
    return repo + "#" + id;
  }),
  expected,
);
const duplicate = structuredClone(plan);
const repeated = duplicate[sources[0].repo].cross;
repeated[1] = repeated[0];
assert.throws(() => verifyPlan(duplicate, sources));

function part(id, page, pins) {
  return {
    value: "1k",
    pkg: "R0603",
    source: { id, page, x: 15, y: 20 },
    pins,
  };
}
const board = {
  labels: { IO: ["DP", "DN"], Core: ["DP", "DN"] },
  parts: {
    J1: part("a", "IO", { 1: "DP", 2: "DN" }),
    R1: part("b", "IO", { 1: "DP", 2: "GND" }),
    U1: part("c", "Core", { 8: "DP", 9: "DN" }),
  },
};
const rows = {
  remove: ["J1"],
  value: [["R1", "1k", "10k"]],
  pkg: [["R1", "R0603", "R0805"]],
  merge: [
    ["J1.1", "J1.2", "DP", "DN"],
    ["U1.8", "U1.9", "DP", "DN"],
  ],
  split: [["R1.1", "J1.1", "DP"]],
  cross: [
    ["J1.1", "U1.8", "DP"],
    ["R1.1", "U1.8", "DP"],
  ],
};
const original = structuredClone(board);
const { tp, fp, checks } = campaign(board, rows);
assert.deepEqual(board, original);
assert.equal(tp, 8);
assert.equal(fp, 0);
const check = (id) => checks.find((c) => c.id === id);
assert.deepEqual(check("merge-1").broken, ["merge-1", "merge-2"]);
assert.deepEqual(check("split-1").broken, ["split-1", "cross-2"]);
assert.deepEqual(check("cross-1").broken, ["cross-1", "cross-2"]);
assert.deepEqual(
  check("cross-1").evidence.map((e) => e.page),
  ["IO", "Core"],
);
assert.equal(check("remove-1").baseline[0].id, "a");
assert.throws(() => campaign(board, { cross: rows.split }));
assert.throws(() => campaign(board, { merge: rows.split }));
assert.throws(() => campaign(board, { split: [["J1.3", "U1.8", "DP"]] }));
assert.throws(() => campaign(board, { value: [["R1", "2k", "3k"]] }));
assert.throws(() => campaign(board, { pkg: [["R1", "R0603", "R0603"]] }));
delete board.labels.Core;
assert.throws(() => campaign(board, rows));
console.log(
  "Seed plan: 120 fixed seeds across 10 projects. Offline mutation and invalid-input checks passed.",
);
