import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { html } from "../view.js";
import { board, rules, scenario } from "../examples.js";
import { run } from "../core.js";

const baseline = run(board, rules);
const snapshot = run(scenario("missing"), rules, baseline);
const attack = "</script><img src=x onerror=alert(1)>$&/*CORE*/";
const graph = JSON.parse('{"parts":{"__proto__":{"pins":{}}}}');
graph.parts.__proto__.value = attack;
const special = run(graph, [
  { id: attack, op: "exists", ref: "__proto__", want: true },
]);
function data(markup) {
  assert.equal(markup.match(/<script\b/g)?.length, 2);
  assert.equal(markup.match(/<\/script>/g)?.length, 2);
  assert.doesNotMatch(markup, /\.innerHTML\s*=|\beval\(|<script\b[^>]+src=/i);
  const module = markup.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
  assert.ok(
    module.includes(
      readFileSync(new URL("../core.js", import.meta.url), "utf8").replaceAll(
        "\r\n",
        "\n",
      ),
    ),
  );
  const checked = spawnSync(
    process.execPath,
    ["--check", "--input-type=module"],
    {
      input: module,
      encoding: "utf8",
    },
  );
  assert.equal(checked.status, 0, checked.stderr);
  return JSON.parse(
    markup.match(
      /<script id="data" type="application\/json">([\s\S]+?)<\/script>/,
    )[1],
  );
}
const payload = data(html([[attack, special]]));
assert.deepEqual(payload.rows, [[attack, special]]);
assert.ok(Object.hasOwn(payload.rows[0][1].graph.parts, "__proto__"));
const review = data(html([["Review", snapshot]], { baseline }));
assert.deepEqual(review.rows[0][1], snapshot);
assert.deepEqual(review.baseline.parts.C2.source, board.parts.C2.source);
assert.ok(!Object.hasOwn(review.rows[0][1].graph.parts, "C2"));
assert.equal(review.rows[0][1].failed, 6);
// The bypass count has no reference in the rule or actual value. Searching
// for C2 must therefore use the baseline, while C1 uses current evidence.
const report = review.rows[0][1];
const bypass = report.results.find((r) => r.id === "VBUS.BYPASS");
assert.ok(bypass.evidence.some((e) => e.ref === "C1"));
assert.ok(!bypass.evidence.some((e) => e.ref === "C2"));
assert.deepEqual(report.prior[bypass.id].map((e) => e.ref), ["C2"]);
console.log(
  "Offline HTML contains the CLI module, preserved evidence and escaped user input.",
);
