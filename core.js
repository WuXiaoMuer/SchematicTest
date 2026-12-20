import { isDeepStrictEqual as equal } from "node:util";
const entries = Object.entries;
const sorted = (o) =>
  Object.fromEntries(entries(o).sort(([a], [b]) => a.localeCompare(b, "en")));
export function esir(input) {
  const parts = Object.create(null);
  for (const [id, c] of entries(input.components ?? {})) {
    const a = c.props,
      ref = a?.Designator;
    if (!ref || parts[ref])
      throw Error("Missing or duplicate designator: " + ref);
    const pins = Object.create(null);
    for (const [key, p] of entries(c.pinInfoMap ?? {})) {
      const n = p.number || key;
      if (Object.hasOwn(pins, n) && pins[n] !== p.net)
        throw Error("Conflicting pin " + ref + "." + n);
      pins[n] = p.net ?? "";
    }
    parts[ref] = {
      value: a.Value || a.Name || "",
      pkg: a.FootprintName || a["Supplier Footprint"] || a.Footprint || "",
      pins: sorted(pins),
      source: { id: c.primitiveId || id, page: c.page, x: c.x, y: c.y },
    };
    if (c.cost != null) parts[ref].cost = c.cost;
  }
  if (!Object.keys(parts).length)
    throw Error("Empty or unsupported JLCEDA netlist");
  return { parts: sorted(parts) };
}
export function index(g) {
  const nets = new Map();
  for (const [ref, c] of entries(g.parts))
    for (const [pin, n] of entries(c.pins)) {
      if (!n) continue;
      if (!nets.has(n)) nets.set(n, []);
      nets.get(n).push(ref + "." + pin);
    }
  return nets;
}
function deps(r) {
  if (r.op === "budget") return ["*"];
  if (r.net) return ["@" + r.net];
  return [r.ref, ...(r.other ? [r.other] : [])];
}
function check(g, nets, r) {
  const part = (k) => (Object.hasOwn(g.parts, k) ? g.parts[k] : undefined);
  const c = part(r.ref),
    points = nets.get(r.net) || [];
  const refs = [...new Set(points.map((p) => p.slice(0, p.lastIndexOf("."))))];
  const caps = refs.filter(
    (k) =>
      /^C\d/i.test(k) &&
      Object.values(part(k).pins).includes(r.ground || "GND"),
  );
  const pin = (k, n) => part(k)?.pins[n];
  let actual, pass;
  switch (r.op) {
    case "exists":
      actual = !!c;
      break;
    case "value":
    case "pkg":
      actual = c?.[r.op];
      break;
    case "pin":
      actual = pin(r.ref, r.pin);
      break;
    case "pinmap":
      actual = c?.pins;
      break;
    case "same":
    case "separate": {
      const a = pin(r.ref, r.pin),
        b = pin(r.other, r.second);
      actual = [a, b];
      pass = !!a && !!b && (a === b) === (r.op === "same");
      break;
    }
    case "caps":
      if (r.net === (r.ground || "GND"))
        throw Error("Identical supply and return");
      actual = caps.length;
      pass = actual >= r.want;
      break;
    case "fanout":
      actual = points.length;
      pass = actual >= r.want;
      break;
    case "budget": {
      const all = Object.values(g.parts);
      actual = all.every((c) => Number.isFinite(c.cost) && c.cost >= 0)
        ? all.reduce((s, c) => s + c.cost, 0)
        : null;
      pass = actual !== null && actual <= r.want;
      break;
    }
    default:
      throw Error("Unknown assertion " + r.op);
  }
  const evidence = (r.net ? refs : deps(r)).map((ref) => ({
    ref,
    ...part(ref)?.source,
  }));
  return {
    id: r.id,
    pass: pass ?? (actual !== undefined && equal(actual, r.want)),
    actual: actual ?? null,
    rule: r,
    evidence,
  };
}
export function run(graph, rules, base) {
  if (!rules?.length || new Set(rules.map((r) => r.id)).size !== rules.length)
    throw Error("Require unique rule IDs");
  if (!graph?.parts || !Object.keys(graph.parts).length)
    throw Error("Empty graph");
  const nets = index(graph),
    changed = new Set(),
    cache = new Map(base?.results.map((x) => [x.id, x]));
  if (base) {
    const before = base.graph.parts,
      after = graph.parts;
    for (const ref of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      const semantic = (c) => c && [c.value, c.pkg, c.pins, c.cost];
      if (equal(semantic(before[ref]), semantic(after[ref]))) continue;
      changed.add(ref);
      for (const c of [before[ref], after[ref]])
        for (const net of Object.values(c?.pins || {}))
          if (net) changed.add("@" + net);
    }
  }
  const executed = [],
    broken = [],
    fixed = [],
    added = [];
  const results = rules.map((r) => {
    if (
      !r.id ||
      !r.op ||
      (!["same", "separate"].includes(r.op) && r.want == null)
    )
      throw Error("Malformed assertion");
    const network = ["caps", "fanout"].includes(r.op);
    const pair = ["same", "separate"].includes(r.op);
    if (network && (!r.net || !Number.isInteger(r.want) || r.want < 1))
      throw Error("Invalid network threshold " + r.id);
    if (!network && r.op !== "budget" && (!r.ref || r.net))
      throw Error("Expected component reference " + r.id);
    if (r.op === "budget" && (!Number.isFinite(r.want) || r.want < 0))
      throw Error("Invalid budget " + r.id);
    if ((pair || r.op === "pin") && r.pin == null)
      throw Error("Missing pin " + r.id);
    if (pair && (!r.other || r.second == null))
      throw Error("Incomplete endpoint " + r.id);
    const old = cache.get(r.id);
    if (
      old &&
      equal(old.rule, r) &&
      !deps(r).some((k) => k === "*" || changed.has(k))
    ) {
      return {
        ...old,
        evidence: old.evidence.map(({ ref }) => ({
          ref,
          ...graph.parts[ref]?.source,
        })),
      };
    }
    executed.push(r.id);
    const now = check(graph, nets, r);
    if (base && !old) added.push(r.id);
    if (old?.pass && !now.pass) broken.push(r.id);
    if (old && !old.pass && now.pass) fixed.push(r.id);
    return now;
  });
  return {
    graph,
    results,
    changed: [...changed],
    executed,
    broken,
    fixed,
    added,
    failed: results.filter((x) => !x.pass).length,
  };
}
