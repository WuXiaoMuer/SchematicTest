import fs from "node:fs";
import { run } from "./core.js";
import { board, rules, scenario } from "./examples.js";
import { html } from "./view.js";

const base = run(board, rules);
const rows = [
  [
    "基准板",
    base,
    { title: "呼吸灯板通过全部基准检查", ref: "C2", net: "VBUS" },
  ],
];
for (const [label, name, title, ref, net] of [
  ["拆除 C2", "missing", "VBUS 对地电容从 2 只减到 1 只", "C2", "VBUS"],
  ["合并 CC", "bridge", "R2 的 1 脚误接 CC1", "R2", "CC1"],
  ["替换物料", "eco", "C1 封装和 R1 阻值发生变化", "C1", "VBUS"],
]) {
  const result = run(scenario(name), rules, base);
  rows.push([label, result, { title, ref, net }]);
  console.log(label, result.executed.length, result.broken);
}
rows.push([
  "恢复 C2",
  run(board, rules, rows[1][1]),
  { title: "恢复 C2 后，旁路数量重新达标", ref: "C2", net: "VBUS", from: 1 },
]);
fs.writeFileSync("index.html", html(rows));
