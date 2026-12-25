# V4 下一步：Cost-of-equity triangulation（2026-12-25）

状态：本地候选，已完成独立评审与复审（P0=0，P1=0）；未推送、未部署。只读内部诊断，不改 `value` / `band` / 资格 / `marginOfSafety`。

## 为什么做这一步

上一轮已经有两条**共享同一组政策参数**的成本率线：统一的 policy discountRate（10.98% 或 CNY 10% floor）与用 60 个月度收益估的 CAPM beta cost。两者用同一个 `rateEvidence.yieldPct` 和同一个 6pp ERP，只是 beta 不同——是同参数族的嵌套口径，**不是彼此独立的验证**。更早的 value-driver 诊断又有“同一条 V4 现金流路径下，让价值等于现价的 implied discount”。本轮把这三条线放在同一行：

- **policy**：V4 实际用于折现的 `discountRate`；
- **CAPM**：Blume adjusted beta 的 beta 成本率（上一轮 diagnostic，不是新 WACC）；
- **implied**：保持同一 V4 现金流路径，只反解使价值=现价的折现率（上一轮 valueDrivers 已有；是 at-price IRR 等价物）。

并加一个只做代数换算的列：`impliedBetaAtPrice = (impliedDiscountRateAtPricePct − riskFreePct) / equityRiskPremiumPct`。它回答“如果不改 V4 的现金流路径和 6pp ERP，只把现价隐含的折现率换成 CAPM 的 beta 语言，会是多少”。**它不是估计出来的市场 beta，不是预期回报，不是风险调整后的收益率**。

标准 DCF/估值实务先给现金流与折现率，再由价格反推 implied discount；这个反解继承现金流假设，不能当作独立验证。Damodaran 把 intrinsic valuation、relative valuation、contingent claims 分开；IVSC 的 review 也提醒价格与预测错配会把 implied cost of capital 拉离预测。[1][2][3] 这里因此只把它当“现价预期与风险计量的张力图”，不当买入信号。

## 方法

- 样本是 `owner-funding-consistent` 的 612 条记录：`valueDrivers.impliedDiscountRateAtPrice.status='solved'` 有 **439** 条；其中 `costOfEquityDiagnostic.costOfEquityPct` 为正的有 **432** 条，因此 `inputs.costOfEquityTriangulation` 有 **432** 条 complete（包含 426 条 CAPM cost status complete、6 条 partial），432/612 = **70.59%**，432/439 = **98.41%**。
- 覆盖范围：432/937 条 valued = **46.10%**，432/1119 条全 universe = **38.61%**；另有 325 条 valued 非 owner 路径不在本诊断里。432 条中 110 条 comparable（可点估）、322 条 scenario、0 条 non-comparable。
- 未同时有两条线的 180 条为 `null`，不造数：**173 条 implied 未解**（其中 CAPM cost 为 160 complete、6 partial、6 insufficient、1 non-positive-beta）、再加 **7 条 implied solved 但 CAPM insufficient（cost=null）**。这里没有“CAPM 非正”的 7 条；唯一的 non-positive-beta（EDU）本身 implied 未解。
- `impliedBetaAtPrice = (impliedDiscountRateAtPricePct − riskFreePct) / equityRiskPremiumPct`；只在该条 CAPM `riskFreePct` 与 `equityRiskPremiumPct>0` 存在时算。分母 6pp 是 policy；这不是另估的 ERP。
- 同时保留 `capmCostOfEquityPct`、`impliedDiscountRateAtPricePct`、`policyDiscountRatePct`、`impliedMinusCapmPp`、`impliedMinusPolicyPp`、`betaBlumeAdjusted`、`betaObserved`、`riskFreePct`、`equityRiskPremiumPct`、`relation`。
- 不抹掉异质样本：CNY 行的 policy discount 可低至 10% 而 CAPM 用 1.5054% 本地 rf；所有比较用的都是同一条记录里已经存在的字段，没重估。
- 该字段只在 owner 路径（有 valueDrivers）出现，非 owner、refused 没有。没有进入 value / band / 资格 / margin。

### 这是强选择样本，不能外推

180 条缺失全都是 `price > value`；其中 175/180 的 price > 2×value。缺失组的 `price/value` 中位 **6.7249×**，而有三角的 432 条只有 **1.5162×**。因此 432 条恰好删去了模型里最“贵”的多数情形，pooled 291/141、分位数与中位差都只能描述这 432 条，**不能推到 612 条 owner、937 条 valued 或全市场**。也不能把 432 条当随机样本做显著性推断。

## 结果

432 条 complete 中，**291 条 implied discount 低于 CAPM cost，141 条高于，0 条相等**；`impliedBetaAtPrice < betaBlumeAdjusted` 的也是 291 条。中位：

