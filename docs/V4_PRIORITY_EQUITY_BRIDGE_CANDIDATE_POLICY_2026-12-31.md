# V4 优先队列权益桥候选政策 0.1（情景修订 2，2026-12-31）

状态：**候选政策情景，不改变公开 v4 政策。** 按用户对选项 2 的授权，定义并实跑候选权益桥政策 `equity-bridge-candidate-policy-0.1`；情景修订 2 已把 US8 阶段 5（RNR 由公司 Q4 2025 财务补充材料关闭两项缺口）纳入基线。政策规则本身未变；不接入 hashed v4，不改变公开数值、撤下名单或信号，也不构成发布。

机器情景：[v4-priority-equity-bridge-policy-candidate-2026-12-31.json](evidence/v4-priority-equity-bridge-policy-candidate-2026-12-31.json)；政策实现：[equityBridgePolicyCandidate.js](../src/lib/equityBridgePolicyCandidate.js)；情景脚本：[v4-priority-equity-bridge-policy-candidate.mjs](../scripts/research/v4-priority-equity-bridge-policy-candidate.mjs)；测试：[v4-priority-equity-bridge-policy-candidate.test.js](../tests/unit/v4-priority-equity-bridge-policy-candidate.test.js)。

基线：[统一缺口登记册（registerVersion 2）](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md)；[机器登记册](evidence/v4-priority-equity-gap-closure-register-2026-12-31.json)。美国 RNR 来源关闭见 [US8 阶段 5](V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md)。

## 1. 候选政策决定

| 议题 | 候选政策 0.1 的决定 | 适用与效果 |
| --- | --- | --- |
| CAS 商誉的 NCI 份额 | 对采用 CAS 且存在报告商誉和报告 NCI 的发行人，令 `nciShareOfGoodwill=0`，由母公司普通股权益承担全部合并商誉 | CAS 20 规定商誉是合并成本超过应享有可辨认净资产公允价值份额的差额；CAS 8 应用指南明确合并报表商誉不包括子公司归属于少数股东权益的商誉。适用于非美国 CAS 年报；不适用于 US GAAP 的 RNR |
| 无形资产 NCI 份额 | **不作政策分摊决定**；继续要求显式 `nciShareOfIntangibles` | 12 家非美国发行人的无形资产缺口保持不变；不以 NCI/总权益比例或其他代理变量替代 |
| NCI 内其他权益工具 | 子公司发行并计入 NCI 的永续债等工具继续留在 NCI，不重分类为母公司优先股，不从母公司普通股权益扣除 | 中国太保 20,134 百万元、中国平安的定性披露继续保留在 NCI；母公司 `preferredStock` 不变 |
| 每股与股数口径 | 普通账面使用期末普通股股数；基本和稀释 EPS 使用年报披露的加权平均股数及稀释调整；员工持股计划、潜在可转债股数不视为期末已发行普通股 | 中国太保 5.56/5.54 与中国平安 7.68/7.44 的候选计算不变；库存股与回购注销按期末/历史精确保留 |
| 单独列示的土地使用权 | 单独列示的土地使用权加入有形普通股权益的无形资产扣除输入 | 建设银行集团土地使用权 11,548 百万元与报告无形资产 5,611 百万元合并为 17,159 百万元政策输入；母行 11,036 百万元仅作来源对照；NCI 分摊缺口仍在 |
| 美国 GAAP / 可赎回 NCI | 不把 CAS 商誉规则外推到美国发行人；美国条目沿用各自来源复核结果 | RNR 的两项 NCI 缺口已由 US8 阶段 5 的公司 8-K 补充材料关闭，并非由本 CAS 政策关闭；其余美国条目状态不变 |

