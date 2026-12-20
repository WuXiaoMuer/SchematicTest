import fs from "node:fs";
export function html(rows) {
  const data = rows.map(([name, r]) => ({
    name,
    parts: r.graph.parts,
    count: r.results.length,
    ran: r.executed.length,
    fixed: r.fixed,
    fail: r.results.filter((x) => !x.pass),
  }));
  return fs
    .readFileSync(new URL("./view.html", import.meta.url), "utf8")
    .replace("/*DATA*/", () => JSON.stringify(data).replaceAll("<", "\\u003c"));
}
