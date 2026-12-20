import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { run, index } from "../core.js";
import { contracts } from "../examples.js";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
const sources = JSON.parse(fs.readFileSync("bench/corpus.json"));
const rows = [];
function exec(program, args, options = {}) {
  const r = spawnSync(program, args, {
    maxBuffer: 128 * 1024 * 1024,
    ...options,
  });
  if (r.status !== 0) throw Error(r.stderr?.toString() || String(r.error));
  return r.stdout;
}
function download(s, file) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "st-board-"));
  try {
    exec("git", ["init", "-q", folder]);
    exec("git", [
      "-C",
      folder,
      "remote",
      "add",
      "origin",
      "https://github.com/" + s.repo + ".git",
    ]);
    exec("git", [
      "-C",
      folder,
      "fetch",
      "--depth=1",
      "--filter=blob:none",
      "origin",
      s.commit,
    ]);
    fs.writeFileSync(
      file,
      exec("git", ["-C", folder, "show", s.commit + ":" + s.path]),
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
fs.mkdirSync("out", { recursive: true });
for (const s of sources) {
  const file = "out/" + s.sha256 + ".zip";
  if (!fs.existsSync(file)) download(s, file);
  assert.equal(
    createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
    s.sha256,
  );
  const g = JSON.parse(
    exec(process.env.PYTHON || "python", ["import_board.py", file]),
  );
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
