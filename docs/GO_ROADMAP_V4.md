# v4 公众完整替换 GO 路线图

> 诊断样本冻结于 `v4-freeze-2026-12-16`（commit `65eeaed`）。
> 本文档冻结于 2026-12-16，是后续实施的预注册方案。
> **公众完整替换仍为 NO-GO。** 下文"6 条命令跑通"不等于 GO。

## 一、现状

### 1.1 四项未过门禁

| 门禁 | 观测值 | 门槛 | 根因 |
|---|---|---|---|
| `maximumRefusalRate` | 0.3402 | ≤0.25 | v3 同为 0.3402（同一组 66/194）；样本资格与入场证据问题，非 v4 独有。但 66 中 3 家（FTNT、BC、HSY）是 eligible，非"资格拒绝" |
| `maximumUnresolvedShare` | 0.5556 | ≤0.25 | 10 个正信号 `quoteComparable=true`，未决来自 `outcome.status=unresolved`（outcome reasons: `V4_RESEARCH_INPUT_MISSING`、`V4_RESEARCH_DATA_LINEAGE_MISSING`）；v3 为 0.5789（22/38），两者都远高于 0.25 |
| `comparisonCoverageNonInferiority` | −41 | ≥−6 | 41 家全是 V4 `outputStatus=ok` 但 `pointEstimateAllowed=false`，被 `scenario`/`non-comparable` 降级 |
| `maximumSubgroupOverturnRegression` | — | ≤0.05 | 9 个行业中 6 个低于 `minimumSubgroupSize=2`；Financials（2 信号，−0.333）和 Manufacturing（1 信号，−0.8）回归超限；LOSO 剔除 Financials +0.0641、剔除 Manufacturing +0.0779 也超限 |

### 1.2 三个不同总体

**144**、**66** 和 **41** 是三个不同的总体，不得混用：

| 总体 | 定义 | 与其他总体的关系 |
|---|---|---|
| **144** | 面板资格拒绝（`status=refused`），因 5 个 `V4_RESEARCH_*` 原因码 | 其中 63 家在 66 内，81 家有 V4 估值输出 |
| **66** | V4 估值输出被拒（`outputStatus=refused`），V3 与 V4 是同一组 | 63/66 在 144 内；3 家（FTNT、BC、HSY）是 eligible，不在 144 |
| **41** | 比较覆盖损失（V3 comparable 但 V4 不可比），全部 V4 `outputStatus=ok` | 32/41 在 144 内；9 家（SCCO、KMX、MOS、TFSL、BK、ACHC、GT、AWI、ODFL）是 eligible，不在 144 |

阶段 2 若只按 144 家逐条核实，会漏掉 9 家比较覆盖损失。**需要将 144 账本与 41 家清单做并集（153 家）**。

### 1.3 41 家比较覆盖损失明细

- **36 家 scenario** + **5 家 non-comparable**
- 5 家 non-comparable 全部因 `TINY_PRICED_BASE`
- 按决定性原因码：

| 原因码 | 数量 |
|---|---|
| `ROUTE_UNVERIFIED` | 23 |
| `CASH_UNAVAILABLE` | 15 |
| `TINY_PRICED_BASE` | 5 |
| `MODEL_DISAGREEMENT` | 4 |
| `CASH_SHORTFALL_ONLY`（无上述四类警示，因 `cashBase < reinvestedBase * 0.75`） | 4 |

- 4 家 cashShortfall-only：CAB、WBC、RAD、ODFL

独立清单：`scripts/research/v4-comparison-coverage-loss-ledger.json`

### 1.4 根因链

```
入场证据不足 ──┬── V4_CASH_UNAVAILABLE → scenario → pointEstimateAllowed=false → 比较覆盖损失（41家）
               ├── V4_ROUTE_UNVERIFIED → scenario → 同上
               ├── V4_MODEL_DISAGREEMENT → scenario → 同上
               ├── V4_TINY_PRICED_BASE → non-comparable → 同上
               └── cashShortfall → scenario → 同上

outcome 数据不足 ──┬── V4_RESEARCH_OUTCOME_INCOMPLETE → refused → 信号减少（144家）
                   ├── V4_RESEARCH_CASH_LINEAGE_MISSING → refused → 同上
                   ├── V4_RESEARCH_SHARE_BASIS_CHANGED → refused → 同上
                   ├── V4_RESEARCH_INPUT_MISSING → refused → 同上
                   └── V4_RESEARCH_ENTRY_SHARES_MISSING → refused → 同上

outcome 未决（10个正信号）── outcome.status=unresolved → classification=insufficient-evidence
                             reasons: V4_RESEARCH_INPUT_MISSING + V4_RESEARCH_DATA_LINEAGE_MISSING

统计功效不足 ──┬── 6/9 行业低于 minimumSubgroupSize=2
               ├── Financials/Manufacturing 达到最小样本但回归超限
               ├── LOSO 剔除 Financials/Manufacturing 也超限
               └── 信号总量 18 个 → bootstrap 区间宽
```

