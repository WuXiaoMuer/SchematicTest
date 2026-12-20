import assert from "node:assert/strict";
import { run } from "../core.js";
import { contracts } from "../examples.js";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
function part(pins, page, cost = 0.1) {
  return { value: "control", pkg: "test", pins, source: { page }, cost };
}
const pair = {
  parts: {
    J1: part({ 1: "DP", 2: "DN" }, "IO"),
    U1: part({ 8: "DP", 9: "DN" }, "CPU"),
  },
};
const usbRules = [
  { id: "D+", op: "same", ref: "J1", pin: "1", other: "U1", second: "8" },
  { id: "D-", op: "same", ref: "J1", pin: "2", other: "U1", second: "9" },
  {
    id: "isolation",
    op: "separate",
    ref: "J1",
    pin: "1",
    other: "J1",
    second: "2",
  },
];
const rail = {
  parts: {
    U1: part({ 1: "3V3" }, "CPU"),
    C1: part({ 1: "3V3", 2: "GND" }, "PWR"),
    C2: part({ 1: "3V3", 2: "GND" }, "PWR"),
  },
};
const powerRules = [
  { id: "supply", op: "caps", net: "3V3", want: 2 },
  { id: "limit", op: "budget", want: 0.31 },
];
for (const [g, rules, inject, id] of [
  [pair, usbRules, (g) => (g.parts.U1.pins[8] = "DP_local"), "D+"],
  [rail, powerRules, (g) => (g.parts.C2.pins[2] = "NC"), "supply"],
]) {
  const baseline = run(g, rules);
  assert.equal(baseline.failed, 0);
  const variant = structuredClone(g);
  inject(variant);
  const delta = run(variant, rules, baseline);
  assert.deepEqual(delta.broken, [id]);
  assert.deepEqual(delta.results, run(variant, rules).results);
  console.log("control:", id, "PASS → BLOCK");
}
const raw = JSON.parse(fs.readFileSync("examples/board.net"));
const req = (name, args) => ({
  jsonrpc: "2.0",
  id: name,
  method: "tools/call",
  params: { name, arguments: args },
});
const payload = {
  input: raw,
  rules: [{ id: "U1", op: "exists", ref: "U1", want: true }],
};
const messages = [
  { jsonrpc: "2.0", id: 1, method: "initialize" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
  req("esir", payload),
  req("assert", payload),
];
const child = spawnSync(process.execPath, ["mcp.js"], {
  input: messages.map((x) => JSON.stringify(x)).join("\n") + "\n",
  encoding: "utf8",
});
const replies = child.stdout
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s).result);
assert.equal(replies[1].tools.length, 4);
assert.equal(JSON.parse(replies[3].content[0].text).failed, 0);
const large = { parts: {} };
for (let i = 0; i < 1000; i++)
  large.parts["R" + i] = part({ 1: "SIG" + i, 2: "GND" }, "TEST");
const spec = contracts(large),
  base = run(large, spec),
  modified = structuredClone(large);
modified.parts.R18.value = "edited";
const measure = (baseline) => {
  const times = [];
  for (let i = 0; i < 21; i++) {
    const t = performance.now(),
      result = run(modified, spec, baseline);
    times.push(performance.now() - t);
    assert.equal(result.failed, 1);
    assert.equal(result.executed.length, baseline ? 4 : 4000);
  }
  return times.sort((a, b) => a - b)[10].toFixed(2);
};
console.log(
  "1000 parts, median of 21 runs (ms): full",
  measure(undefined),
  "incremental",
  measure(base),
);
