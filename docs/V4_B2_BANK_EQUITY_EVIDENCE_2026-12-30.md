# V4 B2 银行权益证据补证与影子更新（2026-12-30）

状态：**候选/影子层的银行权益证据更新已完成；未推送、未部署。** 公开主张仍为 `research-preview`；公开批次仍为 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`（929 有值 / 190 拒估 / 8 条 `KNOWN_FACT_ISSUE_WITHHELD`）；政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；信号仍暂停（当前 0 / 参考 39）。本批没有修改 hashed policy 模块、公开工件或公开主张，也没有恢复任何撤下估值。

前一轮记录：[V4_B1_B2_CANDIDATE_2026-12-30.md](V4_B1_B2_CANDIDATE_2026-12-30.md)。前一轮影子台账 [v4-b1-b2-shadow-2026-12-30.json](evidence/v4-b1-b2-shadow-2026-12-30.json) 保留不改；本批新增 [v4-b1-b2-shadow-bank-evidence-2026-12-30.json](evidence/v4-b1-b2-shadow-bank-evidence-2026-12-30.json)。

## 1. 范围与证据

本批只补前一轮明确列出的 B2 银行缺口，并复核 IBKR 无形资产 NCI 归属：

- 补 BPOP、WTFC 的优先股与 NCI 证据，以及 WTFC、UBSI 的商誉/无形资产范围。
- 使用各公司 10-K 的合并资产负债表、权益附注、无形资产附注和 MD&A 非 GAAP 对账；金额从千美元换算为 USD，股数保留股。
- 所有候选组件、原文摘录和来源放在 [equity-bridge-components-2026-12-30.json](../scripts/research/v4-evidence/equity-bridge-components-2026-12-30.json)。14 条独立摘录已与对应 10-K 原文核对，未发现缺失。
- 前一轮的 companyfacts 切片 [bank-equity-bridge-facts-2026-12-30.json](../scripts/research/v4-evidence/bank-equity-bridge-facts-2026-12-30.json) 保留不改；新组件在影子脚本中作为显式 overlay 应用。

原始 10-K：[BPOP](https://www.sec.gov/Archives/edgar/data/763901/000119312526085756/d17859d10k.htm)（2026-03-02）、[WTFC](https://www.sec.gov/Archives/edgar/data/1015328/000101532826000007/wtfc-20251231.htm)（2026-02-26）、[RJF](https://www.sec.gov/Archives/edgar/data/720005/000072000526000086/rjf-20260930.htm)（2026-11-24）、[UBSI](https://www.sec.gov/Archives/edgar/data/729986/000119312526081470/d90970d10k.htm)（2026-02-27）、[IBKR](https://www.sec.gov/Archives/edgar/data/1381197/000138119726000062/ibkr-20251231.htm)（2026-02-27）。

## 2. 候选结果

| 标的 | 财年末 | 母公司权益（千美元） | 优先股（千美元） | NCI（千美元） | 商誉 + 无形资产（千美元） | 期末股数 | 普通账面/股 | 有形账面/股 | 候选状态 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| BPOP | 2025-12-31 | 6,249,079 | 22,143 | 0（无 NCI 行） | 789,954 + 5,076 | 65,719,385 | 94.7504 | 82.653 | 完整；候选可出值 |
| WTFC | 2025-12-31 | 7,258,715 | 425,000 | 0（无 NCI 行） | 797,960 + 97,999 | 66,974,913 | 102.0340 | 88.6564 | 完整；候选可出值 |
| RJF | 2026-09-30 | 13,128,000 | 0 | 76,000 | 1,890,000 + 728,000 | 192,009,147 | 68.3717 | 未决 | 商誉/无形资产 NCI 分摊未披露 |
| UBSI | 2025-12-31 | 5,495,983 | 0 | 0（无 NCI 行） | 2,018,848 + 32,267 | 139,880,247 | 39.2906 | 24.6273 | 完整；候选可出值 |
| IBKR | 2025-12-31 | 5,363,000 | 0 | 15,109,000 | 0 + 52,000 | 445,439,858（封面日） | 12.0398 | 未决 | 无形资产 NCI 分摊未披露 |

这些是候选层原始计算结果，**不是公开值、不是估值区间、不是投资目标**。B2 状态为 complete 的三家仍因既有 `KNOWN_FACT_ISSUE_WITHHELD` 而不会进入公开工件。

### BPOP

10-K 合并资产负债表列示 Preferred stock 22,143、Total stockholders’ equity 6,249,079，权益部分没有非控股权益行；companyfacts 也没有 `MinorityInterest` 或“总权益含 NCI”标签。MD&A Table 12 从 Total stockholders’ equity 出发，扣除 Preferred stock 22,143、Goodwill 789,954、Other intangibles 5,076，得到 Total tangible common equity 5,431,906；表中 Common shares outstanding at end of period 为 65,719,385，Tangible book value per common share 为 $82.65。

候选桥使用同一组 10-K 数据得到：母公司普通股权益 6,226,936 千美元、普通账面 $94.7504/股、有形普通股权益 5,431,906 千美元、有形账面 $82.653/股；与公司非 GAAP 对账一致。该 10-K 中 2003 Series A 优先股为永续、非转换、可按公司选择（经美联储同意）赎回的优先股，列示于股东权益并已包含在优先股扣除中；没有发现临时权益、夹层权益或单独的可赎回 NCI 行。

### WTFC

10-K 合并资产负债表列示 Series F 优先股 17,000 股、425,000 千美元，Total shareholders’ equity 7,258,715 千美元；没有非控股权益行。NCI 相关词在 10-K 正文中没有出现，companyfacts 也没有 `MinorityInterest` 标签。非 GAAP 对账列示优先股 425,000、收购相关无形资产 895,959（商誉 797,960 + 其他收购相关无形资产 97,999），Total tangible common shareholders’ equity 为 5,937,756 千美元；期末实际普通股 66,974,913 股（67,062,182 发行 − 87,269 库存），公司表中按千股列示为 66,975，Tangible book value per common share 为 $88.66。

候选桥得到母公司普通股权益 6,833,715 千美元、普通账面 $102.034/股、有形普通股权益 5,937,756 千美元、有形账面 $88.6564/股；与公司非 GAAP 对账一致。公司后又披露 2026-02-24 封面日普通股 67,270,487 股；B2 使用期末同日股数，不借用封面股数。

### UBSI

10-K 写明目前没有已发行优先股；合并资产负债表没有 NCI 行，companyfacts 没有 `MinorityInterest` 或总权益含 NCI 标签，10-K 正文也没有“noncontrolling”披露。Note E 列示 Core deposit intangible assets 的 gross carrying amount 137,929 千美元、累计摊销 105,662 千美元、净额 32,267 千美元；商誉 2,018,848 千美元已在 B2 中单独扣除。

10-K 资产负债表列示 issued common stock 150,856,999 股、库存股 10,976,752 股，因此财年末流通普通股为 **139,880,247 股**。后来 2026-01-31 封面日股数为 139,419,485 股；前一轮影子桥使用了后者，本批按 B2 契约改用与资产负债表同日的 139,880,247 股。由此普通账面从 $39.4205 变为 $39.2906/股，有形普通股权益为 3,444,868 千美元、有形账面 $24.6273/股。

### RJF：仍待核

2026-09-30 资产负债表列示 Total equity attributable to RJF 13,128 百万美元、Noncontrolling interests 76 百万美元、Total shareholders’ equity 13,204 百万美元；优先股为 0。权益变动表列示 NCI 期初 1 百万美元、收购 GreensLedge Holdings LLC 多数权益增加 40 百万美元、其他变动 35 百万美元、期末 76 百万美元。Note 3 说明 GreensLedge 收购确认了 133 百万美元商誉和 31 百万美元可辨认无形资产。

10-K **没有披露 NCI 在 GreensLedge 商誉或可辨认无形资产中的份额**，也没有给出母公司范围的分摊。公司自身的非 GAAP 有形普通股权益定义从归属于 RJF 的普通股权益中扣除全额商誉/可辨认无形资产（并扣除相关递延所得税负债），不能作为该分摊的证明。因此 RJF 维持 `book-complete-tangible-pending`，普通账面可计算为 $68.3717/股，但无形/有形范围不出值。

### IBKR：仍待核

复核首报原始 10-K：合并资产负债表列示母公司权益 5,363 百万美元、NCI 15,109 百万美元、总权益 20,472 百万美元；优先股授权 10,000 股、已发行/流通 0；没有商誉；无形资产附注列示净额 52 百万美元。10-K 没有披露这 52 百万美元合并无形资产在母公司/NCI 之间的归属，也没有同一日期的母公司与 Holdings 会员权益对账；因此仍保留 `INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`，不从母公司权益直接扣全部 52 百万美元。

## 3. 更新后的影子台账

- 新台账：[v4-b1-b2-shadow-bank-evidence-2026-12-30.json](evidence/v4-b1-b2-shadow-bank-evidence-2026-12-30.json)。
- 生成器：[v4-b1-b2-bank-evidence.mjs](../scripts/research/v4-b1-b2-bank-evidence.mjs)；命令：`npm run research:v4:b1-b2-bank-evidence` / `npm run research:v4:b1-b2-bank-evidence:check`。
- B1 部分沿用前一轮（11 条记录、8 条 verified-route、3 条 pending-model、4 条身份控制仍冲突/不可用）；B1 未变。
- B2 5 条 residual 候选：3 条 complete（BPOP、WTFC、UBSI），2 条 `book-complete-tangible-pending`（RJF、IBKR），0 条 incomplete；**3 条 B2 候选 `pointEstimateReady=true`**。所有 5 条的 `usedForPublication=false`。
- B2 `pointEstimateReady=true` 只表示候选层输入证据和算式完整，不是发布、不是独立复核、也不是恢复估值。前一轮台账仍记录当时的 0 条 ready 状态。

## 4. 验证

新增测试：[v4-b2-bank-equity-evidence.test.js](../tests/unit/v4-b2-bank-equity-evidence.test.js)（9 项）。前一轮 B1/B2 测试全部保留并继续通过。

- `npm run verify` 退出 **0**：lint；**165 个文件 / 1358 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- 本批新增 **9 项**测试；前一轮 B1/B2 的 30 项测试继续通过。
- `npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:b1-b2-bank-evidence:check`、`npm run research:v4:b1-b2-shadow:check`（旧台账）与 `npm run research:v4:semantic-scan:check` 均通过。
- 14 条新证据摘录均与对应 10-K 原文核对。
- 本批未改 UI 或公开数据，因此未重跑 Playwright/上传门禁；前一轮公开数据验证结果不变。

## 5. 边界与下一步

- 本批仍不接入当前 hashed v4、不改公开主张、不恢复撤下估值、不推送不部署。
- 激活仍需要新的政策版本、接入 EDGAR/标准化/估值流程，并完成独立复核；B2 候选可出值不等于 B1 或公开资格已激活。
- B2 还需解决 RJF 的 GreensLedge NCI 商誉/无形资产分摊，以及 IBKR 的无形资产 NCI 分摊和全经济口径流量分母。
- 其余 B1 pending 的 ELV、VICI、ELS 仍没有行业模型结论；其他 95 条基线 residual-income 和 29 条优先队列权益桥仍待批量处理。

