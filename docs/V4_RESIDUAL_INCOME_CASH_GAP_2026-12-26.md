# Global residual-income：现金与 data-lineage 缺口（2026-12-26）

状态：**只读可行性审计**。它检查新 global residual-income 预注册所用的 95 行 snapshot 是否携带 outcome 需要的现金字段；不改门槛、不读 outcome。结果说明**原始 snapshot 的现金字段无法支持这么宽的金融样本**。后续现金数据改进和独立评审的最终状态见下方 per-share 块：**counted derived series 22/30，仍距23 required resolved outcomes 差1；未读 outcome、未写 snapshot、未 validated**。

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

## Per-share derived candidate — final after capex-extension review

当前状态：**counted derived series 22/30；still one short of 23 required resolved outcomes；outcomeResolved=0；gatePassed=false；未写 snapshot；publicClaim=research-preview。** main evidence SHA-256 `6e0aa35f8172bf6ae970104a68face040ca15879a6a03c2a0e5513c1638e1f68`；protocol SHA `feee0c6d…`（amendment2 `2026-12-26T05:32:41.000Z`, outcomeReadAt null）。

- 基础21个非US候选全部统一用同一发行人的 A 股合并现金流量表的 gross `CONSTRUCT_LONG_ASSET` 与 OCF；13个A股直接用自己，8个HK经冻结 `v4.crossListing` issuerKey 找同一发行人A股。HK 原始报告的 `购建固定资产` 只作验证；raw HK comparison显示 HKSE:01398/SHSE:601398 capex 比率1.064–2.153、HKSE:03328/SHSE:601328 0.887–0.978，HKSE:02318/02628 缺年；这些仍在 `hkRawComparisons`/`capexComparabilityWarnings`。base21来源切换已独立复核，数值/来源无缺陷；先前 stale hash 已修正。
- **ALLY 是已接受的第22条**（protocol amendment2，review后）：capex 是 **Purchases of operating lease assets**（车辆车队，XBRL `PaymentsToAcquireLeaseReceivables`），不是 generic PP&E；这是 post-hoc、outcome-unseen 的 one-issuer financial-specific definition extension。OCF 用 `NetCashProvidedByUsedInOperatingActivities`；2019–2025 capex 用 first-filed companyfacts，FY2016 原10-K（accn0000040729-17-000067，3,274m）、FY2017 原10-K（accn0000040729-18-000035，4,052m）、FY2018 原10-K（accn0000040729-19-000010，3,709m）为 first-filed 原表，2017/18 的旧 companyfacts citation已按 review P1 修正（金额不变）。DEI 股本300,017,687（2026-10-29，filed11-02）；USD→USD fx1。FY2016 15.2224/10.9127/4.3097，FY2025 12.4293/14.2492/−1.8199（OCF/share、capex/share、FCF/share）。证据 SHA `b3cf82e7…`，status `accepted-into-main-derived-evidence-after-protocol-amendment`。
- **WAL 被独立评审拒绝计入 primary**：其唯一 capex-like 值是 `PaymentsForProceedsFromProductiveAssets`，FY2025 10-K p84 原表写“Purchase of premises, equipment, and other assets, net”，是 net-of-proceeds，使用它会把 `cfo−capex` 变成 `cfo−purchases+disposal proceeds`，与 gross capex不一致。WAL保持 `sensitivity-only-rejected-from-primary-capex-count`，counted=false；status已改，不能当第23条。证据 SHA `76bc374e…`。它仅可作 net productive-asset reinvestment sensitivity。
- 其他 US 候选未找到完整2016–25合规 capex：SEC companyfacts、akshare US（capex-like仅到2019）、yfinance（抽查空表）均失败；剩余 `candidateSignalsWithoutDerivedCashSeries=8`。因此 **counted21 base + ALLY = 22/30，minimumMoreResolvedNeeded=1**；离要求的23还差1，且23是 outcome-resolved 数，不是 derived series 数。
- **舍入**：`operatingCashFlowPerShare=round4(rawOCF)`、`capexPerShare=round4(rawCapex)`，FCF 按 `round4(rawOCF−rawCapex)` 从未舍入分子一次取整；220行中有51行与“相减已显示的4位小数”相差0.0001。FX 用 `unitBasis.perShareToQuoteFx`：A股1，8家HK1.1688。
- 当前overall aggregate: `candidateSignalsWithComplete2016to2025Cash=22`, `symbolRows=22`, `fiscalYearRows=220`, `candidateSignals=30`, `requiredResolvedFor30SignalCohort=23`, `candidateSignalsWithoutDerivedCashSeries=8`, `minimumMoreResolvedNeeded=1`, `baseTwentyOneCount=21`, `acceptedDefinitionExtensionCount=1`。**此 amendment 不改 thresholds、30-signal membership、discount-rate binding、timing、missing-outcome rule、confirmatory=false 或 inference class；2016–2025只作 source-depth audit，不是 outcome window，未读 outcome。**


