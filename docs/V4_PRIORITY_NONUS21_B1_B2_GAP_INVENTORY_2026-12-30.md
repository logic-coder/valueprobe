# V4 优先队列非美国 21 条 B1/B2 数据契约缺口盘点（2026-12-30）

> 范围更新（2026-12-31）：当前三地市场范围已扩为全部 24 条优先挂牌，新增 SHSE:601857、SZSE:000568、SZSE:000651（owner 模型，B1-only）。本文件保留为原 21 条 `equity-bridge-pending` 历史子集；当前台账见 [V4_PRIORITY_NONUS24_B1_B2_GAP_INVENTORY_2026-12-31.md](V4_PRIORITY_NONUS24_B1_B2_GAP_INVENTORY_2026-12-31.md)。

状态：**盘点完成，未做新的来源复核，也未重算估值。** 本盘点只读取仓库现有证据，生成 21 条挂牌的 B1/B2 缺口台账；公开 v4 的 policyHash、公开数值、撤下名单和信号状态均未改变，未推送、未部署。

机器可读台账：[v4-priority-nonus21-b1-b2-gap-inventory-2026-12-30.json](evidence/v4-priority-nonus21-b1-b2-gap-inventory-2026-12-30.json)；生成与复核脚本：[v4-priority-nonus21-b1-b2-gap-inventory.mjs](../scripts/research/v4-priority-nonus21-b1-b2-gap-inventory.mjs)；测试：[v4-priority-nonus21-b1-b2-gap-inventory.test.js](../tests/unit/v4-priority-nonus21-b1-b2-gap-inventory.test.js)。

## 1. 范围

优先队列共 60 条，其中非美国挂牌 24 条。按 `routeReviewClass === 'equity-bridge-pending'` 选取 **21 条**；另 3 条非美国 `no-machine-route-flag` 不在此次范围（SHSE:601857 中国石油、SZSE:000568 泸州老窖、SZSE:000651 格力电器）。

21 条挂牌对应 **13 家发行主体**：8 家为 8 组 A/H 双重上市（16 条挂牌），另 5 家为 A 股独有银行（5 条挂牌）。按现有证据的行业提示，15 条为银行挂牌、6 条为保险挂牌（保险含 2 条 life-insurance）。

- 港股 8 条：建设银行、农业银行、工商银行、中国平安、中国太保、中国人寿、交通银行、中国银行。
- A 股 12 条：上述 8 家的 A 股 peer（8 条），以及浦发银行、民生银行、招商银行、兴业银行（4 条）。
- 深股 1 条：平安银行。

发行主体映射、A/H 配对与 21 条挂牌清单沿用 [v4-residual-income-share-capital-coverage-2026-12-26.json](evidence/v4-residual-income-share-capital-coverage-2026-12-26.json) 的 issuerKey 及入场冻结的 v4.crossListing 分组；本盘点不复刻或改写其映射。

## 2. B1 结果

- **直接路由证据 8 条**：全部是港股挂牌；现有 `V4_FINANCIAL_ROUTE_EVIDENCE` 有可引用来源，其中 5 条来源为 issuer/filing 级（primary）、3 条为媒体级（secondary：平安、太保、人寿）。
- **经同一发行人关联 8 条**：8 条 A 股 peer 自身没有按挂牌代码登记的路由证据，只能通过相同 issuerKey 的港股 peer 找到现有行业证据。
- **无路由证据 5 条**：浦发银行、民生银行、招商银行、兴业银行、平安银行；当前 v4 仍给它们 `comparable`，但没有可引用的 V4 金融路由证据。
- **全部 21 条都没有 US8 式的 B1 原始业务/模型证据记录**（没有本仓库内 source-reviewed 的 subject-issuer business evidence artifact）。现有 V4 金融路由证据只是行业级 source URL，不是有摘录的 B1 复核。
- 当前 v4 的 21 条全部显示 `comparable`、`residual-income`；但只有 8 条港股在 `inputs.v4FinancialRouteEvidence` 中带有路由证据对象。本盘点不改公开资格或路由。

