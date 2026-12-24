import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { board, scenario } from "../examples.js";
import { normalize, run } from "../core.js";
import { templates } from "../library.js";

const rules = templates();
const pcb = normalize(JSON.parse(fs.readFileSync("examples/pcb.json", "utf8")));
assert.equal(rules.length, 52);
assert.equal(run(pcb, rules).failed, 0);
const base = run(board, rules);
assert.equal(base.failed, 0);
const docs = fs.readFileSync("docs/templates.md", "utf8");
const patterns = new Set();
for (const { id, ...rule } of rules) {
  assert.ok(docs.includes("| `" + id + "` |"), id);
  patterns.add(JSON.stringify(rule));
  const changed = structuredClone(board);
  const part = changed.parts[rule.ref];
  switch (rule.op) {
    case "pin":
    case "same":
    case "connected":
      part.pins[rule.pin] = "NEW_NET";
      break;
    case "separate":
      part.pins[rule.pin] = changed.parts[rule.other].pins[rule.second];
      break;
    case "value":
    case "pkg":
      part[rule.op] += "-modified";
      break;
    case "members":
      changed.parts.EXTRA = { pins: { 1: rule.net } };
      break;
    case "caps":
      for (const [ref, c] of Object.entries(changed.parts))
        if (/^C\d/.test(ref) && Object.values(c.pins).includes(rule.net))
          delete changed.parts[ref];
      break;
    default:
      assert.fail("No negative control for " + rule.op);
  }
  const failure = run(changed, rules, base);
  assert.ok(failure.broken.includes(id), id);
  assert.deepEqual(failure.results, run(changed, rules).results, id);
  assert.ok(run(board, rules, failure).fixed.includes(id), id);
}
assert.equal(patterns.size, rules.length);
for (const [name, broken] of Object.entries({
  missing: ["USB.BYPASS"],
  bridge: ["USB.CC1.PATH", "USB.CC2.PATH"],
  eco: ["USB.CC1.BIAS", "USB.BULK.PACKAGE"],
}))
  assert.deepEqual(run(scenario(name), rules, base).broken, broken);

const fields = [
  "USB.CC1.BIAS",
  { template: "USB.CC1.BIAS", id: "TIMER.FAST.R", ref: "R12", want: "10k" },
  {
    template: "USB.BYPASS",
    id: "AUX.CAPS",
    net: "VDDW",
    ground: "B-",
    want: 1,
  },
  {
    template: "USB.CC1.PATH",
    id: "AUX.PATH",
    net: "CS",
    want: ["U2.2", "R7.1"],
  },
  { template: "CHG.ENABLE", ref: "U4", pin: "4", other: "U4", second: "1" },
  { template: "CELL.SPARE", ref: "J1", pin: "B6", want: false },
];
const selected = templates(fields);
assert.equal(run(board, selected).failed, 0);
selected[3].want.push("X1.1");
assert.equal(fields[3].want.length, 2);
const disposable = templates();
disposable.find((r) => r.op === "members").want.pop();
assert.deepEqual(templates(), rules);

for (const bad of [
  null,
  [],
  {},
  [null],
  [false],
  ["toString"],
  ["bad"],
  ["USB.BYPASS", "USB.BYPASS"],
  [{ template: "USB.BYPASS", want: 0 }],
  [{ template: "USB.BYPASS", ground: "VBUS" }],
  [{ template: "USB.CC1.BIAS", id: " " }],
  [{ template: "USB.CC1.BIAS", op: "pkg" }],
  [{ template: "USB.CC1.BIAS", wants: "51k" }],
  [{ template: "USB.CC1.PATH", want: ["U2.2", "U2.2"] }],
  [{ template: "USB.CC1.BIAS", id: "CHG.PAD" }, "CHG.PAD"],
])
  assert.throws(() => templates(bad));

const cli = (...args) =>
  spawnSync(process.execPath, ["st.js", "templates", ...args], {
    encoding: "utf8",
  });
assert.deepEqual(JSON.parse(cli().stdout), rules);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "st-templates-"));
const file = path.join(dir, "selection.json");
try {
  fs.writeFileSync(file, JSON.stringify(fields));
  assert.deepEqual(JSON.parse(cli(file).stdout), templates(fields));
  fs.writeFileSync(file, JSON.stringify(["unknown"]));
  assert.equal(cli(file).status, 2);
} finally {
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
}
console.log(
  "Template library: 52 dual-source checks, 52 fault/repair controls, selections and CLI passed.",
);
