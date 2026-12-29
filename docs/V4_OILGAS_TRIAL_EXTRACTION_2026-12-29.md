# 上游油气公开数据小批量试采——四类数据点提取（2026-12-29）

状态：**试采提取已完成（EOG / DVN / FANG × FY2014 高价年 / FY2016 低价年，共 6 份首份 10-K）。诊断/试采性质；不改公开估值、policy 或信号，不读取未来结果。** 三家跑通后再扩 COP、OXY 与完整周期。

## 1. 范围与方法

- 样本：EOG、DVN、FANG（身份已经 SEC ticker→CIK 解析并交叉核对实体名；FANG = Diamondback Energy, Inc.，CIK 1539838，**已排除误指的 NMI Holdings CIK 1547903**）。
- 选年：FY2014（高，WTI 约 $93/桶）与 FY2016（低，约 $37/桶）。
- 提取方式：资本开支与套保利润表数值取自 SEC **companyfacts**，按 tag、accession、财年钉住并程序化复核；分品种产量、套保前实现售价、套保结算现金流取自首份 10-K HTML 表格的**定向解析**（Item 1 井口量价、Item 7 MD&A、衍生品附注、现金流量表）。跨格式全自动化列为后续工作；本轮数值连同来源/单位/口径一并冻结。
- 证据：[v4-oilgas-trial-extraction-2026-12-29.json](evidence/v4-oilgas-trial-extraction-2026-12-29.json)；脚本 `scripts/research/v4-oilgas-trial-extraction.mjs`（`npm run research:v4:oilgas-trial-extraction(:check)`）；申报清单与哈希见 [v4-oilgas-trial-filings-2026-12-29.json](../scripts/research/v4-evidence/v4-oilgas-trial-filings-2026-12-29.json)。

## 2. 四类数据点结果

### 2.1 分品种产量（首份 10-K，井口/净产量）

| 公司·年 | 油 | 气 | NGL | 合计 BOE | 单位口径 |
| --- | ---: | ---: | ---: | ---: | --- |
| EOG 2014 | 288.9 | 1,353 | 80.3 | 594.7 MBoed / 217.1 MMBoe | 油·NGL MBbld（日）、气 MMcfd（日） |
| EOG 2016 | 103.4 | 430 | 29.9 | 205.0 MMBoe | 油·NGL MMBbl（年）、气 Bcf（年） |
| DVN 2014 | 158（+56 沥青） | 1,920 | 139 | 673 MBoe/d | MBbls/d、MMcf/d（日） |
| DVN 2016 | 151（+109 沥青） | 1,413 | 116 | 611 MBoe/d | MBbls/d、MMcf/d（日） |
| FANG 2014 | 5,381,576 | 4,345,916 | 1,001,991 | 7,107,886 BOE / 19,474 BOE/d | Bbl·Mcf（年）、BOE/d（日） |
| FANG 2016 | 11,561,921 | 10,728,442 | 2,399,441 | 15,749,436 BOE / 43,031 BOE/d | Bbl·Mcf（年）、BOE/d（日） |

**口径注意**：EOG 在 2014→2016 之间把产量从**日度**（MBbld/MMcfd）改为**年度**（MMBbl/Bcf），单位不可直接跨比；DVN 单列**沥青**（bitumen），与常规油分列；BOE 换算按各公司披露（EOG/DVN 为 6:1）。

### 2.2 套保前实现售价

| 公司·年 | 油 $/Bbl | 气 $/Mcf | NGL $/Bbl | 合计 |
| --- | ---: | ---: | ---: | ---: |
| EOG 2014 | 92.58 | 3.88 | 31.91 | 复合（全区域） |
| EOG 2016 | 41.76 | 1.73 | 14.63 | 复合（全区域） |
| DVN 2014 | 82.47 | 3.90 | 24.89 | 40.33 $/Boe（沥青 55.88 $/Bbl） |
| DVN 2016 | 36.72 | 1.84 | 9.81 | 18.72 $/Boe（沥青 19.82 $/Bbl） |
| FANG 2014 | 83.48 | 4.15 | 28.39 | 69.74 $/BOE |
| FANG 2016 | 40.70 | 2.10 | 14.20 | 33.47 $/BOE |

EOG 价格表脚注明确“**excludes the impact of financial commodity derivative instruments**”（即套保前）；DVN 用“**Realized price without hedges**”行；FANG 用“Average Prices”行（与另列的 hedged 价区分）。三者均为套保前口径。

### 2.3 套保结算损益

| 公司·年 | 结算口径 | 数值 | 来源 |
| --- | --- | ---: | --- |
| EOG 2014 | 结算净收现 | +$34.0m | 现金流量表“Net Cash Received from Settlements of Commodity Derivative Contracts” |
| EOG 2016 | 结算净付现 | −$22.2m | 同上 |
| DVN 2014 | 单位现金结算 | 油 +1.56、气 −0.05、NGL +0.02、Boe +0.22 $/单位 | MD&A“Cash settlements of hedges”行 |
| DVN 2016 | 单位现金结算 | 油 −0.74、气 +0.07、NGL −0.11、Boe −0.05 $/单位 | 同上 |
| FANG 2014 | 结算现金 gain | +$10.4m | MD&A“cash gain on settlement of derivative instruments” |
| FANG 2016 | 结算现金 gain | +$1.2m | 同上 |

