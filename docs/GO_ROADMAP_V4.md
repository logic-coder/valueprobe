# v4 公众完整替换 GO 路线图

> 诊断样本冻结于 `v4-freeze-2026-12-16`（commit `65eeaed`）；本修正轮次打 `v4-diagnostic-freeze-2026-12-16-r2` tag。
> 本文档冻结于 2026-12-16，是后续实施的预注册方案。
> **公众完整替换仍为 NO-GO。** 下文“6 条命令跑通”不等于 GO。
> 2026-12-23 模型恒等式修复后：独立复核已完成（`independentApproval=true`，2026-12-23），与实证 blocker 分开；重算的十年检验未过，报告为 `status=blocked`、`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`。`research-preview` 仍可过 `--check-claim`；完整替换按 `npm run research:v4:go-gate` 判断。详见 [V4_MODEL_REPAIR_2026-12-23.md](V4_MODEL_REPAIR_2026-12-23.md) 与 [RELEASE_CLAIM_GATE.md](RELEASE_CLAIM_GATE.md)。

## 一、现状

### 1.1 四项未过门禁

| 门禁 | 观测值 | 门槛 | 根因 |
|---|---|---|---|
| `maximumRefusalRate` | 0.3402 | ≤0.25 | v3 同为 0.3402（同一组 66/194）；样本资格与入场证据问题，非 v4 独有。但 66 中 3 家（FTNT、BC、HSY）是 eligible，非"资格拒绝" |
| `maximumUnresolvedShare` | 0.5556 | ≤0.25 | 10 个正信号 `quoteComparable=true`，未决来自 `outcome.status=unresolved`（outcome reasons: `V4_RESEARCH_INPUT_MISSING`、`V4_RESEARCH_DATA_LINEAGE_MISSING`）；v3 为 0.5789（22/38），两者都远高于 0.25 |
| `comparisonCoverageNonInferiority` | −41 | ≥−6 | 41 家全是 V4 `outputStatus=ok` 但 `pointEstimateAllowed=false`，被 `scenario`/`non-comparable` 降级 |
| `maximumSubgroupOverturnRegression` | — | ≤0.05 | 9 个行业中 6 个低于 `minimumSubgroupSize=2`；仅 Financials（2 信号，−0.333）达到最小样本但回归超限；Manufacturing（1 信号，−0.8）未达最小样本且回归超限；LOSO 剔除 Financials +0.0641、剔除 Manufacturing +0.0779 也超限 |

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

> 注：以上为多标签发生次数（23+15+5+4+4=51），不是互斥分类；8 家公司同时带多个 `primaryReasons`。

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
               ├── 仅 Financials 达到最小样本但回归超限；Manufacturing 未达最小样本且回归超限
               ├── LOSO 剔除 Financials/Manufacturing 也超限
               └── 信号总量 18 个 → bootstrap 区间宽