### 1.5 关键数字

- **Universe**: 211 成员 → 194 有事实 → 154 有报价 → 50 eligible → 42 有报价+eligible
- **V3**: 128 output, 105 comparable, 38 signal (16 resolved, 22 unresolved)
- **V4**: 128 output, 64 comparable, 18 signal (8 resolved, 10 unresolved)
- **10 个 V4 未决信号**: 全部 `quoteComparable=true`，未决来自 `outcome.status=unresolved`
- **8 家 eligible outcome unresolved**: ILMN、LULU、CDW、COMM、FI、ARMK、HLT、IACI（无正信号，不影响 unresolvedShare，但说明 outcome 数据链有缺口）

## 二、阶段 0：诊断样本冻结（已完成）

- 冻结文件: `scripts/research/v4-diagnostic-sample-freeze.json`
- 冻结时点: 2026-12-16
- 注意: 冻结文件生成晚于 tag `v4-freeze-2026-12-16`（`65eeaed`），需在新提交中纳入并打新 tag
- 禁止: 用已看到的结果反推规则、删样本或调阈值

## 三、阶段 1：证据根因账本（已完成，待修正）

### 3.1 已生成文件

- `scripts/research/v4-evidence-root-cause-ledger.json`：144 条 refused 标的
- `scripts/research/v4-comparison-coverage-loss-ledger.json`：41 家比较覆盖损失

### 3.2 账本修正事项

1. **needs-investigation 78 条不是"多原因并存"**：其中 11 条是单一 `V4_RESEARCH_INPUT_MISSING`，67 条才是多原因
2. **corporate-action 23 条中 11 条同时缺 cash lineage**：不是全部只有 `SHARE_BASIS_CHANGED`
3. **账本原因码来自面板资格判定（5 个 `V4_RESEARCH_*` 码）**，而评分结果中 10 个未决信号带 `V4_RESEARCH_DATA_LINEAGE_MISSING` + `V4_RESEARCH_INPUT_MISSING` 两个 outcome 原因码；两套原因码之间需要映射
4. **8 家 eligible outcome unresolved** 未在账本中记录（ILMN、LULU、CDW、COMM、FI、ARMK、HLT、IACI）
5. **所有 144 条 `remediable="needs-verification"`**，是分诊而非核实结果

### 3.3 按原因码分布

| 原因码 | 数量 | 可补性 |
|---|---|---|
| V4_RESEARCH_OUTCOME_INCOMPLETE | 78 | 需核实 EDGAR 是否有未抓取的年报 |
| V4_RESEARCH_INPUT_MISSING | 78 | 需核实是否有未入库的 EPS 数据 |
| V4_RESEARCH_SHARE_BASIS_CHANGED | 43 | 需公司行动账本（拆股/并购/分拆） |
| V4_RESEARCH_CASH_LINEAGE_MISSING | 27 | 需核实 OCF/capex 是否在同一年报中 |
| V4_RESEARCH_ENTRY_SHARES_MISSING | 2 | 需核实封面股数 |

### 3.4 分类统计（修正后）

| 分类 | 数量 | 修正说明 |
|---|---|---|
| needs-investigation | 78 | 其中 11 条单一 INPUT_MISSING，67 条多原因 |
| potentially-remediable | 36 | 仅 OUTCOME_INCOMPLETE，未经 EDGAR 核实 |
| corporate-action | 23 | 其中 11 条同时缺 CASH_LINEAGE_MISSING，12 条仅 SHARE_BASIS_CHANGED |
| cash-evidence | 7 | 仅 CASH_LINEAGE_MISSING |

## 四、阶段 2：补证据，不改结论标签

### 4.1 优先修复四类决定性原因

#### 4.1.1 V4_ROUTE_UNVERIFIED（路由未核实）— 23 家比较覆盖损失

**影响**: 导致 `comparability=scenario`，直接削减比较覆盖。

**修复方法**:
1. 对每个 affected 标的，核对 decision date (2015-12-31) 前可得的 SIC 代码
2. 核对同期行业路由（金融/非金融分类）
3. 补充同期 SEC 申报中的经营收入、存款或保险准备金证据
4. 证据须带 filing date、period、accession、hash