| 指标 | P5 | P25 | 中位 | P75 | P95 |
|---|---:|---:|---:|---:|---:|
| implied discount % | 6.2137 | 7.3886 | 8.6207 | 10.4966 | 15.7424 |
| CAPM cost % | 7.0841 | 9.0264 | 10.4273 | 11.8806 | 14.2230 |
| implied − CAPM pp | −6.5949 | −3.4190 | **约 −1.50** | 0.8211 | 6.2356 |
| implied beta at price | 0.2160 | 0.4151 | **0.6369** | 0.9760 | 1.9408 |
| betaBlumeAdjusted（同 432） | 0.4642 | 0.7066 | 0.9252 | 1.1653 | 1.5449 |

（分位数按线性插值；n=432。中位差为两条中间值的平均 = −1.49835pp，表里四舍五入为约−1.50。）

`impliedMinusCapmPp` 绝对差 >1pp 的 349 条、>2pp 的 258 条、>5pp 的 84 条。

**按币种分层（不是 pooled 结论）：**

| 币种 | n | implied<CAPM | implied>CAPM | 中位 implied−CAPM pp |
|---|---:|---:|---:|---:|
| USD | 381 | 272 | 109 | −1.6794 |
| HKD | 22 | 11 | 11 | −0.4381 |
| CNY | 29 | 8 | 21 | +2.8577 |

USD 与 CNY 方向相反：pooled 的 291/141 和 −1.49835pp 是币种构成混合的结果。CNY 29 条的 policy r 全在 10% floor、本地 risk-free 1.5054%，而 CAPM 仍乘 policy 的 6pp；不得把 pooled 中位当“所有公司统一结论”。

`implied` 低于 policy 的 334 条、高于 98 条；同一 432 条中 `price > value` 是 **334**、`price < value` 是 **98**、相等 0。后者只是 reverse solve 在同一模型内的机械镜像，**不是独立确认**。（上一轮提到的 377/537 是 914 条 CAPM cost 高于/低于 policy，与价格高低无关；本报告已删掉那个错误引用。）

固定观察组（沿用前几轮的 NASDAQ 大市值 10 只，**不是按本轮任何数值排名**；`implied beta` 与 `Blume beta` 的缺口是同一关系。缺项：TSLA 的 implied not-bracketed；AVGO 不是 owner 路径（cash-conversion-proxy）；不是 CAPM 非正）：

| 公司 | V4 policy r % | CAPM cost % | implied discount % | implied−CAPM pp | implied beta | Blume beta |
|---|---:|---:|---:|---:|---:|---:|
| 苹果 | 10.98 | 11.2634 | 7.1430 | −4.1204 | 0.3605 | 1.0472 |
| Alphabet | 10.98 | 8.9366 | 7.9452 | −0.9914 | 0.4942 | 0.6594 |
| 英伟达 | 10.98 | 15.3883 | 8.7467 | −6.6416 | 0.6278 | 1.7347 |
| 微软 | 10.98 | 11.2083 | 8.9020 | −2.3063 | 0.6537 | 1.0381 |
| 亚马逊 | 10.98 | 15.4792 | 6.7578 | −8.7214 | 0.2963 | 1.7499 |
| Meta | 10.98 | 12.0180 | 8.5761 | −3.4419 | 0.5993 | 1.1730 |
| 特斯拉 | — | — | — | — | — | — |
| 沃尔玛 | 10.98 | 7.9686 | 6.2892 | −1.6794 | 0.2182 | 0.4981 |
| 美光 | 10.98 | 16.8468 | 9.0880 | −7.7588 | 0.6847 | 1.9778 |
| 博通 | — | — | — | — | — | — |

固定观察组里 GOOGL 的 beta SE 0.4506、R² 0.0201，WMT 的 SE 0.3091、R² 0.0112（上一轮 914 条 CAPM 诊断）；两者接近 0 的 implied−CAPM 差额不能被当作稳定排名或置信结论。

读法：若接受 V4 的现金流路径和 6pp ERP，AAPL 现价对应 **7.143%** 的 at-price discount、换算成 implied beta **0.3605**；但它的 CAPM beta 是 raw 1.0705 / Blume 1.0472，CAPM cost 11.2634%。NVDA 的对应数为 8.7467% / implied beta 0.6278 vs Blume 1.7347，差 6.64pp；AMZN 差 8.72pp、MU 差 7.76pp。GOOGL 只差 −0.99pp，WMT −1.68pp，MSFT −2.31pp。

**不能把这一行读成“市场认为这些公司的 beta 只有 0.36”**。它只说：在 V4 自己的现金流、增长率与 6pp ERP 下，现价要求较低的折现率；这与“市场用了更高的增长假设”或“V4 现金流假设偏保守”都相容，单靠本字段不能区分。也不能把它与上一轮 914 条的 CAPM 分布或所有股票混在一起。

## 自审与边界

