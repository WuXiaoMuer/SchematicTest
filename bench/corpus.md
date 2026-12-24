# 十个公开工程与两组自建对照

## 固定种子复测

对十个工程分别抽取原理图属性和 PCB 焊盘网络，匹配 755 个位号。24 个跨页断连样本来自其中 3 个工程。按[固定清单](fixtures/seeds.json)逐项注入 120 个缺陷，另做 120 次仅改变图元 ID 和 X 坐标的对照。每次都从干净副本开始。样本来自作者公开仓库中关联开源广场的版本，具体页面与提交见下表和[工程清单](corpus.json)。未核实平台在线版本与这些提交完全相同。

**复现方法**　用 Node.js 22+、Python 3.10+ 和 Git，从仓库根目录运行以下命令。若 Python 可执行文件不叫 `python`，可通过环境变量 `PYTHON` 指定路径。

```sh
node bench/seed-test.js
python bench/test_schematic.py
node bench/controls.js
node bench/seeds.js
node bench/seeds.js --offline
```

前三条可在没有工程缓存时离线运行，分别核对 120 行记录与小型注错用例、两种工程格式的解析和两组独立逻辑对照。第四条按提交获取缺少的工程包并核对 SHA-256。最后一条仅从 `out/` 读取已验证的包，缺包即报错。两条完整复测命令都会生成 `out/seeds.json` 和 `out/seeds.tsv`，将 TSV 与[本次结果](fixtures/observations.tsv)逐行比较，出现差异时返回非零退出码。JSON 另含定位、单板耗时、重跑及修复规则。计时不参与一致性比较。

**数据边界**　[读取器](schematic.py)选择首个 PCB 所属的板及对应原理图。位号、页面、图元 ID 和坐标来自图页，参数及封装取器件属性或工程内库默认值。连通性来自同位号的 PCB `PAD_NET`。ChisFlash 的多单元器件 U4 无法唯一定位，已排除。跨页样例还要求两个不同图页均有对应的 NET 或 Global Net Name 属性，且两端焊盘的网络名一致。未按坐标推断导线，也未验证原理图和 PCB 之间的实际同步状态。

**缺陷设计**　固定清单逐项指定受测对象和变更，脚本仅修改内存中的语义图。未在编辑器中人工修改原始工程。每行映射一条设计约束，基准须全部通过。若位号、旧值、网络或图页不满足前提，脚本终止并报告该案例，避免临时更换样本。

| 类别 | 数量 | 固定清单每项的含义与预期 |
| --- | ---: | --- |
| 删除器件 | 24 | `remove` 指定位号，删除后对应存在性断言失败 |
| 修改参数 | 24 | `value` 指定位号、旧值、新值，修改后应与旧值不符 |
| 替换封装 | 24 | `pkg` 指定位号、原封装、新封装，修改后应与原封装不符 |
| 合并或拆分网络 | 24 | `merge` 12 次，两个端点和原网名均已固定，将第一个网络并入第二个网络。`split` 12 次，将清单中第一个端点单独移至新网 |
| 跨页断连 | 24 | `cross` 指定两个端点和共用网名，将首个端点所在页的同网端点一起迁往新网。原先同网的两个端点应失去连接 |