对应机器缺口：`B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING`（21）、`B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING`（13）、`B1_ISSUER_ROUTE_EVIDENCE_MISSING`（5）、`B1_ROUTE_EVIDENCE_SECONDARY_SOURCE`（6，三条 secondary 港股及其 A 股 peer）。

## 3. B2 结果

**21/21 仍没有达到 B2 契约的 reviewed components。** 公共每股记录全部含 `tangible_book`、年度 `book_value_per_share` 与 `ttm_eps`（21/21），但没有可用的合并权益组件。现有候选 `equityBridgeFromFacts` 只读取 SEC companyfacts / US-GAAP 标签，也还没有 CAS/IFRS 非美国来源适配器。

### 3.1 现有原始字段（不是 B2 证据）

十家 A 股银行发行主体有一份 FY2025 原始银行报表快照（10 个 A 股 source symbol，覆盖 15 条银行挂牌，含 5 组 A/H 银行）。它来自已撤回的银行 residual-income 协议和 Eastmoney 便利数据源，不能作为 B2 证据，也不能用于恢复或重算估值（参见 [银行协议撤回记录](V4_BANK_RESIDUAL_INCOME_INDEPENDENT_VALIDATION_2026-12-28.md) 与 [FY2025 银行来源审计](evidence/v4-bank-residual-income-outcome-source-audit-2025.json)）。原始、可用字段仅供下一步取数参考：

| 原始字段（15 条银行挂牌） | 非空条数 |
| --- | ---: |
| `TOTAL_PARENT_EQUITY` / parentEquity | 15 |
| `TOTAL_EQUITY` / totalEquity | 15 |
| `MINORITY_EQUITY` / noncontrollingInterest | 14 |
| `SHARE_CAPITAL` | 15 |
| `OTHER_EQUITY_TOOL` | 15 |
| `PREFERRED_SHARES` | 13 |
| `PERPETUAL_BOND` | 14 |
| `TREASURY_SHARES` | 0（均为 null） |
| `GOODWILL` | 10（5 条为 null） |
| `INTANGIBLE_ASSET` | 13（2 条为 null） |

银行快照的 FY2025 利润表还有 `PARENT_NETPROFIT`、`BASIC_EPS`、`DILUTED_EPS`（各 15 条挂牌有值），但没有 `WEIGHTED_AVG_SHARES`（0 条）。null 不能当作零：例如工商银行的 goodwill/intangible、平安银行的 NCI、所有挂牌的 treasuryShares 都为空。保险 6 条挂牌（3 家发行主体）没有对应余额快照。

### 3.2 股本、优先股与期间

- **普通股本原始值**：13 个 A 股发行主体都有 FY2025 `SHARE_CAPITAL` 行，按 A/H 发行主体映射覆盖 21 条挂牌；21/21 的 FY2025 数值等于覆盖 artifact 选中的 2026-09-30 值。
- **口径风险**：`SHARE_CAPITAL` 是 CNY 的股本金额行，现有 share-capital coverage 把它当作普通股数；台账记录这一用法但未独立证明每股面值/股本数换算。8 条港股读数全部通过 A 股 peer 映射，覆盖 artifact 明确要求再与 H 股申报逐项核对；所有 21 条的 treasuryShares 都为空或缺失。
- **优先股**：FY2025 原始快照有 13 条挂牌的 `PREFERRED_SHARES` 金额非空；2026-09-30 覆盖 artifact 只有 11 条（招商银行和平安银行的 FY2025 有值、选中 interim 为空）。该列是货币余额，不是可信的优先股股数；还需核对优先股/永续债的分类与账面/清算口径。

### 3.3 其余共同缺口

21 条共同缺少：first-filed fiscal-year annual report component evidence；parent equity、total equity、NCI、preferred stock、goodwill、intangibles、redeemable NCI/temporary equity、period-end common share count、treasury treatment、EPS numerator/weighted shares；goodwill/intangibles 的 NCI allocation；CAS/IFRS accounting-standard mapping；非美国 B2 source adapter。各行还有银行/保险、币种证据和优先股金额单位等区分性缺口，见下一节。

## 4. 21 条挂牌逐条清单

