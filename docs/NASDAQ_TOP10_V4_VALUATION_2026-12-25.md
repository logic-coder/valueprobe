# 纳斯达克市值前 10：ValueProbe v4 估值结果（2026-12-25）

## 口径

- 样本：项目覆盖的 **352 只 NASDAQ 快照**；按“发行人层级市值”从大到小取前 10。项目快照不存市值字段，因此用 `price × 股本` 作为**市值代理，仅用于选样本**。股本通常取 `ttm_net_income ÷ ttm_eps`；AVGO 的 TTM 净利润为空，改用最近年度 `operating_income ÷ operating_income_per_share`。
- **同一发行人只计一次**：Alphabet 的两类股 `GOOGL` / `GOOG` 用 GOOGL 代表（若不按公司去重，GOOG 会占一个代码名额、把美光挤出前10）。
- 估值：当前已提交的 ValueProbe v4 工件（`policyHash = dece54a8…`；`generatedAt 2026-12-24`）。快照 `as_of 2026-12-21`，报价日 `2026-12-18`。下方元数据中价格为美元；`value` 是每股 V4 内在价值，`band` 是同模型敏感性区间（不是统计置信区间）。
- `值/价 = value ÷ price`；**不是**项目安全边际字段。项目的官方 `marginOfSafety` 只给 `comparable` 的 3 条；`scenario` / `non-comparable` 的 margin 为 null，不能把值当官方点估。

## 结果

| # | 公司 | 代码 | 市值代理（万亿美元） | 现价 $ | V4 价值 $ | V4 区间 $ | 值/价 | 官方安全边际 | 资格 |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 1 | 苹果 | `NASDAQ:AAPL` | 4.97 | 337.76 | 148.40 | 105.95–228.31 | 43.9% | — | 情景 |
| 2 | Alphabet | `NASDAQ:GOOGL` | 3.48 | 282.49 | 149.52 | 105.55–218.66 | 52.9% | — | 情景 |
| 3 | 英伟达 | `NASDAQ:NVDA` | 3.43 | 141.22 | 93.50 | 66.20–134.21 | 66.2% | — | 情景 |
| 4 | 微软 | `NASDAQ:MSFT` | 3.37 | 452.15 | 305.68 | 215.98–444.41 | 67.6% | — | 情景 |
| 5 | 亚马逊 | `NASDAQ:AMZN` | 2.88 | 264.38 | 91.86 | 64.68–136.56 | 34.7% | -187.81% | 可比（可点估） |
| 6 | 博通 | `NASDAQ:AVGO` | 1.91 | 391.05 | 128.33 | 90.94–183.14 | 32.8% | — | 情景 |
| 7 | Meta | `NASDAQ:META` | 1.83 | 712.46 | 448.09 | 316.72–649.95 | 62.9% | -59.00% | 可比（可点估） |
| 8 | 特斯拉 | `NASDAQ:TSLA` | 1.39 | 393.33 | 10.70 | 9.12–13.37 | 2.7% | — | 不可比 |
| 9 | 沃尔玛 | `NASDAQ:WMT` | 0.97 | 121.78 | 38.94 | 28.12–59.49 | 32.0% | -212.74% | 可比（可点估） |
| 10 | 美光科技 | `NASDAQ:MU` | 0.92 | 806.37 | 574.31 | 406.54–825.00 | 71.2% | — | 情景 |

## 估值输入摘录

全部：`discountRate = 10.98%`、`terminalGrowthRate = 4%`、`years = 10 + 10`、`valuationCurrency = USD`、`externalFunding = false`。

