# V4 全球 residual-income 金融子模型：post-hoc 前瞻探索性预注册（2026-12-26）

状态：**已冻结、结果未见、可观察预读门通过；post-hoc、非确认性、探索性。** 这是 2026-12-26 v4-only HK 金融路线证据改革后的新 `policyHash=04c9ce77…`；旧 1010 全样本与旧 71 行 residual 预注册均绑定旧 hash 已 superseded，不能重绑或用作新政策的验证。公开 claim 仍 `research-preview`。

## 1. 范围与身份

- `registrationId`：`v4-residual-income-global-prospective-2026-12-26`
- `registeredAt`：`2026-12-26T01:35:11.000Z`；`decisionAt=2026-12-25`
- 候选：`symmetricBlend`（`policyVersion=v4`），`policySha256=04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`
- ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`，SHA-256 `08cf4af6c6c6275eda06e34eaa036402fa299cf53a555d603e61a5914a953dc4`
- protocol：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`，SHA-256 `b52f9fb0fc609d13f6d93a00b4f517f254a6e19a5aa42dd1869019a696741934`
- sector map：`scripts/research/v4-residual-income-global-sector-map-2026-12-26.json`，SHA-256 `710ff4c42f5c1b19eb3278475d0b9991337abb6a028808f2a495d7790f883328`

范围是当前 v4 artifact 中 **全部 `inputs.model === 'residual'`** 的 95 行（80 valued / 15 refused）：71 家美国、10 家 HK、14 家 A 股；其中候选信号来自 9 家美国、8 家 HK、13 家 A 股（合计30）。它不是按 outcome、margin 符号或回报筛选；但它是在先前全样本预读失败和 2026-12-26 policy 改变之后选择的 post-hoc 模型域，`confirmatory=false`、`inferenceClass=exploratory-post-hoc`。

## 2. 可观察预读门

| 指标 | 值 |
| --- | ---: |
| 宇宙 / CIK 或发行人簇 | 95 / 87（8 组 A/H 同一 issuer） |
| v4 status ok / refused | 80 / 15（拒答率 0.1579） |
| 候选 / 基准 comparable | 80 / 80 |
| 允许损失 | max(5, ceil(80×5%))=5，最低75 |
| 比较覆盖差 | **0，通过** |
| 输出覆盖率差 | **0，通过** |
| 候选信号 / 基准信号 | **30 / 28**（候选发行人簇22） |
| 候选 comparable 发行人簇上限 | 72（`minimumPaired`=20 待 outcome） |

`preReadGate.passed=true`、blockers 空。**这仅是 outcome-independent 预读，不是 outcome 验证通过。** 尚未读取任何 2026-12-25 之后的结果。

## 3. 验证设计与限制

- 沿用原 `v4-research-protocol` 的十年安全边际门禁和 stage3（minimumResolvedSignals 7、max unresolved share .25、economicMargin .02、one-sided .95、refusal .25、missed opportunity .05、subgroup .05、minimumPaired 20、bootstrap 2000/seed7795529、minimumSectorSignals5）。
- 30 个候选信号：至少 **23 个 resolved**、最多 **7 个 unresolved**。`candidateComparable` 为80、发行人簇上限72。stage3 在本次协议中是一个 **Financials model-domain 单组** 检验（sector 由 `inputs.model=residual` 粗分，不是国际发行人的 SEC SIC join）；不能声称跨行业泛化。
- 旧 1010 失败预注册和旧 71 行 exploratory 预注册保留原文件并标 superseded；不能把它们重绑到新 hash，也不能拿它们的 outcome 当作本注册。
- 这是同一 2026 snapshot 的 post-hoc 模型域，不是新的未触碰 historical cohort；所有 outcome 年份在 2026-12-25 之后。没有 outcome 被读。即便未来全部通过，也只支持这一狭窄的探索性结果，需新确认证据；`promoted=false`、`publicClaim=research-preview`，不能自动升级 claim。

## 4. 复跑

```powershell
npm run research:v4:residual-income-global-prospective
npm run research:v4:residual-income-global-prospective:check
npx vitest run tests/unit/v4-residual-income-global-prospective.test.js
```