```

### 1.5 关键数字

- **Universe**: 211 成员 → 194 有事实 → 154 有报价 → 50 eligible → 42 有报价+eligible
- **V3**: 128 output, 105 comparable, 38 signal (16 resolved, 22 unresolved)
- **V4**: 128 output, 64 comparable, 18 signal (8 resolved, 10 unresolved)
- **10 个 V4 未决信号**: 全部 `quoteComparable=true`，未决来自 `outcome.status=unresolved`
- **8 家 eligible outcome unresolved**: ILMN、LULU、CDW、COMM、FI、ARMK、HLT、IACI（无正信号，不影响 unresolvedShare；直接原因是缺入场报价/入场日（price 全部为 null），应优先补报价证据）

## 二、阶段 0：诊断样本冻结（已完成）

- 冻结文件: `scripts/research/v4-diagnostic-sample-freeze.json`
- 冻结时点: 2026-12-16
- 源评分工件冻结于 `v4-freeze-2026-12-16`（`65eeaed`），本文档随新 tag（`v4-diagnostic-freeze-2026-12-16-r2`）提交
- 禁止: 用已看到的结果反推规则、删样本或调阈值

## 三、阶段 1：证据根因账本（已修正）

### 3.1 已生成文件

- `scripts/research/v4-evidence-root-cause-ledger.json`：144 条 refused 标的
- `scripts/research/v4-comparison-coverage-loss-ledger.json`：41 家比较覆盖损失

### 3.2 账本修正事项

1. **needs-investigation 78 条不是"多原因并存"**：其中 11 条是单一 `V4_RESEARCH_INPUT_MISSING`，67 条才是多原因
2. **corporate-action 23 条中 11 条同时缺 cash lineage**：不是全部只有 `SHARE_BASIS_CHANGED`
3. **账本原因码来自面板资格判定（5 个 `V4_RESEARCH_*` 码）**，而评分结果中 10 个未决信号带 `V4_RESEARCH_DATA_LINEAGE_MISSING` + `V4_RESEARCH_INPUT_MISSING` 两个 outcome 原因码；两套原因码需要映射。账本顶层已加 `reasonSemantics` 说明面板原因码与 outcome 原因码的区别
4. **8 家 eligible outcome unresolved** 未在账本中记录（ILMN、LULU、CDW、COMM、FI、ARMK、HLT、IACI）；直接原因是缺入场报价/入场日（price=null），阶段 2 应优先补报价证据
5. **所有 144 条 `remediable="needs-verification"`**，是分诊而非核实结果。账本顶层已加 `verificationStatus: "triage-only"` 标记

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

#### 4.1.7 每股收益对账分母（2026-12-16 新发现）

- `yearRow` 原本用 `NetIncomeLoss` 与报告 EPS、加权/期末股数做单位对账；存在优先股股息或少数股东损益的发行人会被误标 `V4_RESEARCH_UNIT_UNRECONCILED`，导致 shares 与 EPS 被同时清空。
- 2015 发布样本审计（`npm run research:v4:eps-basis:audit`）：194 家中 **71 家**至少一个 base year 缺 shares，共 **141** 个 base-year 行未对账。改用 `epsIncomeBasis: 'available-to-common'`（仅当 `NetIncomeLossAvailableToCommonStockholdersBasic` 能对账时采用，否则回退净利口径）后，**54 行、28 家**恢复对账；满足“近三年 EPS 均为正”的公司从 **82 家增至 93 家**。
- 该选项默认关闭，未改动冻结的 2015 诊断评估；它只能修复输入，不能使当前四项门禁自动通过，且必须在新预注册样本上验证后才用于 GO。
- 代码入口：`scripts/research/pit-panel-2015.mjs` 的 `yearRow(..., { epsIncomeBasis })`；回归测试在 `tests/unit/v4-unit-time-reconciliation.test.js`。

#### 4.1.8 资本开支分项标签（2026-12-17 新发现）

- 部分发行人不在单列行披露 `PaymentsToAcquirePropertyPlantAndEquipment`，而把资本开支拆成同一申报内的多个分项；原 `yearRow` 只认聚合标签，导致这些年度 capex 为空、十年现金归属判为未决。GPK 即典型案例：2019 年 22.0M `PaymentsToAcquireMachineryAndEquipment` + 330.9M `PaymentsToAcquireOtherProductiveAssets` = 352.9M。
- 新选项 `yearRow(..., { capexComponents: true })` 只在该行无聚合标签时，将同一申报、同一期间的机器设备、其他生产性资产、其他固定资产分项相加；默认关闭以保持冻结工件可复现。
- 审计（`npm run research:v4:capex-component:audit`，同时启用上一节 EPS 口径）恢复 **15 家、74 个观察年度**的 capex，涉及两个未决信号：**GPK**（2019–2025，7 年）和 **GPOR**（2016–2019，4 年）。GPOR 仍有 2021 年缺失与部分单位/股数未对账，尚不能仅靠该修复解决；GPK 的十年现金归属有机会转为可判定。
- 代码入口：`scripts/research/pit-panel-2015.mjs` 的 `yearRow(..., { capexComponents })`；审计脚本 `scripts/research/v4-capex-component-audit.mjs`。

#### 4.1.9 入场股数、结果判定与拆股基准（2026-12-17 修复，诊断版）

- 修复 `v4-release-outcome-panel.mjs` 的入场股数时序缺陷：原代码在拆股调整前缓存 `entry`，使入口股数未随拆股调整、而观察期股数已调整，TTC 等公司因此被误判 `V4_RESEARCH_SHARE_BASIS_CHANGED`。修复后入口与观察期统一在拆股调整后的基准上比较。
- 新增 opt-in 的 `--evidence-repair` 诊断路径，同时启用 `epsIncomeBasis: 'available-to-common'`、`capexComponents: true`、调整后入场股数，并新增 `decoupleEligibility`。**不覆盖冻结的 2015 官方工件**。
- 结果判定与入场资格解耦：`buildTenYearOutcome` 原先把 `company.status=refused` 直接记为 `V4_RESEARCH_INPUT_MISSING`。修复路径不再以入场资格（如近三年 EPS 为正）代替结果证据，归属状态改由“十年连续、股数稳定、同申报现金、已有入场股数”决定；入场资格只保留在筛选口径。
- 2015 诊断样本的修复版结果：合格公司 50→**59**；V4 outcomeResolved 42→**65**；V4 可判定正信号 8→**11**，`unresolvedShare` 0.5556→**0.3889**（V3 0.5789→0.4737）；但 `economicMargin` 0.0625→**0.0136** 转为失败，`pairedNull` 由通过（0）变为失败（−0.1403）；comparison 覆盖仍为 −41、refusal 仍为 0.3402、subgroup 仍失败、整体 `passed=false`、共 **6 项失败**。
- 文件：`scripts/research/v4-release-outcome-panel-2015-repaired.json`、`public/research/v4-release-sample-outcome-score-repaired.json`；命令 `npm run research:v4:release-repair` / `npm run research:v4:release-repair:check`。该版本仅作诊断，不改变官方冻结评分，也不能替代新预注册样本。

#### 4.1.10 行业路由与同期报表证据（2026-12-17，修复诊断的进一步实验）

- 初版修复路径把入场前同一申报的 SIC 直接当作行业路由证据，`v3Forecast(..., routeEvidence)` 设置 `classification_basis='industry'` 与 `financial_institution = sectorFor(sic) === 'Financials'`，并使 V3 基线与 V4 候选使用同一路由口径。该宽松口径下 2015 诊断样本的 V4 comparison 为 87、信号 21、unresolvedShare 0.5714、primaryRate 0.7778，comparison 覆盖 −19；虽然覆盖明显改善，但经济优势与配对区间转差。
- 进一步要求 SIC 路由必须由**同一入场前 10-K 申报**中的对应报表项目证明（`scripts/research/v4-route-proof.mjs`：银行存款、保险准备金、经营公司营业收入/经营利润、券商佣金收入）。初筛 194 家中有 124 家取得证明；23 家 ROUTE_UNVERIFIED 比较损失中 12 家取得证明（新增覆盖 6141 消费金融与 6211 券商）。
- 严格证明口径下 2015 诊断样本：V3 comparison 108、信号 34、可判定 19、unresolvedShare 0.4412、primaryRate 0.6842；V4 comparison **78**、信号 17、可判定 10、unresolvedShare **0.4118**、primaryRate **0.7000**、refusalRate **0.3247**。`maximumUnresolvedShare`、`economicMargin`（−0.0158）、`maximumRefusalRate`、`pairedNull`（−0.1582）、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority`（−30）共 6 项失败，仍 `passed=false`。
- 当前严格口径只覆盖有报表证据的银行/保险/经营公司/券商；SIC 6798 等非银行金融分类仍需额外证据。该口径仍为诊断实验，不写入官方冻结评分。

