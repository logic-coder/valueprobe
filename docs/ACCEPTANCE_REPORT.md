# ValueProbe v4 公众泛化版修复验收报告

> 2026-12-23 续状态：fresh-context 独立复核已完成（`independentApproval=true`，见 [V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md](V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md)）；实证验证仍 `blocked`，公开主张仍 `research-preview`。下文 2026-12-15 的“未完成”状态为历史记录。

**报告日期**：2026-12-15
**修复方案**：轨道 A — 恢复并保护已冻结的公开 v4
**基线标记**：`pre-v4-public-fix`（`197cdb8`）
**最终提交**：`65eeaed`（tag: `v4-freeze-2026-12-16`）
**政策版本**：`v4`（生产算法已恢复到基线 `22b7934`）
**候选算法**：`dynamicOwner-0.1`（研究候选，位于 `scripts/research/candidates/dynamicOwner.mjs`，生产路径不 import）

---

## 1. 轨道选择

**采用轨道 A**：恢复 `valuationV4.js`、`reasons.js`、`legal-messages.js` 及研究脚本到基线 `22b7934` 状态。F01/F06/F08/F10 对生产算法的改动已全部回退为候选，仅保留 `scripts/research/candidates/dynamicOwner.mjs`、`scripts/research/candidates/incrementalReturn.mjs`、`scripts/research/candidates/earningsCashPaths.mjs` 作为研究候选模块。

**保留的改动**（不改变 `publishedValue()`）：
- F02：银行试算继承 `residualFadeYears`（`DcfCalculator.vue`、`sensitivity.js`、`marginStress.js`）
- 研究候选模块及测试
- 真实公司回归测试（不依赖生产算法改动的部分）

---

## 2. P0 修复结果

### P0-0：冻结现状与范围界定

逐提交审计 `e33f937..50b9475`，识别出 4 个改变 `publishedValue()` 的提交：
- `e33f937`（F01）：改变 `crossModelGapPct` 计算
- `76124bf`（F06）：接入 `assessIncrementalReturn`，改变 `marginalRoe`
- `3632313`（F08）：引入 `effectiveG`，直接改变 `mid` 值
- `a4fc801`（F10）：改变 `excessRoeYears` 逻辑，影响银行 `fadeYears`

全部回退到基线状态。

### P0-1：Lint 与测试

| 项目 | 结果 |
|------|------|
| Lint 错误 | 13 → 0 |
| 测试套件 | 90 |
| 测试用例 | 947 |
| Unhandled error | 无（`fileParallelism: false` 消除 Windows EPERM；`npm run verify` 默认全过） |

### P0-2：政策哈希覆盖算法

`policyHash()` 从只哈希 `POLICY_V4` 对象扩展为同时哈希生产算法模块源码：
- `src/lib/valuationV4.js`
- `src/lib/dcf.js`
- `src/lib/stockRecord.js`
- `src/lib/riskFree.js`
- `src/lib/policy.js`

`POLICY_V4_HASH` 常量拆分到 `src/lib/policy-constants.js`，避免自引用循环（`policy.js` 加入哈希列表后，修改常量不会引发循环）。

| 哈希 | 值 |
|------|------|
| `POLICY_V4_HASH`（新） | `d4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152` |
| `POLICY_V1_HASH`（不变） | `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b` |

新增 4 个测试验证哈希覆盖：修改 `valuationV4.js` 源码哈希必须变、修改 `policy.js` 源码哈希必须变、修改 `policy-constants.js` 哈希不应变、`publishedValue()` 字段映射锁定（`value`、`band.mid`、`marginOfSafety`、`status`、reasons/warnings）。


### P0-3：ADR/外国申报人口径

| 证券 | ADS 比例 | 状态 |
|------|---------|------|
| NYSE:UMC | 1 ADS = 5 普通股 | 已核验，出值 |
| NYSE:PBR | 1 ADS = 2 普通股 | 已核验，出值 |
| NYSE:AMX | 1 ADS = 20 B 股 | 已核验比例，但 MXN 本币拒绝 |
| NYSE:TSM | 1 ADS = 5 普通股 | 已核验，出值 |
| NYSE:SE | 1 ADS = 1 普通股 | **新增核验**，出值 |
| NASDAQ:GRAB | 未核验 | **新增 `UNIT_UNRECONCILED` 拒绝** |

新增 `foreignFilers` 集合和 `isForeignFiler()` 函数；外国申报人缺已核验比例时 fail-closed 为 `UNIT_UNRECONCILED`。

`UNIT_UNRECONCILED` 从 7 增至 8（GRAB 新增）。

### P0-4：工件与研究证据重建

| 项目 | 结果 |
|------|------|
| `npm run verify:data` | 通过 |
| `npm run verify:data -- --check-lineage` | 通过 |
| v4 工件 | 907 有值 / 212 拒绝 |
| 研究证据 | 恢复到冻结状态 |

