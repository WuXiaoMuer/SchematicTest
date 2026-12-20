# 十个公开工程 · PCB 焊盘回归

来源为公开仓库 README 引用开源广场的工程。测试使用仓库中指定提交的设计包，未核实它与平台在线版本逐字节相同。第三方原始设计及许可归各作者，未重新分发。清单见 [corpus.json](corpus.json)。

用 Node 22+、Python 3.10+ 和 Git，在仓库根执行 `node bench/corpus.js`。首次运行需联网获取指定版本，缓存保存在 out 下。Python 可执行文件默认 python，可通过 PYTHON 设置。

提取首个 PCB 中带位号的 COMPONENT、ATTR、PAD_NET，构造用于回归的 ESIR。旧版 .epro 和新版 .epro2 各有读取分支。单独读取可执行 `python import_board.py design.epro2 > board.json`。重复位号及同号焊盘网名冲突时拒绝导入。不从空字段推断缺失的阻容参数。

每板选取按位号排序、有封装且有连接的前 12 个器件。每次仅对副本执行一种修改，依次循环删除器件、替换封装标识、把一脚改到另一现有网络、断开一脚。每类 30 次。对照仅移动对应器件的 X 坐标。每次增量断言与全量结果逐项比较。均值仅包含增量 run，不含下载、解析和对照运行。下表来自一次 Windows / Node 24 本地运行，不承诺固定速度。

合计 120 个变更样本，检出 120。120 个位置对照，误报 0。按变更样本计，精确率和召回率各为 100%。严格锁定基准对这些修改有直接覆盖，此结果不衡量任意电路错误发现率。另有单板参数变化测试及跨页自建对照。这些是自动变更，并非人工修改十套原理图。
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