#### 4.1.11 股数漂移与金融企业 capex（2026-12-17，证据修复口径）

- 修复路径在拆股检测之后，额外接受“逐年无跳变（相邻年股数比 0.7–1.3）且十年累计倍数 0.25–4”的渐进股数漂移，作为回购/增发的证据口径；冻结基线的 0.6–1.67 规则不变。该规则解决了 HCA、AGO、IBKR 等因回购/增发被误判 `SHARE_BASIS_CHANGED` 的问题。
- 金融企业（sectorFor(sic) 为 Financials）在修复路径中若某年缺少 capex 披露，则将该年 capex 记为零并标记 `derived-zero`，归属判定在 OCF 与 capex 同一申报的前提下接受这一派生值；这修复了 AGO、IBKR 等金融企业因现金流行缺少资本开支标签而无法判定的问题。
- 这两条把 2015 诊断样本的 V4 outcomeResolved 提升到 **79**，V4 可判定信号 13、unresolvedShare **0.2353**（≤0.25，通过），V4 primaryRate 0.6154 对 V3 0.6522，economicMargin **0.0368** 转为通过。剩余 4 个未决信号为 GWR、WRK、ATVI、GPOR（结果年限不足或缺少单年）。
- 当前剩余 4 项失败：`maximumRefusalRate` 0.3247、`pairedNull` −0.1072、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −30；整体仍 `passed=false`。这些股数/派生零口径属于新的证据口径，需按预注册流程固定后再用于最终新样本。

