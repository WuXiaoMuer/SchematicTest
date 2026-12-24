import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

// Exercise the same public CLI used by design review, including its exit codes.
// All files go under out/cases, never to the source board directory.
const out = join("out", "cases");
mkdirSync(out, { recursive: true });
const cases = {
  missing: [6, 6, 1],
  bridge: [2, 5, 1],
  eco: [2, 10, 2],
};
const selected = process.argv.slice(2);
for (const key of selected) {
  assert.ok(Object.hasOwn(cases, key), "Choose missing, bridge or eco");
}
function command(code, ...args) {
  const child = spawnSync(process.execPath, ["st.js", ...args], {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(child.status, code, child.stderr || args.join(" "));
  return child.stdout;
}
function save(path, data) {
  const file = join(out, path);
  writeFileSync(file, data);
  return file;
}
const board = "examples/board.net";
const rules = save("rules.json", command(0, "init"));
const base = save("base.json", command(0, "snapshot", board, rules));
assert.equal(JSON.parse(command(0, "assert", "examples/pcb.json", rules)).failed, 0);
for (const key of selected.length ? selected : Object.keys(cases)) {
  const [failures, executed, differences] = cases[key];
  mkdirSync(join(out, key), { recursive: true });
  const input = save(join(key, "board.json"), command(0, "demo", key));
  const check = (name, code, ...args) => {
    const output = command(code, ...args);
    save(join(key, name), output);
    return JSON.parse(output);
  };
  const comparison = check("pcb.json", 1, "compare", input, "examples/pcb.json");
  assert.equal(comparison.failed, differences);
  const verdict = check("verdict.json", 1, "regress", input, rules, base);
  assert.equal(verdict.failed, failures);
  assert.equal(verdict.executed, executed);
  const snapshot = save(join(key, "snapshot.json"), command(0, "snapshot", input, rules, base));
  const repaired = check("restored.json", 0, "regress", board, rules, snapshot);
  assert.deepEqual(repaired.fixed, verdict.broken);
  assert.equal(repaired.failed, 0);
  const sarif = check("review.sarif", 0, "sarif", input, rules, base);
  assert.equal(sarif.runs[0].results.length, failures);
  const report = save(join(key, "review.html"), command(0, "report", input, rules, base));
  console.log(key, "BLOCK", failures, "→ PASS", repaired.fixed.length, "fixed", report);
}
