# v4 银行 residual-income driver 验证：设计审计与撤回（2026-12-28）

状态：**在读取任何注册窗口 outcome 之前撤回该前瞻注册**。冻结的协议、ledger 和评分器未改动；撤回只通过旁路记录生效，协议状态仍保留原始文本供审计。撤回不代表“验证失败”，而是这个设计无法回答它声称要回答的问题，且等待成本远高于其决策价值。

## 1. 结论

该 1–3 年银行 driver 验证包含三项可由冻结 input 直接证明的阻断性设计缺陷，以及一项战略性判断：

1. 1 年期模型与 constant-driver 基准**按公式完全相同**；
2. 10–15 年的 ROE/留存 fade 放进 1–3 年评分窗口后，第一年权重为 0、第三年最多只有 0.222，对 fade 的敏感性很低；
3. 模型路径从 2025 年账面值立即起算第 1 年，却标为 FY2027、并用 FY2026 报告 TCE 做基线，模型年份与结果年份**错开一年**；
4. （战略性判断，不是数学证明）最早等 2028-05-01、三年主结果等 2030-05-01，而协议自己声明这个 post-hoc 银行 driver 测试**不提升 public claim**，也不是价格回报/十年安全边际的验证。把等待当依赖、继续为它做工程，是决策价值很低的方向。

因此该分支在 `outcomeRead=false`、`outcomesRead=0` 时撤回。原冻结协议和 ledger 继续原样保留，不再读取或评分该注册窗口。旁路撤回记录：`scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json`（SHA-256 `efeb4c49…`）。

## 2. 三项阻断性缺陷的直接证据（2.4 为战略判断）

### 2.1 H1 是恒等比较，不是验证

对 `n>1`，协议使用的 fade 权重为 `w_t=(t-1)/(n-1)`。当 `t=1` 时 `w_1=0`，于是 `ROE_1=ROE_0`、`k_1=k_0`。模型与 constant-driver 基准在 1 年累计路径上完全一样。

- 冻结 ledger 的 46 个 model-covered 上市行、41 个主发行人均如此；审计证据中 `h1IdenticalListings=46`、`allH1Identical=true`。
- 后续如果要验证 1 年期，该基准比较不能提供任何增量信息。

### 2.2 评分窗口太短，对 fade 的敏感性低

- 41 个主发行人路径的 `residualFadeYears`：最小 **10**、中位数 **13**、最大 **15**。
- 在冻结的 3 年窗口内，只有 `t=2,3` 有非零 fade 权重：分别为 `1/(n-1)`、`2/(n-1)`；第三年最大权重只有 **0.222222**，第二年最大 **0.111111**。
- 这意味着即使银行 ROE 确实向成本率缓慢收敛，1–3 年目标也主要由起始 ROE 和留存决定；模型路径与 no-fade benchmark 的差异被设计压得极小。

### 2.3 模型年份与结果年份错开

- 41 个主发行人的 `inputs.baseAsOf` 都是 **2025-12-31**；模型路径第 1 年的期初账面值（beginningBookPerShare）都直接等于输入 `tangibleBook`，等于 2025 账面值。
- `residualIncomeValue` 循环从 `B_0=tangibleBook` 后立即计算 `t=1`，所以它的第 1 个预测年是 2026（不是 2027）。
- 冻结协议却把这个 `t=1` 路径标为 **FY2027**，并规定结果分母是 first-filed **FY2026** TCE。模型因此跳过 2026 年成长，实际结果则从 2026 年末开始；模型和实际的起点相差一年。
- 这不是可通过读取日或更长等待修复的问题。任何新验证都必须先明确对齐规则：从同一 `B_0` 财年起算，或使用实际 FY2026 TCE 后按原 fade 年序重新锚定，并重新预注册。

### 2.4 战略性判断：等待被误当成工作（不是阻断性数学证明）

- 1 年最早读取 2028-05-01，3 年主结果 2030-05-01；最低 30 个 paired 发行人，样本固定 42 家。
- 协议明确写 `publicClaimEffect: none`，且不检验价格回报或十年安全边际；即使 2030 年结果有利，它仍只是 post-hoc 的探索性子模型诊断。
- 继续为它准备 2027–2029 年 packet、等待年报，而不把资源投向可立即验证的开发性/独立证据，是“刻舟求剑”。

## 3. 撤回记录和不变项

- 设计审计证据：`docs/evidence/v4-bank-driver-validation-design-audit-2026-12-28.json`（SHA-256 `d8f2ae76…`）。
- 旁路撤回：`scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json`，状态 `withdrawn-before-outcome-read-due-to-design-defects`，`doNotReadOrScore=true`。
- 冻结协议 SHA-256 `9c42b5c9…`、ledger SHA-256 `0a398ad3…` 均未改；没有重写或重绑旧协议。
- `outcomeRead=false`、`outcomesRead=0`；没有读取、抓取或评分 FY2027–FY2029 outcome。
- 既有十年协议、30 个信号、公开主张 `research-preview` 和 23 条历史现金流序列均未改。
- 撤回守卫覆盖 capture plan/library 的 `validateOutcomePacket`（按 effective ledger registration）和 CLI（读取任何 packet 前拒绝）；直接 import 冻结的 `scoreBankValidation` 不受运行时守卫阻止，仍是政策/审计边界，不应调用。

