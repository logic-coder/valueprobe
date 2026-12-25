# V4 下一步：CAPM 成本率诊断（2026-12-25）

状态：本地候选，已完成独立评审（P0=0，P1=0）；未推送、未部署。仅内部诊断，不改变 `value` / `band` / 资格 / `marginOfSafety`，也不是新的折现率政策。

后续：[V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md](V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md)（用已报告总 capex 替代 D&A 代理的 reinvestment envelope）。

## 为什么做这一步

上一轮评审留下两个未完成的专业缺口：ROIC/NOPAT，以及公司特定的 cost of equity。v4 目前对所有公司用同一个 policy hurdle：`4.98% 十年期收益率 + 6pp，夹在 10–30%`。这便于一致比较，但不能回答“这个公司的市场风险大概高于还是低于统一 hurdle”。

本轮先补一个有限但可复核的切片：**用该上市证券自己的五年月度收益估一个 CAPM beta，并只在诊断字段里和现行折现率并排展示**。不声称这是公司真实的 WACC，不用它重算 intrinsic value，也不把上一轮的 `impliedDiscountRateAtPrice`（同路径 IRR 等价物）改叫 cost of equity。ROIC/NOPAT 仍未实现。

## 研究依据与边界

- CAPM：预期（要求）股权回报 = 无风险利率 + beta × 市场风险溢价；beta 是证券收益对市场收益回归的斜率。这里保留 v4 的无风险利率口径与 `equityPremium = 6pp`，只换 beta，目的是把 beta 的横截面差异单独摆出来，不是预测市场 ERP。[1][2]
- 历史回归 beta 有三个已知问题：估计标准误高、反映的是回归窗口内的业务组合与杠杆、不等于未来 beta。因此报告同时保留原始 beta、其 OLS 标准误和 R²；另外给一个 Blume 收缩值 `0.67×raw beta + 0.33×1`。0.33/0.67 是常用惯例，不是普适定律，也不能替代行业自下而上 beta。[2][3]
- 这不是完整公司特定 cost of equity：没有行业/同业 beta、规模、流动性、国家风险、债务成本或资本结构重构；统一使用 policy ERP。也不把 beta 标准误当成全部估值不确定性。
- API/数据源：腾讯 fqkline 月度前复权收盘价（listing 用），月度价格指数（benchmark 用）；快照抓取于 2026-12-25T05:46:41.669Z。原始月度数据保存在 [monthly-series.json](evidence/v4-cost-of-equity-2026-12-25/monthly-series.json)。

## 方法与数据

- 样本：2021-12 至 2026-11 共 **60 个**月度收益。用 2021-11 至 2026-11 的月度收盘价计算；抓到的 2026-12 未完成月不计入。
- 市场基准按上市地：NASDAQ/NYSE → 标普 500 指数 `us.INX`；HKSE → 恒生指数 `hkHSI`；SHSE/SZSE → 沪深 300 `sh000300`。
- `beta = Cov(r_i,r_m)/Var(r_m)`，含截距 OLS；标准误用 `sqrt(SSE/(n−2)/Σ(r_m−mean)^2)`，`R²=1−SSE/SST`。若两边都减去常数月无风险收益，斜率不变；这里直接使用简单月收益，并在 CAPM 阶段用当前无风险利率。
- `betaBlumeAdjusted = 0.67*betaObserved + 0.33`。`costOfEquityPct = riskFreePct + betaBlumeAdjusted*6`，同时披露 `costOfEquityAtObservedBetaPct` 与原 beta。`policyDiscountRatePct` 是 V4 实际用的 `discountRate`（已含 10% floor / 30% cap）。
- 无风险利率直接取 V4 当条记录的 `rateEvidence.yieldPct`：USD 4.98%，HKD 为 USD proxy 的 4.98%，CNY 1.5054%。没有新增另一套利率。
- 数据质量门槛：有效月度收益至少 **36** 个才估计；满 60 个为 `complete`，36–59 为 `partial`，少于 36 为 `insufficient`。`non-positive-beta`（Blume beta ≤0）不给 cost 数值。没有以 0 替代缺失月、没有把一年数据外推成五年 beta。
- 数据只在同一条 listing 与对应的本地市场基准之间对齐；月度价格缺失时跳过该月对应收益（不把跨月收益当成相邻月），重复月份直接报错。全量 1,119 条 beta 输入保存在 [costEquityBetaEvidence.json](../../src/data/costEquityBetaEvidence.json)，`npx vite-node --script scripts/research/v4-cost-of-equity-beta.mjs --check` 可从原始月线复算。

