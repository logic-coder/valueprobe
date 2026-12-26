# Global residual-income：现金与 data-lineage 缺口（2026-12-26）

状态：**只读可行性审计**。它检查新 global residual-income 预注册所用的 95 行 snapshot 是否携带 outcome 需要的现金字段；不改门槛、不改协议、不读 outcome。结果说明**当前 snapshot 的现金字段无法支持这么宽的金融样本**；必须补数据源或把结论停在 exploratory。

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

## Per-share derived candidate（还未写入 snapshot）

`scripts/research/v4-residual-income-cash-per-share.mjs` 将现金流和冻结股本合成 `docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json`（**round-19修订** SHA-256 `3a3650f4…`，status `derived-candidate-not-written-to-snapshot`）：

- `rawOCF/share = OCF / latest-pit shareCapital × perShareToQuoteFx`；`rawCapex/share = abs(capex) / shareCapital × perShareToQuoteFx`；`operatingCashFlowPerShare=round4(rawOCF)`、`capexPerShare=round4(rawCapex)`，但 **FCF 独立按 `round4(rawOCF − rawCapex)` 从舍入前的分子一次取整**，不得用已显示的四位小数相减回推（49/210 行会差 0.0001）。FX 用 `unitBasis.perShareToQuoteFx`：A股为1，8家HK候选为1.1688（例如00939的 CNY 数值转 HKD）。**round-19 来源切换：全部21个非US候选统一用同一发行人的 A 股合并现金流量表**（13个A股直接用自己，8个HK经冻结 `v4.crossListing` 的 issuerKey 找A股同发行人）；HK 原始报告的 `购建固定资产` 仅作验证比较，不再混入派生序列。
- 对 **21/30** 个已有完整2016–2025现金流+股本的候选信号，得到10年×21 = **210个年度行**，全部 finite。例：SHSE:600036 FY2025 OCF/share 17.9008 CNY、capex/share 1.1158、**FCF/share 16.7849**；HKSE:00939 FY2025 OCF/share 9.3881 HKD、capex/share 0.1053、FCF/share 9.2828；HKSE:01398 2025为 OCF/share 6.1998 HKD、capex 0.1254、FCF6.0744（用SHSE:601398的A股报表×1.1688，不是HK报表的值）。
- **来源选择的依据**：原始HK `购建固定资产` 对 HKSE:01398 / SHSE:601398 的 capex 比率为1.064–2.153倍，对 HKSE:03328 / SHSE:601328为0.887–0.978倍（全年）；HKSE:02318 缺2016–20，HKSE:02628 缺2017/18/20/23–25；已有重叠年的比较见 `hkRawComparisons`。现全部8家HK统一用同发行人A股报表的 `CONSTRUCT_LONG_ASSET`（13家A中8家也是这些HK的同发行人），不再混用两种capex定义；raw HK对比仍留在 `capexComparabilityWarnings` 只作审计。该来源选择仍待独立复核；若只用H-source则只有19。
- 仍有 **9/30** 候选信号没有 derived cash series（全部为US），因此至少还要 **2** 个才能达到30信号需要23个 resolved 的门槛。

### US SEC companyfacts 补查（未计入21）

对9家美国候选按 CIK 重新扫描 SEC companyfacts：只有 **NYSE:WAL** 匹配到 capex 类似概念 `PaymentsForProceedsFromProductiveAssets`（USD）；其余8家无匹配的年度 cash capex 概念。NYSE:ALLY 只出现 `CapitalExpendituresIncurredButNotYetPaid`（最新值0），不是所需现金支出，不能当 capex。

WAL 进一步推导（**provisional，不计入21**）：`docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json`（SHA-256 `0f143ae0…`，status `provisional-not-counted-not-installed`，`countedInProtocolGradeCoverage=false`）从 SEC companyfacts 的 **first-filed annual 10-K** facts 取2016–2025全10年：OCF 用 `NetCashProvidedByUsedInOperatingActivities`，capex 用 `PaymentsForProceedsFromProductiveAssets`（同一 filing、选每个FY最早 filed 的值；2018取11.313m而不是后年重述的1.9m；横跨10年）。最新 pre-decision `EntityCommonStockSharesOutstanding`=107,550,076（end 2026-10-26, filed 2026-10-30）同时作为固定入场股本：FY2025 得 OCF/share **−24.9084**、capex/share **1.0628**、FCF/share **−25.9712**。此前本页草稿把 snapshot 的加权 OCF/share −24.4648 与固定股本 capex 混用，已废弃；现用总 OCF ÷ 固定 entryShares。

