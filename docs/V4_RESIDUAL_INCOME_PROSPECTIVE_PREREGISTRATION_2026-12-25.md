# V4 residual-income 金融子模型：post-hoc 前瞻探索性分析计划（2026-12-25，非确认）

> **2026-12-26 superseded：** 新的 v4-only HK financial-route evidence 改革把 policyHash 改为 `04c9ce77…`。本 71 行注册绑定旧 `dece54a8…`，未 score、不可重绑；`checkSubmodel()` 返回 `supersededByPolicyHash`。下一步是 recut 全球 residual-income scope。

状态：**已冻结、结果未见、可观察预读门通过；这是 post-hoc、selection-conditional 的探索性前瞻分析计划，不是确认性证据，不是全候选 validated。** 它没有改写已失败的 1010 行全样本预注册，也没有改变公开 claim（仍 `research-preview`）。`confirmatory=false`、`inferenceClass=exploratory-post-hoc`：不能从此计划推出经过 alpha 控制的确认或 claim 升级；若要 validated，需要新的未触碰样本或 selection-aware 确认设计。

## 1. 为什么单列子模型

全样本 1010 行的预注册 `v4-current-candidate-prospective-2026-12-25` 在无 outcome 的预读时因比较覆盖失败（候选 164、基准 772、需 733）并依 stopping rule 停止。随后把范围限定到 v4 artifact 中 `inputs.model === 'residual'` 的 **residual-income 金融子模型**，发现全部可观察预读门通过；该 scope 是看过全样本预读失败后才选的，**属于 post-hoc scope、不是原协议预先指定的分母**。因此另建**单独的 post-hoc 探索性 registration**（不是独立确认），原失败记录保留。

## 2. 冻结文件

- `registrationId`：`v4-residual-income-prospective-2026-12-25`
- `registeredAt`：`2026-12-25T11:22:00.000Z`；`amendedAt`：`2026-12-25T11:42:12.000Z`（独立评审后的登记修订，仍未读 outcome）；`decisionAt`：`2026-12-25`
- 候选：`symmetricBlend`，`policySha256=dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d`
- 基础协议：`v4-research-protocol.mjs`，`baseProtocolHash=d8f9ebd3613b3588cf632433c4f37a11c07b96e2f7d95048da4ea5adf4261c7c`
- ledger：`scripts/research/v4-residual-income-prospective-ledger-2026-12-25.json`，SHA-256 `d6a1ccbb2900451e6f1825fcb9381430625bcbf3d8315082333438ee4db47e42`
- protocol：`scripts/research/v4-residual-income-prospective-protocol-2026-12-25.json`，SHA-256 `e3f611cdf48439f956e5fdb0fa2b1ebd5c624c6dfd6cb0c678b5d95ff6489939`（评审修订后；ledger 字节未变）
- 父级失败预注册：`v4-current-candidate-prospective-2026-12-25`（ledger SHA-256 `f42e3528cae5f2c70e0ab438561d5e6625f7ed55c16c7d42bc0b935b0d3ab1d0`，1010 行），保持 `pre-registered-pre-read-gate-failed`。

## 3. 子模型范围与预读门

范围是冻结的 1010 行中 `v4.inputs.model === 'residual'` 的全部 71 行（含这个子模型的 15 条拒估）。这是按 v4 估值路径分类的模型范围，不是按 margin、回报或 outcome 筛选。

| 项目 | 候选 v4 | 基准 v3 |
| --- | ---: | ---: |
| status=ok | 56 / 71 | 56 / 71 |
| refused | 15（21.13%） | 15（21.13%） |
| comparisonCount（有限 margin） | **56** | **56** |
| 正信号 | **9** | 8 |

可观察预读门：允许比较损失 `max(5, ceil(56×5%))=5`，最低 51；候选 56、差 **0** -> 比较覆盖通过；最大拒答率 **0.2113 ≤0.25**；输出覆盖率差 **0**（≥−0.05）通过。待 outcome 的门仍未通过或未计算。

候选 9 个信号：NASDAQ:AGNC、NASDAQ:ARCC、NYSE:ALLY、NYSE:JXN、NYSE:LNC、NYSE:NLY、NYSE:RNR、NYSE:SYF、NYSE:WAL。基准 v3 的 8 个是其中去掉 SYF。

## 4. 协议、披露与限制