## 覆盖与分布

`public/data/intrinsic/v4.json` 的 937 条 valued（182 refused 不带该诊断）中：

| status | 条数 | 含义 |
|---|---:|---|
| complete | 898 | 60 个月收益，且 Blume beta >0 |
| partial | 16 | 36–59 个月收益 |
| insufficient | 22 | <36 个月；没有 beta/cost 数值 |
| non-positive-beta | 1 | `NYSE:EDU` raw beta −7.8293、Blume −4.9156；不给 cost |

另有 1 条有完整 60 个月样本但 Blume beta ≤0，归入 `non-positive-beta`；因此有完整收益的共 899 条。共 **914** 条有正 CAPM cost（按 Blume adjusted beta >0 判定；其中 15 条 raw beta ≤0 但 adjusted beta >0，仍按同一机械公式计算）。原始 beta 与 adjusted beta 的横截面分布（分位数按排序样本线性插值，position=(n−1)p；偶数样本中位取中间两值平均）：

| 指标 | P5 | P25 | 中位 | P75 | P95 |
|---|---:|---:|---:|---:|---:|
| raw beta | 0.2004 | 0.5877 | 0.9148 | 1.2529 | 1.8369 |
| Blume adjusted beta | 0.4643 | 0.7237 | 0.9429 | 1.1694 | 1.5608 |
| CAPM cost of equity % | 7.3220 | 9.0930 | 10.5308 | 11.9773 | 14.3373 |
| CAPM cost − V4 discountRate (pp) | −3.4630 | −1.8173 | −0.4356 | 0.9973 | 3.3573 |

最低 CAPM cost 2.9841%，最高 31.8498%。**相对现行 V4 折现率：377 条高于、537 条低于（914 条，无相等）**。绝对差 >1pp 的 586 条、>2pp 的 312 条、>5pp 的 35 条。中位只差 −0.4356pp：统一 hurdle 大致位于这个 beta 分布的中央，但横截面差异很大，正说明它不是一个公司特定的 cost of equity。

分币种（只含 914 条有正 CAPM cost）：

| 币种 | n | 中位 CAPM cost | 中位 CAPM−V4 pp | 高于/低于 V4 |
|---|---:|---:|---:|---:|
| USD | 820 | 10.6375% | −0.3425 | 351 / 469 |
| HKD | 45 | 11.4073% | +0.4273 | 25 / 20 |
| CNY | 49 | 6.9036% | −3.0964 | 1 / 48 |

CNY 组几乎全部低于 V4 的 10% floor。那不是“市场认为更便宜”的证据：它的无风险收益率是 1.5054%，而 V4 的成本下限是 10%；这里只是把同一个 beta 放进同一个 6pp ERP 和各自的 policy 条件下比较。

## Top 10

（`V4 r` 是实际用于折现的 policy 折现率；cost 是 Blume adjusted beta 的 CAPM 算值；pp 差为 cost − V4 r。）

| 公司 | raw beta | SE | R² | adj beta | CAPM cost | V4 r | diff pp |
|---|---:|---:|---:|---:|---:|---:|---:|
| 苹果 AAPL | 1.0705 | 0.1504 | 0.4662 | 1.0472 | 11.2634% | 10.98% | +0.2834 |
| Alphabet GOOGL | 0.4917 | 0.4506 | 0.0201 | 0.6594 | 8.9366% | 10.98% | −2.0434 |
| 英伟达 NVDA | 2.0966 | 0.4771 | 0.2498 | 1.7347 | 15.3883% | 10.98% | +4.4083 |
| 微软 MSFT | 1.0568 | 0.1758 | 0.3838 | 1.0381 | 11.2083% | 10.98% | +0.2283 |
| 亚马逊 AMZN | 2.1192 | 0.3718 | 0.3591 | 1.7499 | 15.4792% | 10.98% | +4.4992 |
| Meta META | 1.2582 | 0.3277 | 0.2026 | 1.1730 | 12.0180% | 10.98% | +1.0380 |
| 特斯拉 TSLA | 1.9814 | 0.4974 | 0.2148 | 1.6575 | 14.9252% | 10.98% | +3.9452 |
| 沃尔玛 WMT | 0.2509 | 0.3091 | 0.0112 | 0.4981 | 7.9686% | 10.98% | −3.0114 |
| 美光 MU | 2.4594 | 0.4903 | 0.3026 | 1.9778 | 16.8468% | 10.98% | +5.8668 |
| 博通 AVGO | 1.4843 | 0.4626 | 0.1507 | 1.3245 | 12.9269% | 10.98% | +1.9469 |