## 4. 已消费历史 cohort 的开发性诊断（不是验证）

为了让“不要等”落到可复算的证据上，另做了一个**仅用于开发**的历史诊断。它明确使用已被 v4 开发消费过的 2014/2015 entry-feature cohort，不是独立验证，不能用于 public claim。

- 样本：3 个已提交历史 cohort 文件中的 **38 个 bank-cohort 行、24 个唯一发行人**；筛选只按 residual 模型、SIC 6020–6022、完整 driver 输入、12 月财年和可得的公司事实，不用 outcome 选样。
- 结果源：SEC first-filed 10-K facts 的相关字段；财年区间为 2013–2024（base year 后 1–10 年），全部早于当前注册窗口。
- 校准：模型和实际使用同一 base 财年（`baseAsOf`）起算；这正是对第 2.3 节缺陷的对照。
- baseline 可得性：38 个 cohort 行中，只有 **17 行有正 base-year TCE**（21 行缺基线），base net income 有 31 行；所有指标只从有正基线的 17 行子集开始，不能把 38 当作指标分母。
- `residualFadeYears`（该历史样本）：10–15，中位数 12；38/38 行的 H1 模型与基准完全相同，H3 最大 fade 权重仍为 0.222222。

以下仅是完整案例的描述性误差（单位：起始 TCE 的百分点）；没有置信区间或推断结论：

| H | 目标 | n | 唯一银行 | 模型 MAE | 基准 MAE | 平均配对改进 | 中位配对改进 |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | earnings | 17 | 13 | 3.2914 | 3.2914 | 0.0000 | 0.0000 |
| 1 | capitalGrowth | 16 | 12 | 7.3289 | 7.3289 | 0.0000 | 0.0000 |
| 1 | distributions | 7 | 7 | 2.5777 | 2.5777 | 0.0000 | 0.0000 |
| 3 | earnings | 15 | 13 | 14.7759 | 14.9925 | 0.2166 | -0.0736 |
| 3 | capitalGrowth | 12 | 10 | 16.6543 | 16.1680 | -0.4862 | 0.0000 |
| 3 | distributions | 5 | 5 | 12.4955 | 12.6860 | 0.1906 | 0.1108 |
| 10 | earnings | 12 | 10 | 88.7276 | 88.7978 | 0.0702 | 5.8319 |
| 10 | capitalGrowth | 9 | 7 | 41.0637 | 27.5453 | -13.5184 | 0.0000 |
| 10 | distributions | 3 | 3 | 48.6343 | 49.3294 | 0.6951 | 1.6619 |

读法：H1 完全相等是结构恒等式；H3 的差异接近于零，完整案例只有 5–15 个且高度重叠；更长窗口的资本增长没有显示 fade 优势。这个诊断**不支持**“银行 fade 路径优于 persistence”的结论，但样本小且为已使用 cohort 的描述性回看，不能替代新的独立证据。

证据与快照：`docs/evidence/v4-bank-driver-historical-development-diagnostic-2026-12-28.json`（SHA-256 `84b27a4e…`）、`scripts/research/v4-evidence/v4-bank-driver-historical-development-source-snapshot.json.gz`（压缩文件 SHA-256 `b95c65e5…`，内容 SHA `3a416851…`）。

## 5. 后续原则

- 冻结银行前瞻分支保持 dormant；从活跃依赖和待办中移除，不再读取其结果。
- 已使用的历史 cohort 只用于开发性诊断和误差分析；不得改名为独立验证，也不得用于 public claim。
- 如果未来还要研究 bank residual-income driver，必须重新预注册：模型年份与实际财年对齐；验证窗口覆盖 fade 的实际权重或先重新设计 fade；给出功效/最小可检测效应和缺失/并购处理；样本必须独立于开发。
- 在没有这些条件前，不应再为 2027–2029 packet 做采集工程。

## 6. 测试与复算

- `npx vitest run tests/unit/v4-bank-driver-redesign.test.js`
- `npm run research:v4:bank-driver-design-audit:check`
- `npm run research:v4:bank-driver-historical-development:check`
- 新检查已纳入 `npm run verify`；设计审计和历史诊断均从已提交工件确定性重建。

本文件不宣称任何验证通过；这是一次在 outcome 未读时撤回失败设计的审计记录。设计审计、撤回记录与历史开发性诊断经独立复核复审 **PASS（无 P0/P1）**。