| 公司 | 起始增长 g% | fundingRoe% | terminalShare | 路径 |
|---|---:|---:|---:|---|
| 苹果 | 9.87 | 139.0339 | 54.8% | `owner-funding-consistent` |
| Alphabet | 15 | 26.7027 | 61.5% | `owner-funding-consistent` |
| 英伟达 | 15 | 93.8791 | 57.3% | `owner-funding-consistent` |
| 微软 | 15 | 33.3308 | 60.1% | `owner-funding-consistent` |
| 亚马逊 | 15 | 18.2955 | 65.2% | `owner-funding-consistent` |
| 博通 | 15 | — | 56.0% | `cash-conversion-proxy` |
| Meta | 15 | 37.2454 | 59.6% | `owner-funding-consistent` |
| 特斯拉 | 0 | 5.275 | 29.3% | `owner-funding-consistent` |
| 沃尔玛 | 7.2 | 41.5065 | 54.4% | `owner-funding-consistent` |
| 美光科技 | 15 | 83.4241 | 57.5% | `owner-funding-consistent` |

### 终值回报假设不是事实：两种路径并列

主值 `terminalReturnScenarios[0]` 取 `maintain-excess-return`，即假设 fundingRoe 永远不向折现率收敛。仅此一点就能把价值抬高/压低数十个百分点，专业读者不该只看到一个 maintain 数；下表并列两种情景与 fundingRoe 的证据来源。

| 公司 | 主值：维持超额回报 $ | 终值回报收敛到成本 $ | 收敛 vs 主值 | terminalShare | fundingRoe 来源 | fundingRoe 情景值范围 $ |
|---|---:|---:|---:|---:|---|---:|
| 苹果 | 148.4 | 115.29 | -22.3% | 54.8% | `level-roe-fallback` | 81.65–148.4 |
| Alphabet | 149.52 | 115.29 | -22.9% | 61.5% | `level-roe-fallback` | 87.33–149.52 |
| 英伟达 | 93.5 | 71.14 | -23.9% | 57.3% | `incremental-return` | 45.22–93.5 |
| 微软 | 305.68 | 232.95 | -23.8% | 60.1% | `incremental-return` | 168.79–316.17 |
| 亚马逊 | 91.86 | 74.3 | -19.1% | 65.2% | `incremental-return` | 61.92–91.86 |
| 博通 | — | — | — | — | —（cash proxy） | — |
| Meta | 448.09 | 340.36 | -24.0% | 59.6% | `incremental-return` | 241.84–448.09 |
| 特斯拉 | 10.7 | 17.79 | +66.3% | 29.3% | `incremental-return` | 10.7–18.43 |
| 沃尔玛 | 38.94 | 30.76 | -21.0% | 54.4% | `incremental-return` | 25.24–38.94 |
| 美光科技 | 574.31 | 436.29 | -24.0% | 57.5% | `incremental-return` | 280.12–574.31 |

注：9 家 owner 公司中，8 家的 converge-to-cost 比主值低 19.1–24.0%（唯一例外是 TSLA）。TSLA 的 converge 值 17.79 反而高于主值 10.70，因为当 fundingRoe 低于 r 时，这套“线性收敛到 r”会把回报往上推——它不是保守下行情景，不能当安全边际使用。AVGO 没有 terminalReturnScenarios（cash-conversion-proxy）。`fundingRoe` 的来源是 level-roe-fallback 还是 incremental-return 同样重要：AAPL/GOOGL 是 level-roe-fallback（标 FUNDING_ROE_LEVEL_ONLY 的 scenario），其余是 incremental-return；后者也不是严格的 ROIC。

## 资格与警示

- 只有 **AMZN、META、WMT** 是 `comparable / pointEstimateAllowed=true`；它们官方 margin 分别为 **−187.81%**、**−59.00%**、**−212.74%**（负值 = 现价高于模型价值）。
- 其余 7 条不是点估：`AAPL`、`GOOGL`、`NVDA`、`MSFT`、`AVGO`、`MU` 为 `scenario`；`TSLA` 为 `non-comparable`（值/价仅 2.7%，触发 `TINY_PRICED_BASE`）。
- AVGO 走 `cash-conversion-proxy`（缺 fundingRoe），不能当 owner-funding-consistent 主路径；其现金与价值同源，`CASH_PROXY_UNINDEPENDENT`。

