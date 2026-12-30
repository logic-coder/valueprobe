# V4 优先队列美国 8 条 B2 组件补证（2026-12-30）

> 后续（2026-12-30，第二阶段）：AGNC 已补入来源组件；本轮记录仍为第一阶段的 3 条已复核 / 5 条待核状态，最新进度见 [V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md)。

状态：**持续目标中的 B2 阶段记录，尚未完成 8 条覆盖。** 本轮用原始 10-K 为 ARCC、JXN、SYF 补了 B2 组件；JXN 达到候选 `complete` / `pointEstimateReady=true`，ARCC、SYF 为 `complete-with-date-disclosure`（精确封面股数晚于期末），其余 5 家仍待核。公开批次、政策哈希、公开数值、撤下名单和暂停信号均未改变；未推送、未部署。

前序记录：[B1 候选复核](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md)、[B2 机器首轮](V4_PRIORITY_US8_B2_MACHINE_PASS_2026-12-30.md)。本阶段不改变 B1 的 8 条 verified 结论。

## 1. 本轮组件证据

来源：[priority-us8-equity-components-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-equity-components-2026-12-30.json)。每条都带原始 10-K 的 accession、filed 日期、位置和摘录；所有摘录从对应 10-K 解码文本提取。

### JXN

- 合并资产负债表列示 Series A 优先股 22,000 股、`$533,000,000`；Total shareholders’ equity `$9,953,000,000`；Noncontrolling interests `$389,000,000`；Total equity `$10,342,000,000`。
- 资产负债表资产项没有 goodwill 或 intangible assets 行，10-K 也未出现相应余额或附注；递延获客成本（DAC）单列，未被当作无形资产。
- 期末 common stock 为 66,825,632 股（最终报告封面为 2026-02-18 的 70,681,886 股，包含第一季度后续发行；B2 使用期末同日精确股数）。
- 候选结果：母公司普通股权益 `$9,420,000,000`；普通账面/股和有形账面/股均为 **$140.9639**；状态 `complete`、`pointEstimateReady=true`。

### ARCC

- 合并资产负债表只有普通股、股本溢价和累积未分配收益；没有优先股、NCI、goodwill 或无形资产行。投资明细中的优先股是组合投资，不是发行人自身的证券。
- 期末 Total stockholders’ equity `$14,318,000,000`；公司披露 Net asset value per share **$19.94**。
- 资产负债表按百万列示 718 百万股（取整）；使用 10-K 封面 2026-01-29 的精确 718,022,845 股，并按方案记录晚于期末的日期。
- 候选结果：普通股权益 `$14,318,000,000`；普通账面和有形账面均为 **$19.9409/股**；状态 `complete-with-date-disclosure`、`pointEstimateReady=false`。

### SYF

- 合并资产负债表列示优先股 `$1,222,000,000`、Goodwill `$1,363,000,000`、Intangible assets, net `$1,255,000,000`；权益部分没有 NCI 行，10-K 也没有 NCI 披露。
- Total equity `$16,766,000,000`；扣除优先股后母公司普通股权益为 `$15,544,000,000`；扣除商誉/无形资产后有形普通股权益为 `$12,926,000,000`。
- 资产负债表按百万列示 347 百万股（取整）；使用 10-K 封面 2026-01-30 的精确 347,596,279 股，并按方案记录晚于期末的日期。
- 候选结果：普通账面 **$44.7185/股**，有形账面 **$37.1868/股**；状态 `complete-with-date-disclosure`、`pointEstimateReady=false`。

## 2. 八条影子状态

| 标的 | B1 候选 | B2 来源状态 | B2 状态 | pointEstimateReady |
| --- | --- | --- | --- | --- |
| AGNC | verified-route / residual-income | pending source review | book-complete-tangible-pending | false |
| ARCC | verified-route / residual-income | candidate reviewed | complete-with-date-disclosure | false |
| JXN | verified-route / residual-income | candidate reviewed | complete | **true** |
| LNC | verified-route / residual-income | pending source review | incomplete | false |
| NLY | verified-route / residual-income | pending source review | book-complete-tangible-pending | false |
| RNR | verified-route / residual-income | pending source review | book-complete-tangible-pending | false |
| SYF | verified-route / residual-income | candidate reviewed | complete-with-date-disclosure | false |
| WAL | verified-route / residual-income | pending source review | book-complete-tangible-pending | false |

计数：sourceReviewed **3**、sourcePending **5**、complete **1**、completeWithDateDisclosure **2**、bookCompleteTangiblePending **4**、incomplete **1**、pointEstimateReady **1**。所有条目的 `usedForPublication=false`；B1 仍为 8 条 verified。

仍开放的 B2 缺口（按标签计数）：GOODWILL_EVIDENCE_MISSING 2、GOODWILL_NCI_ALLOCATION_UNVERIFIED 3、INTANGIBLES_EVIDENCE_MISSING 2、INTANGIBLES_NCI_ALLOCATION_UNVERIFIED 3、PREFERRED_EQUITY_EVIDENCE_MISSING 1、REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED 1、PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH 1、EPS_DILUTED_RECONCILIATION_MISMATCH 1。

## 3. 台账与边界

- 新影子台账：[v4-priority-us8-b2-components-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-components-shadow-2026-12-30.json)。
- 生成命令：`npm run research:v4:priority-us8-b2-components-shadow` / `:check`；旧 B2 机器台账保留不改。
- `pointEstimateReady=true` 只表示候选层 B2 输入完整；JXN 仍未独立复核、未接入新政策版本、未公开发布。
- 未改动 hashed policy 模块、公开工件、问题登记或信号状态；未恢复撤下条目。

## 4. 下一步

继续补 AGNC、LNC、NLY、RNR、WAL 的原始 10-K 权益组件：AGNC 的 NCI/无形资产范围与账面核对、LNC 的优先股/无形资产、NLY 的商誉/NCI 分摊、RNR 的可赎回 NCI/商誉/无形资产/EPS 差异、WAL 的合并权益 100,000 美元差异与封面股数。完成 8 条后，再盘点 21 条非美国挂牌优先标的的 B1/B2 数据契约缺口。

## 5. 验证

新增测试：[v4-priority-us8-b2-components-shadow.test.js](../tests/unit/v4-priority-us8-b2-components-shadow.test.js)（6 项）。

- `npm run verify` 退出 **0**：lint；**168 个文件 / 1375 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- 本批新增 **6 项** B2 组件测试；`npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:priority-us8-b2-components-shadow:check` 与旧 B2 机器台账复算均通过。
- 公开指纹保持不变：批次 `571bc304…`，工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`；929 有值 / 190 拒估 / 8 条撤下；信号暂停（当前 0 / 参考 39）。
- 本轮未改 UI 或公开数据，未重跑 Playwright/上传门禁。
