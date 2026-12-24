import { readFileSync } from "node:fs";
import { esir, lock } from "./core.js";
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
export function contracts(g) { return lock(g,false); }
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