各条 warnings（原文代码）：

- **苹果**（`NASDAQ:AAPL`，scenario）：PERSISTENT_STEP_BASE、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、FUNDING_ROE_LEVEL_ONLY
- **Alphabet**（`NASDAQ:GOOGL`，scenario）：CAPPED_GROWTH、NORMALIZED_EPS、TTM_NONOPERATING、CASH_PERIOD_LAG、BASE_QUALITY_REDUCED、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、FUNDING_ROE_LEVEL_ONLY
- **英伟达**（`NASDAQ:NVDA`，scenario）：CAPPED_GROWTH、CASH_DIVERGENCE、NORMALIZED_EPS、PERSISTENT_STEP_BASE、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、CASH_SHORTFALL
- **微软**（`NASDAQ:MSFT`，scenario）：CAPPED_GROWTH、CASH_DIVERGENCE、CASH_MIDPOINT、NORMALIZED_EPS、PERSISTENT_STEP_BASE、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、REINVESTMENT_QUALITY、CASH_SHORTFALL
- **亚马逊**（`NASDAQ:AMZN`，comparable）：CAPPED_GROWTH、NORMALIZED_EPS、PERSISTENT_STEP_BASE、PAYOUT_DERIVED
- **博通**（`NASDAQ:AVGO`，scenario）：CAPPED_GROWTH、NORMALIZED_EPS、PERSISTENT_STEP_BASE、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、PROXY_PATH、CASH_PROXY_UNINDEPENDENT
- **Meta**（`NASDAQ:META`，comparable）：CAPPED_GROWTH、PERSISTENT_STEP_BASE、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED
- **特斯拉**（`NASDAQ:TSLA`，non-comparable）：SHORT_HISTORY、CASH_DIVERGENCE、CASH_MIDPOINT、NORMALIZED_EPS、REGIME_UNCERTAIN、CASH_PERIOD_LAG、TINY_PRICED_BASE、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、REINVESTMENT_QUALITY
- **沃尔玛**（`NASDAQ:WMT`，comparable）：CASH_DIVERGENCE、PERSISTENT_STEP_BASE、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED
- **美光科技**（`NASDAQ:MU`，scenario）：CAPPED_GROWTH、CASH_DIVERGENCE、NORMALIZED_EPS、MODEL_DISAGREEMENT、PAYOUT_DERIVED、CASH_SHORTFALL


## 价值驱动与市场隐含预期（V4 内部诊断）

这些字段完全来自同一 v4 上下文，不改变上面的 headline；它们回答“现有价值里有多少靠增长”和“现价隐含了什么”。定义：

- **零增长反事实**：同一模型、同一折现率，只把起始与终值增长都设为 0。它等于 V4 earnings base E0（inputs.eps）÷ r（payout=1），不是“floor”、不是清算价值、不等于通常口径的 PVGO；当模型价值低于它时（612 条 owner 中 130 条），说明模型假设的增长在毁价值，而不是“价值有下限”。
- **增长贡献 / 增长占比**：V4 价值 − 零增长价值。负数（如 TSLA）表示在这个模型里，继续按 assumed fundingRoe 再投资会毁价值。
- **现价隐含增速**：在模型内把起始增速调到让价值等于现价；`outside` 是双边状态：`side=above-high` 表示现价高于可行域上界（固定其他假设、只在起始增长 0..fundingRoe 的扫描域内无根；不等于必须提高ROE或增长），`side=below-low` 表示现价低于可行域下界（隐含起始增速为负）。全量 338 条 outside 中 297 条 above-high、41 条 below-low。
- **现价隐含折现率**：保持同一条现金流路径、只反解折现率。它是“同一模型现金流路径在现价下的 IRR/折现率”代数诊断，**不是**风险调整后的预期收益率，也不代表公司特定 cost of equity。模型统一折现率 10.98% 是政策 hurdle = 4.98% 国债 + 6pp、10/30 夹逼，不是按公司风险定价；所以 7.143% 与 10.98% 的差只能读成“同一条 policy 现金流下反解出的折现率；低于 policy 10.98% 代表价格高于模型价值（估值压力/负安全垫），高于才是估值缓冲”，不是预期收益差。当解会落在模型“终值增速不能高于折现率 2 个百分点”的域外时显示“模型域内无解”，不编造数字。

