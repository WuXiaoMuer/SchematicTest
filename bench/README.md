# 本地模型能否读懂断言报告？

我们让四个模型分别给同一块呼吸灯板的四份报告分类。每个模型都只答对 1 题。Hugging Face 的 SmolLM2 在提取首条失败规则时答对 4/4，换成提取位号后答对 4/8。**放行由电气断言决定**。模型只收到样例报告的节选，不能修改工程，也不参与门禁。

下表的模型名链接到逐题 JSON，包含完整提示词、预期、回答、模型摘要、引擎版本、输入与输出 token 数及耗时。每行的 token 和耗时均为该模型在该任务的合计。三项任务分别计分，各有独立的提示词和候选答案。另见[十个公开工程与两组自建对照](corpus.md)，其中的 120 个缺陷用于检验规则引擎。

## 1. 报告分类

[分类脚本](models.js)依次输入 `clean`、`missing`、`bridge`、`eco` 的失败列表，每项含规则 ID 和实测值。每题从四个标签中选择一个，预期依次为 `PASS · MISSING · SHORT · BOM`。例如，移除 C2 后，Qwen 仍回答 `PASS`，而规则报告给出了 6 条失败。

| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |
| --- | ---: | ---: | ---: | ---: | --- |
| [gemma3:1b](gemma3_1b.json) | 1/4 | 337 | 19 | 4655 | MISSING · MISSING · PASS · MISSING |
| [llama3.2:1b](llama3.2_1b.json) | 1/4 | 379 | 20 | 5412 | MISSING · MISSING · MISSING · MISSING |
| [qwen2.5:0.5b](qwen2.5_0.5b.json) | 1/4 | 398 | 17 | 3484 | PASS · PASS · PASS · MISSING |
| [smollm2:360m](smollm2_360m.json) | 1/4 | 447 | 24 | 8869 | MISSING · MISSING · MISSING · MISSING |

## 2. 提取首条失败规则

[提取脚本](extract.js)沿用相同的四份失败列表，给出两个示例，将输出限定在八个候选项中。空列表返回 `NONE`，其余三题的预期依次为 `VBUS.BYPASS · CC.ISOLATION · C1.pkg`。按四题全对的标准，只有 SmolLM2 在本轮通过该项。

| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |
| --- | ---: | ---: | ---: | ---: | --- |
| [gemma3:1b](extract/gemma3_1b.json) | 3/4 | 321 | 26 | 4673 | NONE · C2.exists · CC.ISOLATION · C1.pkg |
| [llama3.2:1b](extract/llama3.2_1b.json) | 1/4 | 355 | 16 | 206 | NONE · NONE · NONE · NONE |
| [qwen2.5:0.5b](extract/qwen2.5_0.5b.json) | 1/4 | 374 | 19 | 434 | NONE · USB.FEED · NONE · NONE |
| [smollm2:360m](extract/smollm2_360m.json) | 4/4 | 419 | 30 | 3056 | NONE · VBUS.BYPASS · CC.ISOLATION · C1.pkg |

## 3. 从失败规则中提取器件位号

[位号脚本](navigation.js)只保留 `exists`、`value`、`pkg`、`pinmap` 四类失败规则的 ID。模型从十二个候选项中选出首条 ID 的位号前缀。例如，删除 C2 时，首条业务规则是 `VBUS.BYPASS`，过滤后首条器件规则是 `C2.exists`，本题应答 `C2`。

前四题沿用上面的场景，另加 U1 的 4 脚断开、R1 改为 10k、J1 换封装、删除 C8。预期依次为 `NONE · C2 · R2 · C1 · U1 · R1 · J1 · C8`。本轮最高为 Gemma 3 的 6/8。这里只核对位号字符串，不测试编辑器中的图元选择。

| 模型 | 命中 | 输入 token | 输出 token | 合计 ms | 逐项答案 |
| --- | ---: | ---: | ---: | ---: | --- |
| [gemma3:1b](navigation/gemma3_1b.json) | 6/8 | 662 | 37 | 5784 | NONE · C2 · NONE · C1 · U1 · NONE · J1 · C8 |
| [llama3.2:1b](navigation/llama3.2_1b.json) | 3/8 | 735 | 40 | 5921 | U1 · U1 · R2 · R1 · U1 · R1 · U1 · U1 |
| [qwen2.5:0.5b](navigation/qwen2.5_0.5b.json) | 1/8 | 767 | 40 | 3253 | U1 · U1 · U1 · U1 · U1 · U1 · U1 · U1 |
| [smollm2:360m](navigation/smollm2_360m.json) | 4/8 | 878 | 40 | 6498 | U1 · C2 · U1 · C1 · U1 · U1 · U1 · C8 |

## 离线复核

在仓库根目录使用 Node.js 22 或 24 运行以下命令。两条命令都从[样例](../examples.js)重新生成题目并读取已存回答，逐项比较后输出上表，无需 Ollama 或联网。`npm test` 也包含这两项检查。

```sh
node bench/summary.js
node bench/navigation.js
```

## 在本机重新推理

本轮使用 Ollama 0.40.15。同一任务的四个模型使用相同提示词和候选项，参数均为 `temperature=0`、`seed=42`、`num_predict=16`、`num_ctx=1024`。每题单独请求，按返回的 `total_duration` 换算并四舍五入至毫秒后求和。首次加载、缓存、硬件和分词方式会影响耗时与 token 数。复测时可先比对各文件的 `engine` 和 `digest`。

先在本机启动 Ollama，默认连接 `127.0.0.1:11434`，可用 `OLLAMA_PORT` 指定端口。首次拉取模型需要联网。**以下测试会覆盖对应的 JSON 记录**，要保留原结果可在仓库副本中运行。

```sh
ollama pull gemma3:1b
ollama pull llama3.2:1b
ollama pull qwen2.5:0.5b
ollama pull smollm2:360m
node bench/models.js gemma3:1b llama3.2:1b qwen2.5:0.5b smollm2:360m
node bench/extract.js gemma3:1b llama3.2:1b qwen2.5:0.5b smollm2:360m
node bench/navigation.js --live
node bench/summary.js
```

运行后分别检查 `bench/`、`bench/extract/` 和 `bench/navigation/` 的记录。结果只适用于给定样例、提示词和受限输出，无法据此判断模型对未见电路的故障诊断能力。