**为什么不计入21→22**：SEC 描述该 tag 为 “net cash outflow or inflow from purchases, sales and disposals of property, plant and equipment and other productive assets, including intangibles”，可能已扣除处置收入，是**净**口径，不等同 A/H 的 gross `CONSTRUCT_LONG_ASSET` / `购建固定资产`。已查 FY2025 10-K 原文（accession 0001628280-26-010336，p84）投资活动表：**“Purchase of premises, equipment, and other assets, net (114.3) (83.8) (114.3)”**，确认 line item 明确为 net；全文搜索未见可还原 gross 的出售对价。故仍为 provisional 额外第22个，不改 `21/30` 的 counted 派生计数（即使算上也只到22，离23仍差1）。


### 其余美国候选的替代源再查（round20）

- `yfinance 1.2.0`：对 AGNC、ALLY、SYF 抽查 `Ticker.cashflow` 均返回空表（0×0），环境内不能作为 capex 来源；未据此推断其余公司的可用性。
- akshare `stock_financial_us_report_em(stock, symbol='现金流量表', indicator='年报')` 对全部9个美国候选返回年度表，但 capex-like `购建无形资产及其他资产`（部分还有 `购买固定资产`）的值只到 **2019**，2020–2025没有这些行的值；没有一家能补出完整2016–2025。除 WAL 已有 SEC `PaymentsForProceedsFromProductiveAssets`（net口径、未计入）外，没有新增可用美国序列。
- 结论不变：当前可得来源不能补齐最后2个；counted派生覆盖仍21/30。


### ALLY：operating-lease capex 的 provisional 扩展（仍不计入21）

从 SEC companyfacts 找到 **NYSE:ALLY** 可构建2016–2025十年 first-filed 现金序列：OCF=`NetCashProvidedByUsedInOperatingActivities`，capex 2017–2025=`PaymentsToAcquireLeaseReceivables`（XBRL 描述是购入融资租赁应收款；FY2025 10-K investing 行的原文是 **Purchases of operating lease assets (4,275) / (3,460) / (2,759)**，对应2025/24/23，值为 USD m）。FY2016 的 capex 在 companyfacts 缺失，从 FY2016 原始10-K（accession0000040729-17-000067） investing 行恢复 **Purchases of operating lease assets 3,274**。最新 pre-decision DEI 股本300,017,687（2026-10-29，filed11-02，10-Q）固定使用；USD→USD，无FX换算。

`docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json`（SHA `227282c2…`）给出10年行：FY2016 OCF/share15.2224、capex/share10.9127、FCF4.3097；FY2025 12.4293 /14.2492 /−1.8199。状态仍 `provisional-not-counted-not-installed`。

**定义问题**：这是“购建经营租赁车辆” capex（长期经营资产），不是 generic PP&E `PaymentsToAcquirePropertyPlantAndEquipment`；列为 financial-specific capex definition extension，须独立评审并若接受要先在 outcome 前写进 protocol amendment。WAL 的 net productive-assets 口径同样只是 provisional。新增 umbrella `docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json`：**当前 counted21，2个 provisionals 都不计入；若两个都被接受则23/30（达到23只是 derived-series count，不是 outcome/validation）**。

## 文件

- 生成器：`scripts/research/v4-residual-income-cash-gap.mjs`
- 摘要：`docs/evidence/v4-residual-income-cash-gap-2026-12-26.json`
- 预注册 ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`
- 相关协议：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`
- 获取/覆盖审计：`scripts/research/v4-residual-income-cash-source-fetch.py`、`scripts/research/v4-residual-income-cash-source-coverage.mjs`、`docs/evidence/v4-residual-income-cash-source-coverage-2026-12-26.json`
- 股数证据：`scripts/research/v4-residual-income-akshare-share-capital-fetch.py`、`scripts/research/v4-residual-income-share-capital-coverage.mjs`、`docs/evidence/v4-residual-income-share-capital-coverage-2026-12-26.json`
- per-share 派生候选：`scripts/research/v4-residual-income-cash-per-share.mjs`、`docs/evidence/v4-residual-income-cash-per-share-2026-12-26.json`
- ALLY provisional evidence：`scripts/research/v4-evidence/v4-residual-income-ally-sec-first-filed-cashfacts-2026-12-26.json`、`scripts/research/v4-residual-income-ally-cash-provisional.mjs`、`docs/evidence/v4-residual-income-ally-cash-provisional-2026-12-26.json`
- extensions summary：`scripts/research/v4-residual-income-cash-extensions.mjs`、`docs/evidence/v4-residual-income-cash-extensions-summary-2026-12-26.json`
- WAL provisional（未计入21）：`scripts/research/v4-residual-income-wal-cash-provisional.mjs`、`scripts/research/v4-evidence/v4-residual-income-wal-sec-first-filed-cashfacts-2026-12-26.json`（SHA `dcf0d9b4…`）、`docs/evidence/v4-residual-income-wal-cash-provisional-2026-12-26.json`（SHA `0f143ae0…`）

复跑：`npm run research:v4:residual-income-cash-gap:check`；`npm run research:v4:residual-income-cash-source-coverage:check`；对应 unit tests。