| 公司 | 零增长价值 $ | 增长贡献 $ | 增长占比 | 现价隐含增速 | 现价隐含折现率 |
|---|---:|---:|---:|---:|---:|
| 苹果 | 74.32 | 74.08 | 49.92% | 31.88% | 7.143% |
| Alphabet | 75.94 | 73.58 | 49.21% | 现价高于可解上限 | 7.945% |
| 英伟达 | 39.32 | 54.18 | 57.945% | 26.17% | 8.7467% |
| 微软 | 146.77 | 158.91 | 51.99% | 26.65% | 8.9% |
| 亚马逊 | 53.84 | 38.02 | 41.39% | 现价高于可解上限 | 6.758% |
| 博通 | — | — | — | — | — |
| Meta | 210.29 | 237.8 | 53.07% | 28.57% | 8.576% |
| 特斯拉 | 18.43 | -7.73 | -72.24% | 现价高于可解上限 | 模型域内无解 |
| 沃尔玛 | 23.55 | 15.39 | 39.52% | 40.26% | 6.289% |
| 美光科技 | 243.58 | 330.73 | 57.59% | 24.22% | 9.088% |

读法：AAPL 的 148.40 里 74.08（49.9%）来自增长；若以同模型反推，现价要求起始增速 31.88%（模型采用 9.87%），或在同现金流路径下把统一折现率降到 7.143%（模型政策折现率 10.98%）。这两条不是“市场必然错”，而是把现价隐含的预期摆出来。GOOGL、AMZN、TSLA 的现价超过模型可求解上限；TSLA 的增长贡献为负（−7.73），所以它的 10.70 更应读成“这个模型对它的资本回报率假设不成立”，而不是精确内在价值。

## Owner cash bridge：EPS 是不是现金？

这是上一轮诊断后的下一步，**不是新的 headline value**。取最近三年 `ownerCash = OCF − D&A维护资本开支代理 − SBC`（SBC 因为 OCF 加回但它是真成本，所以扣回；不另扣 WC 因 OCF 已含）。只有最近三年全部有可用字段才 complete；缺失就标记，不补零。

| 公司 | 3年平均 OCF/股 $ | Owner cash/股 $ | V4 earnings base E0 $ | Cash vs E0 | Owner cash yield @现价 |
|---|---:|---:|---:|---:|---:|
| 苹果 | 8.32 | 6.66 | 8.16 | -18.4% | 1.97% |
| Alphabet | 10.51 | 7.33 | 8.34 | -12.1% | 2.60% |
| 英伟达 | 2.63 | 2.37 | 4.32 | -45.0% | 1.68% |
| 微软 | 19.55 | 14.79 | 16.12 | -8.2% | 3.27% |
| 亚马逊 | 10.60 | 3.34 | 5.91 | -43.5% | 1.26% |
| 博通 | — | — | — | — | — |
| Meta | 35.66 | 23.30 | 23.09 | 0.9% | 3.27% |
| 特斯拉 | 4.08 | 2.27 | 2.02 | 12.0% | 0.58% |
| 沃尔玛 | 4.70 | 2.74 | 2.59 | 5.8% | 2.25% |
| 美光科技 | 33.88 | 25.39 | 26.75 | -5.1% | 3.15% |

