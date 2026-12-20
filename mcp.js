import { createInterface } from "node:readline";
import { esir, run } from "./core.js";
const tools = ["esir", "assert", "regress", "impact"].map((name) => ({
  name,
  description:
    "SchematicTest " +
    name +
    " on supplied JLCEDA netlist JSON. No filesystem access.",
  inputSchema: {
    type: "object",
    properties: {
      input: { type: "object" },
      rules: { type: "array", items: { type: "object" } },
      baseline: { type: "object" },
    },
    required:
      name === "esir"
        ? ["input"]
        : name === "assert"
          ? ["input", "rules"]
          : ["input", "rules", "baseline"],
  },
}));
export function handle({ method, params }) {
  if (method === "initialize")
    return {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "schematictest", version: "0.1.0" },
    };
  if (method === "ping") return {};
  if (method === "tools/list") return { tools };
  if (method !== "tools/call" || !tools.some((t) => t.name === params.name))
    throw Error("Unknown method or tool");
  const {
    name,
    arguments: { input, rules, baseline },
  } = params;
  const g = esir(input);
  if (["regress", "impact"].includes(name) && !baseline)
    throw Error("Missing baseline");
  const result =
    name === "esir"
      ? g
      : run(g, rules, name === "assert" ? undefined : baseline);
  const data =
    name === "impact"
      ? { changed: result.changed, executed: result.executed }
      : result;
  return { content: [{ type: "text", text: JSON.stringify(data) }] };
}
for await (const line of createInterface({ input: process.stdin })) {
  let id = null;
  try {
    const req = JSON.parse(line);
    if (req.id === undefined) continue;
    id = req.id;
    console.log(JSON.stringify({ jsonrpc: "2.0", id, result: handle(req) }));
  } catch (e) {
    console.log(
      JSON.stringify({
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: e.message },
      }),
    );
  }
}
