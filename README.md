# SchematicTest · 给原理图写回归测试

[交互实验室](https://wuxiaomuer.github.io/SchematicTest/)　[双网表对照](https://wuxiaomuer.github.io/SchematicTest/stage.html)　[87 秒演示视频](https://wuxiaomuer.github.io/SchematicTest/watch.html)　[CI 记录与构建包](https://github.com/WuXiaoMuer/SchematicTest/actions/workflows/test.yml)　[接入指南](docs/usage.md)　[原始立项](PLAN.md)　[作品简述](docs/submission.md)

#嘉立创EDA AI生态热身赛

改版时少了一颗 C2，VBUS 仍连着电源芯片。怎样在下单前发现旁路电容从两只变成了一只？

SchematicTest 让硬件工程师把评审标准写成可重复执行的规则。读取嘉立创 EDA 专业版网表后，工具核对器件参数、封装、引脚与网络，给出失败原因、变更记录和图页位置。**放行依据是规则的计算结果。** 示例无需 EDA 账号、模型或 API Key。

![缺件报告中 C2 以虚线表示，VBUS.BYPASS 要求至少两只电容，实测一只](assets/lab.png)

## 先复现一次缺件

直接打开[在线实验室](https://wuxiaomuer.github.io/SchematicTest/)，或下载仓库后双击 `index.html`。首页默认选中「拆除 C2」。在失败列表搜索 `C2`，展开 `VBUS.BYPASS`，点「C2（基准）」回查 P1 的 (450, 740)。切到「恢复 C2」，原先失败的 6 条全部通过。

**为什么是一处差异、六条失败？** PCB 仍有 C2，原理图少了一个器件。这个变化同时破坏了旁路数量、与 U1 供电脚同网、器件存在、参数、封装和完整引脚表六个条件。打开[双网表对照](https://wuxiaomuer.github.io/SchematicTest/stage.html)，切换原理图与 PCB，观察 VBUS 的引脚成员。图中布局按位号排列，仅展示逻辑关系。

![原理图已移除 C2，独立导出的 PCB 网表仍有 C2](assets/review.png)

## 安装与运行

准备 Git 和 Node.js 22 或 24。在 Bash 或 PowerShell 7 中执行以下命令。示例只用 Node.js 内置模块，克隆后可以断网复现。也可解压源码包后从仓库根目录运行最后三条命令。

```sh
git clone https://github.com/WuXiaoMuer/SchematicTest.git
cd SchematicTest
npm test
npm run cases
npm run demo
```

- `npm test` 运行单板注错、CLI、MCP、离线图页、模板、扩展和自建对照测试，并核对已保存的十板结果及模型回答。全套十板重跑和模型重新推理另有命令。
- `npm run cases` 实际调用 CLI，检查每个故障返回 1、修复后返回 0，并写出 `out/cases/<案例>/review.html`、`review.sarif`、`snapshot.json`、`verdict.json`、`pcb.json` 和 `restored.json`。脚本本身在预期全部吻合时返回 0。
- `npm run demo` 用相同内核重建 `index.html` 与 `stage.html`，用浏览器打开即可。视频也可[下载 MP4](assets/demo.mp4)离线观看。

### 三个独立案例与预期结果

| 单独运行 | 改动 | 预期失败规则 | 当前版本重跑 / 183 | PCB 差异 | 恢复后 |
| --- | --- | --- | ---: | ---: | --- |
| `npm run cases -- missing` | 移除 C2 | `VBUS.BYPASS`、`USB.FEED` 和 C2 的 4 条锁定规则 | 6 | 1 | 6 条恢复 |
| `npm run cases -- bridge` | R2.1 从 CC2 接到 CC1 | `CC.ISOLATION`、`R2.pinmap` | 5 | 1 | 2 条恢复 |
| `npm run cases -- eco` | R1 从 5.1 kΩ 改为 51 kΩ，C1 从 C0805 改为 C0402 | `R1.value`、`C1.pkg` | 10 | 2 | 2 条恢复 |

基准板两份网表各通过 183 条规则，差异为 0。另有[两页 USB 示例](examples/pair.json)，执行 `npm run gate` 会先核对两份真实网表，再验收该示例的差分端点、功能组与预算等 7 条规则。

## 目标验收表

下表对照[立项书](PLAN.md)。功能、样本与限制分别列出，详细操作见[接入指南](docs/usage.md)。

| 立项目标 | 验证结果与证据 | 适用范围 |
| --- | --- | --- |
| 从工程生成可定位的 ESIR | [原理图采集](capture.txt)与 [PCB 采集](pcb.txt)在专业版 4.1.128 的呼吸灯板副本上独立执行。两端各 45 个位号、34 个非空网络、139 条引脚记录，130 条有网名。原理图有 10 个功能组。 | 画布网表提供连接，Source 提供位置与引脚几何。多原理图或多 PCB 须指定目标，重号与歧义会报错。 |
| 断言语言和至少 40 条模板 | [52 条模板](docs/templates.md)均通过原理图、PCB 两份输入，每条另有[故障及恢复测试](tests/library.js)。共 16 种操作，覆盖网络成员、旁路、差分端点、封装、功能组与 BOM 总价等。 | 引脚期望由设计者确认。未实现从任意 PDF 手册自动提取约束。预算需显式单价。 |
| 快照、影响面与回归 | [内核](core.js)记录变更、重跑项和失效、修复、新增、移除规则。[回归测试](tests/regression.js)覆盖旧位置回查、基准重算及增量与全量一致性。 | 千器件模拟改一个值，重跑 4/4000 条。仍需比较全图并保存证据，执行条数不代表提速比例。 |
| 无图形界面的图页复核 | [P1 图页及几何映射](examples/offline/)可离线生成网表并与 PCB 比对。图页经客户端格式校验，0 错误、0 警告，外部引用仅作提示。 | 需要首次绑定 Source 几何。限显式命名的单段水平或竖直导线。变换器件或出现不支持的拓扑时须重新采集。 |
| 扩展面板定位 | [扩展包及实测画布](extension/README.md)。共享定位函数在真实工程副本中选中 C2，回读图元 ID。模拟缺件时按旧坐标标记，不选中。 | 已验证打包面板和客户端定位接口，尚未实测安装后的菜单联动。 |
| SDK、CLI、MCP 和提交检查 | [本地 npm 包](package.json)提供 `st`、`st-mcp` 和 JS 模块。[复合 Action](action.yml)生成 HTML、JSON、SARIF。[CI](.github/workflows/test.yml)覆盖 Node.js 22 和 24。 | 包名为 `schematictest-core`，可用 `npm pack` 本地安装。未发布到 npm 注册表。MCP 使用独立 stdio 进程。 |
| 10 个工程、2 组对照、120 个缺陷 | [十板方法与各板耗时](bench/corpus.md)和[逐项结果](bench/fixtures/observations.tsv)。五类各 24 个固定变更，120/120 命中，120 个位置与 ID 对照无误报。另有跨页 D+ 和电源回流[自建对照](bench/controls.js)。 | 从公开仓库固定版本抽取原理图属性与 PCB 焊盘网络，程序在内存副本注错。未在编辑器手工修改十块板，不能外推到未知缺陷。 |
| 四个模型同题实测 | [逐题答案、版本、Token、耗时和复测命令](bench/README.md)。分类各 1/4，首条失败规则提取仅 Hugging Face SmolLM2 360M 达到 4/4，位号提取最高 6/8。 | 三项独立计分。仅 SmolLM2 通过本组受限规则提取测试。页面回放已保存的结果。 |

## 用在自己的工程

先在已核准的工程上执行 `node st.js init sch.json > rules.json`，复核位号和参数，再从[模板库](docs/templates.md)选择符合设计的约束。提交前用 `assert`、`regress` 或 `compare` 获取退出码。需要追溯缺件位置时，请保留带 Source 坐标的基准快照。

[采集与离线命令](docs/usage.md)　[扩展安装与回查](extension/README.md)　[十板重新运行](bench/corpus.md)　[模型重新推理](bench/README.md)

工具只检查写入规则或纳入比较的逻辑条件。布局、真实走线、等长、阻抗、器件选型及实物性能仍需独立验证。
