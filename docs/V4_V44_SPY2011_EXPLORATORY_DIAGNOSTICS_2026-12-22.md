# V4.4 SPY 2011-09-30：预注册结果之后的事后探索性诊断

日期：2026-12-22。状态：**exploratory post hoc，不是新的确认检验，不改变预注册的 primary/gates 或 `retain-v3` 决策**。数据为已消费的 SPY 2011 cohort 及冻结 entry/outcome/score；没有改阈值、换分母、重分类或重跑 primary。结构化结果：`scripts/research/v4-option3-spy-2011q3-exploratory-diagnostics-2026-12-22.json`。

## 结论摘要

1. **V4.4 没有新增信号，只做了筛选。** 26 个 V4.4 候选全部是 60 个 V3-positive 的子集；它删掉了 34 个（56.7%）。这 34 个中有 27 个已解：11 overturned、6 supported、10 continuation-dependent；另 7 unresolved。删掉组的 overturned rate 是 11/27=40.74%，比保留的 8/24=33.33% 高，因此点估计从 37.25% 降至 33.33% 的改善完全来自删除组。
2. **主指标失败同时来自区间宽和删去支持项。** 预注册差值为 +3.92pp，但 one-sided 95% lower95=−8.47pp，51 个 resolved clusters、2000 个有效 bootstrap 样本；CI 宽约 24pp。删除组虽然删了 11 个 overturned，也删掉了 6 个 supported；这 6 个就是相对 V3 的增量漏掉。
3. **missed-opportunity gate 的 +37.5pp 不是边界误差。** 全部 16 个 supported estimates 中，V4.4 只选到 4 个（25%），漏掉 12 个；V3-positive baseline 选到 10 个（62.5%）、漏 6 个。差值 = 6/16 = 37.5pp，是 5pp 阈值的 7.5 倍，因此即使 primary 的点估计看似有利，该 gate 仍明确失败。
4. **诊断更像“阈值筛选减少了错误，也减少了命中”**：34 个被删的 V3-positive 中，18 个因 V4 point/comparability 不满足，1 个因 V4 quote historical，剩余 15 个是 margin 不达 10%（8 个仅 V3、6 个两臂、1 个仅 V4）。这部分是数据质量/可比性门和 10% 门槛共同造成的，不能靠事后删除某条 gate 解释。

## 结果按筛选组分解

| 分类 | V3-positive baseline (60) | V4.4 candidate (26) | 被 V4.4 删除的 V3-positive (34) |
| --- | ---: | ---: | ---: |
| overturned | 19 | 8 | 11 |
| supported | 10 | 4 | 6 |
| continuation-dependent | 22 | 12 | 10 |
| insufficient-evidence | 9 | 2 | 7 |
| resolved | 51 | 24 | 27 |
| overturn rate | 37.25% | 33.33% | 40.74% |

被删除的 34 个按原因（互斥）：V4 point/comparability 不满足 18、V4 historical 1、仅 V3 margin<10% 8、两臂 margin<10% 6、仅 V4 margin<10% 1。前 19 个（point/comparability/historical）中 7 overturned、5 continuation、2 supported、5 unresolved；margin 类 15 个中 4 overturned、5 continuation、4 supported、2 unresolved。

## 被 V4.4 漏掉但结果 supported 的 12 个

`supported` 指按冻结十年现金分类 price ≤ explicit operating PV；不是对模型估值的重新打分。12 个中 6 个连 V3 baseline 也没有选中（其 V3 value 已低于 price），另外 6 个是 V4.4 相对 V3 的新增漏选。

| ticker | V3 margin | V4 margin | 关键原因 |
| --- | ---: | ---: | --- |
| AMP | −2.19% | 49.48% | V3 低于 price；V4 够，但 V4.4 要 V3 也过 10% |
| CMCSA | −1.02% | 5.80% | V3 below price 且 V4 不足 10%，baseline 也未选 |
| MU | −24.23% | 45.08% | V3 below price；V4 够，但 V4.4 仍要求 V3，baseline 也未选 |
| LUV | −30.43% | ~100%（V4 值 5,272,371.68） | V3 below price；V4 明显异常，见下 |
| COF | −93.25% | −93.25% | V3 below price；V4 point=false / scenario / historical |
| EOG | −104.18% | −104.18% | V3 below price；V4 point=false / scenario |
| CINF | 2.26% | 2.26% | V3-positive 但两臂均不到 10% |
| GILD | 2.53% | 9.16% | V3-positive 但两臂均不到 10% |
| ALL | 2.26% | 2.26% | V3-positive 但两臂均不到 10% |
| UNH | 8.81% | 19.86% | V3-positive；只有 V3 不到 10% |
| FITB | 3.11% | 3.11% | V3-positive 但 V4 point=false / scenario |
| UNM | 16.67% | 16.14% | V3-positive、两臂 margin 都够，但 V4 point=false / scenario |

