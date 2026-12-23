# v4 独立复核包

**冻结提交**：`65eeaed`（tag: `v4-freeze-2026-12-16`）；修正 tag: `v4-diagnostic-freeze-2026-12-16-r2`
**准备日期**：2026-12-15
**准备者**：实现者（所有者自验，非独立复核）
**独立复核状态**：已完成（2026-12-23，fresh-context reviewer；详见 [V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md](V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md)），`independentApproval=true`。两项残余发现已修复并获 PASS。实证仍 `blocked`，公开主张仍是 `research-preview`。

**验证报告状态**：2026-12-23 独立评审修复后仍为 `blocked`，`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`；十年检验与独立发布样本均未过，且严格资格后配对为 0。独立复核已完成（`independentApproval=true`）。公开主张仍为 `research-preview`；本轮修法见 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。

---

## 1. 复核者必须执行的操作

```bash
git checkout 65eeaed
npm ci
npm run lint
npm run test
npm run verify:data -- --check-lineage
npm run build
npm run smoke:pages
npm run test:e2e
npm run audit:contrast
```

研究检查（已修复，需验证通过）：
```bash
npm run research:v4:research:check
```

---

## 2. 冻结哈希

| 项目 | SHA-256 |
|------|---------|
| 提交 | `65eeaed65acdc4d0a501bc244d86d91e13b73af9` |
| POLICY_V4_HASH | `bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5` |
| POLICY_V1_HASH | `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b` |
| v4 工件 | `ecafa5209c95e4d8ce69e739219199990bbcd7d5dfedada59484e937a52c6910` |
| 研究验证报告 | `5e60a0595924200c3f2f1ddcb289d39499a9571df6ad5dd2a08891881d3e259a` |
| 发布样本评分 | `2b60fefd722012226bb05181b55f86bfa1fef1599a14630233459ca8a090e841` |

---

## 3. 算法口径

- 生产算法：`symmetricBlend`（`valuationV4.js` 中的 `evaluateV4()`）
- 政策哈希覆盖 6 个模块：`valuationV4.js`, `dcf.js`, `stockRecord.js`, `riskFree.js`, `policy.js`, `comparisonEligibility.js`
- `POLICY_V4_HASH` 常量位于 `policy-constants.js`（不在哈希列表中，避免自引用）

---

## 4. 发布样本门禁状态

| 门禁 | 当前值 | 阈值 | 状态 |
|------|--------|------|------|
| minimumResolvedSignals | 8 | ≥ 7 | ✓ |
| maximumUnresolvedShare | 0.5556 | ≤ 0.25 | ✗ |
| economicMargin | 0.0625 | ≥ 0.02 | ✓ |
| maximumRefusalRate | 0.3402 | ≤ 0.25 | ✗ |
| coverageNonInferiority | 0 | ≥ -0.05 | ✓ |
| maximumMissedOpportunityRegression | 0.0021 | ≤ 0.05 | ✓ |
| minimumPaired | 29 | ≥ 20 | ✓ |
| pairedNull | 0 | > 0 | ✓ |
| maximumSubgroupOverturnRegression | -0.3333/-0.8 | ≤ 0.05 | ✗ |
| comparisonCoverageNonInferiority | -41 | ≥ -6 | ✗ |

**4 个门禁失败，releaseSample.passed = false。**

---

## 5. 已知缺口

| 缺口 | 说明 |
|------|------|
| 研究管道 | **已修复** — 事实文件通过 `v4-source-facts.mjs --restore` 恢复，面板检查和数据审计通过；验证报告和发布样本工件已重建以绑定新政策哈希 |
| 发布样本 | 4 个门禁未通过（`releaseSample.passed = false`），属既有数据缺口 |
| 独立复核 | ✅ 已完成（2026-12-23，fresh-context reviewer，`independentApproval=true`）。两项残余发现修复后 PASS；实证 blocker 仍未过，不能称 validated |

---

## 6. 复核者签署

复核者在完成上述全部操作后，如确认工程状态与报告一致，可签署：

- `engineering.independentApproval = true`
- `engineeringEvidence.independentApproval` 至少包含：
  - `reviewer`：复核者姓名（不得是所有者或实现者）
  - `independence`：独立性声明
  - `at`：日期
  - `commands`：执行过的命令
  - `result`：结论
  - `policyHash`：须等于验证报告的 `releaseCandidatePolicySha256`
  - `protocolHash`：须等于验证报告的 `protocolHash`
  - `artifactHashes`：至少包含 `freeze`、`panel`、`score` 三个键，值须等于对应文件的当前 SHA-256
    - `freeze`: `scripts/research/v4-diagnostic-sample-freeze.json`
    - `panel`: `scripts/research/v4-release-outcome-panel-2015.json`
    - `score`: `public/research/v4-release-sample-outcome-score.json`

说明：风险预算和验证报告会在签署时被写入，故不作为 `artifactHashes` 的自哈希对象；`npm run research:v4:go-gate` 会核对上述字段与冻结文件哈希。

**已签**：2026-12-23 fresh-context reviewer 在独立上下文中复核；复核期间发现两项残余缺陷，修复后的终验 PASS。签名见风险预算与验证报告。复核者不是人类外部审计机构，未宣称第三方鉴证。
