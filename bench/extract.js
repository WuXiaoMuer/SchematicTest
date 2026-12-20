import fs from "node:fs";
import { board, rules, scenario } from "../examples.js";
import { run } from "../core.js";
const base = run(board, rules);
const tasks = [
  ["clean", "NONE"],
  ["missing", "VBUS.BYPASS"],
  ["bridge", "CC.ISOLATION"],
  ["eco", "C1.pkg"],
];
const api = async (path, body) => {
  const response = await fetch(
    "http://127.0.0.1:11434/api/" + path,
    body
      ? {
          method: "POST",
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }
      : {},
  );
  if (!response.ok) throw Error(await response.text());
  return response.json();
};
const available = (await api("tags")).models;
for (const model of process.argv.slice(2)) {
  const info = available.find((x) => x.name === model);
  if (!info) throw Error("ollama pull " + model);
  const results = [];
  for (const [name, expected] of tasks) {
    const delta = run(scenario(name), rules, base);
    const evidence = delta.results
      .filter((x) => !x.pass)
      .map((x) => [x.id, x.actual]);
    const prompt = [
      "Extract the first failed rule ID. Return NONE for an empty array.",
      'Example: [["X",2],["Y",1]] => "X"',
      'Example: [] => "NONE"',
      "Input: " + JSON.stringify(evidence),
    ].join("\n");
    const r = await api("generate", {
      model,
      prompt,
      stream: false,
      format: { type: "string", enum: ["NONE", "VBUS.BYPASS", "CC.ISOLATION", "C1.pkg", "R1.value", "USB.FEED", "C2.exists", "R2.pinmap"] },
      options: { temperature: 0, seed: 42, num_predict: 16, num_ctx: 1024 },
      keep_alive: "2m",
    });
    let answer;
    try {
      answer = JSON.parse(r.response);
    } catch {
      answer = r.response.trim();
    }
    results.push({
      name,
      prompt,
      expected,
      answer,
      correct: answer === expected,
      inputTokens: r.prompt_eval_count,
      outputTokens: r.eval_count,
      ms: Math.round(r.total_duration / 1e6),
    });
  }
  const record = {
    model,
    digest: info.digest,
    engine: (await api("version")).version,
    correct: results.filter((x) => x.correct).length,
    results,
  };
  fs.writeFileSync(
    "bench/extract/" + model.replace(/[^a-z0-9.]/gi, "_") + ".json",
    JSON.stringify(record, null, 2),
  );
  console.log(
    model,
    record.correct,
    results.map((x) => x.answer),
  );
}
