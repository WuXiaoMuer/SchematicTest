import assert from "node:assert/strict";
import fs from "node:fs";
import { diff, index, normalize, run } from "./core.js";
import { board, rules, scenario } from "./examples.js";

const text = (path) => fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const read = (path) => JSON.parse(text(path));
const pcb = normalize(read("examples/pcb.json"));
const models = ["gemma3_1b", "llama3.2_1b", "qwen2.5_0.5b", "smollm2_360m"].map(
  (name) => read("bench/" + name + ".json"),
);
const baseline = run(board, rules);
const gate = run(pcb, rules);
assert.equal(gate.failed, 0);
assert.equal(baseline.failed, 0);
const pinCount = Object.values(pcb.parts).reduce(
  (n, c) => n + Object.keys(c.pins).length,
  0,
);
const connected = [...index(pcb).values()].flat().length;
assert.deepEqual([pinCount, connected], [139, 130]);
const scenes = [
  [
    "clean",
    "基准复核",
    "PASS",
    "VBUS",
    "原理图与 PCB 网表一致",
    "两份网表来自同一呼吸灯工程的独立导出。",
  ],
  [
    "missing",
    "拆除 C2",
    "MISSING",
    "VBUS",
    "原理图已移除 C2，PCB 仍保留它",
    "VBUS 对地只剩一只电容。设计要求至少保留两只。",
  ],
  [
    "bridge",
    "合并 CC",
    "SHORT",
    "CC2",
    "R2 的 1 脚接到了不同网络",
    "原理图改接 CC1 后，两条配置通道不再隔离。",
  ],
  [
    "eco",
    "替换物料",
    "BOM",
    "VBUS",
    "C1 封装和 R1 阻值未同步",
    "原理图中的 R1 阻值变为十倍，C1 的封装与板上记录不同。",
  ],
];
const cases = scenes.map(([name, label, expected, net, title, message], i) => {
  const graph = scenario(name);
  const r = run(graph, rules, baseline);
  const failed = r.results.filter((f) => !f.pass).map((f) => [f.id, f.actual]);
  // Compare the union of both component and pin sets. Verify swapping inputs
  // swaps each observed value without losing additions or deletions.
  const changes = diff(graph, pcb);
  assert.equal(changes.length, [0, 1, 1, 2][i]);
  assert.deepEqual(
    changes,
    diff(pcb, graph).map(({ before, after, ...fields }) => ({
      ...fields,
      before: after,
      after: before,
    })),
  );
  const votes = models.map((m) => {
    const row = m.results.find((x) => x.name === name);
    assert.equal(row.expected, expected);
    assert.equal(row.correct, row.answer === expected);
    assert.ok(
      row.prompt.includes("Failures: " + JSON.stringify(failed) + "\n"),
      "Model record out of date: " + m.model,
    );
    const { answer, ms, inputTokens, outputTokens } = row;
    return { model: m.model, answer, ms, inputTokens, outputTokens };
  });
  return {
    label,
    expected,
    net,
    title,
    message,
    changes,
    votes,
    parts: graph.parts,
    failed: failed.map(([id]) => id),
    ran: r.executed.length,
  };
});

const data = {
  cases,
  pcb: pcb.parts,
  pinCount,
  connected,
  total: rules.length,
};
// Inline the lab's theme and mark at build time so both pages work offline.
const lab = text("view.html");
const fragments = {
  THEME: lab.match(/<style>[\s\S]*?<\/style>/)[0],
  BRAND: lab.match(/<div class="brand">[\s\S]*?<\/div>/)[0],
  INPUT: JSON.stringify(data).replaceAll("<", "\\u003c"),
};
const page = text("stage.template.html").replace(
  /<!--(THEME|BRAND)-->|\/\*(INPUT)\*\//g,
  (_, k, j) => fragments[k ?? j],
);
fs.writeFileSync("stage.html", page);
