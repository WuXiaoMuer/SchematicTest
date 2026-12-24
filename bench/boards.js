import fs from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
export const sources = JSON.parse(fs.readFileSync("bench/corpus.json"));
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
export function loadBoard(s, parser, offline = false) {
  fs.mkdirSync("out", { recursive: true });
  const file = "out/" + s.sha256 + ".zip";
  if (!fs.existsSync(file)) {
    if (offline) throw Error("Offline cache missing: " + file);
    download(s, file);
  }
  assert.equal(
    createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
    s.sha256,
    "Archive hash mismatch: " + s.repo,
  );
  return JSON.parse(exec(process.env.PYTHON || "python", [parser, file]));
}