Top 10 里只有 AAPL 与 MSFT 的 beta 标准误小于 0.2；GOOGL 的 R² 只有 2.01%、WMT 1.12%，它们的低 beta 点值非常不稳。914 条里有 **611 条**的 95% OLS beta 区间（rough `beta ± 1.96SE`，仅作描述）覆盖 1；只有 303 条排除 1。中位标准误 0.2344，中位 R² 0.2102。**这些字段应读作“beta 证据有多硬”的提示，不是新的风险模型结果。**

## 稳健性：市场总回报基准

主诊断使用价格指数（不含股息），股票收益来自前复权价格（含分配）。为检查这个差异，做了独立的总回报 ETF 替代：US SPY、HK `2800.HK`、CN `510300.SS` 的调整后收盘价（Yahoo Finance monthly adjusted close，按交易所本地月份规范化），同一 60 个月窗口重算 beta。914 条全部有对照：

- |Δbeta| 中位数 **0.0036**，P95 **0.0245**，最大 **0.1763**（SHSE:688981）；USD 中位 0.0032、HKD 0.0187、CNY 0.0258。
- 没有一条 |Δbeta| >0.2；总体结论不由股息调整基准造成。尾部影响并非为零：最大 |Δbeta| 0.1763 ×0.67×6pp ≈ **0.709pp** 的 cost，故不声称每家公司都稳。详见 [benchmark-robustness.json](evidence/v4-cost-of-equity-2026-12-25/benchmark-robustness.json)。
- 自审时先用 UTC 给 Yahoo 月线贴标签，HK/CN 的月首被标到上月，出现相关系数 −0.07/−0.14 的假象；改回交易所本地月标签后完全恢复正常。已保留原始替代序列 [monthly-series-total-return-etfs.json](evidence/v4-cost-of-equity-2026-12-25/monthly-series-total-return-etfs.json)。

## 自审与边界处理

- 数据准备只接受有限、正的月收盘；同一月份重复即失败，不静默取最后一条。
- 缺失月不补 0，也不拿跨月收益充当月收益；partial 的 16 条都有连续样本。
- `insufficient` 也保留 schema 字段和 `costOfEquityPct:null`，不造一个 0。`NYSE:EDU` 的 observed beta 为 −7.8293（SE 3.6319，R² 0.0742），Blume adjusted 仍为 −4.9156，所以标 `non-positive-beta`、不给 cost；极端 beta 不截断、不向外推。
- 确认 headline 0 条变化：valued 937 / refused 182 / comparable 190 / point 190 / margin 187；`costOfEquityDiagnostic` 只挂在 valued entry，refused 没有。`value` 字段未改。
- 反例/边界测试见 [tests/unit/cost-of-equity-diagnostic.test.js](../../tests/unit/cost-of-equity-diagnostic.test.js)：6 tests；合成 OLS（含完美拟合与带噪声 2.2312/SE 0.7137/R²0.9072）、Blume 调整与 observed-beta cost、35/36 个月门槛、非正 beta、无 risk-free；**缺月不得跨月拼接、重复月/非正价格必须报错**；914 条有值计数、611/303 的 OLS 95% 区间计数、插值中位与 top10 pin。
- 可复跑：`npx vite-node --script scripts/research/v4-cost-of-equity-beta.mjs --check`、`...-robustness.mjs --check`、`...-summary.mjs --check`；[summary.json](evidence/v4-cost-of-equity-2026-12-25/summary.json) 从实际工件与证据重算全部覆盖/分位/币种统计。

## 仍未解决

这是 **CAPM 的 beta 切片**，不是公司特定 cost of equity 的完整实现：没有 ROIC/NOPAT、债务成本/WACC、行业自下而上 beta、国家/规模/流动性风险；regression beta 本身高度噪声。它不能进入 headline，也不能替代估值假设。


## 独立评审与修订

未给此前结论的新评审复核了代码、工件、月度对齐、全量数值、报告措辞与“headline 未变”：**P0=0、P1=0**。它提出的 P2 已逐项处理：

