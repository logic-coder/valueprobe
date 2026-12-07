# v4 发布记录

2026-12-07，项目所有者批准一次例外，将本批 v4 上线为公开 GitHub Pages 的默认口径。实际部署状态以对应的 Pages 工作流为准。

v4 沿用 v3 的冻结对照，并在非金融路径加入基于财报现金的上调及分级。公开发布的现金上调规则仍缺少足以证明长期准确性改善的验证。

## 本批发布例外

- 例外仅适用于仓库所有者批准的一个 `main` 提交。工作流核对操作者和提交 SHA。本批继续通过单测、冻结回放、数据批次血缘、生产构建、静态和上传前浏览器检查后才部署。完成后清除临时批准，后续提交继续按原发布门禁核验。
- 研究协议登记的是 `symmetricBlend`，实际计算使用 `cash-upside-only`。原始报告保留 `blocked`，独立批准字段保留 `false`。正式晋级需要对实际候选完成独立长期验证。
- 实际候选的回顾性诊断中，v3 可比 33/36，v4 可比 9/36，退化 66.67 个百分点。已判定正信号为 3 条，门槛为 7；可用配对为 6 条，门槛为 20。配对和子群也没有足够证据支持晋级。 [候选诊断](../scripts/research/v4-evidence/published-candidate-replay-2016.json)

## 相对于 v3 的改动

