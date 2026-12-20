import assert from "node:assert/strict";
import { run, index, esir } from "./core.js";
import { board, rules, scenario } from "./examples.js";
const base = run(board, rules);
assert.equal(base.failed, 0);
assert.equal(index(board).size, 34);
for (const name of ["missing", "bridge", "eco"]) {
  const g = scenario(name),
    delta = run(g, rules, base);
  assert.deepEqual(delta.results, run(g, rules).results);
  assert.ok(delta.broken.length);
  assert.deepEqual(run(board, rules, delta).fixed, delta.broken);
  console.log(name, delta.broken, delta.executed.length, "rerun");
}
const moved = structuredClone(board);
moved.parts.C2.source.x = 900;
assert.equal(run(moved, rules, base).executed.length, 0);
assert.throws(() => esir({ components: {} }));
assert.throws(() => run(board, []));
assert.equal(run(board, [{ id: "price", op: "budget", want: 100 }]).failed, 1);
const extended = run(
  board,
  [...rules, { id: "usb", op: "fanout", net: "VBUS", want: 2 }],
  base,
);
assert.deepEqual(extended.added, ["usb"]);
const mutations = [
  (p) => delete p.target,
  (p) => (p.target.value += "-changed"),
  (p) => (p.target.pkg += "-new"),
  (p) => (p.target.pins[Object.keys(p.target.pins)[0]] = "SHORT_TEST"),
  (p) =>
    (p.target.pins[Object.keys(p.target.pins).find((k) => p.target.pins[k])] =
      ""),
];
let detected = 0,
  fp = 0;
const start = performance.now();
for (let i = 0; i < 120; i++) {
  const g = structuredClone(board),
    ref = Object.keys(g.parts)[(Math.floor(i / 5) + 7 * (i % 5)) % 45];
  const wrapper = { target: g.parts[ref] };
  mutations[i % 5](wrapper);
  if (!wrapper.target) delete g.parts[ref];
  const result = run(g, rules, base);
  assert.deepEqual(result.results, run(g, rules).results);
  detected += Number(result.failed > 0);
  const noise = structuredClone(board);
  noise.parts[ref].source.id = "moved" + i;
  fp += Number(run(noise, rules, base).failed > 0);
}
console.log({ detected, fp, elapsedMs: Math.round(performance.now() - start) });
assert.equal(detected, 120);
assert.equal(fp, 0);

assert.throws(() =>
  run(board, [{ id: "bad", op: "caps", net: "GND", want: 1 }]),
);
assert.throws(() => run(board, [{ id: "bad", op: "same", ref: "J1" }]));
assert.throws(() =>
  run(board, [{ id: "bad", op: "fanout", net: "VBUS", want: -1 }]),
);
const updated = structuredClone(rules);
updated[0].want = 3;
assert.deepEqual(run(board, updated, base).broken, ["VBUS.BYPASS"]);
