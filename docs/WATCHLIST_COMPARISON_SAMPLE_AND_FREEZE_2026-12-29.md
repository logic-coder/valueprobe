# 真实自选股对照试验 · 样本名单与冻结清单（2026-12-29）· 准备材料（正式对照暂停）

状态：**准备材料；正式对照已暂停（2026-12-29 后续指示）。** 12 只、6 对名单、报价/快照/估值版本与财报范围冻结保留为候选与页面回归材料；v0.2 规则保留为可选记录模板。该样本来自项目覆盖示例，未经用户确认为真实自选；简单估值表一侧（低于下沿 2、区间内 1、有值不可点估 1、拒估 2）与 ValueProbe 一侧（区间内 1、高于上沿 2、情景 2、拒估 1）的估值状态分布不同，结果难以归因给工具。等用户发来一只股票与真实问题后再做个股试用。本文件是准备记录，不是研究结论；不改公开估值、policy 或信号，自动筛选保持暂停，公开主张维持 `research-preview`。

规则见 [WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md](WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md)；冻结证据见 [v4-watchlist-comparison-freeze-2026-12-29.json](evidence/v4-watchlist-comparison-freeze-2026-12-29.json)。

## 1. 选样说明

- 从用户 2026-12-29 提供的候选表（来自 2026-12-24 本地 v4 工件）中选取 12 只。工作区内没有单独的个人自选文件，因此**以用户候选清单为自选池**；若名单中有并非真正跟踪的名字，请在开跑前替换（替换即产生新冻结）。
- 覆盖达标：可比市价低于区间下沿 2、可比市价在区间内 2、可比市价高于上沿 2、情景值 2、有值但不可点估 1、拒估 3。
- 拒估三只原因各异：**SNOW**（EPS 为负 / 无增长）、**FCNCA**（盈利基数不足）、**V**（单位未对账 / 无增长、拆股与股本口径未核实）。
- 按**同行业、同取证难度**配成 6 对；每对一只用简单估值表 + 原始财报，另一只用 ValueProbe；先做哪只轮换（P1/P3/P5 先做简单估值表一侧，P2/P4/P6 先做 ValueProbe 一侧）。
- **每只只做一次**（主比较内）；换方法再做放到复盘。10 分钟为首轮截点，追加时间单列。

## 2. 12 只 / 6 对

| 对 | 主题 | 简单估值表一侧 | ValueProbe 一侧 | 先做 | 覆盖组（简单 / VP） |
| --- | --- | --- | --- | --- | --- |
| P1 | 美国上游油气 | DVN | COP | DVN（简单） | 低于下沿 / 情景 |
| P2 | 半导体 | AMD | QCOM | QCOM（VP） | 有值不可点估 / 区间内 |
| P3 | 银行（residual income） | 600036 | JPM | 600036（简单） | 低于下沿 / 高于上沿 |
| P4 | 软件（订阅、SBC 密集） | SNOW | ADBE | ADBE（VP） | 拒估 / 情景 |
| P5 | 消费龙头 | 600519 | COST | 600519（简单） | 区间内 / 高于上沿 |
| P6 | 金融（数据口径问题拒估） | V | FCNCA | FCNCA（VP） | 拒估 / 拒估 |

配对理由：
- P1：同属美国上游油气，价格/产量/资本开支驱动，取证同为 10-K 产量、实现价、套保、capex；DVN 已使用本轮核实后的口径，两种方法从一开始就用同一份更正来源。
- P2：同属半导体设计。QCOM 用正常化 EPS，AMD 基数小、模型分歧大；取证难度接近。
- P3：同属银行、走 residual income；600036 为 A 股，JPM 为美股大型银行。
- P4：同属软件。ADBE 出情景值（cash-conversion proxy），SNOW 拒估（EPS 为负）。
- P5：同属消费龙头；600519 为 A 股白酒，COST 为美股仓储零售。
- P6：同属金融、因数据/口径问题拒估；FCNCA 盈利基数不足，V 单位未对账。

## 3. 选样时已知的估值状态（作为已知信息记录）

| 代码 | 市价（价格日） | 状态 | 中点 | 区间 | 可比 / 可点估 | 路径 | 主要原因/警告 |
| --- | --- | --- | ---: | --- | --- | --- | --- |
| DVN | 40.93（2026-12-18） | ok | 59.55 | 46.75–89.45 | comparable / 是 | owner-funding | REGIME_UNCERTAIN、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED |
| COP | 132.37（2026-12-21） | ok | 93.64 | 71.01–140.11 | scenario / 否 | owner-funding | CASH_PERIOD_LAG、BASE_QUALITY_REDUCED、CASH_UNAVAILABLE、PAYOUT_DERIVED |
| AMD | 512.84（2026-12-18） | ok | 8.88 | 6.75–12.74 | non-comparable / 否 | owner-funding | CASH_DIVERGENCE、NORMALIZED_EPS、CASH_PERIOD_LAG、MODEL_DISAGREEMENT、TINY_PRICED_BASE 等 8 项 |
| QCOM | 168.85（2026-12-18） | ok | 152.00 | 108.82–234.08 | comparable / 是 | owner-funding | NORMALIZED_EPS、PAYOUT_DERIVED、REINVESTMENT_QUALITY |
| 600036 | 42.52（2026-12-21） | ok | 53.23 | 47.40–60.93 | comparable / 是 | residual-income | CASH_PERIOD_LAG、BASE_TREND_ADJUSTED、EXCESS_ROE_EXTENDED、DISCOUNT_FLOOR_APPLIED |
| JPM | 304.23（2026-12-18） | ok | 157.70 | 138.21–181.34 | comparable / 是 | residual-income | NORMALIZED_EPS、CASH_PERIOD_LAG、BASE_TREND_ADJUSTED、EXCESS_ROE_EXTENDED |
| SNOW | 294.88（2026-12-18） | refused | — | — | — | — | reasons: NON_POSITIVE_EPS、NO_GROWTH；CASH_PERIOD_LAG |
| ADBE | 205.09（2026-12-18） | ok | 271.82 | 193.99–417.65 | scenario / 否 | cash-conversion-proxy | PERSISTENT_STEP_BASE、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、PROXY_PATH、CASH_PROXY_UNINDEPENDENT |
| 600519 | 1500.93（2026-12-21） | ok | 1286.80 | 914.67–1996.21 | comparable / 是 | owner-funding | PERSISTENT_STEP_BASE、CASH_PERIOD_LAG、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、DISCOUNT_FLOOR_APPLIED |
| COST | 1041.02（2026-12-18） | ok | 321.13 | 228.38–501.47 | comparable / 是 | owner-funding | PERSISTENT_STEP_BASE、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、REINVESTMENT_QUALITY |
| V | 428.21（2026-12-18） | refused | — | — | — | — | reasons: NO_GROWTH、UNIT_UNRECONCILED；EARNINGS_DATE_UNKNOWN、SPLIT_UNVERIFIED、SHARE_BASIS_UNVERIFIED |
| FCNCA | 1963.01（2026-12-18） | refused | — | — | — | — | reasons: BASE_QUALITY_INSUFFICIENT；CAPPED_GROWTH、TTM_QUALITY_UNKNOWN、CASH_PERIOD_LAG、BASE_QUALITY_REDUCED |