#### 4.1.12 服务业 SIC 路由与最新修复结果（2026-12-17）

- 修复 `statementRouteProof` 漏掉 SIC 7000–8999 经营公司（如医疗服务 ACHC 8093、EVHC 8062、DVA 8090）的问题，并允许使用同一申报中最新年度比较期。采用该证明的经营公司现包括制造、能源、服务等 SIC 100–5999 与 7000–8999。
- 修复版目前 194 家中有 **165 家**取得同期报表证明；仍为 `ROUTE_UNVERIFIED` 的 7 家比较损失全部是 SIC 6798 REITs（NLY、MFA、EXR、CIM、AGNC、TWO、DDR）。
- 最新修复版 2015 诊断结果：V3 comparison 108、信号 34、可判定 23、unresolvedShare 0.3235、primaryRate 0.6522；V4 comparison **80**、信号 18、可判定 14、unresolvedShare **0.2222**、primaryRate **0.5714**、refusalRate **0.3247**、outcomeResolved 79；economicMargin **0.0808 通过**。剩余 4 项失败：`maximumRefusalRate` 0.3247、`pairedNull` −0.0821、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −28，整体仍 `passed=false`。
- 该结果仍为诊断实验，官方冻结评分未变。下一步需补 REIT 路由证据、refusal、配对区间、subgroup 与比较覆盖的结构性缺口。

#### 4.1.13 REIT 路由证明与最新修复结果（2026-12-17）

- 新增 SIC 6798 的 REIT 路由证明：有经营利润/经营收入证据的权益型 REIT 记为 `reit-equity`、`financial=false`（与 `src/config/industry.js` 中 O/WELL 的 reit 先例一致）；无经营利润但同申报存在 MBS/抵押贷款/抵押服务权等证据的按揭型 REIT 记为 `mortgage-reit`、`financial=true`。
- 194 家中现在 **180 家**取得报表路由证明；所有原 `ROUTE_UNVERIFIED` 比较损失均已有证据。
- 最新修复版结果：V3 comparison 108、信号 34、可判定 23、unresolvedShare 0.3235、primaryRate 0.6522；V4 comparison **85**、信号 22、可判定 15、unresolvedShare **0.3182**、primaryRate 0.6000、refusalRate 0.3247、outcomeResolved 79。新增 REIT 信号中 NLY、AGNC、TWO 仍是未决（股数变化/输入缺失），使 unresolvedShare 重新超过 0.25。
- 当前失败 5 项：`maximumUnresolvedShare` 0.3182、`maximumRefusalRate` 0.3247、`pairedNull` −0.0769、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −23；economicMargin 0.0522 通过，整体仍 `passed=false`。

#### 4.1.14 EPS 分为取整与股数漂移带（2026-12-17 修复）

- `reconcileShareScale` 的 EPS 对账原先只允许 2% 相对误差；EPS 只报到分的公司（如 EPS=0.05、归母普通股收益 32M/股数 619.6M=0.0516）会被误判 `UNIT_UNRECONCILED`。修复路径在 `epsIncomeBasis='available-to-common'` 时允许额外半分钱绝对误差，NLY、AGNC 等被错误清空的 shares/EPS 恢复，随后 NLY、AGNC 的税后结果转可判定。
- 修复路径的渐进股数漂移判定与拆股检测自身“普通发行/回购”带对齐（相邻年比 0.6–1.7，而非 0.7–1.3）；拆股检测容差在修复路径放宽至 15%。这解决 AGNC 的年度发行跳变等误判。
- 最新修复版结果：eligible 73、V4 outcomeResolved 84；V3 comparison 108、信号 34、可判定 25、unresolvedShare 0.2647、primaryRate 0.6000；V4 comparison **85**、信号 22、可判定 17、unresolvedShare **0.2273（通过）**、primaryRate **0.5294**、refusalRate 0.3247、outcomeResolved 84。economicMargin **0.0706 通过**。
- 当前失败 **4 项**：`maximumRefusalRate` 0.3247、`pairedNull` −0.0649、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −23；整体仍 `passed=false`。剩余未决信号：GWR、TWO、WRK、ATVI、GPOR。

#### 4.1.15 修复路径拆股检测的回看稳定窗（2026-12-17）

