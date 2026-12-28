# v4 银行剩余收益模型：1–3 年普通股盈利、资本变化与股东分配独立验证方案（2026-12-28）

状态：**pre-registered-awaiting-outcomes，未读 outcome，未运行结果验证**。本方案独立于既有十年探索性协议、30 个信号及其正式读取条件，不改变公开主张 `research-preview`，也不改动已完成的 23 条历史现金流序列（它们只进入维护状态）。

> **2026-12-28 后续状态：该前瞻注册在读取任何 outcome 前被撤回，不再作为活跃依赖或证据使用。** 撤回原因是四项可由冻结输入直接证明的设计缺陷：H1 模型与基准恒等、10–15 年 fade 被压进 1–3 年窗口、模型 2025 起点/2027 标签与 FY2026 基线错位，以及为不提升 public claim 的 side test 等待多年。详见 [V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md](V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md) 与 `scripts/research/v4-bank-residual-income-validation-withdrawal-2026-12-28.json`；原始协议与 ledger 文件未改。

## 1. 结论：没有可立即运行的干净成熟历史样本

仓库当前没有**从未用于开发或模型选择**的成熟银行历史样本。2016 final holdout 没有银行；唯一在 2017 年之后的 panel 是 2018 DIA holdout，但已经被 prior symmetricBlend holdout 消费，且只有 v3 forecasts；2015 development/release 样本含银行且已用于开发/验证。完整审计见 `docs/evidence/v4-bank-residual-income-validation-data-audit-2026-12-28.json`，下表见 §5。因此本次只完成**冻结前瞻方案 + 数据可得性审计**，没有伪造一次历史回测。

- 样本：**47 个 v4 银行 residual-income 上市行**，折叠成 **42 个发行人簇**；其中 31 个美国发行人（30 个有模型）、10 个 A 股发行人（全部有模型）和 HSBC（唯一没有 A 股配对的 H 股银行，有模型）。合计 **41/42 个发行人、46/47 个上市行有冻结模型路径**；NASDAQ:FCNCA 为 `refused`（`BASE_QUALITY_INSUFFICIENT`），仍留在样本并计为模型未覆盖。
- 最早可验证时间：**2028-05-01**（FY2027 一财年结果）；完整三年主结果最早 **2030-05-01**。
- 当前可回答的只有入口可行性与覆盖：42 个发行人 / 47 个上市行的冻结 v4 模型输入、单位、路径和拒绝状态见 ledger。**“比简单基准好多少”与“最差一成有多差”目前没有 outcome，不能给出数值答案**；它们会在上述读取日由冻结评分器产生。

## 2. 可观察结果和数据来源

目标不是价格回报，也不是十年安全边际；它验证 v4 银行 residual-income 模型的三条**基本面路径**（均以 percentage points of beginning tangible common equity 表示）：

1. **普通股盈利**：`E_t` = 归属于普通股股东的净利润（扣除优先股/其他权益工具分配后）；`E_t` 以首个完整入场前财年（FY2026）末有形普通股权益 `TCE_0` 为分母。累计 H 年指标：`100 × Σ_{t=1..H} E_t / TCE_0`。对应模型：`100 × Σ E_model,t / B_0`。
2. **资本变化**：`B_t` = 期末**有形普通股权益**（归母普通股权益 − 商誉 − 其他无形资产；排除少数股东、优先股和其他权益工具）；累计 H 年资本增长：`100 × (B_H / TCE_0 − 1)`。对应模型：`100 × (B_model,H / B_0 − 1)`。
3. **股东分配**：`D_t` = 普通股现金股利 + 普通股现金回购 − 普通股现金发行所得；累计 H 年指标：`100 × Σ D_t / TCE_0`。对应模型：`100 × Σ D_model,t / B_0`。已单独披露的员工股权代扣税款不计入回购；优先股/其他权益工具的票息、赎回不计入。