完整字段（含 `band`、`marginOfSafety`、`asOf`、`earningsDate`、`ratesAsOf`）见冻结证据 JSON 的 `stocks[].valuationKnownAtSelection`。

## 4. 冻结内容（开跑前一次性固定）

- **估值版本**：`public/data/intrinsic/v4.json`，generatedAt **2026-12-24**，SHA-256 `c41e9c7262e338cf…`（完整值见证据 `frozenArtifacts.v4`）；冻结时 1,119 条。
- **快照与报价**：12 家的 `public/data/<EXCH>-<TICKER>.json` 逐家记录 SHA-256 与 `as_of`；`v4` 条目内含 `price` 与 `priceDate`（美股多为 **2026-12-18**，COP 为 2026-12-21，A 股为 **2026-12-21**；快照 `as_of` 为 2026-12-21）。两种方法使用同一报价日。
- **财报范围**：美股 = 截至 **2026-12-24** 已提交的最新 10-K 与最新 10-Q（SEC submissions API，accession 与日期如下），加上快照的最近三个年度与 TTM。
- **A 股**：快照年度（2023-12、2024-12、2025-12）与 TTM（2026-09-30），来源为快照 `eps_source` 所记东方财富接口；本轮**未抓取中文原始公告**，两种方法同样只使用这些已冻结范围。
- 开跑后发现的新证据统一留到复盘，不中途换源。

### 4.1 美股最新 10-K / 10-Q（截至 2026-12-24）

| 代码 | 最新 10-K（报告期，提交日，accession） | 最新 10-Q（报告期，提交日，accession） |
| --- | --- | --- |
| DVN | 2025-12-31，2026-02-18，0001193125-26-056485 | 2026-09-30，2026-11-06，0001193125-26-451216 |
| COP | 2025-12-31，2026-02-17，0001163165-26-000009 | 2026-09-30，2026-11-05，0001163165-26-000045 |
| AMD | 2025-12-27，2026-02-04，0000002488-26-000018 | 2026-09-26，2026-11-04，0000002488-26-000191 |
| QCOM | 2026-09-27，2026-11-04，0000804328-26-000128 | 2026-06-28，2026-07-29，0000804328-26-000086 |
| JPM | 2025-12-31，2026-02-13，0001628280-26-008131 | 2026-09-30，2026-11-03，0001628280-26-069523 |
| SNOW | 2026-01-31，2026-03-20，0001640147-26-000008 | 2026-10-31，2026-12-04，0001640147-26-000051 |
| ADBE | 2025-11-28，2026-01-15，0000796343-26-000003 | 2026-08-28，2026-09-22，0000796343-26-000156 |
| COST | 2026-08-30，2026-10-07，0000909832-26-000093 | 2026-11-22，2026-12-16，0000909832-26-000185 |
| V | 2026-09-30，2026-11-05，0001403161-26-000134 | 2026-06-30，2026-07-29，0001403161-26-000104 |
| FCNCA | 2025-12-31，2026-02-24，0000798941-26-000015 | 2026-09-30，2026-11-06，0000798941-26-000044 |

URL 在冻结证据 `stocks[].latestFilings` 中。

## 5. 练习例（不计入正式结果；随正式对照一并暂停）

原计划在正式对照前用 **EOG** 做一只练习，校准 10 分钟计时与记录格式（规则 §3 的 EOG 示例：市价 141.44、中点 146.91、区间 106.95–222.28；**5.47 美元为中点与市价之差**；当前动作「需先补证据」；维持性资本开支与油价临界点留空）。**正式对照已暂停，本练习同样不开展**；EOG 不在 12 只名单内，记录仅作可选练习素材保留。

## 6. 边界

- 准备材料，不是正式试验或验证；不证明估值精度。正式对照已暂停：样本来自项目覆盖示例、未经用户确认为真实自选，且两侧估值状态分布不同，结果难以归因给工具。
- 不改公开估值、policy、信号；不恢复自动筛选；公开主张维持 `research-preview`。
- 未读取未来结果；付费数据暂缓；金融线维持维护。
