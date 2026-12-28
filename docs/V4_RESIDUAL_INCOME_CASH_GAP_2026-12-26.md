# Global residual-income：现金与 data-lineage 缺口（2026-12-26）

状态：**只读可行性审计**。它检查新 global residual-income 预注册所用的 95 行 snapshot 是否携带 outcome 需要的现金字段；不改门槛、不读 outcome。结果说明**原始 snapshot 的现金字段无法支持这么宽的金融样本**。后续现金数据改进和独立评审的最终状态见下方 per-share 块：**counted derived series 23/30（numeric series threshold met，但 outcomeResolved=0、gatePassed=false）；未读 outcome、未写 snapshot、未 validated**。

## 数字

| 字段/人群 | 有至少一年值 |
| --- | ---: |
| 全95行：operating_cash_flow_per_share | 71 |
| 全95行：capex_per_share | 37 |
| 全95行：free_cash_flow_per_share | 35 |
| 全95行：dividends_per_share | 0 |
| 全95行：book_value_per_share | 95 |
| 30候选信号：OCF | **9**（仅 US） |
| 30候选信号：capex | **0** |
| 30候选信号：free cash flow | **0** |
| 30候选信号：book | 30 |

按交易所：HKSE 10行/8信号、SHSE 13行/12信号、SZSE 1行/1信号的 OCF 覆盖均为 **0**；NASDAQ 2个候选信号、NYSE 7个候选信号有 OCF，但 capex 和 FCF 仍为0。US residual 的 71行中有37行有 capex /35行有 FCF，但其中恰好不包括候选信号的30行中的任何一行。

## 含义

1. 预注册协议的 outcome 是十年 `CFO − capex` annually per fixed entry share（first-as-filed），并需可归属到入场股的 cash lineage。当前 snapshot：**30/30 候选信号没有 capex 或 FCF，21/30 连 OCF 都没有**；全部95行的 dividends 也是0。因此不能从现有 snapshot 生成本注册的十年 outcome；如果把缺值当0会伪造 FCF，绝不能这么做。
2. 这不是新的 gate 失败：pre-read 已通过，但 outcome construction 的实际数据缺口未被解决。先前的历史金融样本 47家中只有9 resolved/38 unresolved (主要 INPUT_MISSING/DATA_LINEAGE_MISSING) 与此一致；那只是旧样本背景，不是本轮结果。
3. 缺失的不只是 `capex` 字段；HK/A 的整个 OCF 序列也没进入 snapshot。因此下一步应新增/接入可追溯的 financial cash-flow 数据源（年度 as-filed CFO、capex、股数），然后在未读 outcome 前更新 snapshot/lineage 并重新审计；不能靠把缺失当0、用 EPS 代替现金流或删掉门禁。
4. 在该数据补齐前，新 registration 仍只是 outcome-unseen、exploratory；`confirmatory=false`，不构成 validated claim。

## akshare 年度现金流 source fetch（仍非 snapshot 补齐）

使用本机 `akshare 1.17.31` 对 **全部24家非US residual-income 发行人** 拉取并落盘年度现金流原始行（0 errors；evidence `scripts/research/v4-evidence/v4-residual-income-akshare-cashflows-2026-12-26.json`，SHA-256 `1bbaad0a…`；fetch script `scripts/research/v4-residual-income-cash-source-fetch.py`）。

- A股：`stock_cash_flow_sheet_by_report_em(symbol=SH/SZ code)`，筛 `REPORT_TYPE='年报'`，读 `NETCASH_OPERATE`、`CONSTRUCT_LONG_ASSET`；例 SHSE:600036 FY2025 为 451,457,000,000 / 28,141,000,000 元。
- HK：`stock_financial_hk_report_em(stock,symbol='现金流量表',indicator='年度')`，读 `经营业务现金净额`、`购建固定资产`；例 HKSE:00939 FY2025 为 2,101,242,000,000 / -23,564,000,000（保留原符号）。
- **2016–2025 十年同时有 OCF 与 购建固定资产 的覆盖**：24家非US中 20/24 完整；21个非US候选信号中 **19/21** 完整（SHSE 12/12、SZSE 1/1、HKSE 6/8）。相对上一节 snapshot 的 0 个候选 FCF，这证明原始表状数据有实质覆盖——**但还不是 outcome、也不是 per-share 数据**。
- 剩余不完整候选：`HKSE:02318` 缺 2016–2020；`HKSE:02628` 缺 2017、2018、2020、2023、2024、2025（均缺 `购建固定资产`，不是可随便当0）。另两家非候选 HK 也各缺一年。
- 本窗口仅是**数据源深度审计**，不是 outcome window；没有 outcome 被读。该宽口径未包含“购建无形资产及其他资产”等项目，也未做股数换算、币种/单位、as-filed 修订与公司行动归属、抽样复核或写入 snapshot。