- 修复路径的拆股检测原先要求拆股后两期股数环比都低于 1.3；TWO 在 2016 年 1 拆 2 后次年又有发行（环比 1.43），因此漏检，导致股数序列从 0.474 直接跳跃。修复路径把拆股后稳定窗放宽到 1.7（默认路径仍为 1.3），TWO 的 2016 年拆股被识别并调整。
- 最新修复版：eligible **74**，V4 outcomeResolved **85**；V3 comparison 108、信号 34、可判定 26、unresolvedShare 0.2353、primaryRate 0.5769；V4 comparison 85、信号 22、可判定 18、unresolvedShare **0.1818**、primaryRate 0.5000；economicMargin 0.0769 通过。
- 当前仍为 4 项失败：`maximumRefusalRate` 0.3247、`pairedNull` −0.0599、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −23；整体 `passed=false`。剩余未决信号减少为 GWR、WRK、ATVI、GPOR。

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
2. **达到最小样本的行业仍回归超限**：仅 Financials（2 信号, −0.333）达到最小样本但回归超限；Manufacturing（1 信号, −0.8）未达最小样本且回归超限
3. **LOSO 也超限**：剔除 Financials +0.0641、剔除 Manufacturing +0.0779

| 行业 | V4 resolved | V3 resolved | 回归 | 达到最小样本 |
|---|---|---|---|---|
| Financials | 2 | 3 | −0.333 | ✓（但回归超限） |
| Manufacturing | 1 | 5 | −0.8 | ✗（未达最小样本） |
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

#### 5.2.1 阶段 3 subgroup 评估实现（2026-12-17）

- 已实现 `scripts/research/v4-stage3-subgroup.mjs`：每个行业/留一行业样本需至少 5 个可判定信号；不足者标 `underpowered` 且不作为回归失败依据；至少需有一个 powered 行业，powered 行业及其 powered 留一行业格必须满足回归上限 0.05。
- 对修复版评分运行 `npm run research:v4:stage3-review`：Financials 有 7 个可判定信号，其余 8 个行业为 underpowered；9 个留一行业格均为 powered，回归均未超限。阶段 3 subgroup 门禁通过，剩余失败为 `maximumRefusalRate`、`pairedNull`、`comparisonCoverageNonInferiority`（3 项，`passedUnderStage3=false`）。
- 这是提出的新协议口径，尚未替换官方冻结评分/门禁；用于新样本前仍需连同经验贝叶斯区间估计一起预注册。

### 5.3 量化目标

- unresolved ≤25%: 若仍 18 个信号，则未决 ≤4
- refusal ≤25%: 若分母仍 194，则拒绝 ≤48；若改用合格分母，必须预注册
- comparable ≥99: v3 为 105，按当前容差最多允许差 6
- 每个行业有效信号充足，且区间上界满足非劣效要求

## 六、阶段 4：重评分与验收

### 6.1 工程检查命令

以下 4 条命令校验工件可复现性，当前均通过：

1. `npm run research:v4:research:check` — 校验研究工件可复现
2. `npx vite-node --script scripts/research/v4-release-outcome-panel.mjs --check` — 校验面板确定性
3. `npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check` — 校验 36 家面板
4. `npm run verify:data -- --check-lineage` — 校验数据血缘

另外两条命令当前预期**失败**：

5. `npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check-claim` — 从实证报告推导可支持的主张，并要求页面声明不超过它。当前支持并声明 `research-preview`，应通过；旧名 `--require-ready` 是同一检查的别名
6. `npm run research:v4:go-gate` — 发布样本 GO 门禁，校验 `releaseSample.passed === true` 等全部条件；当前预期失败，列出发布样本 4 项失败 + 独立复核阻断

**这 6 条命令跑通不等于达到 GO。** GO 还需发布样本通过和真正独立复核。

### 6.2 发布样本 GO 门禁

阶段 4 必须新增直接检查 `releaseSample.passed === true` 的命令。已实现：

```bash
npm run research:v4:go-gate
```

该命令是**完整替换 GO** 的严格清单，收集全部未满足条件后统一输出并以非零退出。当前预期失败，至少列出：
- `releaseSample.passed=false`
- `failed release gates: maximumUnresolvedShare, maximumRefusalRate, maximumSubgroupOverturnRegression, comparisonCoverageNonInferiority`
- `report.releaseSample.passed=false`
- `independentApproval=false`
- `independentReview evidence missing`

