# 纳斯达克市值前 10：ValueProbe v4 估值结果（2026-12-25）

## 口径

- 样本：项目覆盖的 **352 只 NASDAQ 快照**；按“发行人层级市值”从大到小取前 10。项目快照不存市值字段，因此用 `price × 股本` 作为**市值代理，仅用于选样本**。股本通常取 `ttm_net_income ÷ ttm_eps`；AVGO 的 TTM 净利润为空，改用最近年度 `operating_income ÷ operating_income_per_share`。
- **同一发行人只计一次**：Alphabet 的两类股 `GOOGL` / `GOOG` 用 GOOGL 代表（若不按公司去重，GOOG 会占一个代码名额、把美光挤出前10）。
- 估值：当前已提交的 ValueProbe v4 工件（`policyHash = a3c62d6e…`；`generatedAt 2026-12-24`）。快照 `as_of 2026-12-21`，报价日 `2026-12-18`。下方元数据中价格为美元；`value` 是每股 V4 内在价值，`band` 是同模型敏感性区间（不是统计置信区间）。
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

## 读法

1. 这张表回答的是“当前项目数据与 v4 模型给出的数”，不是投资建议。前10没有一条显示 V4 价值高于现价。
2. 不要按“值/价”给非 comparable 项排名：项目的正式筛选只接受 comparable + 官方 margin。高市值也不等于高资格：10条里7条被降为情景或不可比。
3. 最大的分歧通常来自模型中“归一化 EPS / 现金交叉核对 / fundingRoe（新增资本回报）证据”的限制，不是本轮 funding-ROE cap 的残留错误。

工件：`public/data/intrinsic/v4.json` SHA-256 `78806ddbbb59170e6eaaceab86cd5462c985c5c6e0ed750ead34fe9b4565e87c`；当前提交 `7307c84`。