模型路径来自冻结 v4 的 `inputs`：`B_0 = inputs.tangibleBook`（每股），`E_0 = inputs.base`（v4 最终正常化/趋势调整后基数，不是原始报告 EPS），`ROE_0 = E_0/B_0`，`r = discountRate/100`，`g = growth/100`，`g_T = terminalGrowth/100`，`n = residualFadeYears`。逐年：`g_S = clamp(g_T, 0, r−0.005)`，`k_S = clamp(g_S/r,0,1)`，`k_0 = clamp(g/ROE_0,0,1)`，`w_t = (t−1)/(n−1)`（`n≤1` 时取 1）；`ROE_t = ROE_0 + (r−ROE_0)w_t`，`k_t = k_0 + (k_S−k_0)w_t`，`E_model,t = B_{t−1}·ROE_t`，`D_model,t = E_model,t·(1−k_t)`，`B_model,t = B_{t−1}·(1+ROE_t·k_t)`。这与 `residualIncomeValue()` 的显式期 fade/retention 循环逐项一致，只是不取现值。

数据来源（全部 first-filed；后续 amendment/restatement/comparative revision 不使用）：

- 美股：SEC EDGAR first-filed 10-K（XBRL）：归母普通股净利润、parent common equity、优先股/其他权益工具、商誉、其他无形资产、普通股现金股利、普通股回购、普通股发行。
- 港股：HKEXnews first-filed 年度报告/业绩公告；HSBC 可用其 first-filed 20-F。
- A 股：SSE/SZSE first-filed 年度报告及经审计合并财务报表（资产负债表、利润表、现金流量表、权益变动表）。
- 前三项比率使用报告币种金额和报告币种 TCE；模型路径只取无量纲百分比率，因此**不需要 FX 换算**。
- 股利、回购、发行必须从同一份 first-filed 报表取得；普通股股东应占净利润优先取报表明确的 “net income attributable to common shareholders / 归属于普通股股东” 行，其次由归母净利润扣减优先股和其他权益工具分配得到。

## 3. 冻结样本、入场时点与读取条件

- 样本从 `public/data/intrinsic/v4.json`（`generatedAt=2026-12-24`，当前 `policyHash=04c9ce7719…`）中选取：`inputs.model=residual` 且属于 v4 银行路线的全部行（美国 31 行、HK 6 行、A 股 10 行，共 47 个上市行 / 42 个发行人簇）。不按 margin、outcome 或拒绝状态筛选；被拒绝的 FCNCA 保留。
- 主样本单位为**发行人簇**。A/H 双重上市的 5 家银行以 **A 股行**作为 canonical 行，H 股行（HKSE:00939、01288、01398、03328、03988）只保留作 47 个上市行的**重复上市敏感性**，不作为独立观测；HSBC（HKSE:00005）是唯一仅 H 股发行人。
- **决策/入场**：`decisionAt=2026-12-28`，模型输入在该日冻结并早于任何后续结果；样本的第一个、第二个、第三个完整财年分别为 **FY2027、FY2028、FY2029**（所有这些银行均为 12-31 财年）。2026-12-28 至 2026-12-31 的 stub 不计分；模型路径第 t=1、2、3 年分别对应 FY2027、FY2028、FY2029。
- **读取日**：1 年 **2028-05-01**、2 年 **2029-05-01**、3 年 **2030-05-01**。读取日之前不读取/评分这些财政年度的 outcome；晚于读取日的 filing 计为 unresolved，不推迟/挑选读取。FY2026 的期末 TCE 只作 FY2027 的分母基线，不是 outcome。
- 缺失/并购/退市/分拆：不插补、不零填、不替换。若普通股请求权在 horizon 内改变，主结果计为 unresolved（除非有单独 documented 的 1:1 后继归属且经核验）；更改财年结束日或无法拆分优先股/其他权益工具/商誉与无形资产时，相应年份 unresolved。每个冻结发行人始终留在 42 个分母中。
- Outcome 记录必须带 `source {firstFiled:true, accession, form, filed}`：`filed` 必须晚于财年结束日、且不晚于该 horizon 的正式读取日；每年记录还必须带 `claim {status:"continuous"}`，或可核验的 `{status:"successor-resolved", verified:true, attributionRatio:1, evidence:...}`。评分函数拒绝空白字符串、布尔、数组、对象金额；拒绝缺失/非 first-filed 来源和未解决的公司行动。`scoreBankValidation(..., {asOf})` 在 2028-05-01 前抛出，未到读取日的 horizon 锁定不评分。

