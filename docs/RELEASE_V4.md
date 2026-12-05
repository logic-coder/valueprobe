# v4 实验发布记录

日期：2026-12-05。状态：**本地实验发布层，尚未推送，未替换线上 v3**。线上 GitHub Pages 仍是 v3；本地 `POLICY_VERSION` 已指向 v4，便于把完整链路、数据契约和回滚先走一遍。

v4 不是新估值理论，也不是对 v3 的统计验证。它只做三件事：把 v3 从“唯一发布层”降为内层基线，叠加一条有证据门槛的现金上调层，并把“这个数字能不能当点值用”做成可计算的发布分级。独立复核（`eval/V4_REPLACEMENT_REVIEW_20261128.md`）结论为完整替换 NO-GO、准备度 2.1/5；本记录按“本地预览”而非“上线”验收。

## 相对于 v3 的改动

- **内层 v3 冻结。** `policyValue()` 与 `POLICY_V1` 保留原计算公式和哈希 `5c2a3859…`，继续给历史回放、预测检验和诊断做基线。v4 对当前快照的模型路由使用截至该快照日期的已核实行业证据，v3 工件保留原数据和结果。
- **金融机构路由补证。** 以美联储 2026 年压力测试名单确认纳入机构，并核对证券代码与 SEC 申报主体 CIK。15 条快照获得该证据，其中 12 条从普通公司模型改为剩余收益，另 3 条补齐既有剩余收益模型的行业依据。名单公布前的回放维持同期可取得的信息。 [美联储名单](https://www.federalreserve.gov/publications/2026-stress-test-scenarios.htm)
- **现金上调。** 只对非金融有值记录；最近三个财年的每股自由现金流必须连续且都为正，最新 EPS 期末须与第三个现金期末一致。相邻期末须相距 350–378 天，只有月精度时允许相距 11–13 个月。现金中位数领先内层盈利基数超过 10% 时，把折现基数改为盈利 + 2/3 差额。其余情况保留盈利基数。
- **双模型与区间取并。** 同时算只用盈利基数的诊断值；对称差距超过 50% 标 `MODEL_DISAGREEMENT`。区间取四个折现/增速情景在“上调基数”与“盈利基数”两条路径上的有效极值，再与 v3 区间并集；`mid` 仍等于公开值并落在区间内。
- **可比性分级。** 值/价低于 0.1、缺现金、路由证据不足、双模型差距过大或极小价基，分别进入 `scenario` / `non-comparable`；只有 `comparable` 允许点估计标记并参与对比页“最佳”。个股页、自选、对比共用这一份分级。
- **披露字段。** 工件新增 `comparability`、`pointEstimateAllowed`、`crossModelGapPct`、`baseKind`、`cash` 与 `terminalShare`；v4 原因码 `V4_INPUT_MISSING` / `V4_NO_POSITIVE_VALUE`，警告 `CASH_UNAVAILABLE` / `ROUTE_UNVERIFIED` / `MODEL_DISAGREEMENT` / `TINY_PRICED_BASE`。

## 实际发布候选的十年回放

上线评估以 `publishedValue()` 的单向现金上调规则为准。本页后文的 `symmetricBlend` 留出结果对应此前的研究候选。`npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check` 使用同一封存的同期输入和十年结果，直接调用页面发布函数。

36 家回放中，两版均给出 35 个估值。按各自页面的点估计使用条件，v3 有 33 家可与入场报价直接比较、10 个正安全边际信号，v4 有 9 家可直接比较、4 个正信号。24 家失去直接比较资格，其中 17 家触发现金不足、8 家触发路由未核实、3 家触发模型分歧、1 家触发极小价基，原因可以重叠。

加 `--current-inputs` 使用当前 EDGAR 适配器重新提取同一批入场前事实，v4 出值为 34 家，可直接比较 9 家。Kellogg 和 Textron 的年报确认跨公历年的周制财年仍连续。校验改按期末间隔后，两家恢复了现金核对，回放的可比记录由 8 增至 9。剩余现金缺口集中在现金与 EPS 期末错开。 [Kellogg 财年说明](https://www.sec.gov/Archives/edgar/data/55067/000162828016011639/R26.htm) · [Textron 年报](https://www.sec.gov/Archives/edgar/data/217346/000110465915013784/a14-26298_110k.htm)

实际发布候选的诊断分别复核入场时已知股份和后来公布的现金流。经营现金和资本开支须出自同一申报及同一期间。PayPal 和 Teradata 有足够的结果证据，西部数据在窗口内分拆闪迪，原股东取得的股份需补齐归属后才可判断。封存面板及旧研究评分保留。修正后 18 家有可判定结果，配对由 5 增至 6，候选仍只有 3 个可判定正信号。即使补齐这批所有结果，现有比价资格最多也只有 9 组配对和 4 个可判定正信号，低于门槛 20 和 7。 [PayPal 2015 年报](https://www.sec.gov/Archives/edgar/data/1633917/000163391716000113/pypl201510-k.htm) · [西部数据分拆公告](https://www.sec.gov/Archives/edgar/data/106040/000119312525033383/d847507d8k.htm)

这个面板已经用于此前研究，本次回放用于定位覆盖和输入问题。GitHub Pages 部署在上传前核对实际候选、政策哈希、十年结果与独立批准。当前发布判断为 **NO-GO**。

新增的 Russell 1000 核验保留了 1,031 条原始证券记录。按既往研究名册、原 CIK 和有证据的公司行动，644 条对应已研究或关联发行人。213 条有唯一历史 CIK，并在两个申报日找到相同历史代码和匹配的普通股类别。其余 174 条保留原因。此阶段仅锁定同期身份线索，交易所、入场日的证券连续性和收盘价需要进一步核对，未开启这批公司的事后结果。 [SEC Form 3/4/5 公开数据](https://www.sec.gov/data-research/sec-markets-data/insider-transactions-data-sets) · [身份核验工件](../scripts/research/v4-evidence/spdr-russell-1000-identity-leads-2015.json)

准备原始 2015 Q3 Form 3/4/5 ZIP 和已锁定的 2015 SEC FSDS Parquet 后，可用 `python scripts/research/v4-fsds-intake.py --russell-identities <ZIP 路径> --check` 离线重算。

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

## 验证状态：协议未通过（blocked）

`public/research/v4-research-validation.json` 的 `status` 是 `blocked`，`finalHoldout.tenYearSafetyMargin.passed` 为 `false`。冻结 2016 面板的安全边际检验只把口径当“有信号”的 3 条进入，其中 2 条经济结果可判定，未达到修订后的 7 条；同时未解决信号比例 1/3 超过 25%，候选拒答率 27.78% 超过 25%，覆盖率相对基线下降 25 个百分点，配对样本 17 条低于 20。8 个检查里只有经济幅度（+21.43%，阈值 2%）与未错失机会回归（0）通过。

协议把 `minimumResolvedSignals` 从 20 改成 7，依据是基线 v3 在面板上解出 7 条信号；但 v4 的现金上调把信号集合收窄到 3 条，所以 7 仍是候选过不去的门槛。这个差距没有在改动协议时预见到，本轮按原样记录，不回头再降门槛。

`promotion` 的阻断项是 `V4_RESEARCH_ENGINEERING_GATE_FAILED` 和 `V4_RESEARCH_PRIMARY_MARGIN_NOT_MET`。工程三项 `zeroCriticalFindings`、`independentApproval`、`rollbackDrill` 仍为 `false`；主检验的 MAE 虽有改善（1.8628→1.6183），p90 误差和区间分数变差，保险、工业子组也有回归。独立复核结论（NO-GO、2.1/5）因此仍然成立。

## 工件与校验

| 项 | 值 |
| --- | --- |
| `POLICY_VERSION` | `v4` |
| 政策哈希 | `3ce2641df87eae71f569085a6f937a1d9e1f410df41ff64553574b480125c97a` |
| 工件 SHA-256 | `003471a723ea4c32f6db7b1611f84db8e571e9fce98ba6c9b4dd0ae8a86fc1c0` |
| 工件生成日 | 2026-12-05 |
| 发布批次 | `1b0361f26480909806b2a6371027272b976b8e4962dfe7e3508a5bec451251ca` |
| v3 工件 | 未改动，SHA-256 `4d623094fe78d15c8b88e58279cb373729dd6bf1f9b68eeefd416fd5d9e75ea0` |

`npm run verify:data` 覆盖政策哈希、工件可重复重建、发布状态与批次、独立重算 601398 / AAPL / TSM、跨上市差距和代码字典，本轮全部通过。当前只有一条允许警告：本地重建无法证明上游核验时间，因此发布状态保留 `rebuilt` 与继承时间。

## 接口与页面

- `publishedValue()` 只返回公开工件形状；页面不直接 import `valuationV4.js`。`policyValue()` 未被替换，研究脚本继续按 v3 冻结口径跑。
- 个股页只在发布记录上显示可比性标签与现金交叉行；`scenario` / `non-comparable` 显示“情景值/不可点估”，试算按钮仍可打开本地通用 DCF。自选、对比读取同一分级，对比“最佳”只收可比且允许点估的记录。
- 历史页、方法页下载指向 `v4.json`；`v3.json` 保留可读。

## 测试与门禁

- 单测 82 文件 / 821 条通过；其中新增/修订了政策哈希、代表值（AAPL baseKind、GPC、FISV、PFE）、发布映射、可比性排序和现金流基数边界。
- `npm run verify` 全链路通过：lint、821 条单测、真实公司集、`verify:data`、Pages 静态 smoke 30 项。
- 生产构建与上传门禁已在本机跑通：构建成功，`test:e2e:upload` 7/7 通过；此前 `spawn EPERM` 为瞬时故障。`dist` 已是本轮源码构建。
- 历史冻结回放 `npm run research:check` 仍只回放 v1 内核，不受 v4 影响。

## 回滚

把 `POLICY_VERSION` 改回 `v3`，恢复 `POLICY_V1_HASH` 与发布校验中的 v4 哈希，保留 `v4.json` 备查，重新生成 `v3` 工件与 publish 批次。因为 v3 工件、冻结内核和 `policyValue()` 都未改动，回滚不需要重算历史。不要删除 `v3.json`，也不要用 v4 字节覆盖它。

## 位置

`src/lib/{policy,valuationV4,reasons}.js`、`src/components/DcfCalculator.vue`、`src/components/dcf/DcfResultBar.vue`、`src/store/policy.js`、`src/pages/ComparePage.vue`、`src/views/watchlistView.js`、`src/i18n/{zh-Hans,en-US}.json`、`src/i18n/legal-messages.js`、`scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`public/data/intrinsic/v4.json`、`public/data/manifest.json`、`public/data/publish.json`、`docs/{POLICY,CALCULATION,DEVIATIONS}.md`。

## 已知缺口（发布前必须保留在明面上）

1. 349 条有值记录不可点估，其中 26 条连情景都不算；头条仍会被截图传播，需要标签和文案持续存在。
2. 安全边际检验未通过：冻结 2016 面板只有 3 条信号、2 条可判定，低于协议已下调后的 7 条；未解决比例、拒答率、覆盖率与配对样本也同时超限。协议门槛是按基线解出数下调的，没有预见候选会把信号集合收窄。
3. 现金上调依赖三连正现金流，资本开支重的成长公司和现金缺失公司会被系统性排除在上调之外。
4. 折现率、终值增速和增速路径仍与 v3 相同，没有做风险溢价或衰减校准；v4 不解决“方法为什么这样折现”。
5. 报价全过期、线上兼容性未验证；本地构建与浏览器门禁已跑通，仍需在 CI 的干净环境复核。

这不是投资建议。