最刺眼的不是“市场贵”：**9 家 owner 公司中 6 家的 owner cash 平均低于 V4 earnings base E0**（苹果 −18.4%、微软 −8.2%、GOOGL −12.1%、NVDA −45.0%、AMZN −43.5%、MU −5.1%；META +0.9%、TSLA +12.0%、WMT +5.8%）。这说明 V4 earnings base E0 不是现金流代理，之前 `noGrowthValue` 只能用 earnings base，不能叫 Buffett owner earnings。完整公式、缺失覆盖（461 complete /151 incomplete）与限制见 [V4_OWNER_CASH_BRIDGE_2026-12-25.md](V4_OWNER_CASH_BRIDGE_2026-12-25.md)。


## CAPM beta 成本率诊断（内部诊断，不改 headline）

v4 对全部公司用同一个 policy discountRate（10.98%）。本轮新增一只只读温度计：取 2021-12 至 2026-11 的 60 个月度前复权收益对 S&P 500 做 OLS（NASDAQ/NYSE；HK 恒生、A 股沪深300 分别用本地指数），得 raw beta、标准误、R²；Blume adjusted beta = 0.67×raw+0.33；CAPM cost = 当前 risk-free + adjusted beta×6pp。它没有行业/国家/规模/杠杆调整，**不是完整公司特定 cost of equity、不是 WACC，也没有改折现率或价值**。

| 公司 | raw beta | SE | R² | adj beta | CAPM cost | V4 r | cost−r |
|---|---:|---:|---:|---:|---:|---:|---:|
| 苹果 | 1.0705 | 0.1504 | 0.4662 | 1.0472 | 11.2634% | 10.98% | +0.2834pp |
| Alphabet | 0.4917 | 0.4506 | 0.0201 | 0.6594 | 8.9366% | 10.98% | −2.0434pp |
| 英伟达 | 2.0966 | 0.4771 | 0.2498 | 1.7347 | 15.3883% | 10.98% | +4.4083pp |
| 微软 | 1.0568 | 0.1758 | 0.3838 | 1.0381 | 11.2083% | 10.98% | +0.2283pp |
| 亚马逊 | 2.1192 | 0.3718 | 0.3591 | 1.7499 | 15.4792% | 10.98% | +4.4992pp |
| 博通 | 1.4843 | 0.4626 | 0.1507 | 1.3245 | 12.9269% | 10.98% | +1.9469pp |
| Meta | 1.2582 | 0.3277 | 0.2026 | 1.1730 | 12.0180% | 10.98% | +1.0380pp |
| 特斯拉 | 1.9814 | 0.4974 | 0.2148 | 1.6575 | 14.9252% | 10.98% | +3.9452pp |
| 沃尔玛 | 0.2509 | 0.3091 | 0.0112 | 0.4981 | 7.9686% | 10.98% | −3.0114pp |
| 美光科技 | 2.4594 | 0.4903 | 0.3026 | 1.9778 | 16.8468% | 10.98% | +5.8668pp |

全量 937 条 valued：898 complete、16 partial、22 insufficient、1条 non-positive-beta（EDU，不给 cost），914 条有正 CAPM cost（按 Blume adjusted beta>0；其中15条 raw beta≤0）；377 条高于、537 条低于现行 V4 折现率，中位差 −0.4356pp。中位 CAPM cost 10.5308%，说明统一 hurdle 大致在这个分布中央，但不代表它适合每一家。GOOGL 的 R² 只有 2.01%、WMT 1.12%，低 beta 点值置信度很低；914 条里 611 条的 OLS beta 95% 区间包含 1。完整方法、稳健性（SPY/2800.HK/510300.SS 总回报 ETF，median |Δβ|=0.0036）与限制见 [V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md](V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md)。

## Reported-capex reinvestment envelope（内部诊断，不改 headline）

上一轮 owner cash 的 `OCF − D&A − SBC` 把 D&A 当作维护性 capex 代理。本轮的 `ownerCashCapexEnvelope` 用**已报告的总 capex**（含成长投入）替代 D&A：`OCF − capex − SBC` 的三年平均。它只对 `ownerCashBridge.complete` 的 461 条计算：420 条 complete、41 条因 capex 缺失 incomplete、151 条因前置 bridge 不完整为 null。**总 capex 不是维护性 capex；这不是 Buffett owner earnings，也不是新 headline。**