## 4. 简单基准、最低样本量与误差/覆盖指标

**简单基准 = constant-driver persistence（无 fade）**：使用与模型相同的入场输入 `ROE_0` 与 `k_0`，但所有 t=1..3 均保持 `ROE_t = ROE_0`、`k_t = k_0`，再套用同一 B/E/D roll-forward。它直接隔离模型 fade/convergence 假设，信息集与模型相同。

对 H=1、2、3 年及每个目标：

- 误差单位：占期初有形普通股权益的 **percentage points**。记 `signed error = model cumulative % − actual cumulative %`，`absolute error = |signed error|`。报告 mean/median signed bias、mean/median/p90 absolute error。
- **比简单基准好多少**：逐发行人配对 `benchmark absolute error − model absolute error`（正值 = 模型更接近）；报告 median、mean、改善发行人比例，以及 median 的 95% percentile bootstrap CI（2,000 次、seed 7795529、发行人重采样）。
- **最差一成**：在每个 horizon/目标上按模型绝对误差降序取 `ceil(0.10 × N)` 个发行人；报告其均值、阈值、发行人名和值，并在 `worstDecile.benchmark` 报告基准的最差一成。
- **最低样本量**：**30 个 paired 发行人**（42 个冻结发行人中的 71.4%）。少于 30 时仍报告覆盖和原始误差，但不作“模型优于简单基准”的比较结论；不通过删行来凑样本。1 年/2 年各在自己的 complete case 上报数，3 年为主 horizon。
- **覆盖**：分别报告模型覆盖（41/42）、outcome 覆盖、paired 覆盖、usable 发行人比例及 unresolved 原因；分母固定为 42 个发行人；另给 47 个上市行的敏感性。usable 的定义是：有冻结模型路径、有 first-filed FY2026 TCE、且 horizon 内三个目标全部完整。

## 5. 历史样本审计（因此本次未运行）

| panel | 用途/状态 | 公司数 | financial 行 | 当前美国银行重叠 | 可用于本验证？ |
| --- | --- | ---: | ---: | --- | --- |
| `v4-research-panel-2015.json` | 已用于 v4 development | 30 | 5 | AXP, JPM | 否；已用于开发 |
| `v4-research-holdout-2018.json` | prior symmetricBlend holdout，已消费；仅 v3 forecasts | 30 | 5 | AXP, JPM | 否；不是 untouched |
| `v4-final-holdout-panel-2016.json` | 2016 final holdout，one-year 已评分 | 36 | 0 | — | 否；无银行且已使用 |
| `v4-diagnostic-panel-2016.json` | 已用诊断 panel | 36 | 0 | — | 否；无银行 |
| `v4-release-outcome-panel-2015.json` | 已评分 release sample | 194 | 47 | ALLY, CFG | 否；已使用 |

另外，仓库的 `docs/GO_OPTION3_FRESH_COHORT_NOTES_2026-12-18.md` 已记录 2016 diagnostic、2018 DIA、2015 release、2014 MidCap、2015 select-sector 等均非 fresh cohort；对其余 research JSON artifacts 扫描（≥5 companies、2017–2025 decision/entry dates）只发现 `v4-research-holdout-2018.json`，且它已被消费。因此没有可运行的成熟干净样本。

2026-12-28 的入口数据可得性：47/47 上市行的快照 annual 序列最后期间均为 2025-12；42 个发行人都在当前 v4 residual 银行样本内；模型输入完整的上市行为 46/47。以上只是 pre-outcome 数据覆盖，不是验证结果。

后续 FY2025 源字段审计见 [V4_BANK_RESIDUAL_INCOME_FY2025_SOURCE_FIELD_AUDIT_2026-12-28.md](V4_BANK_RESIDUAL_INCOME_FY2025_SOURCE_FIELD_AUDIT_2026-12-28.md)：按 42 个发行人检查最新已完成年度报告（FY2025，入场前）在标准数据源中的字段可得性；只有 4/42 个发行人可由标准源直接/派生得到全部五个字段（BNY、COF、MTB、USB），38/42 至少一个字段需要从 first-filed 年报/附注/权益变动表提取。该审计不改变冻结协议、样本或读取日，也不是 outcome。

