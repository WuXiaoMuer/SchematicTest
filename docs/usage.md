# 从工程采集到提交检查

下列命令在 SchematicTest 仓库根目录运行，使用 Node.js 22 或 24。示例中的重定向适用于 Bash、PowerShell 7。重跑时会覆盖同名输出文件，建议使用独立工作目录或仓库副本。无需联网即可运行仓库样例。

## 1. 选择输入

| 手头的数据 | 做法 |
| --- | --- |
| 有专业版导出的 JLCEDA JSON 网表 | 直接将文件名交给 `st.js`。没有坐标也可检查电气条件。 |
| 需要回查图页、功能组和引脚几何 | 在专业版桌面客户端运行下文的采集脚本。 |
| 需要在没有 EDA 的 CI 上复核图页 | 先在本机绑定一次已保存的原理图，再使用 `offline` 命令。 |
| 已有 ESIR 对象 | 直接使用含 `parts` 的 JSON，例如[两页 USB 图](../examples/pair.json)。 |
| 只想在浏览器核对 | 打开 `index.html`，选「导入网表」。可读取独立规则，或从单独的基准网表锁定规则。只有浏览器导入框支持直接用快照代替待测网表。 |

ESIR 以位号索引器件，`pins` 的键为引脚号，值为网名。显式空字符串表示未接。缺失引脚与未接引脚分开处理。位号不能重复，引脚号不可含点。来源坐标和图元 ID 可更新，不会单独触发电气失败。网络按完整字符串比较，跨页同名局部网络须先按工程语义区分。

### 读取工程副本

实测版本为嘉立创 EDA 专业版 4.1.128。先保存工程，复制完整工程目录，在副本上建立独立隐藏会话。将路径替换为本机绝对路径，`SESSION` 替换为 open 返回的 `value.sessionId`。脚本通过编辑器打开文档，读取计算网表与 Source 信息，不写入设计。

```sh
lceda-pro doctor
lceda-pro open --headless true --path "D:/copy/board.eprj3"
lceda-pro invoke --session SESSION --timeout 180000 --code-file capture.txt > sch.json
lceda-pro invoke --session SESSION --timeout 180000 --code-file pcb.txt > layout.json
lceda-pro session close --session SESSION --destroy
node st.js esir sch.json > graph.json
node st.js compare sch.json layout.json
```

- 请只关闭本次自行创建的隐藏会话。打开多原理图或多 PCB 工程时需指定精确名称，例如在对应 invoke 命令重定向之前加 `--args '{"schematic":"Schematic1"}'` 或 `--args '{"pcb":"PCB1"}'`。
- Windows 图形客户端有时无法通过管道捕获输出。可用 PowerShell 7 执行 `Start-Process -FilePath lceda-pro -ArgumentList 'invoke','--session','SESSION','--timeout','180000','--code-file','capture.txt' -Wait -WindowStyle Hidden -RedirectStandardOutput sch.json`。先确认文件内 `ok` 为 true。若要采集 PCB，替换脚本名和输出文件名。
- `capture.txt` 等待文档就绪并调用 `waitForAllDocsConsistent`，以画布网表为连接依据。Source API 按图页补齐功能组、位置、图元 ID、引脚端点。存在重号或几何与网表引脚不完整时停止。采集前若由其他工具修改工程，请等待其保存和同步完成。
- `compare` 对两侧位号与引脚取并集，核对新增、删除、参数、封装与逐脚网名。价格、功能组和来源字段不参加此项比较。需要排除只装在一侧的器件时，请先人工确认范围。原始导出可能含工程与供应商信息，发布前检查内容。

### 离线复核

以下命令可直接使用仓库样板。预期读到 45 个位号、全部 183 条样板规则通过、PCB 差异为 0。

```sh
node st.js inventory examples/offline/P1.esch2 > inventory.json
node st.js offline examples/offline/geometry.json examples/offline/P1.esch2 > from-page.json
node st.js init > rules.json
node st.js assert from-page.json rules.json
node st.js compare from-page.json examples/pcb.json
```

