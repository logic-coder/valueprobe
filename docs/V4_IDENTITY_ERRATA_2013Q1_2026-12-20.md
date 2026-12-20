# SPY 2013Q1 证券身份独立审计与勘误

日期：2026-12-20。工作区候选，尚未推送/部署。基线 `fdc257e`；本批只读既有冻结输入并新增独立审计与逐行更正记录，不改写原协议、原评分、原 GO 决定、原始交收档案或 2013-06-03 之前的任何哈希。

## 结论

- 2013-03-31 SPY 持仓的 149 条交收匹配报价中，**144 条是普通股、5 条是错误证券**：CCZ（Comcast 可交换次级债）、BNY（BlackRock 纽约市政基金）、PFH（CABCO 证券）、SLMBP（SLM B 系列优先股）、BKR（Michael Baker，而非 Baker Hughes）。
- 5 条错误记录已逐条登记正确普通股候选与证据；**但 2013-06-03 交收原始 ZIP 不在本机，重新下载返回 HTTP 403，正确普通股在同日的报价尚未恢复**。因此本批只给“移除错误行”的敏感性和待补项，不把旧评分改成“已修正通过/失败”，也不把另一年份或另一证券的价格当同日价。
- 500 条持仓逐行有去向：144 条已核验普通股、5 条错误证券（待正确报价）、106 条有发行人线索但交收摘录无报价、245 条发行人身份未定；合计 500。149 条报价行 = 144 + 5。
- 相同生成模式已扫描 10 个冻结的交收型 SPY/MidCap 组；2026 年 ticker 表与历史交收描述冲突的模式在 2012Q3、2014、2015、2016Q1 及 MidCap 组也出现，详见审计 JSON 的 `cohortScan`。

## 五条更正（按交收 CUSIP 登记，非 ticker 黑名单）

| 原匹配 | 交收描述 | 实际证券 | 正确普通股候选 | 证据 |
| --- | --- | --- | --- | --- |
| CCZ / 200300507 | COMCAST HOLDINGS CORP 2.0% EX | Comcast Holdings 2.0% 可交换次级债 | CMCSA / 20030N101 | 2013-12-02 交收行（`spy-500-2013-quote-evidence.json`，49.12 美元） |
| BNY / 09248L106 | BLACKROCK NEW YORK MUNICIPAL I | BlackRock 纽约市政收益基金 | BK / 普通 CUSIP 待归档确认 | 冻结发布样本中发行人 1390777 用 ticker BK；2026 ticker 表把 BNY 分配给 BNY Mellon，2013 年 BNY 为 BlackRock 基金 |
| PFH / 126797208 | CORP ASSET CABCO 7.62% 3/01/97 | CABCO 证券 | PRU / 普通 CUSIP 待归档确认 | 2026 ticker 表 CIK 1137774 普通股为 PRU；PFH 为 CABCO |
| SLMBP / 78442P502 | SLM CORPORATION PFD SER B | SLM B 系列优先股 | SLM / 78442P106 | 2013-12-02 交收行（26.46 美元） |
| BKR / 057149106 | BAKER MICHAEL CORP | Michael Baker 普通股 | BHI / 057224107（CIK 808362） | 2015 交收身份审计（`select-sector-settlement-identity-audit-2015.json`）；原线索 CIK 1701605 是 2017 年 Baker Hughes Co 后继 |

每条更正在 `scripts/research/v4-identity-corrections-2013q1.json` 记录观察描述、原因码、正确证券、证据文件 SHA-256、复核日期与失效条件（`reviewedAt: 2026-12-20`；当获得 2013-06-03 归档、SEC 封面或 ticker/CUSIP 映射变化时重核）。通用匹配器 `scripts/research/v4-security-identity.mjs` 只用交收描述与发行人名称判断，不按上述代码写死：同一 ticker 若描述匹配发行人名称即判为已核验。

## 原件与哈希