## 6. 未来结果如何回答四个问题

评分器 `scoreBankValidation()` 和协议中的结果 schema 固定输出：

| 问题 | 输出字段 |
| --- | --- |
| 哪些银行可用？ | `byHorizon[H].coverage.usableIssuers` / `unusableIssuers[].reasons`；47 个上市行敏感性在 `listingSensitivity.byHorizon[H].coverage.usableListings` |
| 覆盖多少？ | `byHorizon[H].coverage.{outcomeCompleteIssuers, pairedCompleteIssuers, universeIssuers, modelCoveredIssuers}`，固定分母 42；另有 `listingSensitivity.byHorizon[H].coverage.*Listings` 的 47 行敏感性 |
| 比简单基准好多少？ | `byHorizon[H].targets[target].benchmarkImprovement.{median, mean, shareImproved, bootstrap95Median}` |
| 最差一成有多差？ | `byHorizon[H].targets[target].worstDecile.{count, meanAbsError, thresholdAbsError, banks}` 及 `worstDecile.benchmark` |

在读取日之前没有结果；当前只能如实说：41/42 个发行人拥有冻结模型路径（NASDAQ:FCNCA refused），47/47 个上市行有截至 FY2025 的年度输入历史；outcome 覆盖和基准/最差一成数值待 FY2027–FY2029 年报。

## 7. 与现有冻结体系的关系

- 既有十年 global residual-income 协议（SHA `9776e3b7…`）、30 个信号、`outcomeWindow`、正式读取条件和公开主张 `research-preview` 均不改；本验证不读取、不重绑任何旧 outcome。
- 已完成的 23 条历史现金流序列进入维护状态；本方案和脚本不修改它们或已接受的定义扩展。
- 本验证不是价格回报/十年安全边际检验，也不单独构成 `validated`；即使未来结果有利，仍需独立复核和另一套新鲜确认性证据，才可能讨论公开主张。
- 所有结果在读取日由冻结 ledger + outcomes 输入产生；不得用历史已见结果替代未来 outcome，也不得在看到 FY2027 结果后改路径或基准。`scoreBankValidation` 强制 `asOf` 读取日、每年 first-filed source（含 accession/date）、明确 claim 状态和缺失值不补零；这些是冻结评分器的一部分，不是文档约定。

## 8. 最早可验证时间

- **2028-05-01**：FY2027 一财年结果（基线 FY2026 TCE 已在此前可得）；最早可有 1 年样本的完整结果。
- **2029-05-01**：FY2028 两年累计结果。
- **2030-05-01**：FY2029 三年主结果。
- 在此之前没有可据以回答“比基准好多少 / 最差一成”的 outcome。

## 9. 工件与复跑

- Ledger：`scripts/research/v4-bank-residual-income-validation-ledger-2026-12-28.json`（47 个 listing、42 个 issuer，模型路径与基准路径全部冻结）
- Protocol：`scripts/research/v4-bank-residual-income-validation-protocol-2026-12-28.json`
- Data audit：`docs/evidence/v4-bank-residual-income-validation-data-audit-2026-12-28.json`
- Builder/scorer：`scripts/research/v4-bank-residual-income-validation.mjs`
- Tests：`tests/unit/v4-bank-residual-income-validation.test.js`
- FY2025 源审计构建/复现：`scripts/research/v4-bank-residual-income-source-audit.mjs`；紧凑源快照 `scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz`
- outcome 捕获计划/预检：`scripts/research/v4-bank-residual-income-outcome-capture.mjs`、`scripts/research/v4-bank-residual-income-outcome-capture-plan-2026-12-28.json`
- 采集前置报告：`docs/V4_BANK_RESIDUAL_INCOME_CAPTURE_READINESS_2026-12-28.md`

```powershell
npm run research:v4:bank-residual-income-validation:check
npm run research:v4:bank-residual-income-source-audit:check
npm run research:v4:bank-residual-income-outcome-capture:check
npx vitest run tests/unit/v4-bank-residual-income-validation.test.js
```