GO 门禁还会核对独立复核证据的 `policyHash`、`protocolHash` 和 `artifactHashes`（`freeze`/`panel`/`score` 当前 SHA-256）；风险预算和验证报告在签署时会被改写，因此不做自哈希。新样本预注册检查已实现：GO 门禁会读取 [v4-release-new-sample-preregistration.json](</D:/doc/AI/fairvalue/scripts/research/v4-release-new-sample-preregistration.json>)，校验 schema/role/status、候选策略哈希与 base protocol 哈希、决策日与 2015 发布样本不同、必需门禁与 stage 3 的行业最小样本 5，以及 scored 标记一致性；缺失或不合法会作为 `newSamplePreregistration: ...` blocker。

### 6.3 新样本身份与预注册

- "预注册的新样本"不能是当前 2015 样本补证据后重评分
- 必须指定新样本的来源、选择规则和预注册时点
- 新样本与当前 2015 样本必须独立（不共用 issuers 或不共用 decision date）
- **已登记的候选新样本**：`select-sector-2015-03-03-v4-shadow-12`，沿用 2015 continuation cohort 的 143 家 roster 与 `decisionAt=2015-03-03`，与 2015-12-31 发布样本决策日不同；候选为当前发布策略 `v4-shadow-12`，注册时点 `2026-12-17T02:55:00Z`。该样本尚 `scored=false`，需要在读取 v4 结果前完成评分与证书。
- 新样本门禁已与当前 v4 risk budget 对齐（minimumResolvedSignals 7、minimumPaired 20、unresolvedShare ≤0.25、refusal ≤0.25、economicMargin 0.02、missedOpportunity 0.05），并保留阶段 3 的行业最小样本 5。
- 已生成入场价值重放 `scripts/research/v4-evidence/select-sector-v4-entry-replay-2015.json`（`npm run research:v4:new-sample-entry`）：143 家 roster 中 93 家已有可归属入场行；其中 v4 输出 74 家、point-estimate/comparable 42 家、scenario 32 家、v4 正信号 13 家；85 家有 outcome 证据、16 家拥有连续十年 outcome 字段。当前 v3 replay 与旧 continuation 记录的数值有 14 家不同（同一当前代码、不同 v3 版本）。
- 以当前 13 个 v4 正信号计，只有 6 个具备连续十年 outcome 字段；按 `maximumUnresolvedShare=0.25` 至少需要 10 个 resolved（按 `minimumResolvedSignals=7` 至少 7 个），因此还缺 4 个。缺失十年字段的正信号为 PPG、XRX、RRC、TSS、FTI、TEL、LYB（FTI 连 outcome 证据都缺失）。该样本尚未产生 outcome score，GO 门禁现会因 `scored=false` 额外报 `newSamplePreregistration: new sample is not scored yet`（当前共 8 个 blocker）。下一阶段需补这些信号的十年结果归属，并为剩余 50 家补入场身份。
- 已为 RRC 由 SEC companyfacts 取得 2019–2025 年 `PaymentsToAcquireOilAndGasPropertyAndEquipment`（10-K），存入 `select-sector-outcome-capex-repairs-2015.json`；受影响的旧 RRC 表 capex 缺失为 2019–2025 年。
- 已实现 V4 专用结果预演（`npm run research:v4:new-sample-outcome-preview`，输出 `select-sector-v4-outcome-preview-2015.json`）：13 个 V4 正信号中 10 个可由现有 outcome builder 解析为 resolved（9 overturned、1 continuation-dependent），3 个仍未决（XRX、TSS、FTI）；按当前 13 个信号计 unresolvedShare 0.2308（≤0.25）、resolved 10（≥7），覆盖门槛达标。
- 该预演仍不是封存的 V4 分数：entry shares 暂取入场前最新的 dei cover，attribution 暂假定 resolved（share split / 股份变化复核尚未完成），cashScope 复核尚未完成，折现率暂取 H.15 的 2% 对应 10%。尤其 10 个 resolved 中 0 supported、9 overturned、1 continuation-dependent，经济优势/配对区间仍可能在正式评分中失败；需补齐 V3 baseline 的对应结果后按新样本门禁一次性评分。
- **2026-12-17 发布决策**：公共替换 **NO-GO**，V3 继续生产，V4 保持 shadow/research candidate。由于已经查看该 select-sector 样本的 V4 结果预演，它不再充当最终独立确认样本；后续需为 V4 另行预注册新的独立样本，并先完成 V3/V4 paired 结果对比。决策记录见 `docs/V4_RELEASE_DECISION_2026-12-17.md` 与 `scripts/research/v4-release-decision-2026-12-17.json`。

