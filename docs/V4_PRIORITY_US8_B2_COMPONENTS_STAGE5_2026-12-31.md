# V4 优先队列美国 8 条 B2 组件（第五阶段：RNR 商誉/无形资产 NCI 分摊关闭，2026-12-31）

状态：**候选影子层进展。** 本阶段仅更新 RNR。公司 2025 Q4 财务补充材料（8-K Exhibit 99.2）的每股账面价值到有形账面价值调节表，从归属于 RenaissanceRe 的普通股权益出发，明确扣除全部 **633.1 百万美元**收购相关商誉及其他无形资产；可赎回 NCI 7,602,092 千美元已列在股东权益之外。该口径支持 RNR 的商誉与无形资产 NCI 份额均为 0，RNR 由 `book-complete-tangible-pending` 变为 **`complete`、`pointEstimateReady=true`**。公开政策哈希、公开数值、撤下名单和信号未变；未推送、未部署。

前序：[第四阶段](V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md)。历史阶段台账保持不变。

原始证据：[priority-us8-stage5-equity-components-2026-12-31.json](../scripts/research/v4-evidence/priority-us8-stage5-equity-components-2026-12-31.json)；影子台账：[v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json](evidence/v4-priority-us8-b2-components-stage5-shadow-2026-12-31.json)；脚本：[v4-priority-us8-b2-components-stage5-shadow.mjs](../scripts/research/v4-priority-us8-b2-components-stage5-shadow.mjs)；测试：[v4-priority-us8-b2-components-stage5-shadow.test.js](../tests/unit/v4-priority-us8-b2-components-stage5-shadow.test.js)。

## 1. 新增来源与核算

Q4 2025 Financial Supplement（Form 8-K Exhibit 99.2，accession `0000913144-26-000003`，2026-02-03）第 30–31 页的 **Tangible Book Value Per Common Share** 调节：

| 项目 | 2025-12-31 |
| --- | ---: |
| 每股账面价值（Book value per common share） | $247.00 |
| 减：收购相关商誉及其他无形资产 | ($14.40) |
| 减：其他商誉及无形资产 | ($0.21) |
| 减：收购相关购买会计调整 | ($2.29) |
| 有形每股账面价值（Tangible book value per common share） | $230.10 |

- 脚注 (1) 明确 2025-12-31 收购相关商誉及其他无形资产为 **$633.1 million**（Validus $408.0m、TMR $25.0m、Platinum $200.1m），与 2025 10-K 的合并商誉及无形资产 **$633,087 thousand** 一致。
- 每股金额 14.40 美元 × 期末 43,961,539 股 ≈ 633.0 百万美元，与上述 633.087 百万美元一致。
- 该调节的起点是归属于 RenaissanceRe 的普通股权益（扣除优先股后）；可赎回 NCI $7,602,092 thousand 在合并资产负债表上位于负债与股东权益之间，未包含在该普通股权益内。公司仍从普通股权益中扣除全部合并商誉及无形资产，即把全部商誉/无形资产归属普通股；因此本桥将 RNR 的 `nciShareOfGoodwill` 与 `nciShareOfIntangibles` 均消费为 0。
- 脚注 (2) 另扣除投资于联营/合营企业的 $8.9 million 商誉及无形资产；脚注 (3) 另扣除收购相关购买会计调整（含未摊销 VOBA、收购成本及准备金公允价值调整）。这些不在本桥的商誉/无形资产输入范围内，因此本桥有形普通股权益高于公司非 GAAP 有形每股账面价值约 $2.50/股。

## 2. RNR 桥接结果

- 归属于 RenaissanceRe 的股东权益 $11,608,657 thousand；优先股 $750,000 thousand；普通股权益 $10,858,657 thousand；普通账面 **$247.0036/股**。
- 商誉扣减 **$300,534 thousand**；无形资产扣减 **$332,553 thousand**；有形普通股权益 **$10,225,570 thousand**；有形账面 **$232.6026/股**。
- 可赎回 NCI $7,602,092 thousand 保持 `outside-parent-equity` placement；`otherClaimsStatus=placed`；bridge reasons 仅剩非阻断的 `REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_RECORDED`，`gapReasons=[]`。
- EPS 保持 Note 13 参与股分配 $42,424 thousand 后的分子 $2,604,535 thousand；基本 $56.23 / 稀释 $56.03 对账；期末精确股数 43,961,539 股。
- 与公司非 GAAP 有形每股账面价值 $230.10 的差异：本桥扣除 $300,534 + $332,553 = $633,087 thousand，公司另扣除 $8.9m 权益法商誉/无形资产及收购相关购买会计调整（截至 2025-12-31 的准备金公允价值调整等）约 $100.8m；桥的有形普通股权益 $10,225,570 thousand 对应 $232.6026/股。公司调节支持的是“全集团商誉/无形资产全部归属普通股”，不把公司额外扣除的项目加入桥的输入。

## 3. 阶段状态

阶段计数：`sourceReviewed=8`、`sourcePending=0`、`complete=5`、`completeWithDateDisclosure=3`、`bookCompleteTangiblePending=0`、`incomplete=0`、`pointEstimateReady=5`。

可点估候选：JXN、LNC、NLY、WAL、**RNR**。AGNC、ARCC、SYF 仍为 `complete-with-date-disclosure`（股数日期在期末之后，不可点估）。美国 B2 的商誉与无形资产 NCI 分摊缺口均为 0。

非美国 B2 的 12 家待分摊发行人仍保持 `book-complete-tangible-pending`；其缺口与跨队列缺口登记册见 [统一缺口登记册报告](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md)。统一登记册已刷新为 registerVersion 2，RNR 已由本阶段来源证据关闭并从 open-gap 主体中移除；候选政策情景也已同步刷新到本阶段。

## 4. 验证

- `npm run verify` 退出 **0**：lint；**190 个测试文件 / 1524 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。测试阶段 Duration 73.17 秒。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；源事实归档有效，104 个文件，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **6 项** US8 阶段 5 测试；阶段 5 影子 `--check` 退出 0；阶段 1–4 美国影子与非美国阶段 1–13 历史记录保持可复算。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- 未改 `public/` 或 UI，未重跑 Playwright/上传门禁；未推送、未部署。

## 5. 后续

1. 以本阶段 RNR 来源关闭更新跨队列缺口登记册与候选政策情景：美国 B2 开放缺口为 0；跨队列 open-gap 主体由 13 降为 12（全部为非美国）。
2. 非美国无形资产 NCI 分摊仍未决定；该缺口不因本阶段 RNR 关闭而解决。
3. 继续保持公开政策、公开数值、撤下名单与信号不变，不推送、不部署。