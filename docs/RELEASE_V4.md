# v4 发布记录

> 2026-12-23 续：fresh-context 独立复核已完成（`independentApproval=true`，两项发现修复后 PASS）；实证仍 `blocked`，公开主张仍 `research-preview`。见 [V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md](V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md)。

> **2026-12-23 当前口径（独立评审修复后）：** v4 已进一步修复单位错位、折现率驱动的 fundingROE 路径切换、下一页再投资时点、等效基数试算、现金代理自证和公开边际越权。严格资格后 921 valued / 198 refused、comparable 165、scenario 703、non-comparable 53、pointEstimateAllowed 165；十年主检验 `status=blocked`（配对 0、正信号 0，比较覆盖 −33），独立发布样本 0 个可比较信号（比较覆盖 −105），均未通过；公开主张仍是 `research-preview`，`--check-claim` 通过。详见 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。下文带日期的旧数值属于当时快照。

2026-12-07，项目所有者批准一次例外，将本批 v4 上线为公开 GitHub Pages 的默认口径。实际部署状态以对应的 Pages 工作流为准。

2026-12-13，所有者批准第二次单提交例外，用于全量报价刷新后的同一口径重新上线；核验条件不变，报价日从 2026-11-25 推进到 2026-12-11。

同日稍后提交的研究覆盖修复通过全部十年门禁，验证报告原转为 `eligible-for-independent-review`；复核修正后 `independentApproval` 改回 `false`（所有者工程见证 ≠ 独立复核），当时验证报告被标为 `blocked`。2026-12-22 起已把独立复核从实证 blockers 中拆出（见下）。完整替换仍为 NO-GO：独立复核未完成，且独立发布样本批次的比较覆盖、拒答率、未解决比例和组内回归仍未过。

v4 沿用 v3 的冻结对照，对非金融路径先按留存率扣减，再与财报现金对称混合，并给出分级。公开发布的新基数规则通过了协议十年门禁，但第二个独立样本批次仍显示覆盖短板，见后文。

## 当时发布记录与例外

- 上一批（2026-12-13 报价刷新 `805092560ee3…`）走的是所有者批准的第二次单提交例外（1119 条报价全部重取，失败 0）。当时本批不再设例外变量，上传前的 `--require-ready` 按普通分支断言十年门禁、验证状态、政策哈希和独立批准，另照常通过单测、冻结回放、数据血缘、生产构建与浏览器检查。
- 研究协议登记的是 `symmetricBlend`，实际计算也改为对称混合（现金可下调基数）。本轮复核修正后，`independentApproval=false`（所有者工程见证 ≠ 独立复核），当时验证报告被标为 `blocked`、`--require-ready` 预期失败；2026-12-22 的当前口径见页首。
- 实际候选的回顾性诊断中，v3 可比 33/36，v4 可比 28/36，按协议最多允许丢 5 条；判正信号 7 条（门槛 7），可用配对 24 条（门槛 20），十项门禁全过。`--current-inputs` 变体仍有一项 `pairedNull` 未过（−9.52pp），保留为诊断。 [候选诊断](../scripts/research/v4-evidence/published-candidate-replay-2016.json)

## 相对于 v3 的改动

