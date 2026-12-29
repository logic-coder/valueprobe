# 银行评分字段首报来源最小验证（2026-12-29）

状态：**development-only 取数验证，不是新的验证或 public claim。** 范围只有 CBSH、BNY、PB 三家，全部是已被 v4 开发消费的历史样本；没有读取被撤回注册的 FY2027–FY2029 outcome。

结论：三家的五个评分金额字段（base 年 TCE 与 2015–2019 年的普通股净利润、TCE、普通股现金股利、普通股回购、普通股现金发行）以及 2014–2019 年期末股数都已完成首报来源和换算核对。过程中发现并记录了 CBSH 首报 XBRL 股数错位、PB 旧回购合计错误；同时把每股账面改为优先使用同一日期实际在外股数。

## 1. 口径与证据结构

- 首次申报规则：对每个银行和财年，先锁定该财年最早的 10-K，再从同一 accession 的报表或附注取数；后续年报比较列、重述和修订不参与。
- 每个金额记录包含：财年、字段、是否 base/outcome、USD 值、公式、期间、申报编号，以及组成项。每个组成项包含 accession、filed、10-K 索引 URL、报表位置、行标签、XBRL 标签（如有）、报告期、报表原单位、`reportedValue`、`scaleToUSD`、USD 值和带符号的评分值。
- 转换：报表金额按 `valueUSD = reportedValue × scaleToUSD` 转成 USD。金额字段的 `valueUSD` 等于所有组成项 `scoringValue` 的合计。
- 股数：期末字段为同一日期实际在外股数；封面 `EntityCommonStockSharesOutstanding` 只作为对照，不用于期末 BVPS。每股账面用同日期 TCE / 实际股数。
- 字段标签：`netIncomeToCommon`、`tangibleCommonEquity`、`commonDividendsPaid`、`commonShareRepurchases`、`commonShareIssuance`；另核对 `commonSharesOutstandingPeriodEnd`。
- 证据：`docs/evidence/v4-bank-first-filed-scoring-provenance-2026-12-29.json`；源数据：`scripts/research/v4-evidence/v4-bank-first-filed-scoring-source-2026-12-29.json`；构建/检查：`node scripts/research/v4-bank-first-filed-provenance.mjs --write` / `--check`。

每个银行有 26 个评分金额记录（TCE 6 年，其余 4 个字段各 5 年）和 6 个期末股数记录。三家共 78 个金额记录、18 个股数记录。

## 2. 三家汇总（2014 base，2015–2019 outcome）

金额单位：百万美元。

| 银行 | base TCE | end TCE | 5y 普通股净利润 | 5y 股利 | 5y 回购 | 5y 现金发行 | 分配/期初TCE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CBSH | 2,039.038 | 2,841.445 | 1,668.277 | 477.354 | 390.463 | 1.914 | 42.4663% |
| BNY | 13,883.000 | 17,448.000 | 18,762.000 | 4,611.000 | 14,035.000 | 1,488.000 | 123.5900% |
| PB | 1,311.688 | 2,660.760 | 1,487.641 | 493.325 | 145.541 | 1.216 | 48.6129% |

- CBSH 普通股净利润使用首报 `NetIncomeLossAvailableToCommonStockholdersBasic`；TCE = 股东权益（2014 2,330.193；2019 3,134.684 等） − 优先股 144.784 − 商誉 138.921 − 无形资产净额（逐年 6.669–9.534），分别得到 2,039.038 与 2,841.445 百万美元。
- BNY TCE = `StockholdersEquity` − `PreferredStockValue` − `Goodwill` − `IntangibleAssetsNetExcludingGoodwill`；2014 为 13,883，2019 为 17,448 百万美元。现金发行每年由 `ProceedsFromIssuanceOfCommonStock` + `ProceedsFromStockOptionsExercised` 组成；五年分别为 (26+326)/(27+438)/(34+431)/(40+80)/(21+65) 百万美元。
- PB 无形资产用 `FiniteLivedIntangibleAssetsNet`；TCE = 股东权益 − 商誉 − 有限寿命无形资产；无优先股在外。普通股净利润取 `NetIncomeLoss`，因优先股为 0，等同于归母普通股净利润。
- PB 五年现金回购为首报现金流中的 2015 年无该行（0）、2016 年 51,057k、2017 年 0、2018 年 0、2019 年 94,484k，合计 **145,541k**。

## 3. 同日期实际股数和每股账面

下表股数为实际期末在外股数（不是封面股数）；CBSH 用首报资产负债表“已发行股数 − 库存股”。每股账面为同日期 TCE / 实际股数。

| 银行 | 2014 实际股数 | 2019 实际股数 | 2014 实际 BVPS | 2019 实际 BVPS | 2019 封面价口径 BVPS（仅对照） | 同口径每股增长 | 旧封面口径增长 | 差 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| CBSH | 96,463,490 | 112,349,653 | 21.137925 | 25.291088 | 25.350366 | 52.7044% | 53.0309% | −0.3265pp |
| BNY | 1,118,227,559 | 900,683,038 | 12.415183 | 19.371965 | 19.599867 | 56.0345% | 57.2581% | −1.2236pp |
| PB | 69,779,565 | 94,746,019 | 18.797595 | 28.083080 | 28.083821 | 49.3972% | 49.9438% | −0.5466pp |