**口径注意**：EOG 与 FANG 的商品衍生品**不套用 hedge accounting**，利润表同时含未实现公允价值变动；上表取的是**已结算现金流**（EOG 现金流量表行、FANG MD&A 现金结算），与利润表 mark-to-market 分开记录。**DVN 套保口径已核实**：衍生品附注明确“Cash settlements … represent realized gains or losses”，且“In addition to cash settlements, we also recognize fair value changes on our oil, gas and NGL derivative instruments”，即**已实现现金结算与公允价值变动分列**；利润表“gain/loss on oil and gas hedging activity”（XBRL：2014 +$1,989m、2016 −$201m）是含公允价值变动的综合行，与单位“Cash settlements of hedges”表不是同一口径，已分开记录、仅作对照。剩余缺口：DVN **未披露结算总额美元数**（仅有单位结算），要汇总需用产量×单位结算自行推算并标注为推算。

### 2.4 总资本开支

| 公司·年 | 口径 | 数值 |
| --- | --- | ---: |
| EOG 2014 | O&G 物业及设备 + 其他 PP&E | $7,519.7m + $727.1m = $8,246.8m |
| EOG 2016 | 同上 | $2,489.8m + $93.0m = $2,582.8m |
| DVN 2014 | 现金流量表**分列**：Capital expenditures / Acquisitions of property, equipment and businesses | $6,988m / $6,462m |
| DVN 2016 | 同上 | $2,330m / $1,641m |
| FANG 2014 | 公司披露总 capex，**拆为**钻完井及基础设施 + 租权/矿权收购 | $1,403.4m = $498.3m + $903.5m（单一 XBRL tag $845.8m） |
| FANG 2016 | 公司披露总 capex | $1,180.1m（单一 XBRL tag $611.3m；未披露分拆） |

**口径决定与缺口**：
- **EOG**：取两条现金开支线之和（O&G 物业及设备 + 其他 PP&E），不含业务收购。
- **DVN（已核实，修正此前“较宽/较窄”的含糊说法）**：现金流量表把 **“Capital expenditures”**（XBRL `PaymentsToAcquireProductiveAssets`，2014 $6,988m / 2016 $2,330m）与 **“Acquisitions of property, equipment and businesses”**（XBRL `PaymentsToAcquirePropertyPlantAndEquipment`，2014 $6,462m / 2016 $1,641m）**分列**——前者是资本开支，后者是收购支出，**不得合并**。非 GAAP“capitalized costs, including acquisitions”（2014 $13,559m）是两者之和口径，仅作对照。
- **FANG（已核实，拆分口径）**：公司披露 2014 总 capex 约 $1,403.4m = **钻完井及基础设施 $498.3m + 租权/矿权收购 $903.5m**；2016 总 capex 约 $1,180.1m（未披露分拆）。单一 XBRL tag `PaymentsToAcquireOilAndGasProperty`（2014 $845.8m / 2016 $611.3m）**不等于任一分量**；租权收购应与钻完井及基建支出**分列**。

## 3. 维持产量所需资本开支

六份首份 10-K **均未披露维持性资本开支**（“maintenance”仅作为利润表操作费用出现，非 capex）。因此一律归类为 **unavailable-without-model**：需要模型估算（如 D&A 代理，或维持产量持平的递减型 capex）才能得到，**不静默推断**。是否建此估算模型，留待跨周期研究启动时决定。

## 4. 交叉核对

- DVN 2014 总产量 673 MBoe/d 同时出现在 2014 与 2016 两份 10-K，一致。
- EOG 2014 复合油价 $92.58/Bbl 同时出现在 2014 与 2016 两份 10-K，一致。
- FANG 2014 利润表衍生品净额 $127.5m = 现金结算 +$10.4m + 未实现公允价值变动 +$117.1m，与 XBRL 一致。
- DVN 现金流量表“Capital expenditures”行与“Acquisitions …”行与 XBRL 两个 tag 一一对应（2014、2016 均核对）；DVN 衍生品附注区分已实现现金结算与公允价值变动（已核实）。
- 全部资本开支与套保 XBRL 值已对 companyfacts 程序化复核（tag + accession + 财年 + 数值），0 失配。

## 5. 缺口与下一步

- **公开来源可提取**：分品种产量、套保前实现售价、套保结算（EOG/FANG 现金流口径、DVN 单位口径）、总 capex（含口径缺口标注）——四类中前三类完整，capex 完整但 FANG/DVN 存在口径分歧需注明。
- **实质缺口**：维持性资本开支无公司披露；DVN 未披露套保结算**总额美元数**（仅单位结算，汇总需推算并标注）；FANG 2016 未披露 capex 分拆（仅总额）；单一 XBRL tag 与公司披露分量不一致。这些是判断是否需要付费数据的依据。
- **下一步**：扩 COP、OXY 与完整周期（含 FY2020 极端低点备选）；若决定做维持性 capex 估算或 DVN 结算汇总，需另立研究并冻结口径。另：DVN 与 FANG 口径修正已写入 [WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md](WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md) §8（已核实、待收录），对照试验两种方法从开跑起使用同一份更正来源。

## 6. 边界

- 目的性小样本（3 家 × 2 年），非随机样本或验证；只读取首份 10-K，未读 post-2026-12-24 申报或未来结果。
- 数值为公开来源提取，未做调整；口径分歧如实标注，不强行统一。
- 不采纳任何口径、不改已发布值/区间/资格/policy/信号、不恢复自动筛选。