例如，打印机板的 `cross-1` 将电机驱动页 R42.2 的 X_STEP_PIN 与主控页 STM32F407VET6.7 分开。复测时可在 [TSV 第 10 行](fixtures/observations.tsv#L10)看到该规则进入 `broken`，恢复基准后又进入 `fixed`。每个样本同时核对增量和全量结果，修复后的结果必须与基准一致。对照样本必须重跑 0 条断言，且定位应和移动后的全量结果相同。

**统计口径**　缺陷样本仅当指定目标规则被触发才计为命中。对照样本只要有任意失败即计为误报。120 个缺陷中命中 120 个，漏检 0 个。120 个对照误报 0 个，正确放行 120 个。按此口径精确率 TP/(TP+FP) 和召回率 TP/(TP+FN) 均为 100%。每条规则与预设缺陷对应，因此不能据此外推对未知缺陷的检出率。

| 工程 | 匹配位号 | 跨页种子 | 目标命中 | 误报 | 增量 ms | 全量 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 3D_Printer-Hardware-and-Firmware | 234 | 16 | 24/24 | 0 | 1.322 | 0.912 |
| ChisFlash-MBCX | 38 | 0 | 12/12 | 0 | 0.263 | 0.181 |
| CH634X-100WUSB3.0-3A1C | 88 | 0 | 12/12 | 0 | 0.448 | 0.339 |
| FV1-Audio-Module | 32 | 0 | 8/8 | 0 | 0.152 | 0.113 |
| PortableBlueToothKeyBoard | 82 | 2 | 10/10 | 0 | 0.375 | 0.296 |
| Dual6S-PDB | 35 | 0 | 12/12 | 0 | 0.168 | 0.130 |
| almight-hub-2.0 | 43 | 0 | 8/8 | 0 | 0.250 | 0.157 |
| 4310Driver | 97 | 0 | 12/12 | 0 | 0.490 | 0.319 |
| isolate_xcanfd_pro | 60 | 6 | 14/14 | 0 | 0.333 | 0.239 |
| can-isolator-hw | 46 | 0 | 8/8 | 0 | 0.222 | 0.165 |

表中为 Windows / Node.js 24.24.0 一次实测，各板分别对所有故障样本的单次 `run` 取算术平均，先计增量，再计全量。下载、工程解析、注错、对照和修复用时不计入。每板只有 8 到 24 条规则，增量比较要额外遍历器件，本次十板均为全量更快。

## 自建对照

[controls.js](controls.js) 的双页 USB 例将 U1.8 的 DP 与 J1.1 断开，仅 D+ 失败。电源例将 C2 的回流脚移出 GND，仅 supply 失败。两者均使用单独定义的逻辑图，未计入上述 120 个种子。额外的千器件压力测试会打印 21 次运行的中位数，并核对单处改值只重跑 4000 条规则中的 4 条。

## 历史对照 · 仅使用 PCB 焊盘

保留早期独立的 PCB 测试方法与实测数据。下列结果和上面的固定种子来自同一组设计，分别统计。

来源为公开仓库 README 引用开源广场的工程。测试使用仓库中指定提交的设计包，未核实它与平台在线版本逐字节相同。第三方原始设计及许可归各作者，未重新分发。清单见 [corpus.json](corpus.json)。

用 Node 22+、Python 3.10+ 和 Git，在仓库根执行 `node bench/corpus.js`。首次运行需联网获取指定版本，缓存保存在 out 下。Python 可执行文件默认 python，可通过 PYTHON 设置。

提取首个 PCB 中带位号的 COMPONENT、ATTR、PAD_NET，构造用于回归的 ESIR。旧版 .epro 和新版 .epro2 各有读取分支。单独读取可执行 `python import_board.py design.epro2 > board.json`。重复位号及同号焊盘网名冲突时拒绝导入。不从空字段推断缺失的阻容参数。

每板选取按位号排序、有封装且有连接的前 12 个器件。每次仅对副本执行一种修改，依次循环删除器件、替换封装标识、把一脚改到另一现有网络、断开一脚。每类 30 次。对照仅移动对应器件的 X 坐标。每次增量断言与全量结果逐项比较。均值仅包含增量 run，不含下载、解析和对照运行。下表来自一次 Windows / Node 24 本地运行，不承诺固定速度。

合计 120 个变更样本，检出 120。120 个位置对照，误报 0。按变更样本计，精确率和召回率各为 100%。严格锁定基准对这些修改有直接覆盖，此结果不衡量任意电路错误发现率。另有单板参数变化测试及跨页自建对照。脚本只改动内存副本。

| 关联开源广场页面 | 作者仓库快照 | 位号 | 网络 | 检出 / 12 | 误报 / 12 | 平均增量 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [3D_Printer-Hardware-and-Firmware](https://oshwhub.com/zy_202411/zi-zhi-3d-da-yin-ji-ying-jian-dian-lu) | [GitHub](https://github.com/0xC0FFEE-ZY/3D_Printer-Hardware-and-Firmware/tree/d1a80b8ef7774b2e39472fba165f3e8fe2cdea8d) | 234 | 178 | 12 | 0 | 1.055 |
| [ChisFlash-MBCX](https://oshwhub.com/morinaka/chisflash-cqz) | [GitHub](https://github.com/moribaka/ChisFlash-MBCX/tree/5d653bcfb4b675f0cec32a53e018784b66d5ebce) | 39 | 121 | 12 | 0 | 0.206 |
| [CH634X-100WUSB3.0-3A1C](https://oshwhub.com/karaxiaoyu/ch634x-pd-r0-1v1_20250808) | [GitHub](https://github.com/chiphome/CH634X-100WUSB3.0-3A1C/tree/44f29927d0f0c7d317043669fc2ad38d3d79c51d) | 88 | 93 | 12 | 0 | 0.349 |
| [FV1-Audio-Module](https://oshwhub.com/dogone23/project_mzoezdow) | [GitHub](https://github.com/Dogone23/FV1-Audio-Module/tree/c1287e2e6f49c20e5860e1a863968008f643239f) | 32 | 30 | 12 | 0 | 0.091 |
| [PortableBlueToothKeyBoard](https://oshwhub.com/elecangel/project_krufaupn) | [GitHub](https://github.com/cyberangel4869/PortableBlueToothKeyBoard/tree/407e5e147614c763cd85556be26888df1266b9d0) | 82 | 53 | 12 | 0 | 0.222 |
| [Dual6S-PDB](https://oshwhub.com/yonex1/project_lgvowuln) | [GitHub](https://github.com/939390259/Dual6S-PDB/tree/192a1d3dd551ede76336d6f42b5dc744b5ca077c) | 35 | 10 | 12 | 0 | 0.105 |
| [almight-hub-2.0](https://oshwhub.com/qiao_wen/almight-hub-20) | [GitHub](https://github.com/qiao-bridge/almight-hub-2.0/tree/02d20edb588ec6213c99ecfc083480b40f42cccd) | 43 | 35 | 12 | 0 | 0.150 |
| [4310Driver](https://oshwhub.com/leonard12/project_yzluzlbd) | [GitHub](https://github.com/lindong-wang/4310Driver/tree/e8a1fd45d9582d19161c9e58f4b899e02196970c) | 97 | 71 | 12 | 0 | 0.248 |
| [isolate_xcanfd_pro](https://oshwhub.com/eda_kwazdnpkc/hpm5321_pcan) | [GitHub](https://github.com/osean-li/isolate_xcanfd_pro/tree/401b2a6e9f3d4623bcebd6a3f2b184bd8532ad90) | 60 | 48 | 12 | 0 | 0.145 |
| [can-isolator-hw](https://oshwhub.com/mondraker/gao-su-can-zong-xian-3kv-xin-hao-dian-yuan-ge-li-mo-kuai) | [GitHub](https://github.com/HwzLoveDz/can-isolator-hw/tree/415759c3f7e5043cd1acebaa2d338844c41772f6) | 46 | 22 | 12 | 0 | 0.135 |