**现有工具**: `python scripts/research/v4-entry-sic-evidence.py --russell --check`

**判定**:
- 可补: 同期 SIC 存在于申报但 intake 未抓到
- 不可补: 决策日不存在该证据
- 规则性: 证据存在但政策要求降级

#### 4.1.2 V4_CASH_UNAVAILABLE（现金不足）— 15 家比较覆盖损失

**影响**: 导致 `comparability=scenario`，直接削减比较覆盖。

**修复方法**:
1. 对每个 affected 标的，核对同申报、同期间的 OCF/capex
2. 确认股本口径一致
3. 补充标准资本开支标签（`us-gaap:PaymentsToAcquirePropertyPlantAndEquipment` 等）
4. 核实实际流出方向和可加总的投资现金小计

**现有工具**: `python scripts/research/v4-companyfacts-intake.py --russell`

**判定**:
- 可补: 年报中有 OCF/capex 但 intake 未对齐
- 不可补: 年报中确实缺失
- 规则性: 存在但口径不一致

#### 4.1.3 V4_MODEL_DISAGREEMENT（模型分歧）— 4 家比较覆盖损失

**影响**: 导致 `comparability=scenario`。

**修复方法**:
1. 核对双模型（留存盈利 vs 现金基数）的价基
2. 不因接近门槛强行点估
3. 差距 >50% 是数据质量问题，不是模型数学错误

#### 4.1.4 V4_TINY_PRICED_BASE（价基极小）— 5 家比较覆盖损失（全部 non-comparable）

**影响**: 导致 `comparability=non-comparable`。

**修复方法**:
1. 核对估值/报价比是否确实低于 `tinyPricedBaseRatio` 阈值
2. 若估值因输入缺失而过低，补证据后可能恢复
3. 若估值合理但报价过高，不可比是正确行为

#### 4.1.5 cashShortfall（现金低于留存盈利 25%）— 4 家比较覆盖损失

**影响**: 导致 `comparability=scenario`，无其他警示码。

**修复方法**:
1. 核对现金中位数与留存盈利的口径
2. 若现金数据有误，补正后可能恢复
3. 若现金确实远低于留存盈利，降级是正确行为

#### 4.1.6 outcome lineage（结果归属）— 144 账本 + 10 未决信号

**影响**: 导致 `V4_RESEARCH_OUTCOME_INCOMPLETE`（78条）和 `V4_RESEARCH_SHARE_BASIS_CHANGED`（43条）。

**修复方法**:
1. 补公司行动后的十年结果归属
2. 严格 first-as-filed
3. 拆股、并购、分拆、退市后的结果归属按公司行动账本

**10 个未决信号的 outcome reasons**: `V4_RESEARCH_INPUT_MISSING` + `V4_RESEARCH_DATA_LINEAGE_MISSING`

### 4.2 明确禁止

- 把 `insufficient-evidence` 重标 supported/overturned
- 把 scenario 改 comparable
- 把 unresolved 改 resolved
- 放宽拒绝规则强行出值
- 用已评分样本继续调参
- 用所有者自验替代独立复核

## 五、阶段 3：修正统计设计

### 5.1 问题

当前 subgroup 门禁面临双重失败：

1. **6/9 行业低于 `minimumSubgroupSize=2`**：Construction(0)、Manufacturing(1)、Mining(0)、Services(1)、Unclassified(0)、Utilities(0)
2. **达到最小样本的行业仍回归超限**：Financials(2 信号, −0.333)、Manufacturing(1 信号, −0.8)
3. **LOSO 也超限**：剔除 Financials +0.0641、剔除 Manufacturing +0.0779

| 行业 | V4 resolved | V3 resolved | 回归 | 达到最小样本 |
|---|---|---|---|---|
| Financials | 2 | 3 | −0.333 | ✓（但回归超限） |
| Manufacturing | 1 | 5 | −0.8 | ✗ |
| Retail | 2 | 3 | 0 | ✓ |
| Services | 1 | 1 | 0 | ✗ |
| Wholesale | 2 | 2 | 0 | ✓ |
| Construction | 0 | 0 | null | ✗ |
| Mining | 0 | 1 | null | ✗ |
| Utilities | 0 | 1 | null | ✗ |
| Unclassified | 0 | 0 | null | ✗ |

### 5.2 新协议

