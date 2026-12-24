# ValueProbe 产品一致性与数据契约修复实施方案

日期：2026-12-24。基线：`main` = `d499203072a36026c26e70f010756ef5c2129cd0`（已推送版本）。

依据：2026-12-24 第二份独立评审与同日第一份评论。本文只定实施顺序、边界与验收，不修改当前模型参数。

## 1. 决策摘要

- **停止增加模型、系数和资格阈值。** 未来一轮只修“模型怎样被产品使用”。
- 先修两个 P0：统一的估值上下文（正式值/默认试算/敏感性中心一致），以及统一的估值入口。然后依次处理 P1 拒估残留、单位标准化的引用状态、港股报告币种。最后修 P2 反向求解的融资可行性复验。
- 当前 `blocked` 和 `research-preview` 不变；不放宽 190 条点估的准入，不恢复 39 条 retained 信号，不改预注册样本。
- 以基线 `d499203` 为可回滚锚点；每一项先写失败测试，再改代码，最终只在本地验证并另行确认发布。

## 2. 已确认的基线事实（d499203）

| 指标 | 当前值 |
| --- | ---: |
| universe | 1,119 |
| valued | 919 |
| refused | 200 |
| 可比较（inputs.comparability=comparable） | 190 |
| 仅情景 | 676 |
| 不可比较 | 53 |
| 有正式安全边际（comparisonEligible=true） | 187 |
| 正式信号 | paused / rows 0 / retained 39 |
| 研究验证 | blocked；关键配对/信号/覆盖仍未过 |

第二份评审的四个 P1（已逐项用代码或工件复核）：

1. `DcfCalculator.vue` 的敏感性调用（约 985–999 行）漏传 `ownerEarnings`、`fundingRoe`。内核 `buildSensitivityGrid` 支持但 UI 没接；报告的全量差异：645/919 中心值不一致、117 条正式边际口径不一致、9 条方向翻转、7 条跨 10% 门槛。典型例：QCOM 正式 152.00（−11.1%）vs 敏感性中心 170.72（+1.1%）。
2. v4 拒估分支从 v3 继承 `marginOfSafety` 等衍生字段：200 条 refused 中 17 条仍非空，全部 `V4_NO_POSITIVE_VALUE`，例 HKSE:03690 −2043.96、NASDAQ:AEIS −417.98。
3. 44 条有值港股的 `inputs.reportingCurrency=CNY` 与 `inputs.unitBasis.reportingCurrency=HKD` 冲突；HSBC 还有 `reporting_currency=null`、`report_currency=HKD`、`fundamentals_currency=CNY`。币种影响折现与终值，必须按真实报告币种重新核实。
4. `standardizedAnnual()` 用 `WeakMap` 与 `supplied === memory.rawAnnual` 判断是否已经标准化；同一份数组合法 `.slice()` 会绕过转换（MSFT 合成反例：原数组 305.68/scenario → 浅拷贝 464.47/comparable）。这是对象身份依赖，不是财务差异。

此外 P2：`impliedOwnerGrowth` 的求根只满足数值方程，不检查解是否触发 `externalFunding`。例：base=10、g0=1%、R=3.9%、gT=4%、r=10%，正向路径有外部股权现值约 2.45，但反推仍返回 solved/g=1%。

## 3. 实施原则

1. **一个不可变输入对象。** `ValuationContext` 一次解析 stock、标准化 annual、模型路线、`ownerEarnings`、`fundingRoe`、`base`、增速、折现、终值、年期、`tbv`/fadeYears 等；组件只读它，不准各自拼参数。
2. **一个估值入口。** 正式发布、默认试算、用户自定义试算、敏感性表、区间、反推、financing-consistency check 都调用同一 `runValuation(context, overrides)`；`overrides` 只准覆盖显式的用户假设，价格只改报价比较/边际，不改经营假设。
3. **四类币种分开。** 财报列报币种、每股指标币种、市场报价币种、估值折现/终值所用现金流币种各有值、来源与日期；报告币种不能用供应商标准化币种兜底冒充。
4. **显式标准化结果。** 不再用对象引用/WeakMap 表示“是否已标准化”；`toStock` 返回的 `{stock, annual, units}` 要一起传递。相同经济输入在复制、序列化、Worker 复原后必须同值、同资格。
5. **资格是派生结果。** “能算出数”“可用于报价比较”“有正式 margin”“历史验证通过”是四个独立判定，任何字段泄漏都不能替代它。

## 4. 工作包

