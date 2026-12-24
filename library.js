import { validateRule } from "./core.js";

// Reviewed, board-specific defaults. No example file I/O or automatic netlist locks.
const value = (id, ref, want) => ({ id, op: "value", ref, want });
const pin = (id, ref, pin, want) => ({ id, op: "pin", ref, pin, want });
const members = (id, net, ...want) => ({ id, op: "members", net, want });
const pair = (id, op, ref, pin, other, second) => ({
  id,
  op,
  ref,
  pin,
  other,
  second,
});
const bypass = (id, net, want, ground = "GND") => ({
  id,
  op: "caps",
  net,
  ground,
  want,
});

const defaults = [
  value("USB.CC1.BIAS", "R1", "5.1k"),
  value("USB.CC2.BIAS", "R2", "5.1k"),
  members("USB.CC1.PATH", "CC1", "J1.A5", "R1.1"),
  members("USB.CC2.PATH", "CC2", "J1.B5", "R2.1"),
  pin("USB.CC1.RETURN", "R1", "2", "GND"),
  pin("USB.CC2.RETURN", "R2", "2", "GND"),
  pair("USB.REVERSIBLE", "same", "J1", "A4B9", "J1", "B4A9"),
  pair("USB.CELL.ISOLATION", "separate", "J1", "A4B9", "J2", "1"),
  bypass("USB.BYPASS", "VBUS", 2),
  { id: "USB.BULK.PACKAGE", op: "pkg", ref: "C1", want: "C0805" },

  pin("CHG.INPUT", "U1", "4", "VBUS"),
  pair("CHG.ENABLE", "same", "U1", "8", "U1", "4"),
  members("CHG.PROGRAM", "PROG", "U1.2", "R3.2"),
  value("CHG.SETPOINT", "R3", "2.4k"),
  pin("CHG.PAD", "U1", "9", "GND"),
  members("CHG.ACTIVE", "CHRG", "U1.7", "D1.2"),
  members("CHG.STANDBY", "STDBY", "U1.6", "D2.1"),

  members("CELL.POSITIVE", "VBAT", "J2.1", "R6.2", "SW1.2", "U1.5", "C4.1"),
  pair("CELL.SWITCH", "separate", "SW1", "1", "SW1", "2"),
  pair("CELL.RETURN.ISOLATION", "separate", "J2", "2", "Q1", "6"),
  members("CELL.NEGATIVE", "B-", "C3.2", "J2.2", "Q1.2", "Q1.3", "U2.6"),
  members("CELL.GATE1", "G1", "Q1.4", "U2.1"),
  members("CELL.GATE2", "G2", "Q1.5", "U2.3"),
  members("CELL.SENSE", "CS", "R7.1", "U2.2"),
  members("CELL.FILTER", "VDDW", "R6.1", "C3.1", "U2.5"),
  bypass("CELL.BYPASS", "VDDW", 1, "B-"),
  pin("CELL.SWITCH.OUT", "SW1", "1", "VDD"),
  members("CELL.MIDPOINT", "DMID", "Q1.1", "Q1.8"),
  { id: "CELL.SPARE", op: "connected", ref: "SW1", pin: "3", want: false },

  pin("TIMER.SUPPLY", "U3", "14", "VDD"),
  pair("TIMER.SLOW.RESET", "same", "U3", "4", "U3", "14"),
  pair("TIMER.FAST.RESET", "same", "U3", "10", "U3", "14"),
  members("TIMER.SLOW.DISCHARGE", "N1", "R8.2", "R9.1", "U3.1"),
  members("TIMER.SLOW.RC", "N2", "R9.2", "C5.1", "U3.2", "U3.6"),
  members("TIMER.ENVELOPE", "TRI", "R10.2", "C6.1", "R20.1"),
  members("TIMER.FAST.RC", "N3", "R13.2", "C7.1", "U3.8", "U3.12"),
  members("TIMER.FAST.DISCHARGE", "N4", "R12.2", "R13.1", "U3.13"),
  members("TIMER.CONTROL", "N5", "U3.3", "C9.1"),
  members("TIMER.SLOW.OUT", "SLOW", "U3.5", "R10.1"),

  members("BUF.INPUT", "INP", "R20.2", "R21.1", "U4.3"),
  members("BUF.FEEDBACK", "BUF", "U4.1", "U4.4", "R11.1"),
  members("BUF.OUT", "CV", "R11.2", "U3.11"),
  pin("BUF.SUPPLY", "U4", "5", "VDD"),
  pin("BUF.DIVIDER.RETURN", "R21", "2", "GND"),
  pin("BUF.ENVELOPE.RETURN", "C6", "2", "GND"),

  members("DRIVE.PWM", "PWM", "U3.9", "R14.1"),
  members("DRIVE.GATE", "GATE", "Q2.1", "R14.2", "R15.1"),
  value("DRIVE.PULLDOWN", "R15", "100k"),
  pin("DRIVE.PULLDOWN.RETURN", "R15", "2", "GND"),
  pin("DRIVE.SOURCE", "Q2", "2", "GND"),
  members("DRIVE.SINK", "LEDK", "D3.2", "D4.2", "D5.2", "D6.2", "Q2.3"),
  bypass("DRIVE.BYPASS", "VDD", 1),
];
const catalog = new Map(defaults.map((r) => [r.id, r]));

export function templates(selections = defaults.map((r) => r.id)) {
  if (!Array.isArray(selections) || !selections.length)
    throw Error("Expected a non-empty template selection array");
  const ids = new Set();
  return selections.map((entry) => {
    const selection = typeof entry === "string" ? { template: entry } : entry;
    if (!selection || typeof selection !== "object" || Array.isArray(selection))
      throw Error("Invalid template selection");
    const { template, ...overrides } = selection;
    const rule = catalog.get(template);
    if (!rule) throw Error("Unknown template: " + template);
    for (const field of Object.keys(overrides)) {
      if (field === "op" || !Object.hasOwn(rule, field))
        throw Error("Unsupported template field: " + field);
    }
    const result = structuredClone({ ...rule, ...overrides });
    validateRule(result);
    if (ids.has(result.id)) throw Error("Duplicate rule ID: " + result.id);
    ids.add(result.id);
    return result;
  });
}
