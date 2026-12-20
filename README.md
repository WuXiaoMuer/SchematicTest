![SchematicTest](assets/cover.png)

# SchematicTest · 给原理图写回归测试

#嘉立创EDA AI生态热身赛

[双网表自动演示](https://wuxiaomuer.github.io/SchematicTest/stage.html)　·　[一分钟演示](https://wuxiaomuer.github.io/SchematicTest/watch.html)　·　[打开交互实验室](https://wuxiaomuer.github.io/SchematicTest/)　·　[CI 记录](https://github.com/WuXiaoMuer/SchematicTest/actions)　·　[原始立项](PLAN.md)　·　[模型实测](bench/README.md)　·　[十板复测](bench/corpus.md)

改版时删掉了 C2。其余器件仍然接在 VBUS 上，怎样让流水线知道这次改动破坏了设计意图？

SchematicTest 从嘉立创 EDA 专业版读出网表，按照设计者写下的约束逐项验收。示例规定 VBUS 对地至少有两只电容。移除 C2 后，这条规则得到 1，连同连接关系和器件锁定规则共 6 条失败。报告保留基准位置 P1 (450, 740)，便于回查。网络流线只示意逻辑连接。

## 原理图改了，板子跟上了吗？

![C2 变更与模型判定](assets/review.png)

打开 stage.html，点击自动演示。左侧固定为独立导出的 PCB 网表，金色引脚属于所选网络，橙框标出差异。右侧将原理图变更和基准 PCB 并排显示。四个固定案例分别产生 0、1、1、2 处差异。基准 PCB 单独通过 183 条断言。布局按位号生成，不用于判断物理走线、阻抗或可制造性。

四个小模型各自只答对 1/4 道报告分类题。拆除 C2 时，Qwen 给出 PASS，但规则能指出缺失的器件、网络和原图位置。模型可辅助解释，放行始终依据规则。完整数据见 bench 目录。

## 五分钟复现

需要 Node.js 22 或 24、Git。无运行时依赖，无需 API Key、EDA 账号或联网模型。示例使用 Bash 或 PowerShell 7。运行命令时保持仓库根目录为当前目录。

```sh
git clone https://github.com/WuXiaoMuer/SchematicTest.git
cd SchematicTest
npm test
npm run demo
```

用浏览器打开生成的 `index.html`。点击顶部场景，选择网络、器件和失败条目。每组结果均通过核心模块计算，静态页可离线使用。也可在仓库中运行 `npm link` 后用 `st` 替代 `node st.js`。

| 操作 | 预期 | 重跑 / 183 |
| --- | --- | ---: |
| 基准板 | PASS，45 个位号，34 个非空网络 | 183 |
| 拆除 C2 | BLOCK，旁路数量、连接及器件锁定共 6 条失败 | 6 |
| 合并 CC | BLOCK，R2.1 改到 CC1，隔离和映射失败 | 5 |
| 替换物料 | BLOCK，C1 封装和 R1 阻值各失败一次 | 10 |
| 恢复基准 | PASS，对缺件版本显示 6 条修复 | 6 |

### 命令行验收

```sh
node st.js init > rules.json
node st.js snapshot examples/board.net rules.json > base.json
node st.js assert examples/pcb.json rules.json
node st.js demo missing > fault.json
node st.js impact fault.json rules.json base.json
node st.js regress fault.json rules.json base.json
node st.js report fault.json rules.json base.json > report.html
node st.js sarif fault.json rules.json base.json > result.sarif
node st.js snapshot fault.json rules.json > broken.json
node st.js regress examples/board.net rules.json broken.json
```

第六条命令预期返回 1。替换 `missing` 为 `bridge` 或 `eco` 可分别生成其余两组故障。assert 和 regress 返回 0 表示通过，1 表示断言失败，2 表示读取或配置错误。snapshot、report、impact 和 sarif 负责产出数据，CI 门禁必须执行 assert 或 regress。只使用受信任的基准快照和规则，勿从待审 PR 直接接受预制通过结果。

## 接入自己的设计

已实测嘉立创 EDA 专业版 4.1.128，单原理图、单 PCB。先保存工程。下列脚本只打开文档、等待一致性并读取数据，不向设计写入内容。将 SESSION 替换为 open 返回的会话 ID，路径换成实际绝对路径。

```sh
lceda-pro open --headless true --path "D:/project/board.eprj3"
lceda-pro invoke --session SESSION --code-file "D:/SchematicTest/capture.txt" > sch.json
lceda-pro invoke --session SESSION --code-file "D:/SchematicTest/pcb.txt" > layout.json
node st.js esir sch.json > graph.json
node st.js init sch.json > my-rules.json
node st.js assert layout.json my-rules.json
```

若 Windows 重定向输出为空，使用 PowerShell 的 Start-Process、-Wait 和 -RedirectStandardOutput 等待客户端写完文件。也可直接给 CLI 传入专业版导出的 JLCEDA JSON 网表。导出文件没有 Source 坐标时，界面使用网格排列。多原理图工程默认选择首张图页所在原理图，请核实目标范围。禁止把未复核的自动生成规则当作设计依据。

**读入方式**　capture.txt 从画布网表拿到连接关系，用 SourcePrimitiveComponent.get 按位号补充图页、坐标和图元 ID，不用坐标猜测引脚。ESIR 以位号、引脚号及网络名表示连接，忽略图元 ID 和移动，网名变更仍会触发检查。离线 `node st.js inventory P1.esch2 P2.esch2` 仅提取专业版 JSON 双竖线格式图页的位号和属性，不从裸线段推断网络。

**规则库**　不带参数的 init 输出样板 183 条实例，含 45 组存在性、参数、封装、引脚映射及 3 条业务规则。带网表的 init 生成每器件四项锁定规则。自行审核并补充功能约束。以下数组可独立保存为规则文件。

```json
[
  {"id":"VBUS.BYPASS","op":"caps","net":"VBUS","ground":"GND","want":2},
  {"id":"CC.ISOLATION","op":"separate","ref":"R1","pin":"1","other":"R2","second":"1"},
  {"id":"U1.SUPPLY","op":"pin","ref":"U1","pin":"4","want":"VBUS"},
  {"id":"C1.SIZE","op":"pkg","ref":"C1","want":"C0805"}
]
```

支持 exists、value、pkg、pin、pinmap、same、separate、caps、fanout、budget。caps 按 C 加数字的位号及电源与地连接计数，不判断实际容值或 PCB 距离。fanout 数引脚。budget 汇总各器件显式数字 cost，缺失价格时失败。pinmap 与人工审核过的引脚表精确比对，不自动读取手册。separate 只检查两个已连接引脚网名不同，不能证明差分阻抗或等长达标。

## 目标验收表

| 目标 | 验收证据与当前边界 |
| --- | --- |
| 真实工程和 PCB | examples/board.net 与 examples/pcb.json 来自同一呼吸灯板的两次独立导出，仅保留必要字段。两边均为 45 个位号、34 个网络，板端通过 183 条约束。检查不覆盖额外器件、几何走线、DRC 或实物可靠性。 |
| 增量与回归 | core.js 比较语义字段并合并新旧网络依赖。新规则及修改过的规则重算，输出 broken、added、fixed，分别指由通过变失败、新增规则及恢复。全局预算每次重算。 |
| 规模与误报 | test.js 在一块板上执行 120 次程序化变更，删除、参数、封装、改网、断网各 24 次，检出 120 次。120 次仅改 ID 的对照误报 0。按样例计精确率和召回率均为 100%，含严格基准锁定，不能外推到其他工程。 |
| 独立对照 | bench/controls.js 含跨页 D+ 断连和 3V3 旁路失地两个自建逻辑样例。额外生成千器件、4000 条约束，单处改值重跑 4 条，打印 21 次中位耗时。仍需遍历全图，耗时依机器而异。 |
| 开发接口 | 本地 npm 包导出 esir、index、run。node mcp.js 提供 stdio JSON-RPC 工具 esir、assert、regress、impact，传入 input 网表、rules 及可选 baseline 快照。独立运行，无需连接模型。 |
| 评审界面 | HTML 报告已验证。extension/SchematicTest.eext 是实验性快照面板，可用 python extension/build.py 重打包。载入 broken.json 请求按位号交叉选择。尚未完成安装后可视高亮验收。 |
| 交付与范围 | 已提供 GitHub Actions、SARIF、交互报告和模型评测脚本。未发布 npm 注册表包，十个公开工程采用 PCB 焊盘自动注错，未完成原理图人工注错、通用手册解析及完整离线拓扑恢复。 |

## 复核建议

先确认设计意图，再固定规则和基准。评审时检查具体差异，特别留意同名局部网络、缺失引脚、空值以及多单元器件。规则通过仅表示已定义的条件成立。

