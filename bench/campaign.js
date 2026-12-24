import assert from "node:assert/strict";
import { run } from "../core.js";

export const counts = {
  remove: 24,
  value: 24,
  pkg: 24,
  merge: 12,
  split: 12,
  cross: 24,
};

// The plan is fixed before testing. Reject missing endpoints, ineffective edits
// and ambiguous page changes instead of replacing difficult samples at runtime.
export function verifyPlan(plan, projects) {
  assert.deepEqual(
    Object.keys(plan).sort(),
    projects.map((s) => s.repo).sort(),
  );
  for (const rows of Object.values(plan)) {
    for (const [kind, values] of Object.entries(rows)) {
      assert.ok(Object.hasOwn(counts, kind), kind);
      assert.ok(Array.isArray(values) && values.length);
      assert.equal(
        new Set(values.map((v) => JSON.stringify(v))).size,
        values.length,
      );
    }
  }
  for (const [kind, n] of Object.entries(counts)) {
    const actual = Object.values(plan).flatMap((rows) => rows[kind] || []);
    assert.equal(actual.length, n, kind);
  }
}

function endpoint(parts, key, expected) {
  const at = key.lastIndexOf(".");
  const ref = key.slice(0, at),
    pin = key.slice(at + 1);
  assert.ok(at > 0 && expected && pin, key);
  assert.equal(parts[ref]?.pins[pin], expected, key);
  return { ref, pin, page: parts[ref].source.page };
}

function seed({ parts, labels }, kind, row, id) {
  if (kind === "remove") {
    assert.ok(typeof row === "string" && parts[row]?.source, id);
    return {
      rule: { id, op: "exists", ref: row, want: true },
      mutate: (p) => delete p[row],
    };
  }
  assert.ok(
    Array.isArray(row) && row.length === (kind === "merge" ? 4 : 3),
    id,
  );
  if (kind === "value" || kind === "pkg") {
    const [ref, want, replacement] = row;
    assert.ok(want && replacement && replacement !== want, id);
    assert.equal(parts[ref]?.[kind], want, id);
    return {
      rule: { id, op: kind, ref, want },
      mutate: (p) => {
        p[ref][kind] = replacement;
      },
    };
  }
  assert.ok(["merge", "split", "cross"].includes(kind), kind);
  const [from, to, net, secondNet = net] = row;
  assert.notEqual(from, to, id);
  const a = endpoint(parts, from, net);
  const b = endpoint(parts, to, secondNet);
  if (kind === "merge") assert.notEqual(net, secondNet, id);
  if (kind === "cross") {
    assert.notEqual(a.page, b.page, id);
    for (const page of [a.page, b.page])
      assert.ok(labels[page]?.includes(net), id + " " + page);
  }
  const replacement = kind === "merge" ? secondNet : "__isolated_" + id;
  return {
    rule: {
      id,
      op: kind === "merge" ? "separate" : "same",
      ref: a.ref,
      pin: a.pin,
      other: b.ref,
      second: b.pin,
    },
    mutate(p) {
      for (const [ref, part] of Object.entries(p)) {
        for (const [pin, current] of Object.entries(part.pins)) {
          if (kind !== "merge") assert.notEqual(current, replacement, id);
          if (current !== net) continue;
          if (kind === "split" && (ref !== a.ref || pin !== a.pin)) continue;
          if (kind === "cross" && part.source.page !== a.page) continue;
          part.pins[pin] = replacement;
        }
      }
    },
  };
}

// Rules are endpoint-specific requirements, not a replay of all current fields.
export function campaign(board, rows) {
  const graph = { parts: board.parts };
  const tests = Object.entries(rows).flatMap(([kind, list]) =>
    list.map((row, i) => seed(board, kind, row, kind + "-" + (i + 1))),
  );
  const rules = tests.map((t) => t.rule);
  const base = run(graph, rules);
  assert.equal(base.failed, 0);
  const checks = [];
  let deltaMs = 0,
    fullMs = 0;
  for (const { rule, mutate } of tests) {
    const altered = structuredClone(graph);
    mutate(altered.parts);
    const t0 = performance.now();
    const delta = run(altered, rules, base);
    const t1 = performance.now();
    const full = run(altered, rules);
    const t2 = performance.now();
    deltaMs += t1 - t0;
    fullMs += t2 - t1;
    assert.deepEqual(delta.results, full.results, rule.id);
    const repair = run(graph, rules, delta);
    assert.deepEqual(repair.results, base.results, rule.id);
    assert.deepEqual(repair.fixed, delta.broken, rule.id);

    const control = structuredClone(graph);
    const source = control.parts[rule.ref].source;
    source.id += "-moved";
    source.x += 10;
    const noise = run(control, rules, base);
    assert.deepEqual(noise.results, run(control, rules).results, rule.id);
    assert.equal(noise.executed.length, 0, rule.id);

    const observed = delta.results.find((x) => x.id === rule.id);
    checks.push({
      id: rule.id,
      hit: delta.broken.includes(rule.id),
      falsePositive: noise.failed > 0,
      actual: observed.actual,
      evidence: observed.evidence,
      baseline: base.results.find((x) => x.id === rule.id).evidence,
      broken: delta.broken,
      fixed: repair.fixed,
      executed: delta.executed,
    });
  }
  return {
    count: checks.length,
    tp: checks.filter((c) => c.hit).length,
    fp: checks.filter((c) => c.falsePositive).length,
    deltaMs: deltaMs / checks.length,
    fullMs: fullMs / checks.length,
    checks,
  };
}
