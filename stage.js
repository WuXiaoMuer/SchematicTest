import fs from "node:fs";
import { run } from "./core.js";
import { board, rules, scenario } from "./examples.js";
import assert from "node:assert/strict";
const read = (f) => JSON.parse(fs.readFileSync(f));
const pcb = read("examples/pcb.json");
const models = fs
  .readdirSync("bench")
  .filter((f) => f.endsWith(".json") && f !== "corpus.json")
  .map((f) => read("bench/" + f));
const baseline = run(board, rules);
const gate = run(pcb, rules);
assert(gate.results.every((x) => x.pass));
const cases = ["clean", "missing", "bridge", "eco"].map((name, i) => {
  const g = scenario(name),
    r = run(g, rules, baseline);

  const diff = [];
  for (const [ref, c] of Object.entries(pcb.parts)) {
    const s = g.parts[ref];
    if (!s) {
      diff.push([ref, "缺件", c.value]);
      continue;
    }
    for (const k of ["value", "pkg"])
      if (s[k] !== c[k]) diff.push([ref, s[k], c[k]]);
    for (const [pin, n] of Object.entries(c.pins))
      if (s.pins[pin] !== n) diff.push([ref + "." + pin, s.pins[pin], n]);
  }
  assert.equal(diff.length, [0, 1, 1, 2][i]);
  return {
    diff,
    failed: r.results.filter((x) => !x.pass).map((x) => x.id),
    ran: r.executed.length,
    models: models.map((m) => [
      m.model,
      m.results.find((x) => x.name === name).answer,
    ]),
  };
});
const data = { cases, pcb: pcb.parts, total: rules.length };
fs.writeFileSync(
  "stage.html",
  fs
    .readFileSync("stage.template.html", "utf8")
    .replace("/*INPUT*/", () =>
      JSON.stringify(data).replaceAll("<", "\\u003c"),
    ),
);
