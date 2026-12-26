# V4 比较覆盖缺口：上限与 blocker 结构审计（2026-12-25）

> **2026-12-26 superseded 部分读数：** 当时为旧 policyHash `dece54a8…` 的只读诊断。HK route-evidence 改革后 current v4 是 200 comparable / 197 margin / 60 正 margin signals；本文件历史数字不应当作当前读数。旧预注册同一 hash 均已 superseded，未 score。

状态：**只读诊断，没有改任何模型、工件、门禁或旧验证。** 它回答的是：已冻结的前瞻预注册要求候选比较数至少 733，当前只有 164，靠补单个 blocker 的普通证据工作是否可能翻过门。结论是**不能**。

- 预注册台账：`scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json`（SHA-256 `f42e3528…`），`policyHash=dece54a8…`，`v4.json` SHA-256 `b60cffab…`。
- 自动重算：`npm run research:v4:coverage-audit:check`；脚本 `scripts/research/v4-coverage-gap-audit.mjs`，摘要 `docs/evidence/v4-coverage-gap-2026-12-25/summary.json`。
- 没有任何 2026-12-25 之后的结果被读取；这是输入/资格层计数。

## 1. 门槛与当前值

| 项目 | 数量 |
| --- | ---: |
| v3 baseline `comparisonCount` | 772 |
| 允许损失 `max(5, ceil(5% × 772))` | 39 |
| 候选至少需要 | 733 |
| 当前 v4 `comparisonCount` | 164 |
| 缺口 | 569 |

`comparisonCount` 沿用 `v4-ten-year-safety-margin.mjs` 的 `modelMetrics`：`status=ok`、`pointEstimateAllowed=true`、且 `marginOfSafety` 为有限数。同一快照中另有 3 条 `inputs.comparability=comparable` 但 `marginOfSafety=null`（NASDAQ:NTES、NYSE:VIPS、NYSE:ZTO）——它们的 v3 `comparisonStatus=unit_unverified`，所以**不计入** 164；这不是把 164 写到 167 的理由。

## 2. 671 条非比较记录的 blocker 组成

`valued but not comparisonCount = 835 - 164 = 671`。其中 `inputs.comparability != comparable` 的 668 条都至少带一个 v4 比较阻断 warning；其余 3 条即上段的 margin-null 记录，不计入 v4 warning 统计。

| v4 比较阻断 warning（非互斥） | 覆盖条数 |
| --- | ---: |
| FUNDING_ROE_LEVEL_ONLY | 297 |
| PROXY_PATH | 241 |
| MODEL_DISAGREEMENT | 215 |
| CASH_PROXY_UNINDEPENDENT | 153 |
| CASH_UNAVAILABLE | 112 |
| CASH_SHORTFALL | 70 |
| TINY_PRICED_BASE | 61 |
| GROWTH_EXCEEDS_FUNDING_ROE | 36 |
| ROUTE_UNVERIFIED | 5 |

blocker 个数分布（针对上述 668 条）：**单 blocker 258、2 个 320、3 个 69、4 个 20、5 个 1**；另有 3 条无 v4 blocker 但 margin 缺失。

单 blocker 的组成：FUNDING_ROE_LEVEL_ONLY 126、PROXY_PATH 43、CASH_UNAVAILABLE 42、MODEL_DISAGREEMENT 30、CASH_SHORTFALL 12、GROWTH_EXCEEDS_FUNDING_ROE 3、TINY_PRICED_BASE 2。

## 3. 上限算术：为什么逐项补证据不够

1. **把当前所有单 blocker 全部清掉，最多到 414，不是 733。** 258 条单 blocker 里还要扣掉 6 条带 v3 `comparisonStatus`（unit/historical）和 2 条 TINY；可直接转成 comparisonCount 的只有 250。164 + 250 = 414，仍差 **319**。
2. **即使所有非 TINY、无 v3 comparisonStatus 的 590 条多/单 blocker 全部清掉，理论上限也只有 754。** 733 的门槛只允许剩下 21 条失败；也就是要从这类 590 条里转出 **569 条（96.4%）**。这一天花板还没有考虑很多 blocker 是独立的、诚实的风险事实，不能靠“补一点字段”取得。
3. 61 条 TINY_PRICED_BASE 已被 `non-comparable` 排除；24 条带 v3 `comparisonStatus`（其中 3 条就是 margin-null）；这些不是当前 v4 blocker 清零就能进入 comparisonCount 的。

**结论：比较覆盖缺口是候选设计层面的上限问题，而不是一个单点数据缺口。** 单 blocker 队列全部补完也不够；必须有一个候选层面的系统性变化，让多 blocker 同时不再成立，或在保持门禁不变的前提下换用能覆盖较多的候选定义。不能靠降低 733、改 cohort、重绑旧验证或把 scenario 重新标作 point。

## 3.1 最小 blocker 类别集合（算术）

对 9 个可想象的 v4 blocker 类别（先排除 TINY）枚举所有子集：达到 733 的最小类别数是 **6**。唯一的最小集合是 `CASH_PROXY_UNINDEPENDENT + CASH_SHORTFALL + CASH_UNAVAILABLE + FUNDING_ROE_LEVEL_ONLY + MODEL_DISAGREEMENT + PROXY_PATH`；假设这六类警告全部不再阻挡时，比较数可达 738（+574）。保留 `GROWTH_EXCEEDS_FUNDING_ROE`、`ROUTE_UNVERIFIED`、`CASH_BASIS_BROAD` 不解决也可以。

