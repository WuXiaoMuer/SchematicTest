import fs from "node:fs";
const root = new URL("./", import.meta.url);
const records = fs
  .readdirSync(root)
  .filter((f) => f.endsWith(".json") && f !== "corpus.json")
  .map((f) => JSON.parse(fs.readFileSync(new URL(f, root))));
const rows = records.map((r) => {
  const sum = (k) => r.results.reduce((n, x) => n + x[k], 0);
  return (
    "| " +
    [
      r.model,
      r.correct + "/4",
      sum("inputTokens"),
      sum("outputTokens"),
      sum("ms"),
      r.results.map((x) => x.answer).join(" · "),
    ].join(" | ") +
    " |"
  );
});
console.log(
  [
    "| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
    ...rows,
  ].join("\n"),
);


