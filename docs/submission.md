# SchematicTest · 工具生态赛道

**作品简述**

SchematicTest 给嘉立创 EDA 原理图改版做回归测试。它从专业版读取器件、网络与引脚位置，按设计者确认的规则检查改动，并与 PCB 网表双向比对。呼吸灯板案例删掉 C2 后，6 条断言失败，报告保留原图位置。恢复后 6 条重新通过。仓库提供 52 条设计意图模板、CLI、MCP、扩展面板、GitHub Action 和离线交互演示。十个公开工程的内存副本中，120 个固定缺陷全部触发预期规则，120 个位置和 ID 对照无误报。模型仅辅助阅读报告，放行依据是电气断言。

**复核入口**

- [公开源码与目标验收表](https://github.com/WuXiaoMuer/SchematicTest)
- [演示视频](https://wuxiaomuer.github.io/SchematicTest/watch.html) 全长 87 秒，中文字幕。00:19 复现缺件，00:32 回查画布，00:51 恢复，00:57 核对 PCB，01:04 查看 CI，01:11 查看验证范围。
- [交互实验室](https://wuxiaomuer.github.io/SchematicTest/)与[双网表对照](https://wuxiaomuer.github.io/SchematicTest/stage.html)
- [模型验证记录](../bench/README.md)中，Hugging Face 的 SmolLM2 360M 在受限首条失败规则提取任务答对 4/4，报告分类 1/4，位号提取 4/8。后两项未通过全对标准。
- 从仓库根目录执行 `npm test`、`npm run cases` 和 `npm run demo`。案例输出在 `out/cases/`。

[验收表](../README.md)列出已验证的功能和限制。测试未覆盖实物电气性能和安装扩展后的菜单操作。

#嘉立创EDA AI生态热身赛
