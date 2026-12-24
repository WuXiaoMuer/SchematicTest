# SchematicTest 原理图回归定位

评审时，先确认当前工程对应报告，再点击失败项下的位号。橙圈标记当前器件，蓝圈表示该位号在基准中的旧位置。面板只读取本地 JSON 和工程数据，操作图页、选中状态与指示标记，不保存工程或上传文件。

![嘉立创EDA 专业版 4.1.128 无头画布实测，橙圈选中 C2](c2.png)

图中 C2 仍在基准板上。截图来自 CLI 调用与面板共用的 [定位函数](locate.js)。实际删除器件后，只能按旧坐标回查。

## 使用面板

1. 在嘉立创EDA 专业版的扩展管理器中导入 [SchematicTest.eext](SchematicTest.eext)，打开对应工程的原理图。
2. 选择「SchematicTest → 定位验收结果 → 打开报告」。可读入 `snapshot`、`assert`、`regress` 的 JSON 输出。需要缺件的旧位置时请传入基准快照。
3. 按规则名、位号或图页筛选。点击当前器件会按原理图、图页及位号重新查询 Source，核对图元 ID，再进入图页选中并回读 ID。遇到位号歧义、图元重建或页面不同步，会停止并提示重新采集。
4. 查看蓝色基准按钮时，请核实该版本的图页名称和坐标原点。旧位置只生成蓝圈。使用「清除该页标记」会移除上次定位图页上的**全部**指示标记，包括其他扩展的标记。选中状态可在画布上取消。

没有工程也能在仓库根目录生成离线测试报告。下例会产生 6 条失败，面板中按 `C2.exists` 搜索应只剩 1 条，旧位置为 P1 (450, 740)。这些坐标只适用于仓库样板。

```sh
node st.js init > rules.json
node st.js snapshot examples/board.net rules.json > base.json
node st.js demo missing > missing.json
node st.js snapshot missing.json rules.json base.json > broken.json
```

## 复验编辑器接口

需要 Node.js 22 或 24 和可调用 `lceda-pro` 的嘉立创EDA 专业版客户端。以下命令在仓库根目录执行。建议先复制完整工程目录并保存设计，按实际路径替换示例。将 `SESSION` 换成新建无头会话返回的 ID，将 `C2` 换成该工程中真实存在且唯一的位号。截图路径必须尚不存在。

```sh
lceda-pro open --headless true --path "D:/copy/board.eprj3"
lceda-pro invoke --session SESSION --timeout 180000 --code-file capture.txt > sch.json
lceda-pro invoke --session SESSION --timeout 180000 --code-file pcb.txt > pcb.json
node extension/verify.js SESSION C2 proof.png
lceda-pro session close --session SESSION --destroy
```

- `verify.js` 仅接受本地工程的 CLI 无头会话，按位号调用与扩展相同的定位逻辑。输出 `selected: true` 表示已回读到选中的图元 ID，`marker: true` 表示编辑器确认生成临时指示标记。省略文件名可只验证接口。不同窗口尺寸和初次渲染会影响截图缩放范围。
- 多原理图或多 PCB 时，采集脚本要求显式选择。分别在 invoke 后追加 `--args '{"schematic":"Schematic1"}'` 或 `--args '{"pcb":"PCB1"}'`，名称须与文档树完全一致。Windows 重定向异常时可用 PowerShell 7 的 `Start-Process -WindowStyle Hidden -Wait -RedirectStandardOutput`。
- 原理图网表由画布计算。脚本等待工程与目标页就绪，并在原理图调用 `waitForAllDocsConsistent` 后导出。再从 Source 读取原理图名、图页、图元 ID、坐标、功能组和真实引脚端点。功能组 ID 为编辑器派生结果，重建工程后请复核。跨页重复位号、重号引脚或网表引脚缺少几何信息时，脚本会报错。原始网表可能含工程标识与供应商字段，公开前请检查。
- 没有坐标的普通网表可以按唯一位号尝试定位当前器件。缺少图页及坐标的基准不能标记旧位置。报告不校验工程所有权或项目版本，载入前请自行核对。

## 实测与构建

2026 年 12 月 24 日在嘉立创EDA 专业版 4.1.128 的独立工程副本上执行。555 呼吸灯板的原理图与 PCB 分别导出，各含 45 个位号和 34 个非空网络，两份网表各通过 183 条样板断言。原理图采集覆盖 139 个引脚端点和 10 个功能组。C2 的两个端点为 (430, 740) 与 (470, 740)。定位当前 C2 返回 P1 (450, 740)、`selected: true` 与 `marker: true`。把模拟缺件报告的基准条目传给相同函数，得到相同位置、`selected: false` 与 `marker: true`，工程副本中的 C2 全程保留。

在浏览器中独立加载打包后的面板，已核对文件载入、6 条失败、筛选及缺少编辑器时的提示。未实际安装扩展，客户端菜单和内嵌窗口与编辑器的联动尚待安装后复核。

```sh
node extension/test.js
python extension/build.py
```

脱网测试使用样板回归结果与模拟 EDA 接口，覆盖缺件、图元变更、同名页、选中回读失败、几何缺失和画布未同步等分支。构建只使用 Python 3 标准库，将项目自己的脚本内联到面板并核对归档内容。