| 公司 | 上桥 owner cash $ | 3年平均 capex $ | capex/D&A | capex residual $ | vs E0 |
|---|---:|---:|---:|---:|---:|
| 苹果 | 6.6582 | 0.6916 | 0.8524 | 6.7781 | −16.93% |
| Alphabet | 7.3328 | 4.7444 | 3.6521 | 3.8876 | −53.37% |
| 英伟达 | 2.3735 | 0.1400 | 2.2581 | 2.2955 | −46.83% |
| 微软 | 14.7891 | 10.0531 | 3.1467 | 7.9308 | −50.79% |
| 亚马逊 | 3.3380 | 8.3141 | 1.5952 | 0.2358 | −96.01% |
| 博通 | — | — | — | — | — |
| Meta | 23.3022 | 17.2049 | 2.9642 | 11.9016 | −48.46% |
| 特斯拉 | 2.2663 | 2.7376 | 2.3077 | 0.7150 | −64.66% |
| 沃尔玛 | 2.7366 | 2.9352 | 1.8202 | 1.4140 | −45.31% |
| 美光 | 25.3901 | 16.1552 | 2.1353 | 16.8006 | −37.18% |

420 条 complete 中：294 条 residual 低于 E0、126 条高于（同一 420 条上桥是 256/164；73 条 above→below、35 条 below→above），45 条 residual 为负；中位 capex/D&A 1.2044，268 条 >1。注意 AAPL 的 capex<D&A，反使 residual 略高于上桥；这说明它是“总 capex 透镜”，不是上下界。GOOGL/MSFT/AMZN/META/MU 等高 capex 期的 reduction 仍可能投向了未来增长。详见 [V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md](V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md)。

## Cost-of-equity triangulation（内部诊断，不改 headline）

把同一 owner DCF context 的三条折现率线并排：V4 policy `discountRate`、上一轮 CAPM beta cost、valueDrivers 的 same-path `impliedDiscountRateAtPrice`。`impliedBetaAtPrice=(implied−riskFreePct)/equityRiskPremiumPct`（6pp）只是代数换算，**不是市场 beta、不是预期回报**。只在 owner 且 implied 有解且 CAPM cost>0 时算：**432/612 complete（70.59%；439 solved 的 98.41%）**，其余 180 条 null。

| 公司 | V4 r % | CAPM cost % | implied discount % | implied−CAPM pp | implied beta | Blume beta |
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

432 条中 **291 条 implied<CAPM、141 条 >、0 相等**；中位 implied 8.6207%、CAPM10.4273%、差约−1.50pp，中位 implied beta 0.6369 vs Blume0.9252；中位差绝对值 >1pp 349条，>2pp258条，>5pp84条。**不能读成“市场认为 beta 只有0.36”**：若接受 V4 现金流路径和6pp ERP，AAPL现价对应7.143%折现率/implied beta0.3605，而其CAPM beta1.0472；但也可能是市场增长假设或V4路径不同。这是同一模型的反解，不是独立证据；没有改 value/折现率。完整说明见 [V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md](V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md)。

## 读法

1. 这张表回答的是“当前项目数据与 v4 模型给出的数”，不是投资建议。前10没有一条显示 V4 价值高于现价。
2. 不要按“值/价”给非 comparable 项排名：项目的正式筛选只接受 comparable + 官方 margin。高市值也不等于高资格：10条里7条被降为情景或不可比。
3. 最大的分歧通常来自模型中“归一化 EPS / 现金交叉核对 / fundingRoe（新增资本回报）证据”的限制，不是本轮 funding-ROE cap 的残留错误。

工件：`public/data/intrinsic/v4.json` SHA-256 `b60cffab8c321e69150cba414be4a92a972f8ad9f96a238524082c2ce622e7b6`；本轮 owner cash capex envelope 诊断基于上一提交 `6e3e67a`。