- 文档的 policyHash/v4 SHA 仍写旧值 → 已同步所有现行文档（新值见下）。
- 初版 P5/中位/P95 使用 `sorted[floor((n−1)p)]` 低秩值，而 n=914 偶数 → 已改常用线性插值分位数、偶数中位取中间两值均值；例如中位 cost 从低秩 10.5201% 改为 **10.5308%**，中位 diff 从 −0.4386pp 改为 **−0.4356pp**。`summary.json` 的 `quantileRule` 明示定义。
- 汇总与对齐链条不可复跑、测试未锁 611/303 → 已将月对齐抽为 `alignedMonthlyReturnPairs()`（缺月不跨月、重复/非正价格报错）并写入测试；新增 `v4-cost-of-equity-summary.mjs --check`，测试锁定 611/303、15 条 raw≤0、插值中位、币种中位。
- “914 条有正 CAPM cost”没有说清是 adjusted beta → 已写明按 Blume adjusted beta>0，15 条 raw beta≤0 但 adjusted beta>0。
- 中位 R²/SE 已换插值口径为 0.2102/0.2344；最大 ETF beta 差的成本影响约 0.709pp，不再把“稳健”说过头。

修订后重新 `npm run intrinsic` 生成最终工件并重算 `summary.json`；再次运行诊断测试全部通过。

## 最终工件与证据

- `policyHash` = `dece54a88e3cd636d86d475d95d04f9019619c3efc5e28246ed607c01d6a7185`（generatedAt 2026-12-24）
- `v4.json` SHA-256 `b60cffab8c321e69150cba414be4a92a972f8ad9f96a238524082c2ce622e7b6`
- manifest `cf2dd1b8f54dad279f85db4302eeeab6144a30073338db6b4a8d29ca8793c3a1`；signals `9c594b263cd7292e2f2ac7af54a44e13ae7ec1105ea96177bfa5d673e748e8f7`；publish batch `b79ea1a158fb03d1bc3b67490e8f833ebfadb813c6864d0769ebdcc5a3f8c968`；v3 `bea6d5d8…`。
- [summary.json](evidence/v4-cost-of-equity-2026-12-25/summary.json)（覆盖/分布/币种/ top10/稳健性与所有哈希）；[benchmark-robustness.json](evidence/v4-cost-of-equity-2026-12-25/benchmark-robustness.json)；源月线 [monthly-series.json](evidence/v4-cost-of-equity-2026-12-25/monthly-series.json)。
- 复算：`...-beta.mjs --check`、`...-robustness.mjs --check`、`...-summary.mjs --check`；新增 6 个单元测试。`npm run verify` exit 0：**127 个测试文件 / 1161 tests**，test:real 17/17，signals:check paused retained39，verify:data 全过，pages smoke 全过；`npm run test:e2e` exit 0：136 tests，133 passed / 3 skipped。日志：[verify.txt](evidence/v4-cost-of-equity-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-cost-of-equity-2026-12-25/e2e.txt)、[checks.txt](evidence/v4-cost-of-equity-2026-12-25/checks.txt)。另将当前 v4 与 HEAD 版逐字段比较：删去 `costOfEquityDiagnostic` 并中立化 policyHash 后**全等**，证明旧值/旧字段 0 变化。

## 参考

1. Aswath Damodaran, *Estimating Risk Parameters* / beta regression material: https://pages.stern.nyu.edu/~adamodar/pdfiles/ovhds/inv.pdf
2. Aswath Damodaran, “Estimating Beta” lecture: http://people.stern.nyu.edu/adamodar/podcasts/cfspr17/session7.pdf
3. Blume, M. E. (1971), “On the Assessment of Risk”, Journal of Finance 26(1): DOI https://doi.org/10.1111/j.1540-6261.1971.tb00584.x
4. Ivo Welch, *Corporate Finance* (open edition), beta estimation and shrinkage: https://corpfin.ivo-welch.info/open/ed4.pdf
5. Aswath Damodaran, “The Price of Risk: An Equity Risk Premium Monologue” (2026): https://aswathdamodaran.blogspot.com/2026/03/the-price-of-risk-equity-risk-premium.html

（文献给的是 CAPM/beta 的方法与已知误差，不是对单个公司 beta 或 V4 ERP=6 的认可。）
