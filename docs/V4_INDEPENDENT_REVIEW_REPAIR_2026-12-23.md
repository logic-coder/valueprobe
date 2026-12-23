# v4 独立评审修复 — 2026-12-23

基线：`4dc1f9a`。评审逐项引用了根因、反例、验收条件、实施顺序和下游要求；本轮先复算反例，再按批次修复。未按公司调参，未以贴近报价、恢复旧分数或增加 `pointEstimateAllowed` 数量为目标。结论是：**会计和资格规则更自洽，但验证证据更弱，公开主张仍是 `research-preview`。**

## 本轮的根因与修法

### 1. 单位标准化只做一次

`stockRecord.js` 新增 `standardizeStock(raw)`：一个转换结果同时返回 `stock`、换算后的 `annual` 和 `units`；`toStock(raw)` 仍只返回股票记录，`standardizedAnnual(stock, annual)` 让直接传原始年表的调用方式也能得到同一单位的年表。`inputs.unitBasis` 记录报价/报告/原每股币种、实际换算率、`shareBasisToQuote` 和核验结果。缺汇率或原始每股币种仍有 `UNIT_UNRECONCILED`，不会改用可比较的点估。

复算：把 MSFT 原始快照的每股字段乘 0.5、2、10，再以相反汇率（`per_share_currency=CNY`）输入，主值、band、现金值、资格与边际全部与原始一致（0.5/2/10 倍均通过）。这修掉了旧 `toStock` 只换股票侧、`valueAt` 却拿原始年表所导致的 311.53→505.25 与 comparable 翻转。

### 2. 增量资本回报由财务证据决定，不再由折现率开关

`fundingRoe` 先由最近连续年份的 `incrementalReturnOnEquity` 决定：有效时用 `marginalRoe`；缺新增资本证据时回退 `levelRoe`，并记 `V4_FUNDING_ROE_LEVEL_ONLY`，资格退为 scenario。`fundingRoeScenarios` 同时列出 incremental / book-level / cost-of-equity 三种回报率下的价值。r 只负责折现，**不再有 `marginalRoe < r` 才换回报率的阈值开关**。

复算：合成例的 4% 与 4.01% 收益率现在得到相同 `fundingRoe=10`，价值 109→108.79，而不是换模型；TOL 的 4.9599%→4.9699% 两侧 `fundingRoe=10.9649`、增长率与派息路径相同，价值从 135.14→134.88，资格两侧同为 scenario。旧值在 1bp 间从 162.12、comparable 跳到 27.63、scenario。

注意：`marginalRoe` / `levelRoe` 不是精确的长期预测。研究样本里没有新增资本证据的很多行因此不再给点估；验证配对从 19 降到 0，这是本轮资格审查收紧的直接结果，不是数值调参。

### 3. 再投资时间轴改用年末投资、次年生效

`fundingConsistentOwnerEarnings()` 使用下一年的增长来定今年的留存：E₁=E₀(1+g₁)，Iₜ=(Eₜ₊₁−Eₜ)/fundingRoe，Dₜ=Eₜ−Iₜ，等价于 payoutₜ=1−gₜ₊₁/fundingRoe。终值沿用同一约定。payout 不再 clamp 到 [0,1]：增长超过 fundingRoe 时为负的分配（外部股权资金），标 `V4_GROWTH_EXCEEDS_FUNDING_ROE`、`externalFunding`，只作 scenario。终值增速为 0 是合法输入。

独立验收：E₀=10、g₁=9%、R=r=10% 时，终值增速取 0/1/4/8% 都得 E₁/r=109；旧实现为 102.11/104.52/108.06。固定 R=20%、r 从 8% 升到 12% 的值单调下降；R=r 的零增长特例亦通过。

### 4. 发布、试算、敏感性和反推用同一个核