政策依据（外部准则与解释）：[CAS 20 企业合并](https://www.asc.net.cn/Learning/RegulationContent.aspx?RegulationID=9558D13B-6E32-4070-A3D7-E5458F703D25)、[CAS 8 应用指南中关于少数股东商誉的问答](http://wlnsrxt.shaanxi.chinatax.gov.cn:88/detail?id=960896000000000)。这些是政策基础，不替代发行人特定披露。

## 2. 情景结果（修订 2）

情景把 8 条美国 B2 与非美国 B2 适用 13 家 / 21 条挂牌放在同一口径下比较。基线已包含 RNR 的来源关闭，因此美国 B2 没有开放缺口。

| 指标 | 基线（来源层，修订 2） | 候选政策 0.1（修订 2） |
| --- | ---: | ---: |
| B2 发行人数 / 挂牌数 | 21 / 29 | 21 / 29 |
| `complete` | 6 | 6 |
| `complete-with-date-disclosure` | 3 | 3 |
| `book-complete-tangible-pending` | 12 | 12 |
| 候选 `pointEstimateReady` | 6 | 6 |
| 开放缺口主体（open-gap） | 12 | 12 |
| 商誉 NCI 分摊缺口 | 10 | **0** |
| 无形资产 NCI 分摊缺口 | 12 | 12 |
| 单缺口主体 | 2 | **12** |
| 双缺口主体 | 10 | **0** |

- 政策关闭了 **10 项非美国商誉 NCI 分摊缺口原因**：兴业银行、浦发银行、招商银行、农业银行、交通银行、工商银行、中国银行、建设银行、中国太保、中国平安。对应桥输出中这些发行人的商誉扣减额由 null 变为报告商誉全额，`GOODWILL_NCI_ALLOCATION_UNVERIFIED` 从缺口原因中消失。
- **没有产生新的可点估发行人**：这 10 家仍都缺无形资产 NCI 分摊，12 家非美国待分摊发行人仍全部保持 `book-complete-tangible-pending`、`pointEstimateReady=false`；候选可点估保持 6/21 家（美国 5 + 平安银行 1）。
- **建设银行政策输入**：无形资产输入由 5,611 百万元调整为 17,159 百万元（加入单独列示土地使用权 11,548 百万元），商誉扣减变为 2,416 百万元；但因无形资产 NCI 分摊未披露，仍不可点估。
- **中国太保 / 中国平安**：商誉扣减分别变为 1,357 百万元和 38,130 百万元；EPS 与普通账面值保持不变；NCI 内永续债仍留在 NCI，未转作母公司优先股。
- **平安银行（Ping An Bank）**：保持 `complete`、`pointEstimateReady=true`；政策不改变其既有结果。
- **RNR / 美国其他条目**：RNR 已由 US8 阶段 5 来源证据关闭两项缺口，成为 `complete`、`pointEstimateReady=true`；AGNC、ARCC、SYF 仍因股数日期在期末之后不可点估；JXN、LNC、NLY、WAL 保持可点估。美国 B2 的商誉/无形资产 NCI 缺口均为 0。

## 3. 仍未决定的部分

本次政策版本没有为无形资产的 NCI 分摊选择代理方法，原因是已检索的 12 家非美国年报未披露该份额；若按 NCI/总权益或其他公式估算，会把未经披露的金额变成候选点估输入。该决定需要额外明确授权。

- **无形资产缺口**：仍影响全部 12 家非美国待分摊发行人；
- 因此当前仍有 12 个 open-gap 主体、20 条挂牌没有候选值；候选可点估 6/21 家。
- RNR 不再属于 open-gap；其关闭来自公司 8-K 补充材料，不属于本候选政策的无形资产分摊决定。

如果用户授权明确的无形资产 NCI 分摊公式，可以把它作为政策 0.2 的独立候选情景追加，而不覆盖本版本、不修改公开 v4。当前候选清单仍将非美国无形资产缺口保持 open。

## 4. 公开边界与验证

- 政策模块只被候选情景脚本引用，没有被 hashed v4 或公开政策路径引用。公开 policyHash 仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；公开批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- `npm run verify` 退出 **0**：lint；**190 个测试文件 / 1524 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。测试阶段 Duration 83.52 秒。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；源事实归档有效，104 个文件，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 登记册 6 项测试与候选政策 7 项测试均通过；登记册 `registerVersion=2` 和候选政策 `scenarioRevision=2` 的 `--check` 均退出 0；阶段 1–13 历史影子保持可复算。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- 未改 `public/` 或 UI，未重跑 Playwright/上传门禁；未推送、未部署。
- 未改 `public/` 或 UI，未推送、未部署。

## 5. 文件

- [机器情景](evidence/v4-priority-equity-bridge-policy-candidate-2026-12-31.json)
- [候选政策模块](../src/lib/equityBridgePolicyCandidate.js)
- [情景脚本](../scripts/research/v4-priority-equity-bridge-policy-candidate.mjs)
- [7 项测试](../tests/unit/v4-priority-equity-bridge-policy-candidate.test.js)
- [统一缺口登记册（修订 2）](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md)