**round-13时的H-source结论（已被 round19 的来源切换取代）：** 当时用 HK 原始报告 `购建固定资产` 显示19/30候选有完整2016–25现金数据；其后 round19 对所有HK改用同一发行人A股报表，counted coverage变为21/30（详见下节）。此处 H-source 原始覆盖仍只是数据源审计，不是 outcome。

## Share-capital step（per-share 前置，仍未做 per-share）

用 akshare `stock_balance_sheet_by_report_em` 拉取13家 A 股候选的 balance-sheet 股本（evidence `scripts/research/v4-evidence/v4-residual-income-akshare-share-capital-2026-12-26.json`，SHA-256 `f5f162c3…`）。按 `NOTICE_DATE<=2026-12-25` 取最新一期：13/13均为 `REPORT_DATE=2026-09-30`、notice 在2026-10-24..31，股本为正，0 missing。

- 13个 A 股候选直接取 `SHARE_CAPITAL`；8个 HK 候选通过冻结 ledger 的同一 `issuerKey` 与相应 A 股发行人配对（`v4.crossListing`），得到 **21/21 非US候选信号**都有股本来源（13 direct + 8 HK via A-share peer）。例：SHSE:600036 为25.22bn股；SHSE:601939与HKSE:00939同为26.16bn股。
- 6家另有独立的 `PREFERRED_SHARES`，未把它们加入普通股；`TREASURY_SHARES` 全为 null/absent，没有扣减库存股——这是仍待确认的 caveat。
- 还**没有**做 shareCapital 的 source-to-filing 交叉校验（尤其 HK 的 H-share filing 股本是否与 A 股同口径），没有做 OCF/capex ÷ shares、币种转换或写入 snapshot。故这只是 per-share 的前提进度，不是 outcome 数据。

## Per-share derived candidate — final after capex-extension reviews

当前状态：**counted derived series 23/30；numeric threshold 23 reached only for derived series, NOT 23 resolved outcomes；outcomeResolved=0；gatePassed=false；未写 snapshot；publicClaim=research-preview。** main evidence SHA-256 `536257a9…`；protocol SHA `9776e3b7…`（amendment3 `2026-12-28T01:34:17.000Z`, outcomeReadAt null）。

