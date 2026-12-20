1. 场景与痛点

AI 正在接管硬件设计的“生成”环节，但“验证”环节仍靠人眼。一次打样加调试两到四周，一个漏掉的去耦电容、一根断开的跨页网络，就能让整批板报废。现状是：DRC 只认几何与电气语法，不认设计意图；人眼评审在千器件级工程上不可靠；改版时“改了 A 会连带影响什么”没人算得清。结果就是生成侧越自动，验证侧越成为瓶颈。目前没有任何工具能对 .eprj3 工程做可重复、可回归、可门禁的自动化验收。

2. 核心功能

（a）电气语义中间表示 ESIR：经 Source API 读取网络、器件、引脚、参数、功能组与跨页连接，编译为带来源定位（页码 / 坐标 / 图元 ID）的稳定图，屏蔽 UUID 与坐标噪声。 （b）断言 DSL：声明式写“应该成立的事实”，例如 expect(net('VBUS')).toHaveDecoupling(>=2)、expect('U1').pinsMatchDatasheet()、expect(bom).unitCostBelow(x)、expect(net('USB_DP')).toBeDiffPairWith('USB_DN')。 （c）快照与回归：baseline 序列化，改版后自动重跑，输出破坏 / 新增 / 修复三类，每条附证据定位。 （d）影响面分析：从变更集反推受影响的网络与断言子集，只跑相关断言，千器件工程把全量跑从分钟级压到秒级。 （e）门禁与 AI 验收：SARIF + GitHub Action + MCP 工具；对 Agent 生成或改版的工程直接给出“通过 / 不通过 + 证据链”，把幻觉挡在打样之前。

差异点：不是又一个 DRC，也不是又一个生成器，而是硬件工程的测试层。判定完全确定，模型可替换，结论不漂移。

3. EDA 接入方案

统一内核 + 三形态。读取走 Source API（SCH_SourcePrimitiveComponent / Wire / Attribute、SCH_SourcePin.getGeometry 取引脚几何，绝不自行计算坐标），写入前后分别以 waitForPersistReady（落盘）与 waitForAllDocsConsistent（读模型刷新）为屏障，不直接改盘上 .eprj3，规避编辑器双向同步竞态。执行通道为 lceda-pro invoke --code-file（大段代码走文件，避开约 32 KB 命令行长度限制），会话由 open --headless 建立。CI 场景离线运行于已落盘的 .esch2 快照，不需要 GUI。MCP 侧复用 lceda-pro --mcp stdio，把 esir / assert / regress / impact 暴露为标准工具。

4. 预期交付与验证

交付：@schematicTest/core（npm）、st CLI（init / assert / snapshot / regress / impact / report）、.eext 结果面板（点击跳转高亮图元）、GitHub Action 模板、40 条以上断言模板库。 验证：取嘉立创开源平台 10 个真实工程 + 2 个自建对照工程，注入 120 个人工种子缺陷（删器件、改参数、换封装、网络合并 / 拆分、跨页断连五类），统计精确率、召回率与单工程耗时；再做同一任务集在 4 家以上模型上的横向实测，输出准确率、Token、延迟对照表。仓库含 3 个可一键复现案例。