若只问“本来被 V3 选到的 10 个 supported 中丢了几个”：V4.4 丢了 CINF、GILD、ALL、UNH、FITB、UNM 这 6 个，即 60%。这是同一事实的另一种表述；上面 16 个是冻结 gate 使用的分母。

## 需要单独审计的数据质量点（只是探索性标志）

- 按 `v4.value/price > 10` 这个事后 review 门槛（非 gate），只有 **LUV** 和 **HOG** 两个异常。LUV：price 7.93、v3 6.08、v4 **5,272,371.68**，v4 margin 显示 100%；HOG：price 34.84、v3 16.23、v4 **20,677.94**。两者 V4 都 `pointEstimateAllowed=true`、`comparability=comparable`，warnings 含 CASH_DIVERGENCE、NORMALIZED_EPS（HOG 另有 CASH_PERIOD_LAG）。
- 复核输入看到异常集中在 per-share cash 基底：LUV 的 `v4CashMedian=539,811.0661`、latest EPS=0.61；HOG 的 `v4CashMedian=2,116.5549`、latest EPS=0.62。很可能是历史现金流/股本单位不一致；本轮未修数。LUV 是 12 个 missed-supported 之一；HOG 的 outcome 是 continuation-dependent，不在 missed gate 的分子。
- 这两个异常不影响本 queue 的候选集合（它们 V3 都没过门槛），但说明 V4 以后对这类“数倍于股价的估值”应有单独数据质量/金额量纲审计，而不是在结果后改 10% 阈值。

## 其他探索性观察

- 候选最接近门槛的：AMGN 最小 margin=10.82%，PRU=12.69%，AAPL=12.98%（三者最低 margin<15%）。
- `maximumSubgroupOverturnRegression` 报 0.0471（阈值 0.05）通过，余量仅 0.0029；唯一 powered sector 是 Manufacturing（13 个 candidate-resolved），其他 sector 都 underpowered；8 个 powered leave-one-sector-out 中最大回归来自排除 Manufacturing。这个 pass 应描述为脆弱而非稳健通过。
- 2 个 candidate unresolved 是 **MS、PRU**（均为 `V4_RESEARCH_INPUT_MISSING`，outcomeYears=0）；本轮保留为 unresolved，未插补。全部 192 个估计的 unresolved=26（V4_RESEARCH_INPUT_MISSING 20、NON_CONSECUTIVE_HISTORY 4、no-facts-or-shares 2）。
- 本次仅做确定性计数分解，没有新增显著性检验、没有重新挑选阈值、没有新增 gate，也不把上述任何数据驱动分组变成确认结果。

## 可复现

- `node scripts/research/v4-spy-2011q3-exploratory-diagnostics.mjs` 重算 `scripts/research/v4-option3-spy-2011q3-exploratory-diagnostics-2026-12-22.json`（输入来自已冻结 entry/outcome/score；它们在 JSON 的 sourceFiles SHA 中）。
- 结论仍为：预注册 primary 未通过，`decision=retain-v3`，生产处于本地可逆暂停 `paused`（0 current / 85 retained），不改变 10% 阈值。若之后要做新的确认，仍需新的未触碰 cohort。

## 事后更新 — 2026-12-22

上述诊断仍按原冻结 entry 保留。发现并修复共享股数量纲归一化器后，重算的 corrected entry 将 LUV 的 v4 值 5,272,371.68 修正为 7.30，HOG 的 20,677.94 修正为 26.08；26 个候选、primary、gate pass/fail 与 `retain-v3` 均不变。原预注册 score 不改；另存的 corrected 结果和完整说明见 [V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md](V4_V44_SPY2011_ONE_SHOT_RESULT_2026-12-22.md)。
