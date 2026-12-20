import { readFileSync } from "node:fs";
import { esir } from "./core.js";
export const board = esir(
  JSON.parse(readFileSync(new URL("./examples/board.net", import.meta.url))),
);
export const rules = [
  { id: "VBUS.BYPASS", op: "caps", net: "VBUS", want: 2 },
  {
    id: "CC.ISOLATION",
    op: "separate",
    ref: "R1",
    pin: "1",
    other: "R2",
    second: "1",
  },
  { id: "USB.FEED", op: "same", ref: "C2", pin: "1", other: "U1", second: "4" },
];
export function contracts(g) {
  const rules = [];
  for (const [ref, c] of Object.entries(g.parts)) {
    for (const op of ["exists", "value", "pkg", "pinmap"])
      rules.push({
        id: ref + "." + op,
        ref,
        op,
        want:
          op === "exists"
            ? true
            : structuredClone(op === "pinmap" ? c.pins : c[op]),
      });
  }
  return rules;
}
rules.push(...contracts(board));
export function scenario(name) {
  const graph = structuredClone(board),
    p = graph.parts;
  switch (name) {
    case "clean":
      break;
    case "missing":
      delete p.C2;
      break;
    case "bridge":
      p.R2.pins[1] = "CC1";
      break;
    case "eco":
      p.R1.value = "51k";
      p.C1.pkg = "C0402";
      break;
    default:
      throw Error("Use clean | missing | bridge | eco");
  }
  return graph;
}
