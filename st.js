#!/usr/bin/env node
import { inventory } from "./offline.js";
import fs from "node:fs";
import { esir, run } from "./core.js";
import { rules, scenario, contracts } from "./examples.js";
import { html } from "./view.js";
const [cmd, file, ruleFile, baseline] = process.argv.slice(2);
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8").trim());
function load(f) {
  const a = read(f);
  if (a.ok === false) throw Error(a.error?.message);
  if (a.parts && Object.keys(a.parts).length) return a;
  return esir(a.value ?? a);
}
function main() {
  if (cmd === "inventory") return process.argv.slice(3).flatMap(inventory);
  if (cmd === "init") return file ? contracts(load(file)) : rules;
  if (cmd === "demo") return scenario(file);
  const g = load(file);
  if (cmd === "esir") return g;
  if (
    !["assert", "snapshot", "regress", "impact", "report", "sarif"].includes(
      cmd,
    )
  )
    throw Error("Unknown command");
  const spec = read(ruleFile);
  if (["regress", "impact"].includes(cmd) && !baseline)
    throw Error("Missing snapshot");
  const base = baseline && read(baseline);
  const r = run(g, spec, base);
  if (cmd === "snapshot") return r;
  if (cmd === "report") return html([["Review", r]]);
  if (cmd === "impact") return { changed: r.changed, executed: r.executed };
  if (cmd === "sarif")
    return {
      version: "2.1.0",
      runs: [
        {
          tool: { driver: { name: "SchematicTest" } },
          results: r.results
            .filter((x) => !x.pass)
            .map((x) => ({
              ruleId: x.id,
              level: "error",
              message: { text: x.id + " observed " + JSON.stringify(x.actual) },
              properties: { evidence: x.evidence },
            })),
        },
      ],
    };
  process.exitCode = r.failed ? 1 : 0;
  return {
    failed: r.failed,
    broken: r.broken,
    fixed: r.fixed,
    added: r.added,
    executed: r.executed.length,
    failures: r.results.filter((x) => !x.pass),
  };
}
try {
  const output = main();
  console.log(
    typeof output === "string" ? output : JSON.stringify(output, null, 2),
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