- **内层 v3 冻结。** `policyValue()` 与 `POLICY_V1` 保留原计算公式和哈希 `5c2a3859…`，继续给历史回放、预测检验和诊断做基线。v4 对当前快照的模型路由使用截至该快照日期的已核实行业证据，v3 工件保留原数据和结果。
- **金融机构路由补证。** 以美联储 2026 年压力测试名单确认纳入机构，并核对证券代码与 SEC 申报主体 CIK。15 条快照获得该证据，其中 12 条从普通公司模型改为剩余收益，另 3 条补齐既有剩余收益模型的行业依据。名单公布前的回放维持同期可取得的信息。 [美联储名单](https://www.federalreserve.gov/publications/2026-stress-test-scenarios.htm)
- **现金上调。** 只对非金融有值记录；最近三个财年的每股自由现金流必须连续且都为正，最新 EPS 期末须与第三个现金期末一致。相邻期末须相距 350–378 天，只有月精度时允许相距 11–13 个月。现金中位数领先内层盈利基数超过 10% 时，把折现基数改为盈利 + 2/3 差额。其余情况保留盈利基数。
- **双模型与区间取并。** 同时算只用盈利基数的诊断值；对称差距超过 50% 标 `MODEL_DISAGREEMENT`。区间取四个折现/增速情景在“上调基数”与“盈利基数”两条路径上的有效极值，再与 v3 区间并集；`mid` 仍等于公开值并落在区间内。
- **可比性分级。** 值/价低于 0.1、缺现金、路由证据不足、双模型差距过大或极小价基，分别进入 `scenario` / `non-comparable`；只有 `comparable` 允许点估计标记并参与对比页“最佳”。个股页、自选、对比共用这一份分级。
- **可比性在页面中的含义。** 个股页、自选和对比保留情景金额和标识。情景值与不可点估记录省略默认安全边际、反推增速及按该报价着色的敏感性，排到可比记录之后。用户主动调整假设时，试算可以按当前报价计算安全边际，公式和工件内的研究数据照常可复算。
- **披露字段。** 工件新增 `comparability`、`pointEstimateAllowed`、`crossModelGapPct`、`baseKind`、`cash` 与 `terminalShare`；v4 原因码 `V4_INPUT_MISSING` / `V4_NO_POSITIVE_VALUE`，警告 `CASH_UNAVAILABLE` / `ROUTE_UNVERIFIED` / `MODEL_DISAGREEMENT` / `TINY_PRICED_BASE`。

## 实际发布候选的十年回放

上线评估以 `publishedValue()` 的单向现金上调规则为准。本页后文的 `symmetricBlend` 留出结果对应此前的研究候选。`npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check` 使用同一封存的同期输入和十年结果，直接调用页面发布函数。

36 家回放中，两版均给出 35 个估值。按各自页面的点估计使用条件，v3 有 33 家可与入场报价直接比较、10 个正安全边际信号，v4 有 9 家可直接比较、4 个正信号。24 家失去直接比较资格，其中 17 家触发现金不足、8 家触发路由未核实、3 家触发模型分歧、1 家触发极小价基，原因可以重叠。

加 `--current-inputs` 使用当前 EDGAR 适配器重新提取同一批入场前事实，v4 出值为 34 家，可直接比较 9 家。Kellogg 和 Textron 的年报确认跨公历年的周制财年仍连续。校验改按期末间隔后，两家恢复了现金核对，回放的可比记录由 8 增至 9。剩余现金缺口集中在现金与 EPS 期末错开。 [Kellogg 财年说明](https://www.sec.gov/Archives/edgar/data/55067/000162828016011639/R26.htm) · [Textron 年报](https://www.sec.gov/Archives/edgar/data/217346/000110465915013784/a14-26298_110k.htm)

实际发布候选的诊断分别复核入场时已知股份和后来公布的现金流。经营现金和资本开支须出自同一申报及同一期间。PayPal 和 Teradata 有足够的结果证据，西部数据在窗口内分拆闪迪，原股东取得的股份需补齐归属后才可判断。封存面板及旧研究评分保留。修正后 18 家有可判定结果，配对由 5 增至 6，候选仍只有 3 个可判定正信号。即使补齐这批所有结果，现有比价资格最多也只有 9 组配对和 4 个可判定正信号，低于门槛 20 和 7。 [PayPal 2015 年报](https://www.sec.gov/Archives/edgar/data/1633917/000163391716000113/pypl201510-k.htm) · [西部数据分拆公告](https://www.sec.gov/Archives/edgar/data/106040/000119312525033383/d847507d8k.htm)

这个面板已经用于此前研究，本次回放用于定位覆盖和输入问题。GitHub Pages 部署在上传前核对实际候选、政策哈希、十年结果与独立批准。当前发布判断为 **NO-GO**。

新增的 Russell 1000 核验保留了 1,031 条原始证券记录。按既往研究名册、原 CIK 和有证据的公司行动，644 条对应已研究或关联发行人。213 条有唯一历史 CIK，并在两个申报日找到相同历史代码和匹配的普通股类别。其余 174 条保留原因。此阶段仅锁定同期身份线索，交易所、入场日的证券连续性和收盘价需要进一步核对，未开启这批公司的事后结果。 [SEC Form 3/4/5 公开数据](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [身份核验工件](../scripts/research/v4-evidence/spdr-russell-1000-identity-leads-2015.json)

准备原始 2015 Q3 Form 3/4/5 ZIP 和已锁定的 2015 SEC FSDS Parquet 后，可用 `python scripts/research/v4-fsds-intake.py --russell-identities <ZIP 路径> --check` 离线重算。

用锁定身份的 213 条线索核对 9 月 30 日和 12 月 31 日两天的未复权收盘价。160 条在两天均与基金持仓隐含价相符，53 条保留价格差异或缺值原因。比对结果只用于核验价格，缺值证券仍留在母集。可用 `python scripts/research/v4-russell-market-intake.py <WIKI ZIP 路径> --check` 离线复算。 [报价核验工件](../scripts/research/v4-evidence/spdr-russell-1000-close-leads-2015.json) · [历史报价存档](https://www.kaggle.com/datasets/marketneutral/quandl-wiki-prices-us-equites)

同期原始年报封面确认了 185 家的普通股类别和登记交易所，其中 141 家同时通过两日未复权报价核对。另有 12 家待核对交易所或类别，16 家缺少可用封面或登记表。证券从持仓日到入场日的连续性还需核对。可用 `python scripts/research/v4-exchange-cover-intake.py --russell-covers <封面缓存路径> --check` 重算。 [登记核验工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-covers-2015.json)

213 家均找到入场日前的 EDGAR 财报。用同期申报索引对齐了 1,367,305 项 XBRL 事实，3,308 项因无法对齐而剔除。可用 `python scripts/research/v4-companyfacts-intake.py --russell` 提取，再加 `--check` 重算。该入口严格使用 2015-12-31 之前提交的申报，暂存的完整工件不进入页面。

初步入场试算使用前一交易日的美国十年期国债收益率 2.31%。v3 有 121 个估值和 99 个可直接比价，`cash-upside-only` 有 120 个估值和 25 个可直接比价。74 条失去比价资格，48 条涉及现金证据、32 条涉及模型路由，原因可重叠。按现有证券与报价证据，最多有 25 条可组成长期配对、8 条候选正信号可检验。实际可判定数量取决于证券连续性与后续股东权益证据。 [美国财政部历史收益率](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve&field_tdr_date_value=2015)

按入场时可得的证据重估后，排除由现行同代码发行人贡献的一条分类依据，v4 可比数从 25 降至 24。213 家中有 202 家的行业代码可与同期申报核对。试算进一步要求同一份年报提供经营收入、存款或保险准备金证据，清除 18 条路由警告，候选可比数达到 39，与 v3 共同可比的有 37 条，候选正信号为 12 条。当前仍有 60 条比价覆盖差距，十年结果尚未评分。可用 `python scripts/research/v4-entry-sic-evidence.py --russell --check` 核对行业代码，再用 `npx vite-node --script scripts/research/v4-russell-entry-routing.mjs` 重算试验。 [同期行业代码工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-sic-2015.json) · [SEC 行业代码表](https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list)

持仓日之后、入场日之前的原始 SEC 持股申报中，162 家有两个不同申报日支持同一证券代码，并有普通股类别证据。113 家同时具备上市登记和两日报价证据。51 家保留单一证据或缺项状态。后续仍需检查持仓日到入场日间的公司行动及每股基准。可用 `python scripts/research/v4-insider-symbol-intake.py --russell --check` 从原始文件缓存重算。 [证券代码与股类佐证](../scripts/research/v4-evidence/spdr-russell-1000-post-roster-ownership-2015.json)

在该区间扫描的 768 份报告中，有 48 份列为公司行动线索。原始公告确认两家普通股在入场前终止，转板的一家按入场日交易所读取，另两家 Form 25 只涉及其他证券。拆股的一家在财报每股口径核对完成前暂停算安全边际。样本记录保留，剩余公告仍待核实。应用这些记录后，v3 有 98 家可直接比价，当前 v4 有 24 家，加上同期行业证据的试算有 39 家。 [公司行动线索与复算工件](../scripts/research/v4-evidence/spdr-russell-1000-entry-action-index-2015.json) · [已核对原始公告](../scripts/research/v4-evidence/spdr-russell-1000-entry-action-reviews-2015.json)

本地现金敏感性试算只采用同一申报、同一期间的经营现金和资本开支。报告口径可核对后，38 家共恢复 59 个财年现金输入。在同期行业证据基础上，候选直接比价由 39 家增至 50 家，共同可比由 37 家增至 48 家，候选正信号由 12 个增至 18 个。与 v3 的覆盖差距仍为 48 家，现有短板同时涉及证据可得性及比价规则。尚无这批信号的长期误判结论。

在读取事后财务结果前，已封存 213 家名单、政策、入场估值和申报日历。核对了 1,679 份原始年报，基础规则对齐 810 份经营现金和资本开支。新核对规则要求标准资本开支标签、实际流出方向和可加总的投资现金小计，对齐数增至 885。设备出售收入、非现金购置和无法合并的局部支出保留原状态。根据确切财报期间和加权股数复核后，31 家保有连续十年来源，其中 17 家同时有入场前财报封面股数和两份证券身份佐证。与增强试验共同可比的只剩 6 组，其中 2 个为正信号。分拆、收购、稀释及其他股东权益变化还未完成归属核验。 [含软件的资本开支原表](https://www.sec.gov/Archives/edgar/data/47111/000004711117000005/a2016_formx10-kq4.htm) · [另列租赁设备投入的原表](https://www.sec.gov/Archives/edgar/data/1364479/000136447917000008/herc2016form10-k.htm)

正式发布同时检验出值覆盖和直接比价覆盖。实际候选与 v3 在同一固定母集上比较，两项各允许最多 5 个百分点的退化。直接比价使用页面的点估计资格与原币报价。旧研究候选的封存指标沿用登记时的定义。

新的长期样本已锁定公开母集。2015 年 9 月底的 Russell 1000 ETF 持仓在 11 月 25 日申报，作为 12 月 31 日入场日已知的名单，共 1,031 个证券。12 月底的持仓市值表提供同股报价线索，原名与股类匹配的有 989 条，其余 42 条仍留在母集。完成同期 CIK 核验并剔除已研究的发行人及已知权益承继主体后，再锁定入选名单。原始未复权报价另行核验，缺报价的入选证券仍保留。当前尚未评分。 [母集登记](../scripts/research/v4-release-roster-registration-2015.json) · [SEC 9 月持仓](https://www.sec.gov/Archives/edgar/data/1064642/000095012315012406/b30387a1nvq.htm) · [SEC 12 月持仓](https://www.sec.gov/Archives/edgar/data/1064642/000119312516496132/d138370dncsrs.htm)

## 覆盖与分布

1119 条快照中 **907 条有值 / 212 条拒绝**。补证后 Capital One 恢复出值，First Citizens 因可持续盈利的证据不足暂缓出值。有值中 `comparable` 574 条、`scenario` 308 条、`non-comparable` 25 条，333 条无法作为点估计使用。按期末间隔校验后，9 条恢复现金核对，1 条因期末只相隔三个月移除，点估计覆盖由 558 增至 566。金融机构补证后进一步增至 574。

| 项 | 数量 / 分布 |
| --- | --- |
| 基数模型 | owner 1020、residual 99 |
| 基数类型 | normalized-cash 281、earnings-cash-agreement 288、normalized 317、persistent-step 58、median-fallback 16、midpoint 6、short-history 2 |
| 现金上调 | CASH_UNAVAILABLE 254、现金交叉核对有值 569 |
| 双模型分歧 | MODEL_DISAGREEMENT 33 |
| 路由/价基披露 | ROUTE_UNVERIFIED 45、TINY_PRICED_BASE 25 |
| 现金差 ≥25% 披露 | CASH_DIVERGENCE 184 |
| 安全边际（468 条有价有值） | 343 条为负 |
| 币种 | USD 1018、HKD 51、CNY 50 |

财年连续性修复改变了 10 条快照的数值或可比性标记。其中 Dynatrace 的 2025 年 12 月记录与 2026 年 3 月记录相隔三个月，修复后不再用于上调，估值由 25.29 降至 10.01，仍标为情景值。

## 数据、利率与发布状态

- 利率沿用 2026-11-26 快照：CNY 1.5914、USD 4.85，HKD 代理 USD；向上取整加 6 后人民币 10%、美元/港币 11%，夹在 0–50。利率未刷新，`rates.asOf` 为 2026-11-26。
- 报价日 2026-11-25，全部 1119 条超过 7 天，`STALE_PRICE` 1119。v3 引用同一报价，安全边际的分母一致；刷新报价后应重新生成，不能把旧价当当天价。
- 发布状态 `rebuilt`（`mode=intrinsic`，`scope=all`），继承真实 `upstreamCheckedAt` 2026-11-28T00:31:09.502Z，没有冒充新的上游核验。
- 跨上市 9 对仍全部有值；比亚迪 A/H 差 −53.36%，在既有 55% 临时复核上限内，2027-02-25 到期。v4 改变两侧值但未改变配对门禁。

## 验证状态

`public/research/v4-research-validation.json` 的状态为 `blocked`。当前缺少足额的十年证据和独立批准。数据审计与本地回滚演练已记录。Pages 上传前还会核对研究对象与实际发布算法，当前两者分别为 `symmetricBlend` 和 `cash-upside-only`。

一年期封存留出有 20 组配对。`symmetricBlend` 的 SMAPE 为 0.4096，v3 为 0.536，改善 12.64 个百分点，聚类 bootstrap 下界为 +0.0403。这项结果用于研究一年期现金预测。

十年安全边际检验有 17 组配对，低于 20 组门槛。三个候选正信号中有两个可判定，拒答率为 27.78%，出值覆盖率相对基线下降 25 个百分点。报告分别呈现样本不足和已经观测到的覆盖退化。样本不足会阻断完整替换。上市不足十年的公司仍可按已有财报估值，其结果按能够核实的期限记录。

协议把 `minimumResolvedSignals` 从 20 改成 7，依据是基线 v3 在面板上解出 7 条信号；但 v4 的现金上调把信号集合收窄到 3 条，所以 7 仍是候选过不去的门槛。本轮不再下调 7，改按样本量把它标成 underpowered。

## 工件与校验

| 项 | 值 |
| --- | --- |
| `POLICY_VERSION` | `v4` |
| 政策哈希 | `3ce2641df87eae71f569085a6f937a1d9e1f410df41ff64553574b480125c97a` |
| 工件 SHA-256 | `0bef27b7cdefc4ab2af124bc5ab978d45b634416cd465ba965015db2f002c464` |
| 工件生成日 | 2026-12-07 |
| 发布批次 | `e131ad292ccf400d209144ac068b45685977a8d97c21a29f9797bbb87c5218de` |
| v3 工件 | 未改动，SHA-256 `4d623094fe78d15c8b88e58279cb373729dd6bf1f9b68eeefd416fd5d9e75ea0` |

`npm run verify:data` 覆盖政策哈希、工件可重复重建、发布状态与批次、独立重算 601398 / AAPL / TSM、跨上市差距和代码字典，本轮全部通过。当前只有一条允许警告：本地重建无法证明上游核验时间，因此发布状态保留 `rebuilt` 与继承时间。

## 接口与页面

- `publishedValue()` 只返回公开工件形状；页面不直接 import `valuationV4.js`。`policyValue()` 未被替换，研究脚本继续按 v3 冻结口径跑。
- 个股页只在发布记录上显示可比性标签与现金交叉行；`scenario` / `non-comparable` 显示“情景值/不可点估”，试算按钮仍可打开本地通用 DCF。自选、对比读取同一分级，对比“最佳”只收可比且允许点估的记录。
- 历史页、方法页下载指向 `v4.json`；`v3.json` 保留可读。

## 测试与门禁

- 2026-12-07 本地 `npm run verify` 通过，覆盖 84 个测试文件、850 项单测、17 项真实公司用例、数据工件重算和 Pages 静态检查。
- 同日核对了 `verify:data -- --check-lineage`、冻结现金回放和 `npm run research:check`。本批上传以远端工作流对同一生产工件的浏览器结果为准。

## 回滚

回滚采用上一个已部署的 v3 提交 `4fea7787ca73f949cc13babdad0edf48f068bf4b` 的完整构建与数据作为基线。在回滚提交中恢复实现、快照、清单和发布批次，再核对 Pages 的版本元数据。当前生成器统一调用 v4 发布实现，单改版本号无法复现 v3。

## 位置

`src/lib/{policy,valuationV4,reasons}.js`、`src/components/DcfCalculator.vue`、`src/components/dcf/DcfResultBar.vue`、`src/store/policy.js`、`src/pages/ComparePage.vue`、`src/views/watchlistView.js`、`src/i18n/{zh-Hans,en-US}.json`、`src/i18n/legal-messages.js`、`scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`public/data/intrinsic/v4.json`、`public/data/manifest.json`、`public/data/publish.json`、`docs/{POLICY,CALCULATION,DEVIATIONS}.md`。

## 已知缺口（发布前必须保留在明面上）

1. 349 条有值记录不可点估，其中 26 条连情景都不算；头条仍会被截图传播，需要标签和文案持续存在。
2. 十年安全边际证据不足。更大的同期样本需要对实际发布规则统一复核直接比价覆盖、正信号误判、漏机会和行业差异。
3. 现金上调依赖三连正现金流，资本开支重的成长公司和现金缺失公司会被系统性排除在上调之外。
4. 折现率、终值增速和增速路径仍与 v3 相同，没有做风险溢价或衰减校准；v4 不解决“方法为什么这样折现”。
5. 报价全过期；本地构建、浏览器门禁和 v3 回滚演练已跑通，线上 GitHub Pages 与 CI 干净环境仍需在推送后复核。

这不是投资建议。
