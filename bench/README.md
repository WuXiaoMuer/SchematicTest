# 本地模型复测

模型只读取确定性断言的失败列表，尝试把它归到 PASS、MISSING、SHORT、BOM 之一。输入由 examples.js 和 core.js 在同一次运行中生成。模型不会接收工程文件、提交改动或更改门禁。四个标签的枚举由 Ollama 结构化输出约束，正确性由脚本独立比较。该小样本只测试接口兼容与报告分类，不代表模型的电路设计能力。

要求 Ollama 在本机 127.0.0.1:11434 运行，先按模型名称执行 ollama pull。运行示例：

```sh
node bench/models.js qwen2.5:0.5b llama3.2:1b gemma3:1b smollm2:360m
```

基准任务按顺序为 clean → PASS、missing → MISSING、bridge → SHORT、eco → BOM。记录文件包含实际提示词、模型摘要、引擎版本、答案、预期、输入输出 token 数和总耗时。每次推理独立请求，首轮可能包含加载耗时，硬件和缓存均会影响延迟。

## 四模型实测结果

每个模型各答四题，共答对 4/16。两个模型始终回答 MISSING。样本很小，仅反映本次提示词和受限输出下的分类表现。故障是否拦截由电气规则决定。运行 `node bench/summary.js` 可复算下表。
| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |
| --- | ---: | ---: | ---: | ---: | --- |
| gemma3:1b | 1/4 | 337 | 19 | 2760 | MISSING · MISSING · PASS · MISSING |
| llama3.2:1b | 1/4 | 379 | 20 | 4389 | MISSING · MISSING · MISSING · MISSING |
| qwen2.5:0.5b | 1/4 | 398 | 17 | 27115 | PASS · PASS · PASS · MISSING |
| smollm2:360m | 1/4 | 447 | 24 | 1574 | MISSING · MISSING · MISSING · MISSING |

## 兼容性验证 · 提取首条失败规则

独立于上述分类任务，测试 Agent 能否从失败数组中提取首条规则供跳转。沿用同一组四个场景和同一版内核，所有模型使用相同的候选集、提示模板及采样设置。输出限于八个候选项。空数组应返回 NONE，其余三项依次为 VBUS.BYPASS、CC.ISOLATION、C1.pkg。四题全对才计通过。

运行 `node bench/extract.js qwen2.5:0.5b llama3.2:1b gemma3:1b smollm2:360m`。本次仅 Hugging Face 的 [SmolLM2 360M](extract/smollm2_360m.json) 达到 4/4，Gemma 3 为 3/4，Qwen 2.5 和 Llama 3.2 各 1/4。原始输入、逐条预期、答案、模型摘要、耗时和 token 见 [extract](extract)。结果仅证明本次受限提取任务，不代表故障分类通过。