### Round-21 剩余 US 候选的 capex 再查（无新增 counted）

独立复核 PASS 后，对仍未计入的7个非WAL US候选（AGNC、ARCC、JXN、LNC、NLY、RNR、SYF）的 FY2025 10-K 原文再做关键词与投资活动行检查：未找到可量化、可引用为 annual capex 的金额；出现的是办公室设备说明、资本化软件摊销的叙述、对子公司的 capital investment 等，均不是现金 capex。ARCC Item 2 虽称“we do not own any real estate or other physical properties materially important to our operation”并租办公室，但这**不是**明确的 capex=0 披露；依评审标准不把 absence of a line 当 zero，不填0。stockanalysis S&P 数据对这几家也没有有值的 capex 字段（ALLY 是唯一有值的候选）。故没有新增 counted series；仍 **22/30，minimumMoreResolvedNeeded=1**。


### Round-22 SYF intangible additions lead（被独立评审拒绝）

新发现 NYSE:SYF 的 `us-gaap:FinitelivedIntangibleAssetsAcquired1` 有2016–2025首报年度10-K值（USD m: 185,242,632,436,217,437,489,392,363,765）；但 FY2025 10-K Note7（印刷p134）原文是 “we recorded additions to intangible assets of $765 million, primarily related to capitalized software expenditures and intangible assets of $103 million related to the Versatile Credit acquisition”。它是 notes 的 accrual intangible additions，不是 cash-flow statement 的现金流出；至少103m来自收购的无形资产，且资本化软件部分没有单独可辩护金额；现金流只有 acquisitions net of cash161m 与  其他投资 activities852m，没有 capex 行。把它当 capex 会是 cfo − noncash mixed additions，不满足 cfo−capex。独立 capex-extension-reviewer 建议不 pursue、不建 provisional、不要作为第23条；继续计22。若未来有 issuer-disclosed actual cash paid for capitalized software (and any purchased intangibles) 2016–2025，才可在新 pre-outcome protocol amendment 下 reconsider。

## 文件

- 生成器：`scripts/research/v4-residual-income-cash-gap.mjs`
- 摘要：`docs/evidence/v4-residual-income-cash-gap-2026-12-26.json`
- 预注册 ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`
- 相关协议：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`（amended SHA `feee0c6d…`，含 outcome.capexMapping；amendment2 2026-12-26T05:32:41Z）
- 获取/覆盖审计：`scripts/research/v4-residual-income-cash-source-fetch.py`、`scripts/research/v4-residual-income-cash-source-coverage.mjs`、`docs/evidence/v4-residual-income-cash-source-coverage-2026-12-26.json`
- 股数证据：`scripts/research/v4-residual-income-akshare-share-capital-fetch.py`、`scripts/research/v4-residual-income-share-capital-coverage.mjs`、`docs/evidence/v4-residual-income-share-capital-coverage-2026-12-26.json`
- per-share 派生候选：`scripts/research/v4-residual-income-cash-per-share.mjs`、`docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json`（SHA `6e0aa35f…`，22 series/220 rows）
- ALLY accepted extension evidence：`scripts/research/v4-evidence/v4-residual-income-ally-sec-first-filed-cashfacts-2026-12-26.json`（SHA `e03848de…`）、`scripts/research/v4-residual-income-ally-cash-provisional.mjs`、`docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json`（SHA `b3cf82e7…`）
- extensions summary：`scripts/research/v4-residual-income-cash-extensions.mjs`、`docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json`（SHA `0d13c75f…`）
- WAL sensitivity-only（rejected）：`scripts/research/v4-residual-income-wal-cash-provisional.mjs`、`scripts/research/v4-evidence/v4-residual-income-wal-sec-first-filed-cashfacts-2026-12-26.json`（SHA `dcf0d9b4…`）、`docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json`（SHA `76bc374e…`）

复跑：`npm run research:v4:residual-income-cash-gap:check`；`npm run research:v4:residual-income-cash-source-coverage:check`；对应 unit tests。