自己的项目先执行 `node st.js bind sch.json P1.esch2 P2.esch2 > geometry.json`，列出该原理图的全部图页。绑定会用同一份图页重建网表，与编辑器输出逐项比对，出现差异就拒绝生成。后续运行 `node st.js offline geometry.json P1.esch2 P2.esch2 > current.json`。

- `inventory` 仅列出位号与属性。读取器按图页解析记录，应用删除记录，忽略内嵌符号库中的同名图元。
- `offline` 只接受带显式 NET 属性的单段水平或竖直导线，使用经 Source 确认的端点。多段、异网交叉、引脚落在线段内部、缺失图页、未知图元等情况会被拒绝。新增或移动器件、旋转镜像、替换符号或封装等变更后，请重新采集并绑定。
- 该路径支持已绑定器件的删减、显式 Value 和可识别网名变更。功能组与价格沿用绑定数据，不会从图纸重新推导。库、功能组或价格有改动时应重新采集。不要在新设计上复用旧映射。
- 仓库的 P1 保留真实工程的有效图页记录，去掉账号、编辑历史、内嵌库和无关物料字段，补充默认画布。专业版 4.1.128 执行 `lceda-pro format validate --file examples/offline/P1.esch2` 得到 0 错误、0 警告、136 条外部引用提示。该文件用于离线测试，单页不含可独立打开的完整工程与库。

## 2. 固定基准与设计意图

`node st.js init` 固定输出呼吸灯板的 183 条演示规则，包含 3 条业务规则和每器件 4 条锁定规则。演示规则不会单独拦截与其无关的新增器件。**自己的工程请用带参数的 init**，例如 `node st.js init sch.json > my-rules.json`。它还会锁定完整位号表，样板共 181 条。自动锁定只能发现与基准的差异，基准本身的错误需要设计者识别。

用 `node st.js templates` 列出 52 条设计意图模板。按[模板使用说明](templates.md)选择、调整后，把经确认的条目加入规则数组。规则 ID 要唯一。程序会拒绝未知操作、拼错的字段及不合法的阈值。以下四条可单独保存成规则文件。

```json
[
  {"id":"VBUS.BYPASS","op":"caps","net":"VBUS","ground":"GND","want":2},
  {"id":"CC.ISOLATION","op":"separate","ref":"R1","pin":"1","other":"R2","second":"1"},
  {"id":"U1.SUPPLY","op":"pin","ref":"U1","pin":"4","want":"VBUS"},
  {"id":"C1.SIZE","op":"pkg","ref":"C1","want":"C0805"}
]
```

| 操作 | 判定方式 |
| --- | --- |
| `exists`、`value`、`pkg` | 存在性、参数或封装精确匹配。后两者的 null 表示器件存在但未提供该字段。 |
| `pin`、`pinmap`、`connected` | 指定引脚网名、整张引脚表、是否已接入具名网络。缺失的引脚不能当作未接引脚。 |
| `same`、`separate` | 两脚都须接入非空网络，再比较网名是否相同或不同。 |
| `caps` | 统计指定电源与回流网上位号以 C 和数字开头的器件，数量至少为 want。不能代替实际容值、布局与回流检查。 |
| `members`、`fanout`、`maxFanout` | 精确端点集合、最少引脚数、非空网络最大引脚数。 |
| `group`、`roster` | 核对功能组或全板位号集合。 |
| `diffPair` | 正负网络的端点集合必须分别与期望一致，见[规则示例](../examples/pair-rules.json)。不检查走线。 |
| `budget` | 对所有器件显式给定的非负数值 cost 求和，与上限比较。价格缺失即失败，币种和采购口径应预先统一。 |

## 3. 生成可复核的报告

```sh
node st.js init > rules.json
node st.js snapshot examples/board.net rules.json > base.json
node st.js demo missing > missing.json
node st.js impact missing.json rules.json base.json
node st.js report missing.json rules.json base.json > review.html
node st.js sarif missing.json rules.json base.json > review.sarif
node st.js snapshot missing.json rules.json base.json > broken.json
node st.js regress missing.json rules.json base.json
```