`inputs.eps` 现在是实际 E₀，不再是使旧水平公式在发布点重合的“等效基数”；新增 `earningsBase`、`firstYearEarnings`、`firstYearDistributable`、`firstYearReinvestment` 等字段明确经济含义。页面的基数、增长、终值、折现、年限和敏感性都调用同一 `fundingConsistentOwnerEarnings()`；`valueBand()` 的 owner 分支用模型自己的四档 `fundingConsistentOwnerBand()`，`buildSensitivityGrid` 同样走动态核。

反向估值新增 `impliedOwnerGrowth()`：只搜索 `[0, fundingRoe]` 的融资可行域，先扫描再按符号变化括根，识别 outside、multiple、flat、unconverged 和边界根；不再从 −99% 到 200% 对整个区间二分。合成例找回 10.00%；定价略高于可行域最高值时报 outside，而不是“市场一定高估”。

### 5. 现金只作交叉核对，比较资格先于边际

主值、主 band 完全由所有者盈利路径决定：`band` 只含本模型四个折现/增速情景；现金与旧 v3 只放在 `extendedBand`。现金值低于主值 75% 标 `V4_CASH_SHORTFALL` 并转 scenario；港股 broad `invest` 现金继续 `V4_CASH_BASIS_BROAD`。

没有新增资本证据的分流（`earnings-proxy`，包括 `cash-conversion`）都只能是 scenario；`payoutSource='cash-conversion'` 时 `cashEvidence='same-observation-cash-proxy'`、`cash.independence='same-observation'`，同时标 `V4_PROXY_PATH` 与 `V4_CASH_PROXY_UNINDEPENDENT`。原先把同一笔现金用于派息再以现金值相同当作支持的问题就此显式记录。对 MSFT 单独倍乘三年 FCF 会改变 `cash.value`，但不改变主值；若原 v3 的现金混合还通过 g* 上限改动过增长，现在 v4 用自身基数重算增长。

`comparisonEligibility.js` 拆出 `quoteComparisonAvailability()`，不再先要边际再判断资格。`publishedValue()` 只有在最终允许比较时写数值 `marginOfSafety`；scenario/non-comparable 为 null，差额放 `scenarioMarginOfSafety`（列表和 summary 也保留这个字段，但不参与正边际排序）。

### 6. 利率证据只在采用币种上解析一次

`v4RateEvidence` 同时返回 yield、as-of、来源、proxy 币种、equity premium、floor/cap、是否触底/封顶、是否 fallback 及原因；`inputs.rate.currency`、`yieldPct` 与 `discountRate` 现在描述同一次解析。0 与负的 10Y 收益率仍是真实观测，按 10% 下限列示为 `DISCOUNT_FLOOR_APPLIED`；缺本地收益率则 `RATE_FALLBACK` + `fallbackApplied`。

复核：腾讯原来在 CNY 报告币种下 `inputs.rate` 却写 USD proxy 4.98且实际用 CNY+6 的 10% 下限。现在 CNY yield=1.5054、discountRate=10、floorApplied=true；把 CNY 删掉时 rate 为 fallback 10、currency=CNY、yieldPct=null、proxy=null、warnings 含 RATE_FALLBACK，且因没有 rate 日期不产生数值边际；不再借 HKD 的 USD proxy 得 10.98。全库报告币种 CNY 而 rate 仍为 `usd_proxy` 的数量为 0。

### 7. 时间连续性与 v3 遗留条件

趋势拟合、连续超额 ROE、增量 ROE 都要求相邻财年连续且没有跨过缺年、亏损年或重复财年；新增一项趋势校验的缺年反例测试。v4 自己的增长上限从自身盈利基数和账面重算；v3 的 `CASH_UNRECONCILED` 不再被原样继承，其他 v3 拒绝仍保留。原 44 条现金否决在新 v4 中变为 25 条 scenario、16 条 non-comparable、3 条 `V4_NO_POSITIVE_VALUE` refused；因此 valued 921（+23）、refused 198（−23）是重算收入，不是清缓存或放宽阈值。

## 前后数字与资格

bishop