### P0-5：批准语义

| 项目 | 值 |
|------|------|
| `riskBudget.engineering.independentApproval` | `false`（所有者工程见证 ≠ 独立复核；独立复核未完成） |
| `releaseSample.passed` | `false`（4 个门禁失败：maximumUnresolvedShare(0.5556>0.25)、maximumRefusalRate(0.3402>0.25)、maximumSubgroupOverturnRegression(-0.3333/-0.8>0.05)、comparisonCoverageNonInferiority(-41<-6)） |
| 发布结论 | **NO-GO** |

---

## 3. P1 验证

| 命令 | 结果 |
|------|------|
| `npm run build` | ✓ |
| `npm run smoke:pages` | ✓（30 项全过） |
| `npm run test:e2e` | 110 通过 / 0 失败 / 3 跳过 |
| `npm run test:e2e:base` | 2 跳过（需 Pages 环境） |
| `npm run audit:contrast` | ✓（38 个样本通过 AA） |

3 个 e2e 期望值已修正为从工件动态读取（dcf.spec.js long-run P/E、home.spec.js KO 值、watchlist.spec.js ICBC marginOfSafety）。

---

## 4. 哈希汇总

| 项目 | SHA-256 |
|------|---------|
| 政策哈希 | `d4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152` |
| v4 工件 | `31a0d629cb63a6a6e9fdcc2e57a95a1b4eca5f865308ef4a82c68f3468f832f8` |
| 验证报告 | `636c865def284c96e67a00b6b5ccd8a11a88e56c417f2e473023930f40f268dc` |
| 发布样本评分 | `1e1a87a3b6673375d75233fac7ceb23f53d37a960d0ffe8f9e9cbb36e5e7009b` |
| 发布样本面板 | `8fd7e21d436ef86e12a9d6d9b88ba425aea2a8a68c7b61fcbe82b21cbbd672b6` |

---

## 5. 已知缺口

| 缺口 | 说明 |
|------|------|
| F09 发行人层 | 跨上市发行人/证券层未拆分，当前按证券级处理 |
| F11 分红率 | 股东回报数据根因排查延后 |
| F12 独立验证 | 候选模型在冻结数据集上的评测脚本开发延后 |
| 研究管道 | **已修复** — 事实文件通过 `v4-source-facts.mjs --restore` 恢复后 `research:v4:research:check` 全通过；验证报告和发布样本工件已重建以绑定新政策哈希 |
| e2e 测试 | 已修复（期望值过期，已改为从工件动态读取） |

---

## 6. 最终结论

**工程验收通过；公众完整替换仍 NO-GO。**

### 工程验收：通过

| 条件 | 状态 |
|------|------|
| 非法 UTF-8 修复 | ✅ `policy.js` 第 3 行已修正为纯 ASCII |
| 哈希覆盖 `policy.js` | ✅ 拆分 `policy-constants.js`，`policy.js` 加入 `ALGORITHM_MODULES` |
| `npm run verify` 全过 | ✅ lint 0 错误，90 套件 947 测试，verify:data 绿 |
| E2E 无未豁免失败 | ✅ 110 通过 / 0 失败 / 3 跳过 |
| 政策哈希覆盖算法模块 | ✅ 5 模块（含 `policy.js`） |
| ADR 比例已处理 | ✅ UMC/PBR/SE 出值，AMX/GRAB 拒绝 |
| 工件可复现 | ✅ 907 有值 / 212 拒绝 |
| UTF-8 严格检查 | ✅ 纳入 `verify:data` |

### 发布门禁：未通过

| 条件 | 状态 |
|------|------|
| 研究 check 全过 | ✅ `research:v4:research:check` 全通过（事实文件恢复 + 验证报告/发布样本工件重建） |
| 独立复核签署 | ❌ `independentApproval = false`（所有者工程见证 ≠ 独立复核；独立复核未完成） |
| 发布样本门禁 | ❌ `releaseSample.passed = false`（4 个门禁失败：maximumUnresolvedShare(0.5556>0.25)、maximumRefusalRate(0.3402>0.25)、maximumSubgroupOverturnRegression(-0.3333/-0.8>0.05)、comparisonCoverageNonInferiority(-41<-6)） |

### 理由

1. `independentApproval = false`：所有者工程见证 ≠ 独立复核；独立复核未完成，需由未参与 v4 实现的非实现者完成
2. `releaseSample.passed = false`：发布样本 4 个门禁未通过，需补 PIT 事实证据（V4_RESEARCH_INPUT_MISSING 66 条、NO_GROWTH 47 条、NON_POSITIVE_EPS 28 条等），不改阈值
3. 研究管道 check 已修复：事实文件恢复 + 工件重建

### 可发布条件

- 独立复核未完成（所有者工程见证 ≠ 独立复核）❌
- 发布样本门禁通过后 `releaseSample.passed = true`
- 研究管道 check 通过 ✅

**推送仍需明确指令。**
