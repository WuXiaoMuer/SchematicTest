# 设计意图模板库

52 条默认规则逐项对应呼吸灯板的设计选择。原理图网表与 PCB 网表都能独立通过。模板适合复用一组经设计者确认的连接或参数，自动锁定所有器件可另用 `node st.js init <网表>`。不要直接用本板的位号和电压网络名验收其他工程。

## 三步验收示例板

在仓库根目录执行，要求 Node.js 22 或更高版本。

```sh
node st.js templates > intent.json
node st.js assert examples/board.net intent.json
node st.js assert examples/pcb.json intent.json
```

两个断言命令均应输出 `failed: 0` 和 `executed: 52`。再执行以下命令，第二条预期返回 1，失败项为 `USB.CC1.PATH` 与 `USB.CC2.PATH`。前者增加 R2.1，后者丢失 R2.1。

```sh
node st.js demo bridge > changed.json
node st.js assert changed.json intent.json
```

## 按需选择和移植

把下面的数组保存成 UTF-8 的 `selections.json`。第一项保留原模板，第二项复用电阻值比较来约束另一个器件，第三项把旁路检查改到保护电路的电源和回流网络，第四项明确两个预期端点。

```json
[
  "USB.CC1.BIAS",
  {"template":"USB.CC1.BIAS","id":"TIMER.FAST.R","ref":"R12","want":"10k"},
  {"template":"USB.BYPASS","id":"PROTECT.CAPS","net":"VDDW","ground":"B-","want":1},
  {"template":"USB.CC1.PATH","id":"PROTECT.SENSE","net":"CS","want":["U2.2","R7.1"]}
]
```

```sh
node st.js templates selections.json > selected.json
node st.js assert examples/board.net selected.json
```

预期 4 条通过。移植时编辑 `selections.json`，重新生成规则，再用自己的网表运行 `assert`。在本地 JavaScript 中可用 `import { templates } from "./library.js"`，调用 `templates()` 或传入同样的数组。

- 选择项可以是模板 ID 字符串，也可以是含 `template` 的对象。输出顺序和选择顺序一致。默认沿用模板 ID，复用同一模板时用 `id` 区分。
- 仅可覆写所选规则中已有的字段，操作符 `op` 固定。对象中未提供的字段保留默认值。空数组、未知模板、重复 ID、拼错字段和错误参数类型会导致 CLI 返回 2。
- `value`、`pkg` 比较 `ref` 对应的字符串 `want`，区分大小写和单位写法。`pin` 比较 `ref`、`pin` 对应的网名与 `want`。`connected` 要求引脚存在，再按布尔值 `want` 判断是否有网名。
- `same` 和 `separate` 比较 `ref`、`pin` 与 `other`、`second` 两端。都要有网名，分别要求相同或不同。`members` 检查 `net` 的全部端点，`want` 是无重复的“位号.引脚”数组，允许顺序变化。增减端点均视为失败。
- `caps` 数出同时连接 `net` 与 `ground`、位号以 C 和数字开头的器件，要求至少 `want` 个。计数不检查容值、极性或物理距离。

## 默认规则逐项说明

“仅”表示精确端点集合。所有检查都依据网表，无法据此断定充电安全性、保护动作、波形、频率、LED 亮度或 PCB 工艺合格。

### Type-C 供电

| 模板 ID | 默认检查 |
| --- | --- |
| `USB.CC1.BIAS` | CC1 下拉 R1 为 5.1k |
| `USB.CC2.BIAS` | CC2 下拉 R2 为 5.1k |
| `USB.CC1.PATH` | CC1 仅接 J1.A5、R1.1 |
| `USB.CC2.PATH` | CC2 仅接 J1.B5、R2.1 |
| `USB.CC1.RETURN` | R1.2 接 GND |
| `USB.CC2.RETURN` | R2.2 接 GND |
| `USB.REVERSIBLE` | J1.A4B9 和 J1.B4A9 两组电源端同网 |
| `USB.CELL.ISOLATION` | J1.A4B9 与电池正端 J2.1 不同网 |
| `USB.BYPASS` | VBUS 对 GND 至少两只电容 |
| `USB.BULK.PACKAGE` | 输入电容 C1 使用 C0805 |

### 充电与状态指示