| 项目 | 上轮 4dc1f9a | 本轮 |
| --- | ---: | ---: |
| valued / refused | 898 / 221 | **921 / 198** |
| comparable | 470 | **165** |
| scenario | 376 | **703** |
| non-comparable | 52 | **53** |
| pointEstimateAllowed | 470 | **165** |
| 有数值 `marginOfSafety` | 411 条受限记录仍有数值 | **162** |
| 暂停参考表保留信号 | 54 | **35** |

| 标的 | 上一轮 | 本轮 |
| --- | ---: | ---: |
| 小米 HKSE:01810 | 16.81 | 19.31 |
| 阿里 HKSE:09988 | 66.18 | 64.80 |
| AMZN | 95.46 | 91.86 |
| MSFT | 311.53 | 305.68 |
| 腾讯 HKSE:00700 | 299.58 | 309.53 |
| AAPL | 148.09 | 148.40 |

小米、阿里、腾讯、MSFT 本轮仍是 scenario（各自的 `V4_CASH_SHORTFALL`/`V4_FUNDING_ROE_LEVEL_ONLY`/broad cash 或 `V4_MODEL_DISAGREEMENT` 等），所以公开 `marginOfSafety` 为 null；AMZN 仍是 comparable，但按其自身新值和报价的边际为 −187.81。

## 证据状态：比上一轮更弱，不是更强

- 最终留出十年检验仍 **`blocked`**；`V4_RESEARCH_PRIMARY_MARGIN_NOT_MET`、`V4_RESEARCH_SAMPLE_INSUFFICIENT`。严格新增资本证据与 scenario 资格后：可判定正信号 **0**（门槛 7），最小配对 **0**（门槛 20），未解决比例因无信号为 null；经济优势 null，遗漏机会仍 3/3、遗漏率回归 33.33pp；比较覆盖差 −33（门槛 −5）。refusal 2.78% 和 coverageNonInferiority 0 仍通过，但不足以改变 blocked。
- 独立发布样本：**`passed=false`，`powered=false`**。同一 194 家样本，v4 有值 134，非拒绝率 30.93%（要求 ≤25%）；**可比较 0、正信号 0、配对 0**，所以 unresolved share / 经济优势 / 组内回归无定义；比较覆盖差 −105（要求 ≥−6）失败。只有 coverageNonInferiority +3.09pp 通过。
- `research:v4:research:check` 全套通过只代表工件与**当前**计算规则一致，不意味着模型被验证。`--check-claim` 通过，公开主张保持 `research-preview`；`independentApproval=true`（2026-12-23 fresh-context 复核完成，见 [V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md](V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md)）。独立复核通过不等于实证通过，不得写成“已验证”“恢复十年通过”。
- 10 月/新重评效应、样本选择、公司数变化仍是研究限制；本轮没有新增独立前瞻结果（新账本 `awaitingOutcome=224`, `resolvedOutcomes=0`）。

## 工件与验证

- policyHash：`bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5`
- v4 工件 SHA-256：`0e378b78d9af1d78054bfcdc128e08b5ecbaa87041987dc7a83f389d114a96b3`
- 验证报告 SHA-256：`98b18da3e80351be9dabb880c099830273319482b20dc484c62010d39f876d4e`
- publish batch：`d0b5b45f170b0e02ba3ef40f380f22bf2321dd58a677db046923c305b7090787`
- 新前瞻登记：`scripts/research/v4-option3-v44-forward-shadow-ledger-2026-12-23-v3.json` 与 `...protocol-2026-12-23-v3.json`（旧 12-23 v2、12-21 v1 保留；`224` 个基线信号、`35` 个候选、`189` 个仅 V3）。`signals.json` 保持 paused，当前 rows 0、lastQualified 35。
- 验证命令：`npm test` **116 文件 / 1112 项全过**；`npm run verify` 全链通过（lint、单测、17 项 real-company、signals:check、verify:data、static smoke）；`npm run test:e2e` **130 passed / 3 skipped**；`npm run test:e2e:upload` **7 passed**；`npm run research:v4:research:check`、`npm run research:check` 通过；`node ValueProbe-4dc1f9a-audit.js` exit 0（16 条重放一致）；`--check-claim` 为 research-preview。审计脚本保留旧的 `equivalentLevelBase` 对照公式，所以 `Default mismatch` 行仍会报旧式差异；现值验收以 `tests/unit/v4-independent-review.test.js` 的 15 项为准。
- 相应测试：`tests/unit/v4-independent-review.test.js`（单位/汇率等价、ADR 与拆股比例、缺少换算拒绝、109 无超额回报恒等式、终值回报两情景、外部融资、residual 扫描反推、资格、现金代理、利率证据、 freshness、字段语义、缺年趋势、旧现金否决重评）。

