# V4 优先队列美国 8 条 B2 组件（第二阶段：AGNC）（2026-12-30）

> 后续（2026-12-30，第三阶段）：LNC、NLY、RNR、WAL 已补入来源组件，8 条美国标的全部完成 B2 来源复核；最新进度与剩余契约缺口见 [V4_PRIORITY_US8_B2_COMPONENTS_STAGE3_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE3_2026-12-30.md)。

状态：**持续目标中的候选阶段记录。** AGNC 已补入原始 10-K 的 B2 组件；8 条美国标的中已有 4 条来源复核完成、4 条仍待核。JXN 仍是唯一候选 `pointEstimateReady=true`；ARCC、SYF、AGNC 均因使用晚于期末的精确封面股数而保持 `complete-with-date-disclosure` / 点估关闭。公开批次、政策哈希、公开数值、撤下名单和暂停信号均未改变；未推送、未部署。

前序：[B2 第一组件阶段](V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md)、[B1 候选复核](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md)。前序台账保留不改。

## 1. AGNC 本轮补证

来源：[priority-us8-agnc-equity-components-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-agnc-equity-components-2026-12-30.json)。

- 合并资产负债表：Total stockholders’ equity `$12,393,000,000`；Goodwill `$526,000,000`；没有 NCI 行，也没有无形资产资产项。
- 优先股：GAAP 账面价值 `$1,968,000,000`；公司同时披露 aggregate liquidation preference `$2,033,000,000`。本轮 B2 按 GAAP 优先股账面价值扣除；**政策上究竟应按账面价值还是清算优先权扣除，仍保持 open question**。
- 10-K 的 net book value per common share `$9.35` 和 tangible net book value `$8.88` 使用优先股清算优先权与期末约 1,107.6 百万股（报表按 0.1 百万取整）。本候选按 GAAP 优先股账面价值，并使用 2026-01-31 封面日精确 1,108,770,670 股；候选普通账面为 **$9.4023/股**，有形账面为 **$8.9279/股**，与公司披露不是同一口径。
- 候选结果：母公司普通股权益 `$10,425,000,000`；有形普通股权益 `$9,899,000,000`；状态 `complete-with-date-disclosure`、`pointEstimateReady=false`。

## 2. 当前 8 条状态

| 标的 | B2 来源状态 | B2 状态 | pointEstimateReady |
| --- | --- | --- | --- |
| AGNC | candidate reviewed | complete-with-date-disclosure | false |
| ARCC | candidate reviewed | complete-with-date-disclosure | false |
| JXN | candidate reviewed | complete | **true** |
| LNC | pending source review | incomplete | false |
| NLY | pending source review | book-complete-tangible-pending | false |
| RNR | pending source review | book-complete-tangible-pending | false |
| SYF | candidate reviewed | complete-with-date-disclosure | false |
| WAL | pending source review | book-complete-tangible-pending | false |

计数：sourceReviewed **4**、sourcePending **4**、complete **1**、completeWithDateDisclosure **3**、bookCompleteTangiblePending **3**、incomplete **1**、pointEstimateReady **1**。全部条目的 `usedForPublication=false`。

剩余缺口：GOODWILL_EVIDENCE_MISSING 2、GOODWILL_NCI_ALLOCATION_UNVERIFIED 2、INTANGIBLES_EVIDENCE_MISSING 1、INTANGIBLES_NCI_ALLOCATION_UNVERIFIED 3、PREFERRED_EQUITY_EVIDENCE_MISSING 1、REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED 1、PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH 1、EPS_DILUTED_RECONCILIATION_MISMATCH 1。

## 3. 台账与下一步

- 新台账：[v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-components-stage2-shadow-2026-12-30.json)。
- 生成命令：`npm run research:v4:priority-us8-b2-components-stage2-shadow` / `:check`。
- 仍待核的 4 条：LNC（优先股、无形资产、NCI 复核）、NLY（商誉、无形资产 NCI 分摊）、RNR（可赎回 NCI、商誉/无形资产、EPS 差异）、WAL（100,000 美元取整差异、NCI 分摊和封面股数）。
- 8 条美国标的之后，再盘点 21 条非美国挂牌优先标的的 B1/B2 数据契约缺口。
- 不接入 hashed v4、不改公开工件或问题登记、不恢复撤下估值；激活仍需新政策版本与独立复核。

## 4. 验证

新增测试：[v4-priority-us8-b2-components-stage2-shadow.test.js](../tests/unit/v4-priority-us8-b2-components-stage2-shadow.test.js)（5 项）。

- `npm run verify` 退出 **0**：lint；**169 个文件 / 1380 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- 本批新增 **5 项** AGNC 阶段测试；`npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:priority-us8-b2-components-stage2-shadow:check` 与上一阶段影子复算均通过。
- 公开指纹保持不变：批次 `571bc304…`，工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`；929 有值 / 190 拒估 / 8 条撤下；信号暂停（当前 0 / 参考 39）。
- 本轮未改 UI 或公开数据，未重跑 Playwright/上传门禁。