1. **行业最小有效信号**: 每个行业至少 5 个有效信号才参与 subgroup 回归判定
2. **区间估计**: 用分层收缩估计（empirical Bayes shrinkage）而非单点比例
3. **underpowered 标记**: 某行业样本不足时标 `underpowered`，不算 pass 也不算经济退化；**但所有行业都标 underpowered 时，subgroup 门禁不能因此失效——总体验证仍须通过其他门禁**
4. **预注册**: 阈值、分母、行业最小样本必须在读取新样本结果前冻结
5. **阈值调整约束**: `DEVIATIONS.md` 已记录 `minimumSubgroupSize` 从 5 降到 2 的先例；再次调整必须在新样本结果读取前完成，并明确记录理由

### 5.3 量化目标

- unresolved ≤25%: 若仍 18 个信号，则未决 ≤4
- refusal ≤25%: 若分母仍 194，则拒绝 ≤48；若改用合格分母，必须预注册
- comparable ≥99: v3 为 105，按当前容差最多允许差 6
- 每个行业有效信号充足，且区间上界满足非劣效要求

## 六、阶段 4：重评分与验收

### 6.1 现有命令的门禁漏洞

以下 5 条命令**不会断言 `releaseSample.passed === true`**：

1. `npm run research:v4:research:check` — 把发布样本结果记入报告 `releaseSample` 字段，但不改变 `status`
2. `npx vite-node --script scripts/research/v4-release-outcome-panel.mjs --check` — 只校验面板确定性
3. `npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check` — 只校验 36 家面板
4. `npm run verify:data -- --check-lineage` — 校验数据血缘
5. `npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --require-ready` — 校验 `finalHoldout.tenYearSafetyMargin.passed` 和 `report.status === 'eligible-for-independent-review'`，**但不检查 `releaseSample.passed`**

**即使发布样本仍 4 项失败，这些命令今天仍可能全部通过。** 这不等于达到 GO。

### 6.2 必须新增的断言

阶段 4 必须新增直接检查 `releaseSample.passed === true` 的命令/断言：

```bash
# 新增：发布样本门禁断言
npx vite-node -e "
  const r = require('./public/research/v4-research-validation.json');
  assert(r.releaseSample?.passed === true, 'Release sample must pass all gates');
  console.log('Release sample passed:', r.releaseSample.passed);
"
```

### 6.3 新样本身份与预注册

- "预注册的新样本"不能是当前 2015 样本补证据后重评分
- 必须指定新样本的来源、选择规则和预注册时点
- 新样本与当前 2015 样本必须独立（不共用 issuers 或不共用 decision date）

### 6.4 验收流程

1. 5 条现有命令全过
2. **新增 `releaseSample.passed === true` 断言**
3. 非实现者独立复核（不是命令，是人工复核）
4. 新样本预注册时点已记录

### 6.5 所有新证据要求

- 带 filing date、period、accession、hash
- 无 look-ahead（严格使用 decision date 前提交的申报）
- 可离线复算

## 七、独立复核口径

### 7.1 现状矛盾

- `DEVIATIONS.md`（L624）："独立批准仍只算所有者工程见证，外部复核未到"
- `v4-research-risk-budget.json`：`independentApproval.reviewer="project owner (non-implementer)"` 且为 `true`
- `INDEPENDENT_REVIEW_PACKAGE.md`（L5）："准备者：实现者（所有者自验，非独立复核）"

### 7.2 需要确认

签署人是否真正独立（未参与 v4 实现）。如不独立，应：
- 在文档中明确区分"所有者工程验收"与"独立复核"
- 将 `independentApproval` 改回 `false`，或标注为"所有者验收，非独立复核"
- GO 前必须由非实现者完成独立复核

## 八、冻结文件修正

### 8.1 freeze 文件需要补充

- 当前只给 6 个哈希键，未记录对应文件路径（只有 gzip 分片有路径）
- 需补完整文件路径映射

### 8.2 三个文件需要提交入库

- `scripts/research/v4-diagnostic-sample-freeze.json`
- `scripts/research/v4-evidence-root-cause-ledger.json`
- `scripts/research/v4-comparison-coverage-loss-ledger.json`
- `docs/GO_ROADMAP_V4.md`

当前均为未跟踪状态，需提交并打新 tag，否则"冻结"没有不可篡改的审计链。

## 九、最终判定

当前工程分支可以走 CI 推送，但**公众完整替换仍 NO-GO**。

要真正 GO，必须：
1. 修复入场证据、结果 lineage 和统计功效
2. 用预注册的新样本一次性评分
3. `releaseSample.passed === true`（不只是 36 家面板通过）
4. 非实现者独立复核

门禁是验证手段，可信估值才是目标。
