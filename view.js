import fs from "node:fs";

// A file:// report carries its own copy of the same dependency-free ES module
// as the CLI. Keep JSON out of executable source (including "__proto__" keys).
export function html(rows, { baseline } = {}) {
  const source = (name) =>
    fs
      .readFileSync(new URL(name, import.meta.url), "utf8")
      .replaceAll("\r\n", "\n");
  const payload = JSON.stringify({
    rows,
    baseline: baseline?.graph,
  }).replaceAll("<", "\\u003c");
  return source("./view.html").replace(/\/\*(DATA|CORE)\*\//g, (_, key) =>
    key === "DATA" ? payload : source("./core.js"),
  );
}