- 沿用 `v4-research-protocol` 的十年安全边际定义和原门禁（minimumResolvedSignals 7、maximumUnresolvedShare .25、economicMargin .02、oneSided 95%、maximumRefusalRate .25、missed opportunity .05、subgroup overturn .05、minimumPaired 20、pair bootstrap 2000次/seed 7795529、stage3 子群最小样本 5）。没有新增/放宽阈值。
- `outcomesResolved=0`、`outcomeRead=null`、`decisionAt=2026-12-25`；最早正式读取不早于 2036-12-25，中期检查只作描述。未读取任何新结果。
- `scope.postHoc=true`、`identifiedAfterFullCohortPreReadFailure=true`；`relationshipToOriginal.originalRemainsFailed=true`、`noRescoringOfOriginal=true`。
- `promoted=false`、`publicClaim="research-preview"`、`confirmatory=false`、`inferenceClass=exploratory-post-hoc`；`claimEffect` 明说没有 claim 升级。scope 是看过同 cohort 预读后才选的通过切片，因此名义上的 one-sided 95% 门是 **selection-conditional**，不是新的确认性 alpha。即使将来所有门通过，也只能支持一个狭窄的探索性子模型结果；不得声称全候选/全 1119 已验证，也不得由本计划升级 claim。若要 validated，需新的未触碰样本或 selection-aware 确认设计及独立复核。
- 这是同一冻结 cohort 的模型路线子集，不是新的发行人或新期间样本；样本独立性仍来自所有结果年份在决策日之后。

## 4.1 结果尚未发生，但 resolution margin 很紧

预读只看输入，不能宣告 outcome 门通过。按照协议，9 个候选信号必须至少 **7 个 resolved**、最多 **2 个 unresolved**（9×0.25=2.25，向下取可容许2）；`minimumPaired` 20 的配对簇上限是 56 个 comparable（仍取决于 outcome）。当前信号按冻结 SIC：Financials 8 + Unclassified 1；阶段 3 要求至少一个 powered sector（有效候选信号≥5），Financials 必须至少 resolved 5 条才可能满足。该 headroom 已写入 coverage audit 的 `residualIncomeSubmodelScreen.outcomeResolutionHeadroom`，是可行性警告，不是 outcome 结果。

## 4.2 反向可行性证据：旧金融样本 outcome 大多 unresolved（非本样本新结果）

用于 development 背景的旧 `public/research/v4-release-sample-outcome-score.json`（已消费的 2015 样本，**不是本轮 outcome，也不是对新 71 行的检验**）里，Financials 47 家只有 9 家 outcome resolved（19.15%）、38 家 unresolved，原因均为 `V4_RESEARCH_INPUT_MISSING` 和 `V4_RESEARCH_DATA_LINEAGE_MISSING`。如果把该历史比例仅作说明性独立二项参照，9 个候选信号至少 7 个 resolved 的概率约 0.000236；**这不是预测**，也不改变预注册或 gate。它只是很不利的可行性先验：金融公司的现金/lineage 输入历史上经常缺失，而本协议的 9 个信号只容许 2 个 unresolved。若 2036 年前无法补齐可归属现金流与证据链，`maximumUnresolvedShare`/`minimumResolvedSignals` 很可能先失败；不得把缺失填零或换 outcome 定义来挽救。

## 4.3 独立评审与修订记录

一个全新上下文、只读的 `prereg-reviewer` 给出 **CONCERNS**：数据成员、计数和门算术无 P0/P1 缺陷；唯一 P1 是确认性表述仍可能过头，P2 是从父级复制的 `audit.script` 和 issuer cluster 文案过时。修订均在未读 outcome 前完成：加 `confirmatory=false`、`inferenceClass=exploratory-post-hoc`、`inferenceWarning`、`selectionConditional=true`、明确的 claim 限制与 `amendedAt`；`audit.script` 指向本子模型脚本；cluster 文案改为 71 个不同 CIK 簇；成员构造改为先读冻结父 ledger 并逐行 deepEqual 父级子集（仅加 `v4InputModel` provenance）。**没有改 gate、成员、margin 或任何 outcome。** 原 protocol（`1a24225…`）保留在 git 历史；修订后 protocol `e3f611cd…` 与未变的 ledger `d6a1cc…`。

**复审 PASS。** 同一 `prereg-reviewer` 对提交 `6bd3b3e` 只读复审：worktree clean；ledger 字节与修订前相同（`d6a1ccbb…`）；protocol 为 `e3f611cd…` 且 priorProtocolSha256 正确；与 `255e1fd` 相比 gates、preReadGate、candidate、baseline、outcome、scope、ledger引用与protocol块完全同；无残留旧文案；确认 `confirmatory=false`、`inferenceClass` 与 claim 限制明确；成员读取与断言的新测试通过；`--check` exit0。**无剩余 P0/P1 concerns。**

## 5. 复跑

```powershell
npm run research:v4:residual-income-prospective          # 从当前 v4/v3 工件与父级 ledger 重建
npm run research:v4:residual-income-prospective:check    # 字节级确定性检查
npx vitest run tests/unit/v4-residual-income-prospective.test.js
```

`--check` 重建 71 行 ledger/protocol 并与已提交文本逐字节比对；不联网、不读 outcome、不改动原 1010 行文件。