## 复查后的第二轮补口（同日，本地未推送）

上一轮复核找出的未闭环项现已补齐：

- **终值新增两个并列情景。** `fundingConsistentOwnerEarnings(..., terminalReturnMode)` 支持 `maintain`（全期沿用当前 fundingRoe）与 `converge-to-cost`（显性期让新增资本回报线性收敛到折现率）。`inputs.terminalReturnScenarios` 在 594 条动态路径中同时列出两者；合成例 R20/r10 得 152.78 对 128.55，二者都只是 model scenario，不称统计置信区间。
- **外部融资缺口可计算。** 主路径按下一年的增长定留存，`payout<0` 直接表示股东注资；新增 `externalEquityFundingPv`（外部股权贡献的现值）与 `selfFundedScenario`（增长与终值增速同时 cap 到 fundingRoe 的自筹替代）和 `externalFunding` 实际缺口标志。当前有 17 条真实存在负分配、`externalEquityFundingPv>0`；只把 `g>R` 但下一年留存仍能自筹的 5 条留在 `V4_GROWTH_EXCEEDS_FUNDING_ROE` 风险提示，不再误记为外部融资。
- **residual 反推也改为边界扫描。** `impliedResidualGrowth` 先在 `[0, ROE]` 取 160 点、加入半美分边界兼容与收敛残差检查，能报告 solved/outside/multiple/flat/invalid/unconverged；原有 46 个 dcf 测试仍通过。旧固定现金路径的 `impliedGrowth` 仍保留原接口和同一现值公式（未声称它可跨模型）。
- **STALE_DATA 按字段标明。** 每条 v4 entry 的 `inputs.freshness` 记录 `earningsDate`、`quoteDate`、`ratesAsOf` 与 `staleFields`。当前仍有 159 条 `STALE_DATA`、其中 13 条允许点估且 margin 有值；它们均标 `staleFields=['earnings']`，报价日另列。报价编辑只改变 quote 日期，不改 `earningsDate`（测试锁定）。评审没有要求把陈旧财报统统禁止点估；这里保留了资格，同时把受影响字段说清楚。
- **方法页/旧记录文案纠正。** 主区间不再声称与 v3 并集；现金说明改为“下一年增长决定当年留存”；负历史/体制不确定不再说终值归零；旧的 D76 文档中阿里终值改为 CNY 3%；并补了 ADR 5 比 1、普通股与 ADS 币种/股数不再二次换算的等价验收。

这些是第二个本地修复批次，尚未推送或部署；当前远端仍是上一批 `7e9fd2c`。

## 没做什么 / 不应声称什么

- 没跑外部独立复核，没改前瞻账本的任何 past/history 数据，也没基于结果挑公司或调阈值。验证报告的数据契约通过仅说明工件 schema/哈希一致。
- 企业年报里的账面权益、再投资资本和实际实现的长期 ROE 仍有测量误差；本轮的 E₁/r 和 R 是同一套会计恒等式的约束，不是对未来收益的预测。
- 对仍无新资本回报证据、低增量回报或高增长样本，应保留“不能给单一点估”的状态，不把它当作失败靠放宽门槛恢复。