- 基础21个非US候选统一用同一发行人 A 股的合并现金流量表 gross `CONSTRUCT_LONG_ASSET` 与 OCF；13个A股直接用自己，8个HK经冻结 `v4.crossListing` issuerKey 找同一发行人A股。HK 原始报告的 `购建固定资产` 只作验证；`hkRawComparisons`显示 HKSE:01398/SHSE:601398 capex 比率1.064–2.153、HKSE:03328/SHSE:601328 0.887–0.978，HKSE:02318/02628 缺年；这些只是 raw comparison warnings，不在派生序列中使用HK口径。base21已复核。
- **ALLY #22**（protocol amendment2，2026-12-26T05:32:41Z）：capex 为 **Purchases of operating lease assets**（车辆车队，XBRL `PaymentsToAcquireLeaseReceivables`），one-issuer financial-specific extension，非 generic PP&E。FY2016 原10-K accn0000040729-17-000067（3,274m）、FY2017 原10-K accn0000040729-18-000035（4,052m）、FY2018 原10-K accn0000040729-19-000010（3,709m）; DEI 300,017,687（2026-10-29）; USD/USD fx1。证据 SHA `25672c8d…`；原21+ALLY=22记录保留。
- **NLY #23**（**fresh amendment3，2026-12-28T01:34:17Z，outcomeReadAt null**）：capex 为 **Payments on purchases of MSR**（`PaymentsToAcquireMortgageServicingRightsMSR`，gross cash investing outflow，direct MSR only），long-lived contractual servicing asset，one-issuer financial-specific extension，非 generic PP&E。第一手序列：OCF 2016 为原FY2016 10-K continuing-operations tag 6,855.863m、2017 6,932.239m；后续 FY2018/FY2019 10-K comparatives 将2016/17 restate 为1,580.863m/1,632.239m（ASU2016-15），本注册按 outcomeVersion 用 first-filed 且明确2016–17与later不可比。Capex first-filed values 2016 174.167m、2017 11.493m、2018 .381m、2019/2020 0、2021 473.035m、2022 1009.349m、2023 396.806m、2024 863.117m、2025 882.834m。entry shares 787,862,972（2026-10-23, filed10-28, accn0001043219-26-000083），USD/USD fx1。**direct-MSR-only排除** FY2025 `Payments on purchases of interests in MSR` 32.240m（另类资产/另行列；计入会使2025 capex/share1.1205→1.1614，FCF−0.2411→−0.2820）、FY2025 noncash Transfers28.072m、sales、以及2016 Hatteras、2018 MTGE business combination的MSR；scope明确。NLY provisional SHA `49f23783…`，evidence SHA `32c43069…`。
- **WAL被拒**（not counted）：唯一 capex-like值为 net-of-proceeds `PaymentsForProceedsFromProductiveAssets`，FY2025 10-K p84明写Purchase of premises, equipment, and other assets, net，会把 cfo−capex 变成 cfo−purchases+disposal proceeds；`sensitivity-only-rejected-from-primary-capex-count`（SHA `d15e007b…`）。
- 其余7个US候选仍无可用 issuer-disclosed gross cash capex。没有 zero-fill、租金、acquisition intangibles、MSR利息等替代。
- **舍入**：`operatingCashFlowPerShare=round4(rawOCF)`、`capexPerShare=round4(rawCapex)`，FCF 按 `round4(rawOCF−rawCapex)` 从未舍入分子一次取整；230行中有55行与“相减已显示的4位小数”相差0.0001。FX：A股1，8家HK1.1688，US1。
- final aggregate: `candidateSignalsWithComplete2016to2025Cash=23`, `symbolRows=23`, `fiscalYearRows=230`, `symbolsWithPerShareToQuoteFxNotOne=8`, `candidateSignals=30`, `requiredResolvedFor30SignalCohort=23`, `candidateSignalsWithoutDerivedCashSeries=7`, `minimumMoreResolvedNeeded=0`, `baseTwentyOneCount=21`, `acceptedDefinitionExtensionCount=2`。**23 derived series≠23 resolved outcomes；outcomeResolved=0、gatePassed=false。** amendment3 未改 thresholds、30-signal membership、discount-rate binding、timing、missing-outcome rule、confirmatory=false 或 inference class；2016–2025只作 source-depth audit，不是 outcome window，未读 outcome。

## 文件

- 生成器：`scripts/research/v4-residual-income-cash-gap.mjs`
- 摘要：`docs/evidence/v4-residual-income-cash-gap-2026-12-26.json`
- 预注册 ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`
- 相关协议：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`（amended SHA `9776e3b7…`，含 outcome.capexMapping；amendment3 2026-12-28T01:34:17Z，amendment2 2026-12-26T05:32:41Z）
- 获取/覆盖审计：`scripts/research/v4-residual-income-cash-source-fetch.py`、`scripts/research/v4-residual-income-cash-source-coverage.mjs`、`docs/evidence/v4-residual-income-cash-source-coverage-2026-12-26.json`
- 股数证据：`scripts/research/v4-residual-income-akshare-share-capital-fetch.py`、`scripts/research/v4-residual-income-share-capital-coverage.mjs`、`docs/evidence/v4-residual-income-share-capital-coverage-2026-12-26.json`
- per-share 派生候选：`scripts/research/v4-residual-income-cash-per-share.mjs`、`docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json`（SHA `536257a9…`，23 series/230 rows）
- ALLY accepted extension evidence：`scripts/research/v4-evidence/v4-residual-income-ally-sec-first-filed-cashfacts-2026-12-26.json`（SHA `e03848de…`）、`scripts/research/v4-residual-income-ally-cash-provisional.mjs`、`docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json`（SHA `25672c8d…`）
- NLY accepted extension evidence：`scripts/research/v4-evidence/v4-residual-income-nly-sec-first-filed-cashfacts-2026-12-28.json`（SHA `32c43069…`）、`scripts/research/v4-residual-income-nly-cash-provisional.mjs`、`docs/evidence/v4-residual-income-nly-cash-provisional-2026-12-28.json`（SHA `49f23783…`）
- extensions summary：`scripts/research/v4-residual-income-cash-extensions.mjs`、`docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json`（SHA `e3962380…`）
- WAL sensitivity-only（rejected）：`scripts/research/v4-residual-income-wal-cash-provisional.mjs`、`scripts/research/v4-evidence/v4-residual-income-wal-sec-first-filed-cashfacts-2026-12-26.json`（SHA `dcf0d9b4…`）、`docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json`（SHA `d15e007b…`）

复跑：`npm run research:v4:residual-income-cash-gap:check`；`npm run research:v4:residual-income-cash-source-coverage:check`；对应 unit tests。
