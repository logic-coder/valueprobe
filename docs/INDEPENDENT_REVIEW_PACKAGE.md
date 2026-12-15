# v4 独立复核包

**冻结提交**：待提交（当前 HEAD `8102173`，修复后新增 1 个提交）
**准备日期**：2026-12-15
**准备者**：实现者（所有者自验，非独立复核）

---

## 1. 复核者必须执行的操作

```bash
git checkout 347048b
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
| 提交 | `347048b7052adf2896e4c49341bae00fdd4efd75` |
| POLICY_V4_HASH | `d4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152` |
| POLICY_V1_HASH | `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b` |
| v4 工件 | `31a0d629cb63a6a6e9fdcc2e57a95a1b4eca5f865308ef4a82c68f3468f832f8` |
| 研究验证报告 | `560797482f3ede53b5507d49e932607491ea56ad3fca755927facbb09f31de0f` |
| 发布样本评分 | `1e1a87a3b6673375d75233fac7ceb23f53d37a960d0ffe8f9e9cbb36e5e7009b` |

---

## 3. 算法口径

- 生产算法：`symmetricBlend`（`valuationV4.js` 中的 `evaluateV4()`）
- 政策哈希覆盖 5 个模块：`valuationV4.js`, `dcf.js`, `stockRecord.js`, `riskFree.js`, `policy.js`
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
| 独立复核 | 未完成（当前 `independentApproval = false`），需非实现者签署 |

---

## 6. 复核者签署

复核者在完成上述全部操作后，如确认工程状态与报告一致，可签署：

- `engineering.independentApproval = true`
- `engineeringEvidence.independentApproval`：填写复核者姓名、日期、执行的命令、结论

**禁止**：实现者自行将 `independentApproval` 改为 `true`。