### W1（P0）统一估值上下文：正式值 = 默认试算 = 敏感性中心

**文件**：`src/components/DcfCalculator.vue`、`src/lib/sensitivity.js`、`src/lib/dcf.js`、新增 `src/lib/valuationContext.js`（名字可按项目惯例）。

**改法**
- 为已发布的每条有值记录构造 `ValuationContext`：至少模型路由、`ownerEarnings`、`fundingRoe`、标准化后的 `base`、增速、终值、折现、年期、`tbv`、fadeYears；敏感性表直接取它，不再只传半套参数。
- 正式值/默认试算/区间/敏感性/反推全走 `runValuation`；`presentValue` 和 `fundingConsistentOwnerEarnings` 的直接调用只留在内核与测试内部，组件不得再自行选择。
- 检查现金转换代理（评审提到 51 条）是否使用转换后的盈利基数；统一在 context 构造时取同一 `ownerEarningsBase`，组件不再另取。
- 统一 user overrides：价格覆盖只影响比较层；修改 EPS/增长/折现等假设时，所有组件读同一 context+同一 overrides。

**验收（失败优先测试）**
- 919 条 valued 的正式 `value` 与默认试算值全部相等；919 条敏感性表中心值与正式 `value` 全部相等（按分四舍五入后差为 0）。
- 原报告 645 条不一致 → 0；117 条正式资格相关不一致 → 0；9 条方向翻转 → 0；7 条跨 10% 门槛 → 0。
- 具名回归：QCOM 正式 152.00 与敏感性中心同值（消除 −11.1% vs +1.1%）；伯克希尔、小米、AMZN、腾讯、阿里、MSFT、NVDA、招行同断言。
- 浏览器/组件测试：默认页面读数、改价、改增长、恢复默认、敏感性格子中心、反推结果来自同一 context；至少验证一次现金代理与一次 residual 路径。
- 约束测试：从组件代码中检测不得再直接出现参数不全的 `buildSensitivityGrid(...)` 调用；唯一的构造入口有纯函数单测。

### W2（P1）拒估记录清空所有估值衍生字段

**文件**：`src/lib/policy.js` 的 `publishedValue` v4 refused 分支（约 653 行）、发布前数据校验与 `tests/unit`。

**改法**：refused 不再靠 `...v3` 带入旧结果；改为显式白名单输出。必须置空：`value`、`band`、`terminalShare`、`cash`、`marginOfSafety`、`scenarioMarginOfSafety`、`extendedBand`、任何 reverse/排名资格字段；保留价格日期、拒绝原因、输入证据与 rate。
**验收**：200/200 refused 的 `value=null` 且 `marginOfSafety=null`；17 条泄漏→0；全量 JSON 断言没有 refused 带数值 margin、band、reverse growth；加一个把 v3 原 margin 非空的对象传进 `publishedValue` 的回归。

### W3（P1）报表币种统一与 44 条港股核实

**文件**：`src/lib/valuationV4.js`、`src/lib/policy.js`、`src/lib/stockRecord.js`、snapshot 元数据、数据校验/测试。

**改法**
- 新建显式 `currencyBasis`：`reporting`（财报列报）、`perShare`、`quote`、`valuation`；附带证据来源/日期。折现率和终值只读 `valuation` 对应的报告币种。
- 对 44 条人民币/港币冲突和各公司财报逐家核实；HSBC 的 2025 合并报表使用 USD（评审给出 hsbc.com 来源），修改 synthetic 复算记录，不能先斩后奏全改成 CNY。
- 来源缺/冲突时保留 null 与不得点估的资格；不得用 `fundamentals_currency` 或 UI 的 `report_currency` 自动覆盖。

**验收**：44 条 reportingCurrency vs unitBasis.reportingCurrency 冲突→0；所有有值记录 currencyBasis 四个字段均有来源；HSBC 单因素复算按已核实 USD 进行（评审合成：原 97.83、USD 92.61、折现 10.98%、终值 4%），重算前后资格与数值差异列表归档；不能用 92.61 预填结果倒推。

### W4（P1）去掉 WeakMap 引用依赖，显式标准化对象

**文件**：`src/lib/stockRecord.js`（`UNIT_MEMORY` 约 109 行，`standardizedAnnual` 129–135 行）、`src/lib/policy.js`、所有调用 stock/annual 的入口与测试。

**改法**：`standardizeStock()` 返回不可变的显式 `{stock, annual, units}`；估值入口只接受这个对象（或明确标明已标准化的同型对象），不再检查“数组是不是同一个”。删除/降级 `${Object.is}` 与 WeakMap 状态。