- 实际数对封面数：CBSH 2014/2019 分别多 19,833/262,711 股；BNY 多 4,335,187/10,472,921 股；PB 2014 少 253,475 股、2019 多 2,500 股。封面日期与 12 月 31 日不是同一天。
- CBSH 的每股增长对比使用 2019 实际股数除以 1.05^5 = 1.2762815625（2015–2019 五次 5% 股票股利），以与 2014 年原股份口径一致；**期末 BVPS 本身不除以该因子**。
- v4 输入 `tangibleBook` 对三家的 base 实际 BVPS 分别高 11.51%、16.68%、1.26%；这是模型输入与首报期末 BVPS 的另一条口径差。
- 2014 封面/实际数、历史对照见证据中 `shareCounts` 与 `priorComparison`。先前 7 家对账报告的每股部分使用封面股数；本报告对这三家改用同日期实际股数，其余四家没有重做。

## 4. 三个重点和发现的源数据问题

**CBSH：后续年报比较列与股数**

- 所有评分字段的来源 accession 都是该财年首报，不是后来年报中的比较列。例如 2015 年现金股利 84,961k 同时出现在后来的比较列中，但证据只把 `0000022356-16-000058` 记为该年来源；后来的 accession 只作为比较样例说明。
- 首报 FY2018 10-K 资产负债表文本写“issued 111,886,450 shares”；SEC companyfacts 同一 accession 的 `CommonStockSharesIssued` 返回 **11,886,450**，少一位（因子 10）。证据使用报表文本，库存股 555,100 股，实际期末 111,331,350 股。
- FY2016–FY2019 的现金流股票计划发行行是负数（−6/−8/−10/−8 千美元，净股份结算/代扣），按正数毛额发行规则排除；只有 FY2015 的 +1,914k 计入。

**BNY：回购及现金发行**

- 2015–2019 每个年度都保留了普通股直接发行和期权行权两项现金来源；旧提取器只看 directly issued common stock 的 148m，会漏掉 1,340m 期权行权收款。合计 1,488m。
- 回购直接取 `PaymentsForRepurchaseOfCommonStock`，五年 14,035m；股利取普通股现金股利，五年 4,611m。没有用现值或行情数据反推历史。

**PB：换股并购和旧回购合计更正**

- 2019 年 11 月 1 日 LegacyTexas 并购：2019 首报权益变动表记载发行普通股 **26,228,148 股**作为非现金对价，金额约 1,797,944k（普通股 26,228k + 资本公积 1,771,716k）。它计入期末股数，不计入现金 `commonShareIssuance`（后者仍为期权行权 1,216k）。
- 2019 股数滚动：69,846,825（2018 期末）+ 26,228,148（并购） + 144,277（限制性股票净发行） − 1,473,231（回购） = 94,746,019（2019 实际期末）。
- 旧对账把 PB 的五年回购写为 247,655k，和首报现金流不符。用 FY2015–FY2019 首报逐行：0 + 51,057 + 0 + 0 + 94,484 = **145,541k**。分配率相应从 56.3979% 改为 **48.6129%**。旧证据和旧报告已同步更正，并加了追注。

## 5. 历史预检的冻结输入

现有 2026-12-28 设计预检原先把 `public/data/intrinsic/v4.json` 和逐股年度快照作为输入。要让这份历史预检可长期重建，而不是随行情/数据刷新漂移，本轮把实际使用的 41 家发行人输入、年度 EPS/每股账面序列和来源哈希冻结到：

- `scripts/research/v4-evidence/v4-bank-design-precheck-inputs-2026-12-28.json`，SHA-256 `027e35b6344a29b574bd4fc1e11968aca0e4460887edd1c8e17b127ba0d65b05`。
- 预检脚本现读取此文件，先校验文件哈希，再校验 ledger 与 historical diagnostic 的哈希；不再读取 public/data。
- 预检数值未变：噪声中位 3.8200pp、p90 9.9371pp，41 家；H3 差与基数差、失败项和 `do-not-register-new-validation` 均未变。
- 未来批次必须另存新日期的冻结输入并显式更新校验哈希；不能覆盖 2026-12-28 文件。

## 6. 是否扩展到其余四家

**暂不扩展。** 三家已经能把全部评分金额字段和期末股数回溯到首报；但过程中出现三类必须人工核对的情况：CBSH 把公司事实接口的 2018 股数错位、CBSH 发行行为负时按正数毛额处理、PB 首报完全没有 FY2015 回购行。剩余四家还没有按同一方法复核；它们属于已消费历史样本，不能替代新的独立验证。下一步先做样本盘点（见配套样本报告）；除非某个明确的历史诊断问题需要它们，否则不自动扩展。

## 7. 测试与边界

- 新测试：`tests/unit/v4-bank-first-filed-provenance.test.js`（6 tests）；既有 `v4-bank-filing-share-reconciliation.test.js` 增加 PB 更正与冻结预检断言。
- `buildProvenance` 与 `checkProvenance` 可从源 JSON 确定性地重建并比对证据。
- 证据标记 `development-only`、`confirmatory=false`、`notValidation=true`、`publicClaimEffect=none`。
- 没有把合并、重命名或已退市公司替换成收购方；没有读取 FY2027–FY2029 outcome；没有注册新的验证；没有推送或部署。

## 8. 文件

- 证据：`docs/evidence/v4-bank-first-filed-scoring-provenance-2026-12-29.json`
- 源数据：`scripts/research/v4-evidence/v4-bank-first-filed-scoring-source-2026-12-29.json`
- 构建器/检查：`scripts/research/v4-bank-first-filed-provenance.mjs`
- 预检冻结输入：`scripts/research/v4-evidence/v4-bank-design-precheck-inputs-2026-12-28.json`
- 旧对账更正：`docs/V4_BANK_FIRST_FILED_SHARE_RECONCILIATION_2026-12-28.md`、`docs/evidence/v4-bank-first-filed-share-reconciliation-2026-12-28.json`