最后一条预期返回 1，报告 6 条失败。用浏览器打开 `review.html`，或将 `broken.json` 载入[扩展面板](../extension/README.md)。再运行 `node st.js regress examples/board.net rules.json broken.json`，应得到 6 条 fixed 且返回 0。

| 输出字段 | 如何读 |
| --- | --- |
| `changes` / `changed` | 前后值及受影响的器件、网络和分组。 |
| `executed` | 本次待测版本重算的规则。快照和 impact 给出 ID 数组，门禁摘要给出数量。从外部读取的基准会先独立重算。 |
| `broken` / `fixed` | 同一规则 ID 从通过变失败，或从失败恢复通过。 |
| `added` / `removed` | 新增或移除的规则 ID。移除规则不计为修复，也不会自动阻断。评审时应核对规则变更。 |
| `prior` | 已经删除的器件在基准中的位置，配合当前的 evidence 使用。 |
| `failed` | 当前所有失败数，包含基准中已经失败的检查。 |

门禁用 `assert`、`regress` 或 `compare`，通过返回 0，失败或差异返回 1，读取和配置异常返回 2。生成报告、影响面、快照或 SARIF 成功只说明文件可生成。CI 应使用经审核的规则和基准。

## 4. 接入 GitHub Actions、JS 或 MCP

当前仓库在 [CI](../.github/workflows/test.yml) 中用 `uses: ./` 测试根目录的 [Action](../action.yml)。下例供其他仓库使用，准备好 Git、Bash、Node.js 22+ 和相应设计文件。正式项目可把 main 换成审核过的提交 SHA。

```yaml
name: 电气回归
on: [push, pull_request]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - uses: WuXiaoMuer/SchematicTest@main
        with:
          netlist: design/current.json
          rules: design/rules.json
          baseline: design/base.json
          output: st-review
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: electrical-review
          path: st-review/
```

不传 baseline 时执行 assert。构建本地包可运行 `npm pack`，然后在使用方项目执行 `npm install /path/to/schematictest-core-0.2.0.tgz`。可通过 `npx --no-install st --help` 查看命令，或在 ES 模块中直接调用。

```js
import { normalize, run, lock } from "schematictest-core";
import { readFileSync } from "node:fs";
const read = name => normalize(JSON.parse(readFileSync(name, "utf8")));
const base = read("approved.json");
const rules = lock(base);
const result = run(read("current.json"), rules, run(base, rules));
console.log(result.broken, result.failed);
process.exitCode = result.failed ? 1 : 0;
```

MCP 主机可配置命令 `node` 和参数数组 `["D:/SchematicTest/mcp.js"]`，将路径改为本机位置。也可使用已安装的 `st-mcp`。该 stdio 进程接受逐行 JSON-RPC。工具参数为 JSON 对象，不读入客户端传来的路径。

| 工具 | 入参 | 结果 |
| --- | --- | --- |
| `esir` | input | 标准化图 |
| `assert` | input、rules | 可用作基准的完整快照 |
| `regress` | input、rules、baseline | 含证据的回归快照 |
| `impact` | input、rules、baseline | 变化、重跑项、新增与移除的规则 |

MCP 响应的 `content[0].text` 是 JSON 字符串。调用方应解析并检查 failed。协议调用成功不代表设计通过。可运行 `node bench/controls.js` 验证 stdio 交互。

## 5. 复核页面和演示素材

`npm test` 和 `npm run cases` 不需要浏览器。可选的 `python tests/browser.py` 验证基准搜索、章节跳转和 MP4 播放，需要 Python、Playwright 和能播放 H.264 的浏览器。Windows 默认使用 Edge，其他系统可设置 `ST_BROWSER` 选择已安装的浏览器通道。先运行 `npm run demo` 再运行 `python tools/record.py` 可用浏览器交互截图、CLI 实际输出和已保存的 EDA 画布重制带字幕的 MP4。录制需要 FFmpeg 或 imageio-ffmpeg，会重写演示视频及封面。