### 6.4 验收流程

1. 4 条可复现工程检查通过
2. `--check-claim` 当前通过（公开主张为 `research-preview`；独立复核完成与否由 `go-gate` 判断）
3. `npm run research:v4:go-gate` 在发布样本通过且独立复核完成后通过（当前预期失败）
4. 非实现者独立复核（不是命令，是人工复核）
5. 新样本预注册时点已记录

### 6.5 所有新证据要求

- 带 filing date、period、accession、hash
- 无 look-ahead（严格使用 decision date 前提交的申报）
- 可离线复算

## 七、独立复核口径

### 7.1 修正后的状态

- `independentApproval=false`：所有者工程见证 ≠ 独立复核
- 验证报告 `status=blocked`（2026-12-23 模型修复后十年检验重算未过）；独立复核状态单独为 `independentApproval=false`
- `--check-claim` 通过，允许以 `research-preview` 发布；不再需要所有者精确 SHA 例外
- GO 前必须由未参与 v4 实现的非实现者完成独立复核

### 7.2 独立复核完成时的操作

1. 把 `engineering.independentApproval` 改回 `true`
2. 填写 `engineeringEvidence.independentApproval`：日期、复核人姓名、独立性声明、执行的命令、结论、`policyHash`、`protocolHash`、`artifactHashes`（`freeze`/`panel`/`score` 当前 SHA-256）
3. 重新生成验证报告；复核完成只改 `independentApproval` 与对应证据，不修复实证 blocker
4. 只有独立复核人可以完成上述修改

## 八、冻结文件修正

### 8.1 freeze 校验脚本

`npm run research:v4:freeze:check` 校验 freeze 文件中全部哈希，当前 10 个哈希全部通过。

### 8.2 冻结文件已提交入库

以下文件均已提交入库并打 tag `v4-diagnostic-freeze-2026-12-16-r2`：

- `scripts/research/v4-diagnostic-sample-freeze.json`
- `scripts/research/v4-evidence-root-cause-ledger.json`
- `scripts/research/v4-comparison-coverage-loss-ledger.json`
- `docs/GO_ROADMAP_V4.md`

## 九、最终判定

当前工程分支可以走 CI 推送，但**公众完整替换仍 NO-GO**。

要真正 GO，必须：
1. 修复入场证据、结果 lineage 和统计功效
2. 用预注册的新样本一次性评分
3. `releaseSample.passed === true`（不只是 36 家面板通过）
4. `npm run research:v4:go-gate` 通过（校验全部发布样本门禁、freeze 哈希和独立复核证据）
5. 非实现者独立复核完成，`independentApproval=true`

门禁是验证手段，可信估值才是目标。

## 十、发布决策（2026-12-17）