- 匹配前哈希已按原预注册复核：holdings `799e3c33…`、identity leads `d907cb3f…`、quote evidence `45301861…`（均匹配）。
- 预注册记录的原始归档为 `cnsfails201306a.zip`，期望 SHA-256 `bced5f9c79d0a473d87e6c8962b16f5220b09012b2d466fdfcd7fcf38f0897c8`；本机无该文件，2026-12-20 重新下载返回 403，故归档哈希尚未验证，已在审计 JSON 的 `sourceArchive` 记录。
- 审计前已核对：旧评分只依赖 149 条交收匹配中的 124 条有估值行；其中 46 条可判定信号行。

## 影响诊断（仅为移除错误行的敏感性）

用旧协议相同过滤、排序、种子 7795529、2000 次重采样（单侧第 5 百分位最近秩）复算，数值为比例（×100 为百分点）：

| 情形 | 全分母 | 入选 | 基线推翻率 | 入选推翻率 | 差 | 单侧下界 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 原样冻结 | 46 | 30 | 30/46 | 17/30 | 0.0855072464 | 0.0059970015 |
| 仅移除 CCZ | 45 | 29 | 30/45 | 17/29 | 0.0804597701 | 0 |
| 移除 BNY / PFH / SLMBP / BKR 任一 | 46 | 30 | 不变 | 不变 | 不变 | 不变 |
| 同时移除五条错误行 | 45 | 29 | 30/45 | 17/29 | 0.0804597701 | 0 |

- CCZ 是当前唯一进入 46 条判定集的错误行，且分类为 `continuation-dependent`（非推翻）；移除后原严格 `lower95 > 0` 落到 0。
- BNY 原计入可支持机会（漏机会分母）；PFH 原为 v4.3 候选信号但结果未判定；SLMBP 原为未判定/覆盖行；BKR 原无估值行、原线索 CIK 也错。它们不改当前 46 行统计，但影响覆盖、拒答、未判定、候选与漏机会的分母/口径。
- 这些只是“移除”敏感性，**不是恢复正确普通股后的正式成绩**；正确的 CMCSA/BK/PRU/SLM/BHI 2013-05-31 收盘价仍待归档。

## 跨组扫描

扫描 10 个有交收描述的同模式冻结组（SPY 7 组 + MidCap 2014–2016；MidCap 2013 与 select-sector 2015 证据管线无交收描述，单独标为未分类）：

- 明确错配（描述为债/优先股/基金）：SPY 2012Q3 PFH、BNY；SPY 2013 PFH；SPY 2013Q1 五条；SPY 2014 PFH；SPY 2015 BNY、JSM、PRH；SPY 2015Q1 PRH；SPY 2016Q1 PRH。
- 待核验（仅发行人名称不匹配，可能是重组/更名/代码变更，也可能是下一批错配）：SPY 2012Q3 BKR、AVGO；SPY 2014 AVGO、FIS；SPY 2015 AVGO、FIS；SPY 2015Q1 AVGO；SPY 2016Q1 HSIC、WTW；MidCap 2014 BEAV/BCO/ENDP/FNF/HSIC/IDCC/WEN；MidCap 2015 DDD/HOS/UE；MidCap 2016 DDD/MATX/CXW/EPR/TRMB/UE。
- 这些组尚未逐条做更正/重算；不得把 2013Q1 的修正直接外推到其他年份的候选信号。逐组计数与标记行见 `scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json`。

## 对旧结论的使用限制

- 2013Q1 原决定仍保留为历史记录；其 `shadow` 结论与“严格下界 > 0”依赖一条错误证券 CCZ 的价格。获得正确普通股报价并独立重算之前，不引用它作为已修正的有效性证据。
- V4.3 生产切换与发布状态按第一批单独验收；本批不改变生产信号、估值或部署。

## 下一步

1. 取回 `cnsfails201306a.zip`（或等价 2013-06-03 归档），核对预注册 SHA-256；若仍 403，记录来源与失败并保留待补。
2. 为 BK、PRU 补齐普通股 CUSIP/封面证据；确认五条更正的正确 ticker/CUSIP。
3. 将五条错误行替换为正确普通股，两臂用同一行；按原协议重放入场与结果，输出修正版统计并保留原版对照。
4. 对 2012Q3、2013、2014、2015、2016Q1 与 MidCap 组逐条处理待核验行；之后才更新相应年度/组的有效性表述。
