import assert from "node:assert/strict";
import fs from "node:fs";
import { loadBoard, sources } from "./boards.js";
import { campaign, verifyPlan } from "./campaign.js";

const plan = JSON.parse(fs.readFileSync("bench/fixtures/seeds.json"));
assert.equal(sources.length, 10);
verifyPlan(plan, sources);
const offline = process.argv.includes("--offline");
const reports = [];
let tp = 0,
  fp = 0,
  total = 0;
console.log(
  "| 工程 | 匹配位号 | 跨页种子 | 目标命中 | 误报 | 增量 ms | 全量 ms |",
);
console.log("| --- | ---: | ---: | ---: | ---: | ---: | ---: |");
for (const s of sources) {
  const board = loadBoard(s, "bench/schematic.py", offline);
  const rows = plan[s.repo];
  const report = campaign(board, rows);
  reports.push({
    repo: s.repo,
    sha256: s.sha256,
    omitted: board.omitted,
    ...report,
  });
  tp += report.tp;
  fp += report.fp;
  total += report.count;
  console.log(
    "| " +
      [
        s.repo.split("/")[1],
        Object.keys(board.parts).length,
        rows.cross?.length || 0,
        report.tp + "/" + report.count,
        report.fp,
        report.deltaMs.toFixed(3),
        report.fullMs.toFixed(3),
      ].join(" | ") +
      " |",
  );
}
const summary = {
  tp,
  fp,
  tn: total - fp,
  fn: total - tp,
  precision: tp + fp ? tp / (tp + fp) : null,
  recall: tp / total,
};
console.log(summary);
fs.writeFileSync(
  "out/seeds.json",
  JSON.stringify({ node: process.version, summary, reports }, null, 2),
);
const observations = [
  ["repo", "seed", "source", "actual", "broken", "fixed", "falsePositive"],
];
for (const report of reports) {
  for (const check of report.checks) {
    observations.push([
      report.repo,
      check.id,
      check.baseline.map((p) => p.page + "/" + p.ref).join(" + "),
      JSON.stringify(check.actual),
      check.broken.join(","),
      check.fixed.join(","),
      check.falsePositive,
    ]);
  }
}
const tsv = observations.map((row) => row.join("\t")).join("\n") + "\n";
fs.writeFileSync("out/seeds.tsv", tsv);
assert.equal(tp, 120);
assert.equal(fp, 0);
assert.equal(
  tsv,
  fs
    .readFileSync("bench/fixtures/observations.tsv", "utf8")
    .replaceAll("\r\n", "\n"),
  "Changed per-seed results. Compare out/seeds.tsv with bench/fixtures/observations.tsv.",
);
