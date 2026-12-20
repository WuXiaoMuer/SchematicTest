// Offline symbol inventory only. Wire geometry is not sufficient to infer pin connectivity.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
export function inventory(path) {
  const components = new Map(),
    attrs = new Map();
  for (const s of readFileSync(path, "utf8").trim().split(/\r?\n/)) {
    const sep = s.indexOf("||");
    if (sep < 0) throw Error("Need Pro JSON || JSON .esch2 format");
    const { type, id } = JSON.parse(s.slice(0, sep)),
      v = JSON.parse(s.slice(sep + 2).replace(/\|$/, ""));
    if (type === "COMPONENT") components.set(id, v);
    if (type === "ATTR") {
      if (!attrs.has(v.parentId)) attrs.set(v.parentId, Object.create(null));
      attrs.get(v.parentId)[v.key] = v.value;
    }
  }
  const list = [];
  for (const [id, c] of components) {
    const a = attrs.get(id);
    if (!a?.Designator) continue;
    list.push({
      ref: a.Designator,
      value: a.Value,
      footprint: a.FootprintName || a.Footprint,
      page: basename(path),
      id,
      x: c.x,
      y: c.y,
    });
  }
  if (!list.length) throw Error("No symbols with designators in " + path);
  return list;
}