**验收**：MSFT 2 倍每股数字+0.5 换算系数的原数组、`.slice()` 浅拷贝、JSON 往返后的重组、Worker 重建结果，`value`、band、资格、边际全同（305.68/scenario 基准不改）；0.5/2/10 等价变换全部同值；缺汇率仍 UNIT_UNRECONCILED。

### W5（P2）反向求解后复验正向融资约束

**文件**：`src/lib/dcf.js` 的 `impliedOwnerGrowth` 及 DcfCalculator 调用，必要时残差反推。

**改法**：求根得到 growth 后，把它以同一参数重代入 `fundingConsistentOwnerEarnings`；若 `externalFunding=true`（包括 g 在 0–R 但终值 gT>R 的路径），结果改为 `funding-required`/约束不满足，growth 不显示为 solved，并披露外部股权现值；迭代求根中用同样约束排除不融资可行的根。
**验收**：评审反例 base=10、g0=1%、R=3.9%、gT=4%、r=10% 不再返回 solved；正向含外部融资的反推状态明确；所有 solved 反推的 roundtrip 值和 `externalFunding=false` 同测。

## 5. 顺序、门槛与停止条件

| 批次 | 工作 | 通过标准 | 未过就停止 |
| --- | --- | --- | --- |
| 0（基线） | 固定 d499203，保存 919 条值/190 可比较/187 正式边际；先写 919 条敏感性回放与 refused 泄漏测试 | 基线 fail 数复现（645/117/9/7/17/44） | 不开始 W1 |
| 1（P0） | W1 统一 context 与入口，W2 拒估白名单 | 919 条中心差0、645/117/9/7→0、17→0；所有 e2e/unit 通过 | 不进入货币/状态重构；不发布 |
| 2（P1） | W4 显式标准化、W3 币种四层与44条逐家核实 | 复制/序列化不变；44→0且有来源；变化表归档 | 不回填估值，不用参数调平 |
| 3（P2） | W5 反推融资约束 | 反例不再 solved，roundtrip/融资检查全过 | 不宣传反推结果 |
| 4（收尾） | 重生成工件、data audit、verify、e2e、research check、claim check | 门全过且 claim 仍 research-preview | 不升级 validated |

**硬停止条件**：任何一条校验出现一例中心值不一致、拒估带 margin、币种无来源、复制数组改变资格、反推原解有外部融资却仍 solved，都不得进入下一批；不得用放宽资格、改门槛、挑公司或调权重来让它变绿。

## 6. 不做的事与保持不变的边界

- 不改 `policyHash` 的资格阈值、10% floor、增长/终值上限，不为提高覆盖改 190/187 或 signals。
- 不新增估值模型、系数、黑箱权重；不为通过验证做公司特定调整。
- 不自动恢复公开筛选：保持 paused、rows 0、retained 39；继续 `research-preview`。
- 不把 `independentApproval=true` 当经验实证通过；`go-gate` 仍应 false，研究验证仍 blocked。
- 不改写过去的前瞻账本；需要用新证据时另立版本/新预注册。
- 终端回报收敛、外部股权自筹、26类代理/ROE纯度、CNY floor sensitivity 是已披露的模型边界，本轮不作为修复借口，也不被后来 P1 修复重新包装为已解决。

## 7. 交付物与完成定义

每批必须交付：失败测试 → 最小实现 → 全量 before/after 表（919 条中心差、117 条资格/9方向/7门槛、17 refused 残留、44币种、复制状态反例、P2反例）→ 变更文件与 commit → 验证命令输出。最后一份报告要同时包含：修复数量、残余问题、未验证范围、公开主张。

最终完成（本项目前述四 P1 + P2 全部满足）前：**只有本地修复与本地验证，不推送、不部署，不改对外 claim。** 完成后先过 `npm run verify`、`npm run test:e2e`、`npm run research:check`、`--check-claim`，再由所有者决定是否把 local commit 推送到 Pages。

## 8. 当前下一步（立即做）

1. 写 919 条敏感性中心值一致性失败的自动测试，先确认基线 645 条差异；
2. 引入 `ValuationContext` 并替换 `DcfCalculator.vue` 的 `buildSensitivityGrid(...)` 参数拼装，复测至中心差 0；
3. 加 refused 衍生字段全量断言并清空 17 条泄漏；两批通过后才进入 W3/W4。