下表“区分性缺口”只列各挂牌独有的额外缺口；所有 21 条都同时带有上一节的共同 B1/B2 缺口。表中“primary/secondary”指现有 V4 路由来源的等级，“银行 FY2025 原始快照”仅表示原始字段存在，不表示可作 B2 证据。

| 挂牌 | 名称 | 发行主体键 | 角色 | B1 路由证据 | B2 既有原始字段 | 区分性缺口（共用缺口见上） |
| --- | --- | --- | --- | --- | --- | --- |
| HKSE:00939 | 建设银行 | XL:CCB | H（A/H） | 直接·primary | 银行 FY2025 原始快照 + 股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:01288 | 农业银行 | XL:ABC | H（A/H） | 直接·primary | 银行 FY2025 原始快照 + 股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:01398 | 工商银行 | XL:ICBC | H（A/H） | 直接·primary | 银行 FY2025 原始快照 + 股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:02318 | 中国平安 | XL:PING_AN | H（A/H） | 直接·secondary | 仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:02601 | 中国太保 | XL:CPIC | H（A/H） | 直接·secondary | 仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:02628 | 中国人寿 | XL:CHINA_LIFE | H（A/H） | 直接·secondary | 仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:03328 | 交通银行 | XL:BOCOM | H（A/H） | 直接·primary | 银行 FY2025 原始快照 + 股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:03988 | 中国银行 | XL:BOC | H（A/H） | 直接·primary | 银行 FY2025 原始快照 + 股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| SHSE:600000 | 浦发银行 | SHSE:600000 | A-only | 无 | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:600016 | 民生银行 | SHSE:600016 | A-only | 无 | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:600036 | 招商银行 | SHSE:600036 | A-only | 无 | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:601166 | 兴业银行 | SHSE:601166 | A-only | 无 | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:601288 | 农业银行 | XL:ABC | A（A/H） | 经 HKSE:01288·primary | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601318 | 中国平安 | XL:PING_AN | A（A/H） | 经 HKSE:02318·secondary | 仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601328 | 交通银行 | XL:BOCOM | A（A/H） | 经 HKSE:03328·primary | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601398 | 工商银行 | XL:ICBC | A（A/H） | 经 HKSE:01398·primary | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601601 | 中国太保 | XL:CPIC | A（A/H） | 经 HKSE:02601·secondary | 仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601628 | 中国人寿 | XL:CHINA_LIFE | A（A/H） | 经 HKSE:02628·secondary | 仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601939 | 建设银行 | XL:CCB | A（A/H） | 经 HKSE:00939·primary | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601988 | 中国银行 | XL:BOC | A（A/H） | 经 HKSE:03988·primary | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SZSE:000001 | 平安银行 | SZSE:000001 | A-only | 无 | 银行 FY2025 原始快照 + 股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |

## 5. 下一步

1. 为 5 家 A 股独有银行和全部 21 条建立 B1 原始业务证据记录；把 8 组 A/H 的行业级路由证据提升为 issuer-level B1 证据，并替换三条媒体来源。
2. 获取 13 家发行主体的首报 FY2025 年报（A 股 CAS、H 股适用准则需分别记录），提取并摘录 B2 组件；A/H 使用同一发行主体的总普通股数，H 股股数需与 H 股申报交叉核对。
3. 解决股本口径（金额行 vs 股数、面值、库存股）、优先股/永续债/其他权益工具的分类和金额单位、goodwill/intangibles 的 NCI 分摊、EPS 参与股与其他权益工具分配等政策/契约问题。
4. 编写非美国 source adapter 与 CAS/IFRS 字段映射，再把本轮 evidence 接入 B2 影子桥；在任何公开政策变更前，不改变公开数值、路由资格或信号。
5. 已撤回银行协议的便利源快照只可作字段盘点参考；不得用它恢复估值或冒充 B2 来源。

## 6. 验证

- `npm run verify` 退出 **0**：lint；**171 个文件 / 1394 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；104 个源事实文件恢复，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **7 项**盘点测试；`npm run research:v4:priority-nonus21-b1-b2-gap-inventory:check` 退出 **0**，台账可逐字节复算。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号当前 0、参考 39。
- 冻结验证报告 SHA-256 仍为 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`；本轮未抓取新的原始年报、未改公开数据或 UI、未重跑 Playwright/上传门禁。
