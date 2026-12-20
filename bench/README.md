# 本地模型复测

模型只读取确定性断言的失败列表，尝试把它归到 PASS、MISSING、SHORT、BOM 之一。输入由 examples.js 和 core.js 在同一次运行中生成。模型不会接收工程文件、提交改动或更改门禁。四个标签的枚举由 Ollama 结构化输出约束，正确性由脚本独立比较。该小样本只测试接口兼容与报告分类，不代表模型的电路设计能力。

要求 Ollama 在本机 127.0.0.1:11434 运行，先按模型名称执行 ollama pull。运行示例：

```sh
node bench/models.js qwen2.5:0.5b llama3.2:1b gemma3:1b smollm2:360m
```

基准任务按顺序为 clean → PASS、missing → MISSING、bridge → SHORT、eco → BOM。记录文件包含实际提示词、模型摘要、引擎版本、答案、预期、输入输出 token 数和总耗时。每次推理独立请求，首轮可能包含加载耗时，硬件和缓存均会影响延迟。
