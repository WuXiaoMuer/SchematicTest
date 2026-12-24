import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { board, rules, scenario } from "../examples.js";
import { run } from "../core.js";
import { locate, readReport } from "./locate.js";

const base = run(board, rules);
assert.deepEqual(readReport(base), []);
const missing = run(scenario("missing"), rules, base);
const report = readReport(JSON.parse(JSON.stringify(missing)));
assert.equal(report.length, 6);
const [prior] = report.find((f) => f.id === "C2.exists").targets;
assert.equal(prior.origin, "baseline");
assert.equal(prior.ref, "C2");
assert.equal(
  readReport({ failures: missing.results.filter((r) => !r.pass) }).length,
  6,
);
assert.throws(() => readReport({ results: [null] }));
assert.throws(() => readReport({ failed: 1, failures: [] }));
assert.throws(() => readReport({ ...missing, failed: 1 }));
assert.throws(() =>
  readReport({ ...missing, prior: { "C2.exists": "invalid" } }),
);

const sheets = [
  { name: "Main", parentProjectUuid: "s", page: [{ name: "P1", uuid: "one" }] },
];
const fresh = { primitiveId: "new-id", x: 495, y: 760 };
const jobs = [];
let readBack = true;
const editor = {
  openDocument: async (id) => id === "one" && "tab",
  waitForDocumentReady: async (tab) => tab === "tab",
  activateDocument: async (tab) => tab === "tab",
  generateIndicatorMarkers: async (shapes, color, width, zoom, tab) => {
    jobs.push(["mark", shapes[0], color, tab]);
    return zoom;
  },
};
const doc = { waitForAllDocsConsistent: async () => ({ ok: true }) };
const netlist = {
  projectId: "s",
  components: {
    instance: {
      props: { Designator: "C2" },
      pinInfoMap: { 1: { net: "VBUS" } },
    },
  },
};
const exporter = {
  getNetlistFile: async () => ({ text: async () => JSON.stringify(netlist) }),
};
const api = {
  dmt_Project: {
    getReadyState: async () => "ready",
    waitForReady: async () => true,
    getCurrentProjectInfo: async () => ({ uuid: "s" }),
  },
  dmt_EditorControl: editor,
  dmt_Schematic: { getAllSchematicsInfo: async () => sheets },
  dmt_Pcb: { getAllPcbsInfo: async () => [{ name: "Layout", uuid: "one" }] },
  sch_Document: doc,
  sch_SourcePrimitiveComponent: {
    get: async ({ designator }) => {
      jobs.push(["get", designator]);
      return designator === "C2"
        ? { ok: true, value: fresh }
        : { ok: false, error: { code: "PRIMITIVE_NOT_FOUND" } };
    },
  },
  sch_SourceDocument: {
    getFunctionGroups: async () => ({
      ok: true,
      value: [{ members: ["new-id"], groupId: "power" }],
    }),
  },
  sch_SourcePin: {
    getGeometry: async () => ({
      ok: true,
      value: [{ pinNumber: "1", x: 430, y: 740 }],
    }),
  },
  sch_SelectControl: {
    doSelectPrimitives: async (ids) => {
      jobs.push(["select", ids]);
      return true;
    },
    getAllSelectedPrimitives_PrimitiveId: async () =>
      readBack ? ["new-id"] : [],
  },
  sch_ManufactureData: exporter,
  pcb_ManufactureData: exporter,
};

const baseline = await locate(api, prior);
assert.equal(baseline.selected, false);
assert.deepEqual(
  jobs.map((j) => j[0]),
  ["mark"],
);
assert.deepEqual([baseline.x, baseline.y], [450, 740]);
assert.equal(jobs[0][2].b, 240);
const target = { ref: "C2", id: "new-id", page: "P1", x: 450, y: 740 };
const live = await locate(api, target);
assert.equal(live.selected, true);
assert.deepEqual([live.x, live.y], [fresh.x, fresh.y]);
assert.deepEqual(jobs.at(-2), ["select", ["new-id"]]);
assert.equal(jobs.at(-1)[2].r, 255);
await assert.rejects(locate(api, { ...target, id: "old" }), /图元与快照不符/);
await assert.rejects(locate(api, { ref: "X9" }), /未找到唯一/);
await assert.rejects(locate(api, { ...prior, x: null }), /基准缺少/);
readBack = false;
await assert.rejects(locate(api, target), /未能确认选中/);
assert.equal(jobs.at(-1)[0], "select");

// These two trusted CLI scripts use the same async function body as EDA invoke.
const AsyncFunction = (async () => {}).constructor;
function script(path) {
  const code = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const invoke = new AsyncFunction("eda", "__CLI__", code);
  return (args) => invoke(api, { args });
}
const capture = script("capture.txt");
const pcb = script("pcb.txt");
const part = (await capture()).components.instance;
assert.deepEqual(part.groups, ["power"]);
assert.deepEqual(part.pinGeometry[1], { x: 430, y: 740 });
assert.equal(part.schematic, "Main");
netlist.components.instance.pinInfoMap[2] = { number: 2 };
await assert.rejects(capture(), /No Source geometry/);
delete netlist.components.instance.pinInfoMap[2];
const pins = netlist.components.instance.pinInfoMap;
delete pins[1];
await assert.rejects(capture(), /Incomplete netlist/);
pins[1] = { net: "VBUS" };
assert.deepEqual(await pcb(), netlist);
await assert.rejects(pcb({ pcb: "Unknown" }), /Expected one PCB/);
sheets.push({ ...sheets[0], name: "Other" });
await assert.rejects(locate(api, target), /同名图页/);
await assert.rejects(capture(), /Expected one schematic/);
assert.equal(
  (await capture({ schematic: "Main" })).components.instance.page,
  "P1",
);
doc.waitForAllDocsConsistent = async () => ({ ok: false });
await assert.rejects(capture({ schematic: "Main" }), /not consistent/);
await assert.rejects(locate(api, { ...target, schematic: "Main" }), /同步/);
console.log(
  "EDA panel: report, marker, selection readback and capture checks passed",
);