- **决策**：公众完整替换保持 NO-GO；生产基线为 V3，V4（`v4-shadow-12`，`symmetricBlend`）保持 shadow/research candidate。
- **依据**：2015 官方发布样本 4 项门禁失败；2015 证据修复版仍有 refusal、pairedNull、subgroup、comparison 四项失败；新 select-sector 预演的 10 个可判定正信号为 9 overturned、1 continuation-dependent、0 supported；2016 final holdout 通过但已用过且仅 36 家；`independentApproval=false`。
- **冻结**：不再在 2015 诊断样本上改阈值、成员或结果标签；当前证据修复口径只作为诊断/开发口径，进入确认协议前需重新预注册。
- **唯一决定性实验**：新的独立预注册样本上的一次性 V3/V4 paired 结果与门禁评估；候选为 2013 MidCap 400，但必须先建立并冻结 V4 arm 后再读取其结果。
- **已登记的新确认 arm**：`scripts/research/v4-confirmatory-preregistration-2013-midcap-v4.json`。2013 MidCap 400（`decisionAt=2013-01-30`）现为 V4 的唯一新确认样本；登记时点早于 V4 入场值和结果计算。2015 select-sector 样本因已做 V4 预演，继续作为 development。
- **MidCap V4 入场数据恢复结果**：从工作区 SEC companyfacts snapshot cache 与 SEC companyfacts API 补回 116 家 listing-verified 公司的入场前申报，写入 `scripts/research/v4-evidence/midcap-400-companyfacts-asof-2013-restored.json.gz`（保留每家来源与快照/API SHA-256）。随后生成的 V4 入场值（`npm run research:v4:midcap-v4-entry`）显示：400 家 roster 中 128 家入场行、116 家 listing verified；V4 输出 100 家、point estimate/comparable 51 家、scenario 47 家、non-comparable 2 家、V4 正信号 **13 家**；重算 V3 正信号 17 家。与旧 continuation 记录相比 11 家 V3 数值不同（当前 v3 代码版本差异，已记录）。V4 outcome 与最终门禁评分尚未计算。
- **MidCap V4 outcome 预演**（`npm run research:v4:midcap-outcome-preview`，输出 `midcap-400-v4-outcome-preview-2013.json`）：13 个 V4 正信号中 10 个可解析（FICO、KBR、OSK、SON、STRA、UVV、UFS、ENDP、JNS、MDP；**1 supported、6 overturned、3 continuation-dependent**），3 个未决（DST、XLS、ASNA）；unresolvedShare 0.2308（门槛 0.25）且 `minimumResolvedSignals=7` 已满足。UFS 2021 过渡年按 10-K accession 0001564590-22-009469 的两个子期间合并；ENDP 走 2014-02-28 一比一 New Endo 普通股交换（8-K 0001193125-14-077915；旧 CIK 1100962 → 1593034），JNS 走 2017-05-30 每 JNS 股换 0.47190 股 JHG（8-K 0001104659-17-036203；CIK 1065865 → 1274173），后继现金流按交换比率换算回原入场股；MDP 为 2021-12-01 两步现金并购（Gray $16.99 + Dotdash $42.18 = $59.17/股，8-K 0001193125-21-345548），终端对价只计入 explicit PV，不计并购后永续，按 entry price ≤ explicit PV 判为 supported。预演已首次通过预注册的两项覆盖门；下一阶段是密封 outcome score 的 V3/V4 paired、经济优势、拒绝率、组内回归等全部门禁，之后才是独立复核。
- **MidCap V3 baseline 信号结果审计**：V3 有 17 个正信号（与 V4 候选信号有 12 个重叠）；其中 10 个可解析（1 supported、5 overturned、4 continuation-dependent）、7 个未决（ACI、ASNA、CNL、DLX、DST、XLS、ESI），V3 的 unresolvedShare 0.4118。paired/minimumPaired 需要配对两侧均有可解析 outcome，目前还缺 V3 侧的 outcome 覆盖；下一步需补齐这 7 个 V3 信号（以及打分器所需的全部 V3/V4 配对结果），再谈 sealed score。稿本脚本的 `baselineSignalCounts` 和 `baselineSignalRows` 记录该审计。
- **MidCap 全输出 outcome 覆盖预检**：100 家有 V3/V4 输出，其中 34 家两边 outcome 均 resolved（supported 2、overturned 22、continuation-dependent 10），66 家 unresolved；34 家中 22 家 V4 pointEstimateAllowed=true，候选 minimumPaired=20 的门槛刚刚满足。按已解析信号的未加权 primaryRate 粗算：V4 6/10=0.600 对 V3 5/10=0.500，economicMargin 粗算 −0.100，正式 sealed score 尚未生成。下一步用预注册门禁口径实现 MidCap 评分（stage3、refusal、paired bootstrap 等）并密封。脚本 `outcomeCoverageSummary` 记录此审计。
- **MidCap 预检 gate 视图**（不是 sealed score）：候选信号 primaryRate 0.600 vs V3 0.500，economicMargin 预检 −0.100（低于 0.02，初步不利）；paired outcome 可判 34 个、其中 V4 pointEstimateAllowed=true 的 22 个（刚好达到 minimumPaired 20）。reference 的 `maximumRefusalRate` 若以 128 个 entryRows 为分母，V4 28 个 refusal=0.2188；baseline 输出 100 与候选 pointEstimateAllowed 51 的 comparison shortfall 代理为 −49，允许损失 5，初步也不利；missedOpportunityRate 两者均 0.5。stage3 sector mapping、paired bootstrap、正式 refusal 分母尚未计算，故不宣称 gate pass。
- **下一次重新考虑 GO 的条件**：新样本通过预注册门禁，且非实现者完成独立复核并签署；如果候选仍不如 V3，保留 V3 生产并推进模型改进。
