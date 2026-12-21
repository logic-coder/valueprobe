# SPY 2013Q1 证券身份独立审计与勘误

日期：2026-12-20。当时为工作区候选；审计与更正随后进入 `90ab3ae`、`0ab65f4`，后续的原协议、评分与原交收只读保留。基线 `fdc257e`；本批只读既有冻结输入并新增独立审计与逐行更正记录，不改写原协议、原评分、原 GO 决定、原始交收档案或 2013-06-03 之前的任何哈希。

## 结论

- 2013-03-31 SPY 持仓的 149 条交收匹配报价中，**144 条是普通股、5 条是错误证券**：CCZ（Comcast 可交换次级债）、BNY（BlackRock 纽约市政基金）、PFH（CABCO 证券）、SLMBP（SLM B 系列优先股）、BKR（Michael Baker，而非 Baker Hughes）。
- 5 条错误记录已逐条登记正确普通股候选与证据；2013-06-03 交收原始 ZIP 不在本机且重下返回 HTTP 403。随后从仓库既有、哈希核验的未复权 WIKI 日线归档恢复了 2013-05-31 同日收盘价，并完成**暂定修正重算**（见文末“同日价格替代与暂定修正重算”）；settlement 原件对照仍待补。原协议、原评分、原决定保留不动。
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


## 更新：同日 WIKI 收盘价替代与暂定修正重算（2026-12-20）

`cnsfails201306a.zip` 仍缺且 SEC 返回 403。检查本机既有缓存发现 `tmp-sec-fsds/quandl-wiki-prices.zip`（463,184,323 字节，MD5 `351e06d74790417d90fadbe8ed2b642d`，SHA-256 `adfd226694c6f3ec2c56b585d973764180a39a3ec516601721e90096dc1de94f`，未复权 WIKI_PRICES.csv，覆盖到 2018-03-27；镜像与哈希与其他研究脚本一致）。用同一归档提取 2013-05-31 收盘价：

| 更正 | 正确普通股 | WIKI 2013-05-31 close | split_ratio | 修正后入场估值/分类 |
| --- | --- | ---: | ---: | --- |
| CCZ→CMCSA | CMCSA 20030N101 | 40.165 | 1.0 | v3 69.36 / v4 65.36；v4.3 signal；continuation-dependent |
| BNY→BK | BK（CUSIP 待归档封面确认） | 30.06 | 1.0 | v3 13.42 / v4 13.64（scenario）；无信号；continuation-dependent |
| PFH→PRU | PRU（CUSIP 待归档封面确认） | 68.97 | 1.0 | v3 56.21 / v4 56.21；v4 点估计允许但无信号；insufficient-evidence |
| SLMBP→SLM | SLM 78442P106 | 23.74 | 1.0 | v3 10.24 / v4 10.38；无信号；insufficient-evidence |
| BKR→BHI | BHI 057224107（CIK 808362） | 45.48 | 1.0 | v3 43.88 / v4 29.95；无信号；insufficient-evidence（本地无 808362 十年结果事实） |

- 同日交叉核对：144 条已核验普通股中 133 条与交收 previousClose 相差 ≤0.005 美元；9 条相差 0.01–0.17 美元（AMZN、AAPL、CHRW、CSCO、MSFT、ORCL、PRGO、SBUX、TXN）；AA、NWSA 在 WIKI 中缺该日 bar。五条错配旧 ticker（CCZ/BNY/PFH/SLMBP/BKR）均无 bar，与它们是另一证券一致。
- 使用限制：WIKI 收盘价是**同日、正确普通股、未复权**的替代来源，不是缺失的 2013-06-03 交收原件；9 条原行两种来源已有小差，故修正结果标 `provisional-corrected-rescore-using-verified-wiki-same-date-close`。恢复 settlement 归档后应按原件复核五条价格与九条差异。
- 修正重放（`scripts/research/v4-spy-2013q1-corrected-replay.mjs`、`v4-spy-2013q1-corrected-outcome-preview.mjs`、`v4-option3-spy-2013q1-corrected-score.mjs`）只替换五条错误行；结果：
  - 主检验不变：46 个可判定、30 条 v4.3 信号，基线推翻率 30/46、候选 17/30，差 **+8.5507pp**，单侧 95% 下界 **+0.5997pp**；`decision=shadow`、`failedGates=[]`（九项安全门全过）。
  - BNY→BK 使 supported 机会 **5→4**、遗漏率 **0.60→0.50**；BK 在 30.06 美元为 continuation-dependent（BNY 基金在 14.41 美元原为 supported）。
  - 覆盖/分母：v3 估计 124→125（BHI 进入），v3 正信号 49→48，v4.3 信号 32→31（PFH 错价行移除；CMCSA 替代 CCZ），未解决比例 6.25%→3.23%，拒答率 16.78%→16.11%；子群新增 unmapped 空组，powered leave-one 8→9。
  - 早先“仅移除 CCZ 下界落 0”是移除诊断；恢复正确 CMCSA 行（40.165 美元）后主检验下界仍在 +0.5997pp，不能据此说修正后失败。BHI 仍因缺本地十年结果事实而不进入判定；补其 outcome facts 后才算完整修正。
- 工件：`scripts/research/v4-evidence/spy-500-2013q1-wiki-close-evidence.json`、`spy-500-2013q1-corrected-quote-evidence.json`、`spy-500-v4-entry-replay-2013q1-corrected.json`、`spy-500-v4-outcome-preview-2013q1-corrected.json`、`spy-500-baker-hughes-808362-companyfacts-asof-2013q1.json.gz`、`scripts/research/v4-option3-spy-2013q1-corrected-score.json`、`v4-option3-spy-2013q1-corrected-rescore-summary.json`（`node scripts/research/v4-identity-rescore-summary.mjs --check` 可复算）。原审计 JSON、原评分/决定/协议哈希未改。

### 下一步更新

1. 取回 `cnsfails201306a.zip` 或等价 2013-06-03 归档，核对预注册 SHA-256；用 settlement previousClose 复核五条修正价与九条小差。
2. 为 BK、PRU 补齐普通股 CUSIP/封面；确认 CMCSA/BK/PRU/SLM/BHI 五条的普通股权利。
3. 若需要完整 125 行覆盖，为 CIK 808362 补 2013–2023 结果事实，重算 BHI outcome；然后按原协议重放并独立复算。
4. 对 2012Q3、2013、2014、2015、2016Q1 与 MidCap 组逐条处理 needs-review / wrong-security 行，再更新各组的有效性表述。