这是算术下界，不是豁免提议，也不等于六类都能被证据修复；它说明下一步要瞄准的是这六类共享的**候选资格机制**，而不是继续挑单个字段补洞。其余 7+ 个 blocker 类别以任意较小集合都无法到达 733。

## 3.2 候选级退路算术：v3 锚定回退（仅 screen）

如果允许换候选定义，另一种通过比较覆盖的办法是：当前 v4 的输出已满足比较资格（`pointEstimateAllowed` 且 finite margin）则使用 v4.value；否则用冻结 v3.value 作为候选。算术 screen：`comparisonCount`=772（与基准差0）、候选信号 150（基准 v3 信号156）、`rowsUsingV4`=164、`rowsUsingV3Fallback`=608；新增信号 NYSE:SYF，失去 7 个 v3 正信号（CRUS、QCOM、UBSI、EQNR、NEU、PINS、RS）。

这不是已实现候选、不是注册，也不证明更优；它只是把 608/772 的数换回 v3，实质上改变了候选身份而不是修好 symmetricBlend 的覆盖。之前 Option3 的 anchoredCoverage 历史样本也并非稳定胜出（identity-corrected synthesis 9 个样本只有 2 个 lower95>0），不可当作可验证的胜利。若要走这条候选级路线，必须另立新 policyHash / 新预注册并在未见结果上接受一次检验，不能沿用这份已经预读失败的协议。

## 3.3 多窗口增量 ROE 复测（仍不够）

复测此前未采纳的候选级证据办法（docs/V4_EVIDENCE_COMPLETION_EXPERIMENT_2026-12-23.md）：当前 incremental ROE 为空时，在最近 10 个年度窗口中取至少两个有效连续 4–6 年窗口的均值。登记 cohort 的 297 条 FUNDING_ROE_LEVEL_ONLY 中，132 条有至少两个有效窗口；即便假定只有这一 flag 被清除且不影响其它 blocker，立刻转 comparable 的只有 56 条（164→220），离 733 仍差 513。此 screen 不读取 outcome，不重算下游 growth cap，也不构成采纳；它再次说明 partial evidence 修补无法解决覆盖缺口。

## 3.4 另一条明确的不同 scope：residual-income 金融子模型预读可通过

上面 164/733 的序列是全 1010 行 `symmetricBlend` 候选。把范围限制到 v4 artifact 的 **`inputs.model === residual`（residual-income 金融子模型）** 的 71 行（含它自己的 15 条拒估）后，读数完全不同：

- 候选 `status=ok` 56、基准 `status=ok` 56；候选/基准 comparable 都是 **56**；允许损失 `max(5, ceil(56*5%))=5`，最低只需 51；差 **0**，比较覆盖通过。
- 拒答率 15/71=**0.2113 ≤0.25**（通过）；输出覆盖率差 **0**（通过）。
- 候选信号 **9**，基准 **8**；并集 9。其余依赖 outcome 的门仍待测（`minimumResolvedSignals` 7 是候选信号存在性上限不是通过）。

**这是 scope-specific 的发现，不是全候选通过。** 这个子模型切面是在看过全样本预读失败后才找到的，原 1010 行预注册没有事先指定它；因此不能拿它替换原协议的 733 分母来制造通过，也不能宣称已验证。要做的是把它当作**新的、明确的小范围研究主张**：重新写独立协议与 ledger，保留原失败记录，在未读结果前冻结；并说明这是 post-hoc 的模型域筛选。旧 2026-12-25 协议继续是 `pre-read-gate-failed`，无需、也不会被改写。 已按此落盘 [V4_RESIDUAL_INCOME_PROSPECTIVE_PREREGISTRATION_2026-12-25.md](V4_RESIDUAL_INCOME_PROSPECTIVE_PREREGISTRATION_2026-12-25.md)：单独的 post-hoc 探索性 registration 为 `v4-residual-income-prospective-2026-12-25`，ledger 71行，`pre-registered-exploratory-awaiting-outcomes`，`confirmatory=false`、`inferenceClass=exploratory-post-hoc`，outcome 未读；不是确认性证据。

## 4. 已看到的下一层线索（尚未实现、尚未改 policy）

- `FUNDING_ROE_LEVEL_ONLY` 的 297 条中，当前 `incrementalReturnOnEquity` 为 null 的原因包含：EPS 未增 50、增量 ROE 超出 2–100% 50、缺失年度字段 94、账面不增 69、年度不连续 23、投入不足 4、样本 <4 1（另有 6 条在重算口径下可用）。单一固定 6 年窗口造成的缺失与数据缺失同时存在，不能把「换窗口」当作已证实修复。
- `ownerCashBridge` 等新诊断可以解释部分 `MODEL_DISAGREEMENT`，但它替换现金交叉核对会产生新的 disagreement，净效果需完整审计，未形成合法修复。
- 下一步必须先检验**候选级**方案（例如改变估值资格结构或带锚定的覆盖设计），同时保留原候选和旧验证不动、用新 policyHash 另立预注册；不得改这份 2026-12-25 的失败预注册来救它。
