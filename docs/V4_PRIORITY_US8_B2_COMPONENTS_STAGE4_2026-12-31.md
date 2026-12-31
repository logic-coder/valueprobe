# V4 优先队列美国 8 条 B2 组件（第四阶段：WAL / RNR 来源覆写与 EPS 分配）（2026-12-31）

状态：**候选影子层进展。** WAL 通过 reviewed 的 0.1 百万美元股东权益表值消除 XBRL 舍入对账差，成为候选 `complete`、`pointEstimateReady=true`；RNR 消费 reviewed 的可赎回 NCI placement 和 EPS 参与股分配后，EPS 已对账、可赎回权益已放置，但仍因商誉/无形资产对可赎回 NCI 的分摊未披露而不能点估。公开政策哈希、公开数值、撤下名单和信号状态未改变；未推送、未部署。

前序：[第三阶段](V4_PRIORITY_US8_B2_COMPONENTS_STAGE3_2026-12-30.md)。历史阶段台账保持不变。

来源证据：[priority-us8-stage4-equity-components-2026-12-31.json](../scripts/research/v4-evidence/priority-us8-stage4-equity-components-2026-12-31.json)；影子台账：[v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json](evidence/v4-priority-us8-b2-components-stage4-shadow-2026-12-31.json)；适配器：[equityBridge.js](../src/lib/equityBridge.js)。

后续阶段：RNR 的商誉/无形资产 NCI 缺口已由 [美国 B2 第五阶段](V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md) 的公司 8-K 补充材料关闭；本文件保留为阶段 4 历史批次记录。

统一缺口登记册：后续 [优先队列权益桥剩余契约缺口统一登记册](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md) 汇总美国 8 条与非美国 B2 的 13 个 open-gap 主体；本阶段历史影子保持字节不变。

## 1. 本阶段代码边界

- `src/lib/equityBridge.js` 的 `equityBridgeFromFacts` 新增 opt-in 的 `sourceOverrides`。只有开启时，来源复核的 `parentEquity`、`totalEquity`、`noncontrollingInterest`、`redeemableNoncontrollingInterest`、`temporaryEquity` 组件才会覆盖机器事实；历史阶段不开启，输出保持原样。
- EPS 支持可选的 `participatingShareAllocation`：从 basic 和 diluted 的 numerator 中扣除，并追加分配后 numerator 字段；只有提供该字段时才写这些字段，既有 EPS 输出不变。第四阶段由 `sourceOverrides` + 独立 reviewed `epsEvidence` 注入。
- 机器 `facts` 仍保留在桥输出中作为对照；reviewed 组件及其来源记录在证据文件和 `sources` 中。本阶段没有把候选结果接入 hashed v4 或公开工件。

## 2. WAL

- 采用 2025 10-K 的 Consolidated Statements of Stockholders’ Equity（0.1 百万美元口径）：优先股 `$294.5m`、NCI `$293.3m`、total equity `$7,945.9m`；parent equity `$7,652.6m` 由 total equity 减 NCI 得出，也等于优先股、普通股/APIC、库存股、AOCI、留存收益各行之和。资产负债表仍按整数百万美元列示为 `$295m` / `$293m` / `$7,946m`。
- 来源覆写后：parent common equity `$7,358.1m`、普通账面 **`$67.1915`**；有形普通股权益 `$6,709.1m`、有形账面 **`$61.2651`**；`reconciliation` 差额 0；EPS 已对账；期末精确股数 109,509,381 股。
- 候选桥：`complete`、`pointEstimateReady=true`、`gapReasons=[]`；公司披露的普通账面 `$67.20` 是整数百万口径的对应值。

## 3. RNR

- 可赎回 NCI `$7,602,092` 千美元现在通过 reviewed 组件以 `outside-parent-equity` placement 被桥消费，`otherClaimsStatus=placed`。
- Note 13 的参与股分配 `$42,424` 千美元现在从 net income available to common `$2,646,959` 千美元中扣除，EPS numerator 为 `$2,604,535` 千美元；basic `$56.23` / diluted `$56.03` 对账通过。
- 仍缺 10-K 对合并商誉 `$300,534` 千美元与无形资产 `$332,553` 千美元在 RenaissanceRe 普通股与 redeemable NCI 持有人之间的分摊披露；两者 deduction 仍为 null，桥仍为 `book-complete-tangible-pending`、`pointEstimateReady=false`。
- `gapReasons` 只列两个实质缺口：`GOODWILL_NCI_ALLOCATION_UNVERIFIED`、`INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`。`b2Bridge.reasons` 还保留非阻断的 `REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED` 记录。

## 4. 阶段状态

阶段计数：`sourceReviewed=8`、`sourcePending=0`、`complete=4`、`completeWithDateDisclosure=3`、`bookCompleteTangiblePending=1`、`incomplete=0`、`pointEstimateReady=4`。

可点估候选：JXN、LNC、NLY、WAL。AGNC、ARCC、SYF 仍为 `complete-with-date-disclosure`；RNR 仍为 `book-complete-tangible-pending`。所有条目 `usedForPublication=false`。

## 5. 验证

- `npm run verify` 退出 **0**：lint；**172 个文件 / 1402 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；104 个源事实文件恢复，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **6 项**第四阶段测试及 **2 项**权益桥 opt-in 单元测试；B1 与 B2 第一、第二、第三、第四阶段影子复算全部退出 0。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号保持 paused、当前 0 行。
- 冻结验证报告 SHA-256 仍为 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`；本轮未改公开数据或 UI，未重跑 Playwright/上传门禁。