- 432 条中 `relation` 和 `impliedBetaAtPrice<betaBlumeAdjusted` 都为 291；`relation` 相等 0 条，没有正负号漏算。
- 每条的 `impliedMinusCapmPp` 与 `implied − capm`、`impliedMinusPolicyPp` 与 `implied − policy` 的 4 位小数回代误差 <0.0002；`impliedBetaAtPrice` 的 4 位小数回代与 `(implied−rf)/ERP` 误差 <0.0002。
- 只用 CAPM `costOfEquityPct>0` 且 `impliedDiscountRateAtPrice.status='solved'` 的样本：`costOfEquityPct` 为 null（含 EDU 的 non-positive-beta、7 条 insufficient）或 ≤0 都不进入；代码在 `costOfEquityTriangulation()` 里加了 `>0` 的硬门槛（0/负值有单测）。不把 `not-bracketed-in-model-domain` 或 CAPM `insufficient` 当 0 或 10.98。
- 不改 `valueDrivers` / `costOfEquityDiagnostic` 的原字段；同一条 record 里的 risk-free、ERP、policy r 与 CAPM/implied 一致。`ownerCash...` 等其他诊断不动。
- 432/612=70.59% 是选择性覆盖（需要 implied solved 与 CAPM 有效）；没有推成全量。
- 不引入新数据源，不把 implied discount 叫 cost of equity。剩余 ROIC/NOPAT/WACC 仍未实现。
- 新增 `tests/unit/cost-of-equity-triangulation.test.js`：代数、缺失/非解与 0/负 cost 边界、432 条覆盖与 relation counts、币种/缺失方向/固定观察组 pin。

## 独立评审与修订

全新评审 `triangulation-critic-3` 首轮：**P0=0，P1=4项**；全部修复后复审：**P0=0，P1=0，可签收**。

1. 原稿说 policy 与 CAPM 是“彼此独立的成本率线”不成立：两者共用同一 rf 与同 6pp ERP，只换 beta；432 条中 403 条在 β=1 时就是 policy 10.98%，余 29 条 CNY 只是 10% floor 不同。已改为“同参数族的嵌套口径，不是独立互证”。
2. 原稿未说 432 条是强选择：432/937 valued=46.10%、432/1119=38.61%、325 条 valued 非 owner、110 comparable/322 scenario、6 条 CAPM partial。缺的 180 条 **全部 price>value**，175/180 price>2×value，缺失组 price/value 中位 6.7249× vs 入选 1.5162×，且 173 条 implied 未解 + 7 条 CAPM insufficient（不是 CAPM 非正）。已加“强选择样本，不能外推”小节、`summary.coverage` / `missingTriangulation` 与测试。
3. 原文只有 pooled 291/141，掩盖币种反转：USD 381 条（272低/109高，中位−1.6794pp）、HKD 22 条（11/11，−0.4381pp）、CNY 29 条（8/21，**+2.8577pp**）。已加币种表；pooled 中位只是构成混合，不能推广。
4. 修正两处硬错：7 条 missing 是 CAPM `insufficient`/cost=null，不是 non-positive；删掉把 377/537（上一轮 914 条 CAPM cost 相对 policy）误当价格高下的引用。本轮机械镜像是 432 条里 price>value 334 / <98。复核确认 MAE<0.000051、4 tests 与 `summary --check` 全过。

P2 也处理：top10 改“固定观察组（非排名）”、summary 对齐顺序；GOOGL SE0.4506/R²0.0201、WMT SE0.3091/R²0.0112 的不确定性警告；测试覆盖 432/937、110/322、币种、180 条缺失方向与完整固定观察组顺序；`costOfEquityTriangulation()` 增加 CAPM cost>0 硬门槛（0/负值单测）——此代码修订使 policy hash 再变并重新构建。

## 最终工件与验证

- `policyHash` = `dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d`；`v4.json` SHA-256 `b60cffabd277da66b97531d1b18713e73f6e6904d7fe66ae046e17ded4cb858a`；manifest `cf2dd1b8f7ac0bca5b05c0725f93b01b78ed9460f76506a19839acce7c7466a1`；signals `9c594b26938317fe8da8d789e8bcf828fe62f8925fb7497d1e9a4f1faed782ee`；publish batch `b79ea1a12dc0f91480a1b30d7d18833a65ff3a1bd4ffc879cfd5a1ead5bbe608`；v3 `bea6d5d8…`。
- `npm run verify` exit 0：**129 文件 / 1169 tests**，test:real 17/17，signals:check paused retained39，verify:data、pages smoke 全过；`npm run test:e2e` exit 0：136 tests，133 passed / 3 skipped。
- 可复跑：`npx vite-node --script scripts/research/v4-cost-of-equity-triangulation-summary.mjs --check`；以及上一轮四个 `--check` 均过。证据：[summary.json](evidence/v4-cost-of-equity-triangulation-2026-12-25/summary.json)、[verify.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/e2e.txt)、[checks.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/checks.txt)。

## 参考

1. Aswath Damodaran, *Approaches to Valuation*: https://pages.stern.nyu.edu/~adamodar/pdfiles/invphiloh/valuation.pdf
2. IVSC, *Business Valuation Journal* (2018), implied cost of capital and price/forecast alignment: https://www.ivsc.org/wp-content/uploads/2021/09/BusinessValuationJournalVol.0November2018.pdf
3. CFA Institute, *Free Cash Flow Valuation*: https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/free-cash-flow-valuation
