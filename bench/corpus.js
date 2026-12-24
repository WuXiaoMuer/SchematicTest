import assert from "node:assert/strict";
import { run, index } from "../core.js";
import { contracts } from "../examples.js";
import { loadBoard, sources } from "./boards.js";

const rows = [];
for (const s of sources) {
  const g = loadBoard(s, "import_board.py");
  const refs = Object.keys(g.parts)
    .filter(
      (k) => g.parts[k].pkg && Object.values(g.parts[k].pins).some(Boolean),
    )
    .sort();
  assert.ok(refs.length >= 12);
  const rules = contracts(g),
    base = run(g, rules);
  assert.equal(base.failed, 0);
  let hits = 0,
    falsePos = 0,
    ms = 0;
  const names = [...index(g).keys()];
  for (let i = 0; i < 12; i++) {
    const graph = structuredClone(g),
      ref = refs[i],
      part = graph.parts[ref];
    const pin = Object.keys(part.pins).find((k) => part.pins[k]);
    const net = part.pins[pin];
    if (i % 4 === 0) delete graph.parts[ref];
    if (i % 4 === 1) part.pkg += "-SWAP";
    if (i % 4 === 2) part.pins[pin] = names.find((n) => n !== net);
    if (i % 4 === 3) part.pins[pin] = "";
    const start = performance.now();
    const delta = run(graph, rules, base);
    ms += performance.now() - start;
    assert.deepEqual(delta.results, run(graph, rules).results);
    hits += Number(delta.failed > 0);
    const moved = structuredClone(g);
    moved.parts[ref].source.x += 10;
    falsePos += Number(run(moved, rules, base).failed > 0);
  }
  assert.equal(hits, 12);
  assert.equal(falsePos, 0);
  rows.push(
    "| [" +
      s.repo.split("/")[1] +
      "](" +
      s.osh +
      ") | [GitHub](https://github.com/" +
      s.repo +
      "/tree/" +
      s.commit +
      ") | " +
      [
        Object.keys(g.parts).length,
        names.length,
        hits,
        falsePos,
        (ms / 12).toFixed(3),
      ].join(" | ") +
      " |",
  );
}
console.log(
  [
    "| 关联开源广场页面 | 作者仓库快照 | 位号 | 网络 | 检出 / 12 | 误报 / 12 | 平均增量 ms |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
  ].join("\n"),
);