| 模板 ID | 默认检查 |
| --- | --- |
| `CHG.INPUT` | U1.4 接 VBUS |
| `CHG.ENABLE` | U1.8 使能端与 U1.4 同网 |
| `CHG.PROGRAM` | PROG 仅接 U1.2、R3.2 |
| `CHG.SETPOINT` | 设定电阻 R3 为 2.4k |
| `CHG.PAD` | U1.9 接 GND |
| `CHG.ACTIVE` | CHRG 仅接 U1.7、D1.2 |
| `CHG.STANDBY` | STDBY 仅接 U1.6、D2.1 |

### 电池保护与开关

| 模板 ID | 默认检查 |
| --- | --- |
| `CELL.POSITIVE` | VBAT 仅接 J2.1、R6.2、SW1.2、U1.5、C4.1 |
| `CELL.SWITCH` | SW1.1 与 SW1.2 不同网 |
| `CELL.RETURN.ISOLATION` | 电池负端 J2.2 与 Q1.6 不同网 |
| `CELL.NEGATIVE` | B- 仅接 C3.2、J2.2、Q1.2、Q1.3、U2.6 |
| `CELL.GATE1` | G1 仅接 Q1.4、U2.1 |
| `CELL.GATE2` | G2 仅接 Q1.5、U2.3 |
| `CELL.SENSE` | CS 仅接 R7.1、U2.2 |
| `CELL.FILTER` | VDDW 仅接 R6.1、C3.1、U2.5 |
| `CELL.BYPASS` | VDDW 对 B- 至少一只电容 |
| `CELL.SWITCH.OUT` | 开关输出 SW1.1 接 VDD |
| `CELL.MIDPOINT` | DMID 仅接 Q1.1、Q1.8 |
| `CELL.SPARE` | SW1.3 存在且未接网 |

### 双定时器

| 模板 ID | 默认检查 |
| --- | --- |
| `TIMER.SUPPLY` | U3.14 接 VDD |
| `TIMER.SLOW.RESET` | U3.4 与 U3.14 同网 |
| `TIMER.FAST.RESET` | U3.10 与 U3.14 同网 |
| `TIMER.SLOW.DISCHARGE` | 慢速放电节点 N1 仅接 R8.2、R9.1、U3.1 |
| `TIMER.SLOW.RC` | 慢速定时节点 N2 仅接 R9.2、C5.1、U3.2、U3.6 |
| `TIMER.ENVELOPE` | TRI 仅接 R10.2、C6.1、R20.1 |
| `TIMER.FAST.RC` | 快速定时节点 N3 仅接 R13.2、C7.1、U3.8、U3.12 |
| `TIMER.FAST.DISCHARGE` | 快速放电节点 N4 仅接 R12.2、R13.1、U3.13 |
| `TIMER.CONTROL` | 控制端 N5 仅接 U3.3、C9.1 |
| `TIMER.SLOW.OUT` | SLOW 仅接 U3.5、R10.1 |

### 缓冲与控制电压

| 模板 ID | 默认检查 |
| --- | --- |
| `BUF.INPUT` | 分压节点 INP 仅接 R20.2、R21.1、U4.3 |
| `BUF.FEEDBACK` | 反馈节点 BUF 仅接 U4.1、U4.4、R11.1 |
| `BUF.OUT` | 控制电压节点 CV 仅接 R11.2、U3.11 |
| `BUF.SUPPLY` | U4.5 接 VDD |
| `BUF.DIVIDER.RETURN` | R21.2 接 GND |
| `BUF.ENVELOPE.RETURN` | C6.2 接 GND |

### LED 驱动

| 模板 ID | 默认检查 |
| --- | --- |
| `DRIVE.PWM` | PWM 仅接 U3.9、R14.1 |
| `DRIVE.GATE` | GATE 仅接 Q2.1、R14.2、R15.1 |
| `DRIVE.PULLDOWN` | 栅极下拉电阻 R15 为 100k |
| `DRIVE.PULLDOWN.RETURN` | R15.2 接 GND |
| `DRIVE.SOURCE` | Q2.2 接 GND |
| `DRIVE.SINK` | LEDK 仅接 D3.2、D4.2、D5.2、D6.2、Q2.3 |
| `DRIVE.BYPASS` | VDD 对 GND 至少一只电容 |

运行 `node tests/library.js` 可核对双网表、每条规则的故障与恢复、三组典型案例、参数覆写及错误输入。
