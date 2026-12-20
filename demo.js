import fs from "node:fs";
import { run } from "./core.js";
import { board, rules, scenario } from "./examples.js";
import { html } from "./view.js";
const base = run(board, rules);
const rows = [["基准板", base]];
for (const [title, name] of [
  ["拆除 C2", "missing"],
  ["合并 CC", "bridge"],
  ["替换物料", "eco"],
]) {
  const r = run(scenario(name), rules, base);
  rows.push([title, r]);
  console.log(title, r.executed.length, r.broken);
}
rows.push(["恢复基准", run(board, rules, rows[1][1])]);
fs.writeFileSync("index.html", html(rows));