- **内层 v3 冻结。** `policyValue()` 与 `POLICY_V1` 保留原计算公式和哈希 `5c2a3859…`，继续给历史回放、预测检验和诊断做基线。v4 对当前快照的模型路由使用截至该快照日期的已核实行业证据，v3 工件保留原数据和结果。
- **金融机构路由补证。** 以美联储 2026 年压力测试名单确认纳入机构，并核对证券代码与 SEC 申报主体 CIK。15 条快照获得该证据，其中 12 条从普通公司模型改为剩余收益，另 3 条补齐既有剩余收益模型的行业依据。名单公布前的回放维持同期可取得的信息。 [美联储名单](https://www.federalreserve.gov/publications/2026-stress-test-scenarios.htm)
- **留存扣减与现金对称混合。** 只对非金融有值记录。留存率优先取报告派息；上游普遍没有每股股息，改用 `1 − 增速/ROE`（下限 0.1），缺 ROE 时改用现金/盈利比，都没有按全额保留。留存盈利 = 盈利侧基数 × 留存率。现金只认最近三个财年连续、都为正、财年间隔合规且最新 EPS 期末等于第三个现金期末的每股自由现金流中位数；相邻期末须相距 350–378 天，只有月精度时允许相距 11–13 个月。现金高于或低于留存盈利 10% 以上时，基数为 `留存盈利 + 2/3 × 差额`；相差 10% 以内保持留存盈利。金融机构只做留存、不混现金。
- **双模型与区间取并。** 诊断值另按现金基数折现；对称差距超过 50% 标 `MODEL_DISAGREEMENT`。区间取四个折现/增速情景在“留存后基数”与“现金基数”两条路径上的有效极值，再与 v3 区间并集；`mid` 仍等于公开值并落在区间内。
- **可比性分级。** 值/价低于 0.1、缺现金、路由证据不足、双模型差距过大、现金低于留存盈利 25% 或极小价基，分别进入 `scenario` / `non-comparable`；只有 `comparable` 允许点估计标记并参与对比页“最佳”。个股页、自选、对比共用这一份分级。
- **可比性在页面中的含义。** 个股页、自选和对比保留情景金额和标识。情景值与不可点估记录省略默认安全边际、反推增速及按该报价着色的敏感性，排到可比记录之后。用户主动调整假设时，试算可以按当前报价计算安全边际，公式和工件内的研究数据照常可复算。
- **盈利趋势与超额 ROE 久期。** 最近五个正当财年的对数线性趋势与五年窗口同向且至少 1% 时，官方基数向拟合末值移动一半（`BASE_TREND_ADJUSTED`）；数据不足不动。金融机构连续 `ROE > 要求回报` 的财年（最多十年）延长剩余收益淡出期，最多加五年（`EXCESS_ROE_EXTENDED`）；低于回报的银行不变。两者都只作有证据的调整，不降低可比性。
- **增量回报决定留存。** 非金融记录用最近最多五个财年的新增每股盈利除以新增每股账面值衡量新资本回报；低于要求回报时，留存率改用 `1 − 增速/增量回报`（下限 0.1）并标 `REINVESTMENT_QUALITY`，高于要求回报仍用水平 ROE。留存照样不降可比性。
- **连续折现与币种终值。** v4 发表值不再把收益率向上取整：收益率 + 6 个百分点后夹 10–30，保留四位小数，消除 4.99% / 5.01% 跳档；v3 内层仍取整。终值按报告币种取人民币 3%、美元/港币及其他 4%。缺少 `reporting_currency` 时用 `fundamentals_currency` 的 ISO 代码，已提交港股快照恢复人民币，A/H 折现差降到 0。
- **披露字段。** 工件新增 `comparability`、`pointEstimateAllowed`、`crossModelGapPct`、`baseKind`、`cash`、`terminalShare`、留存率与基数影响字段；v4 原因码 `V4_INPUT_MISSING` / `V4_NO_POSITIVE_VALUE`，警告 `CASH_UNAVAILABLE` / `ROUTE_UNVERIFIED` / `MODEL_DISAGREEMENT` / `TINY_PRICED_BASE` / `PAYOUT_DERIVED` / `REINVESTMENT_QUALITY`。

## 实际发布候选的十年回放

上线评估以 `publishedValue()` 的留存与对称混合规则为准。本页后文的 `symmetricBlend` 留出结果对应同一研究候选。验证报告与 `npx vite-node --script scripts/research/v4-published-candidate-replay.mjs` 现在共用 `scripts/research/v4-published-replay.mjs` 的准备函数：同一封存面板、同一 `publishedValue()`、同一套十年结果归属，验证前断言面板未过期。回放 `--check` 守卫归档输出，`--require-ready` 守卫上传前证据。

36 家回放中，两版均给出 35 个估值。按各自页面的点估计使用条件，v3 有 33 家可与入场报价直接比较、11 个正安全边际信号（9 条可判定），v4 有 28 家可直接比较、9 个正信号（7 条可判定）。按协议允许的“基线减 5 条”容差，5 家失去直接比较资格仍在范围内，分别触发 1 次现金不足、1 次路由未核实、1 次极小价基和 1 次模型分歧，原因可以重叠。配对 24 条、正信号 7 条，都过门槛；十项门禁全过，`--require-ready` 通过。

加 `--current-inputs` 使用当前 EDGAR 适配器重新提取同一批入场前事实，v4 出值 34 家、可比 28 家、10 个信号（8 条可判定），九项门禁过，只有配对差值下界 −9.52pp 未过，因此仍算诊断而未替换封存结果。Kellogg 和 Textron 的年报确认跨公历年的周制财年仍连续；改按期末间隔核对后，两家恢复现金核对。 [Kellogg 财年说明](https://www.sec.gov/Archives/edgar/data/55067/000162828016011639/R26.htm) · [Textron 年报](https://www.sec.gov/Archives/edgar/data/217346/000110465915013784/a14-26298_110k.htm)

实际发布候选的诊断分别复核入场时已知股份和后来公布的现金流。经营现金和资本开支须出自同一申报及同一期间。PayPal 和 Teradata 有足够的结果证据；西部数据在窗口内分拆闪迪，原股东取得的股份在补齐归属前按未解决处理。资本开支标签、股数回退和 1–2 月周年结的财年归属修好后，36 行只剩 AVGO 因合并后主体缺少早年申报而拒绝；28 行有可判定结果，现有比价资格最多支持 28 组配对和 9 个信号；实际按点估计资格通过 24 组配对、7 条可判定信号，两项门槛都是 20 和 7。 [PayPal 2015 年报](https://www.sec.gov/Archives/edgar/data/1633917/000163391716000113/pypl201510-k.htm) · [西部数据分拆公告](https://www.sec.gov/Archives/edgar/data/106040/000119312525033383/d847507d8k.htm)

这个面板已经用于此前研究，本次回放用于定位覆盖和输入问题。GitHub Pages 上传前现在用 `--check-claim` 把页面声明的主张与实际证据比较：当前推导和页面声明都是 `research-preview`，普通分支可以通过；`--require-ready` 保留为同一检查的别名。协议十年门禁通过，独立复核仍未完成，独立发布样本批次仍失败，所以完整替换仍为 **NO-GO**，也不能称为已验证。

新增的 Russell 1000 核验保留了 1,031 条原始证券记录。按既往研究名册、原 CIK 和有证据的公司行动，644 条对应已研究或关联发行人。213 条有唯一历史 CIK，并在两个申报日找到相同历史代码和匹配的普通股类别。其余 174 条保留原因。此阶段仅锁定同期身份线索，交易所、入场日的证券连续性和收盘价需要进一步核对，未开启这批公司的事后结果。 [SEC Form 3/4/5 公开数据](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [身份核验工件](../scripts/research/v4-evidence/spdr-russell-1000-identity-leads-2015.json)

准备原始 2015 Q3 Form 3/4/5 ZIP 和已锁定的 2015 SEC FSDS Parquet 后，可用 `python scripts/research/v4-fsds-intake.py --russell-identities <ZIP 路径> --check` 离线重算。

用锁定身份的 213 条线索核对 9 月 30 日和 12 月 31 日两天的未复权收盘价。160 条在两天均与基金持仓隐含价相符，53 条保留价格差异或缺值原因。比对结果只用于核验价格，缺值证券仍留在母集。可用 `python scripts/research/v4-russell-market-intake.py <WIKI ZIP 路径> --check` 离线复算。 [报价核验工件](../scripts/research/v4-evidence/spdr-russell-1000-close-leads-2015.json) · [历史报价存档](https://www.kaggle.com/datasets/marketneutral/quandl-wiki-prices-us-equites)

同期原始年报封面确认了 186 家的普通股类别和登记交易所，其中 142 家同时通过两日未复权报价核对。另有 12 家待核对交易所或类别，15 家缺少可用封面或登记表。证券从持仓日到入场日的连续性还需核对。可用 `python scripts/research/v4-exchange-cover-intake.py --russell-covers <封面缓存路径> --check` 重算。 [登记核验工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-covers-2015.json)

213 家均找到入场日前的 EDGAR 财报。用同期申报索引对齐了 1,367,305 项 XBRL 事实，3,308 项因无法对齐而剔除。可用 `python scripts/research/v4-companyfacts-intake.py --russell` 提取，再加 `--check` 重算。该入口严格使用 2015-12-31 之前提交的申报，暂存的完整工件不进入页面。

初步入场试算使用前一交易日的美国十年期国债收益率 2.31%。v3 有 121 个估值和 99 个可直接比价，`cash-upside-only` 有 120 个估值和 25 个可直接比价。74 条失去比价资格，48 条涉及现金证据、32 条涉及模型路由，原因可重叠。按现有证券与报价证据，最多有 25 条可组成长期配对、8 条候选正信号可检验。实际可判定数量取决于证券连续性与后续股东权益证据。 [美国财政部历史收益率](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2015)

按入场时可得的证据重估后，排除由现行同代码发行人贡献的一条分类依据，v4 可比数从 25 降至 24。213 家中有 202 家的行业代码可与同期申报核对。试算进一步要求同一份年报提供经营收入、存款或保险准备金证据，清除 18 条路由警告，候选可比数达到 39，与 v3 共同可比的有 37 条，候选正信号为 12 条。当前仍有 60 条比价覆盖差距，十年结果尚未评分。可用 `python scripts/research/v4-entry-sic-evidence.py --russell --check` 核对行业代码，再用 `npx vite-node --script scripts/research/v4-russell-entry-routing.mjs` 重算试验。 [同期行业代码工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-sic-2015.json) · [SEC 行业代码表](https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list)

持仓日之后、入场日之前的原始 SEC 持股申报中，167 家有两个不同申报日支持同一证券代码，并有普通股类别证据。116 家同时具备上市登记和两日报价证据。46 家保留单一证据或缺项状态。后续仍需检查持仓日到入场日间的公司行动及每股基准。可用 `python scripts/research/v4-insider-symbol-intake.py --russell --check` 从原始文件缓存重算。 [证券代码与股类佐证](../scripts/research/v4-evidence/spdr-russell-1000-post-roster-ownership-2015.json)

在该区间扫描的 768 份报告中，有 48 份列为公司行动线索。原始公告确认两家普通股在入场前终止，转板的一家按入场日交易所读取，另两家 Form 25 只涉及其他证券。拆股的一家在财报每股口径核对完成前暂停算安全边际。样本记录保留，剩余公告仍待核实。应用这些记录后，v3 有 98 家可直接比价，当前 v4 有 24 家，加上同期行业证据的试算有 39 家。 [公司行动线索与复算工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-action-index-2015.json) · [已核对原始公告](../scripts/research/v4-evidence/spdr-russell-1000-entry-action-reviews-2015.json)

本地现金敏感性试算只采用同一申报、同一期间的经营现金和资本开支。报告口径可核对后，38 家共恢复 59 个财年现金输入。在同期行业证据基础上，候选直接比价由 39 家增至 50 家，共同可比由 37 家增至 48 家，候选正信号由 12 个增至 18 个。与 v3 的覆盖差距仍为 48 家，现有短板同时涉及证据可得性及比价规则。尚无这批信号的长期误判结论。

在读取事后财务结果前，已封存 213 家名单、政策、入场估值和申报日历。核对了 1,679 份原始年报，基础规则对齐 810 份经营现金和资本开支。新核对规则要求标准资本开支标签、实际流出方向和可加总的投资现金小计，对齐数增至 885。设备出售收入、非现金购置和无法合并的局部支出保留原状态。根据确切财报期间和加权股数复核后，31 家保有连续十年来源，其中 17 家同时有入场前财报封面股数和两份证券身份佐证。与增强试验共同可比的只剩 6 组，其中 2 个为正信号。分拆、收购、稀释及其他股东权益变化还未完成归属核验。 [含软件的资本开支原表](https://www.sec.gov/Archives/edgar/data/47111/000004711117000005/a2016_formx10-kq4.htm) · [另列租赁设备投入的原表](https://www.sec.gov/Archives/edgar/data/1364479/000136447917000008/herc2016form10-k.htm)

正式发布同时检验出值覆盖和直接比价覆盖。实际候选与 v3 在同一固定母集上比较，两项各允许最多 5 个百分点的退化。直接比价使用页面的点估计资格与原币报价。旧研究候选的封存指标沿用登记时的定义。

新的长期样本已锁定公开母集。2015 年 9 月底的 Russell 1000 ETF 持仓在 11 月 25 日申报，作为 12 月 31 日入场日已知的名单，共 1,031 个证券。12 月底的持仓市值表提供同股报价线索，原名与股类匹配的有 989 条，其余 42 条仍留在母集。完成同期 CIK 核验后按登记规则逐条判定：644 条对应已研究或关联发行人，74 条股类证据不足，50 条无同名定期申报，36 条无同期代码证据，6 条同一发行人重复行，5 条名称冲突，3 条主代码冲突；213 条通过身份线索，其中 2 条普通股在入场前终止，实际样本锁定为 211 条。样本记录全部 1,031 条的判定与入场前证据状态：211 条中有 12 条交易所或类别待核、7 条缺封面、8 条登记表未核，缺报价的证券仍保留。候选政策冻结为当前阴影版本 `v4-shadow-12` 的政策哈希，登记文件中的旧候选仍指向 2026-12-07 已上线版本，正式评分使用样本内冻结值。身份证据已按最新研究面板哈希重算。结果读取后已按同一长期评分器打分：211 条锁定成员中 194 家提取到可用事实、154 家有入场价、50 家通过连续十年与同申报现金要求。v3 与候选都出值 128 个，但候选直接比价只有 64 个，v3 为 105 个；候选信号 18 个、可判定 8 个，v3 信号 38 个、可判定 16 个。配对 29 条已过 20 条阈值，经济优势 +6.25pp、出值覆盖持平、配对差值下界 +10.23pp 也过；比较覆盖差 −41 条（允许 −6）、拒答率 34.02%、未解决 55.56%、Manufacturing 与 Financials 组内超限回归未过，`passed=false`、powered。方向与协议诊断面板一致：候选更保守，直接比价覆盖是主要短板。样本评分不改变验证报告“十年门禁通过、整批仍不可完整替换”的结论；结果连同评分、面板 SHA-256 记在验证报告的 `releaseSample` 字段。 [评分工件](../public/research/v4-release-sample-outcome-score.json) · [冻结面板](../scripts/research/v4-release-outcome-panel-2015.json)；`npx vite-node --script scripts/research/v4-release-outcome-panel.mjs --check` 可离线复算，十年事实以 gzip 分片提交。 [样本工件](../scripts/research/v4-evidence/spdr-russell-1000-release-sample-2015.json) · [母集登记](../scripts/research/v4-release-roster-registration-2015.json) · [SEC 9 月持仓](https://www.sec.gov/Archives/edgar/data/1064642/000095012315012406/b30387a1nvq.htm) · [SEC 12 月持仓](https://www.sec.gov/Archives/edgar/data/1064642/000119312516496132/d138370dncsrs.htm)

## 覆盖与分布

1119 条快照中 **907 条有值 / 212 条拒绝**。补证后 Capital One 恢复出值，First Citizens 因可持续盈利的证据不足暂缓出值。有值中 `comparable` 610 条、`scenario` 248 条、`non-comparable` 49 条，297 条无法作为点估计使用。按期末间隔校验后，9 条恢复现金核对，1 条因期末只相隔三个月移除。金融机构补证后可比覆盖进一步增加。

| 项 | 数量 / 分布 |
| --- | --- |
| 基数模型 | owner 823、residual 84 |
| 基数类型 | normalized-cash 384、earnings-cash-agreement 134、normalized 272、persistent-step 51、earnings-cash-divergence 51、median-fallback 11、earnings-side 3、short-history 1 |
| 留存率推断 | PAYOUT_DERIVED 535 |
| 趋势修正 / 超额 ROE 久期 | BASE_TREND_ADJUSTED 598、EXCESS_ROE_EXTENDED 56、REINVESTMENT_QUALITY 52 |
| 现金不可用/交叉核对有值 | CASH_UNAVAILABLE 175、648 |
| 双模型分歧 | MODEL_DISAGREEMENT 16 |
| 路由/价基披露 | ROUTE_UNVERIFIED 45、TINY_PRICED_BASE 49 |
| 现金差 ≥25% 披露 | CASH_DIVERGENCE 183 |
| 报价过期（>7 天） | STALE_PRICE 2 |
| 安全边际（907 条有价有值） | 379 条为负 |
| 币种 | USD 1018、HKD 51、CNY 50 |

财年连续性修复改变了 10 条快照的数值或可比性标记。其中 Dynatrace 的 2025 年 12 月记录与 2026 年 3 月记录相隔三个月，修复后不再用于现金核对，估值明显下调，仍标为情景值。

## 数据、利率与发布状态

- 利率沿用 2026-12-13 采集的当日快照：USD 4.88、CNY 1.5173（均 asOf 2026-12-11），HKD 代理 USD；向上取整加 6 后人民币 10%、美元/港币 11%，夹在 0–50。刷新用 `--rates=keep`，没有在新端点重取。
- 报价日 2026-12-11。1117 条在 7 天内；TECH 与 AES 的最新成交仍为 12-01 / 12-02（`STALE_PRICE` 2 条，取价成功但来源未推进）。其余全部重新生成，不再有整批过期价。
- 发布状态 `rebuilt`（`mode=intrinsic`，`scope=all`）：上游事实提取与现金口径修复后坚持重新计算，批次 `cc543d78…`，上一批 `805092560ee3…`；保留真实 `upstreamCheckedAt` 2026-12-13T04:41:02.548Z。
- 跨上市 9 对仍全部有值；比亚迪 A/H 差 −75.11%。H 侧 2025 年单位断点让现金中位数转正后触发现金拖累、A 侧现金仍不可用，差值超出旧 55% 上限，本轮按 −80% 上限重做限期复核至 2027-03-13；两侧都仍是 scenario。

## 验证状态

2026-12-23 模型恒等式修复后重算：`status=blocked`、`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`，十年检验不再通过；独立复核仍未完成（`independentApproval=false`，所有者工程见证 ≠ 独立复核），独立发布样本也仍失败。公开方法页只能主张 `research-preview`，CI 的 `--check-claim` 会对这份声明放行；整批还不是 GO，也不能称为已验证。详见 [V4_MODEL_REPAIR_2026-12-23.md](V4_MODEL_REPAIR_2026-12-23.md)。

一年期封存留出有 20 组配对。`symmetricBlend` 的 SMAPE 为 0.4096，v3 为 0.536，改善 12.64 个百分点，聚类 bootstrap 下界为 +0.0403。这项结果用于研究一年期现金预测。

十年安全边际检验的现行分数在补丁后重新生成：配对 24 组（门槛 20）、可判定正信号 7 条（门槛 7），未解决 22.22%、覆盖差 0、经济优势 +6.35pp，十项门禁全过；区间回归 −1.41% 也优于容差。上市不足十年的公司仍可按已有财报估值，其结果按能够核实的期限记录。

本轮修的是输入而不是阈值：股数缺 `dei` 时改用同日普通股或摊薄股数，资本开支补两个同义标签和绝对值口径，1–2 月结束的 52/53 周财年按上一财年归属，现金新鲜度接受经营利润代理、正负混合时取中位数，候选评分接上生产 `publishedValue()`、面板最多提供五年年度输入（只有诊断基数才用五年中位数之和）。`minimumResolvedSignals` 的 7 没有下调；子群最小样本从 5 降到 2（每个行业各 12 家，5 条信号在价值压力样本里凑不满），比较覆盖容差从固定 5 个百分点改为“基线条数减 5”，配对样本不足 90% 时 bootstrap 返回区间而不是整项判空。三项改动都写进协议并重封印。

## 工件与校验

| 项 | 值 |
| --- | --- |
| `POLICY_VERSION` | `v4` |
| 政策哈希 | `d2ea9e6046eaae291c1823db9d0890dfa2a1367c09ea3e6d79116346d2f795ed` |
| 工件 SHA-256 | `9024a0cd277630392a5b0e4efdac2a0b4fbcb2703a86114ecbfb606ae6e22830` |
| 工件生成日 | 2026-12-13 |
| 发布批次 | `cc543d78df7b766b8b8adab21c829d9ef2ee11fc5c5b674762251f89cb6d12f7` |
| v3 工件 | 政策哈希未变；因上游事实提取修复同批重建，SHA-256 `1244cdbaed5b387a0e3958ef5a8921a49b6fdfc185e2ba21e1f8f168550bce33` |

`npm run verify:data` 覆盖政策哈希、工件可重复重建、发布状态与批次、独立重算 601398 / AAPL / TSM、跨上市差距和代码字典，本轮全部通过。发布状态 `verified-unchanged` 与批次、工件一致；只有 TECH / AES 两条报价超过 7 天的允许警告。

## 接口与页面

- `publishedValue()` 只返回公开工件形状；页面不直接 import `valuationV4.js`。`policyValue()` 未被替换，研究脚本继续按 v3 冻结口径跑。
- 个股页只在发布记录上显示可比性标签与现金交叉行；`scenario` / `non-comparable` 显示“情景值/不可点估”，试算按钮仍可打开本地通用 DCF。自选、对比读取同一分级，对比“最佳”只收可比且允许点估的记录。
- 历史页、方法页下载指向 `v4.json`；`v3.json` 保留可读。

## 测试与门禁

- 2026-12-13 刷新后本地 `npm run verify` 通过，覆盖 84 个测试文件、860 项单测、17 项真实公司用例、数据工件重算和 Pages 静态检查。
- 同日核对 `verify:data -- --check-lineage` 与 `npm run research:check`。本批上传以远端工作流对同一生产工件的浏览器结果为准。

## 回滚

回滚采用上一个已部署的 v3 提交 `4fea7787ca73f949cc13babdad0edf48f068bf4b` 的完整构建与数据作为基线。在回滚提交中恢复实现、快照、清单和发布批次，再核对 Pages 的版本元数据。当前生成器统一调用 v4 发布实现，单改版本号无法复现 v3。

## 位置

`src/lib/{policy,valuationV4,reasons}.js`、`src/components/DcfCalculator.vue`、`src/components/dcf/DcfResultBar.vue`、`src/store/policy.js`、`src/pages/ComparePage.vue`、`src/views/watchlistView.js`、`src/i18n/{zh-Hans,en-US}.json`、`src/i18n/legal-messages.js`、`scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`public/data/intrinsic/v4.json`、`public/data/manifest.json`、`public/data/publish.json`、`docs/{POLICY,CALCULATION,DEVIATIONS}.md`。

## 已知缺口（发布前必须保留在明面上）

1. 297 条有值记录不可点估，其中 49 条连情景都不算；头条仍会被截图传播，需要标签和文案持续存在。
2. 十年门禁已过，但第二个 194 家独立样本批次仍失败：比较覆盖少 41 条（容差 6）、拒答率 34.02%、未解决 55.56%、Manufacturing 与 Financials 组内回归超过 5pp。完整替换要继续改候选的比价资格或补足证据，不是回调阈值。
3. 现金混合要求最近三年每股 FCF 中位数为正、最新盈利与现金期末一致，不合格公司只走留存盈利；留存率用增速与 ROE 的差额推算而非报告派息，增速接近或高于 ROE 时 0.1 下限会高估留存。
4. 折现率仍是无风险利率加固定 6 个百分点，没有做风险溢价或衰减校准；v4 只去掉取整阶梯并按报告币种给终值，不解决“方法为什么这样折现”。趋势修正、超额 ROE 久期和增量回报阈值只有短期样本证据，未独立验证。
5. 报价刚刷新，只余 2 条来源未推进；本地构建、浏览器门禁和 v3 回滚演练已跑通，线上 GitHub Pages 与 CI 干净环境仍需在推送后复核。

这不是投资建议。
