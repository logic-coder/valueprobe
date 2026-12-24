# V4 证据补全实施记录（2026-12-23，第一轮）

依据已同意的方案，本轮先做**盘点与可复验的基线**，不改任何政策阈值、权重或资格规则。

## 当前基线

- v4 valued 921；pointEstimateAllowed 165；非点估 756 = 703 scenario + 53 non-comparable。
- 非点估的 blocker 可叠加；只按 warning 中的 blocker 集合计数：
  - FUNDING_ROE_LEVEL_ONLY 314；PROXY_PATH 245；MODEL_DISAGREEMENT 242；CASH_PROXY_UNINDEPENDENT 154；CASH_UNAVAILABLE 119；CASH_SHORTFALL 88；TINY_PRICED_BASE 53；ROUTE_UNVERIFIED 42；CASH_BASIS_BROAD 34；GROWTH_EXCEEDS_FUNDING_ROE 22。
  - 其中**单一 blocker**：FUNDING_ROE_LEVEL_ONLY 128、CASH_UNAVAILABLE 46、PROXY_PATH 44、ROUTE_UNVERIFIED 37、MODEL_DISAGREEMENT 37、CASH_SHORTFALL 12、CASH_BASIS_BROAD 4、GROWTH_EXCEEDS_FUNDING_ROE 4、TINY_PRICED_BASE 2；共 314 条。
  - 只解决这 314 条单一 blocker 的理论点估计上限为 165+314=479。不是预测：每条仍须证据通过，剩余 442 条仍有多项 blocker。
- 发布样本：194 家中 v4 outputs=134、blocked=134；blockingReasons：MODEL_DISAGREEMENT 52、V4_RESEARCH_INPUT_MISSING 43、ROUTE_UNVERIFIED 24、V4_RESEARCH_NON_CONSECUTIVE_HISTORY 17、CASH_UNAVAILABLE 12、TINY_PRICED_BASE 7。可比较/配对数仍为 0，不能用旧样本调权重。

## 最先补哪一类

**FUNDING_ROE_LEVEL_ONLY（314 条）。** 逐条检查最近 6 个年度节点的增量 ROE 输入，失败原因：历史不足 4 行 1、年度不连续或日期不可核 21、book_value_per_share/eps_without_nri 缺失 111、账面每股权益未增长或增幅不足5% 69、EPS 未增长 63、增量 ROE 不在2–100% 49、通过0。

下一步以原始年报（而非二次估算）补账面权益、期末股数与净利润，重算 `incrementalReturnOnEquity`；只有连续年表、正增量投入和可核的 ROE 才能从 scenario 回到 point，否则仍保留 flag。其次是 CASH_UNAVAILABLE 46、PROXY_PATH 44、ROUTE_UNVERIFIED 37 的单一 blocker 队列；同时用原始 filing 复核 CASH_SHORTFALL 与 MODEL_DISAGREEMENT，不为提高覆盖放宽它们。

## 可复验工具

- `npm run research:v4:evidence-gaps`：生成 `public/research/v4-evidence-gap-ledger.json`，含 756 条非点估记录的 blocker 名单与 source SHA-256。
- `npm run research:v4:evidence-gaps:check`：与当前 v4 artifact 和 validation 重新计算对比。
- 新增回归 `tests/unit/v4-evidence-gap-ledger.test.js`，锁定 921/165/756、314 单 blocker、479 上限和发布样本 blocker 数。

## 下一道门（尚未执行）

1. 在开发集修复证据，生成新的 policy hash；不使用当前 final holdout/2015 release 的分数挑选权重。
2. 现有 `scripts/research/v4-release-new-sample-preregistration.json` 的 candidate.policySha256 仍是旧的 `d4373998…`，与当前 `bfd058cf…` 不同；证据补全候选冻结后要另建新的预注册（保留旧文件），写明新 policyHash、协议、门槛、样本。
3. 预注册后只在未评分的新样本上跑一次；目标 ≥20 配对、≥7 可判定信号，且经济优势、拒绝率、比较覆盖、遗漏机会与分组回归全部过门。届时才由 `--check-claim` 升级 `validated`。

验证：`npm test` 117 文件 / 1114 项通过（新增 ledger 回归 2 项）、`npm run lint` 与 `npm run verify:data -- --check-lineage` 通过。本轮没有修改阈值，没有把 scenario 改成 point，也没有在旧样本上重新选权重。


## 实验记录

- [实验一：多窗口增量 ROE（未采纳）](V4_EVIDENCE_COMPLETION_EXPERIMENT_2026-12-23.md)：点估165→214，但验证 blocker 明确数值不变；因未预注册盲测而回退，当前 baseline 仍165。


## 第二轮源可用性探测（2026-12-23）

- 314 条 level-only 中，21 条存在 book_value_per_share=null（不是负账面）；39 条存在 eps_without_nri=null；有 87 条存在负账面。后两者的“负数”不能当作缺数补。
- 21 个 null-book 公司中 20 个已在快照内带 SEC companyfacts 的来源 URL（余下为 TSM/HK 报表口径），说明至少这 20 个字段具备可核对来源。
- 以 NASDAQ:BZ 样例，SEC companyfacts 的 2021 年 `EarningsPerShareDiluted` 为 -2.33（20-F），而快照的 2021 `eps_without_nri` 为 null；同公司 `StockholdersEquity` 也有 2021–2025 连续事实。证明缺少的字段有一部分可以从原申报恢复，而不是只能换估值公式。
- 下一轮需要对 20 家公司逐个绑定 accession/期间/币种和每 ADS 股数，复核后才回填快照；无法核对期间/股数的保持 null。


### 第三轮：49 家 SEC 来源的缺失年字段检查

对 314 条 level-only 中 50 家 null 字段候选：49 家有 SEC companyfacts URL（1 家非 SEC），49 家 fetch 全部 HTTP 200。缺失年字段共 77 个，其中 **64 个对应年度在 SEC facts 中存在**相关概念（如 StockholdersEquity / EarningsPerShareDiluted），13 个未找到。逐公司明细见 `scripts/research/v4-sec-null-fact-probe-2026-12-23.json`。但“有 fact”不等于可写回：仍需按原快照的 tangible 定义（扣 goodwill/intangibles）、share count、period end 和 `cliffYears` 规则核对；不能直接拿原始 EPS 覆盖被 cliff 规则归属为 null 的 eps_without_nri。


### 第四轮：现有 snapshot 单票重拉测试返回阻塞

对 NASDAQ:BZ 运行 `npm run snapshot -- NASDAQ:BZ --stage=tmp-snapshot-bz`，在临时 stage 中返回 exit1 / `publish blocked: every fundamentals request failed`，report 为 `EDGAR: no fundamentals for BZ`（`available=true` 但 `fundamentals=false`；价格与 rates 可读）。同一天直接访问其 `eps_source` SEC companyfacts 是 200 且含 2020–2025 的 StockholdersEquity 与 2020–2021 的稀释 EPS。结论：不能依赖现有快照更新器自动补字段，下一步需专用 SEC 回填器先对上 xbrl 字段、单位、股数与 cliff 过滤，再写回。本次只用了临时 stage，public 快照未改。


### 第五轮：补齐 BZ 的 reporting units，snapshot 单票重拉成功但缺失年仍是 null

根因是 `verified-earnings.mjs` 里 BZ 已有 ADR 2:1 的 `ordinarySharesPerAdr`，没有填写 `units`；`reportingCurrencyFromFacts` 因 CNY/USD 两套事实返回 `{currency:null, conflict:true}`，所以 snapshot 报 `EDGAR: no fundamentals`。给该 BZ 记录补 `units: {reportingCurrency:'USD', perShareCurrency:'USD', source: companyfacts URL}` 后，staged snapshot exit0（`publish verified-unchanged`，coverage 921）。但 staged 文件的 2020/2021 `eps_without_nri`、2020 `book_value_per_share` 仍为 null，与公开快照相同；所以它修复了刷新器读取，没有自动补上缺失年。cliffYears/负账面仍是下一步回填器要解释的规则。


### 第六轮：49 家候选补 reporting units 不增加年度字段

按每家快照已有的 reporting_currency/per_share_currency 传入 `fundamentalsFromFacts`（vite-node 实测 49 家，0 个装配错误）对比当前 `annual`：没有任何一家在缺失年新增 `eps_without_nri` 或 `book_value_per_share`（gainedSyms=0）。BZ 的 units 修复只让 snapshot 能读（上一轮已证）；其余 null 不是“币种冲突”导致，主要来自 `cliffYears` 或负账面/期间缺口。下一步要改的是原始字段归一的 cliff 审核流程，不是继续补 units。


### 第七轮：按缺失期取出 SEC 候选值（284 个事实/77 个缺失年字段）

用每个候选的 eps_source 重新取 SEC companyfacts，并按 `end.slice(0,7) === 缺失 date` 精确匹配（不再只看年份）：77 个缺失年字段中只有 **35 个**有同月事实，42 个没有；共 284 个候选事实（StockholdersEquity / Goodwill / IntangibleAssetsNetExcludingGoodwill / EarningsPerShareDiluted 等，均带 unit、accn、form、filed）。保存为 [v4-sec-missing-candidate-values-2026-12-23.json](../scripts/research/v4-sec-missing-candidate-values-2026-12-23.json)。

上一轮 D82 的 64/77 是仅按“年份”匹配；按月份后缩到 35/77，不能直接作为回填依据。下一步只对这 35 个字段做币种、每 ADS 股数、tangible 扣项与 cliff 规则核对；其余 42 个继续保持 null/scenario。


### 第八轮：39 家 null-EPS 中只有5个年度是 cliff guard 移除

新增只读 `epsCliffEvidence(facts, units)`（返回 cliffYears 与 unavailable EPS 年度）及合成 spike30 的回归。对 49 家候选里实际 eps_without_nri=null 的 39 家（48 个缺失年）重取 companyfacts 并分类：只有 **5 个年度**是 cliff/restatement guard 移除，另外 **43 个年度**并不在 cliffYears 内（且不是所有年度都有候选事实）。结果存 [v4-sec-cliff-classification-2026-12-23.json](../scripts/research/v4-sec-cliff-classification-2026-12-23.json)。所以不能把“候选 SEC 有 EPS”直接写回；大部分 null 来自 canonical `earningsSeries` 的年份覆盖/单位选择，需按原选择器的同口径重新抽出，不是恢复 cliff 规则。


### 第九轮：验证 canonical 选择器漏掉的是同名/同币种的其它 EPS 概念

在 48 个 eps_without_nri=null 的缺失年度中，用 `per_share_currency + "/shares"` 检查候选事实：有 **7 个**存在同币种的 EarningsPerShareDiluted/Basic 数据（CHRD 2020、EXE 2021、TTMI 2019、DT 2025、FE 2022、FLR 2021、MRK 2023）。它们不是 cliff 移除，而是当前 `earningsSeries` 的 concept 选择规则只选一条序列后没取到。部分年份存在同一 filed 的多个值（如 DT 2025 的0.48与0.13），下一步需按原 annualConcept 的 filed/completeOnly 优先级确认；确认后再考虑同一货币的非重叠序列合并，仍不更改阈值。其余41个年度是其它币种或根本没有同年同币种 EPS 事实。


**第四轮复验修订：** 上段“7个不是 cliff”的表述需要更正。把 7 个同币种候选与 `epsCliffEvidence` 重对后，TTMI 2019、DT 2025、FE 2022、MRK 2023 四个本身就是 cliffYears；其余 CHRD 2020、EXE 2021、FLR 2021 不是 cliff，但其 `EarningsPerShareDiluted` 的 start–end 只有 41、324、91 天（`completeOnly` 要求 350–378 天），所以被完整年度选择器排除。7个中没有可用的完整年度同币种候选。模拟把 EXE 的 8.12 填入后虽把 fundingRoe 变为12.5287，`publishedValue` 仍是 level-roe-fallback/scenario，没成为 point，因此不能作为回填依据。DT 2025 的 0.48/0.13 是 10-Q/Q3，非 FY。


### 第十轮：CASH_UNAVAILABLE 的单一 blocker 46 条分类

CASH_UNAVAILABLE 是第二大单一 blocker（46条）。逐条看最近3财年 `free_cash_flow_per_share`：**22条**存在 FCF 或 OCF/capex 输入 null（其中22条均为 OCF 或 capex 组件缺失，不是已算好的 FCF 单独丢失），**24条**有完整三年 FCF，但三年中位数≤0（`normalizedCash` 只要求中位数>0，允许一年为负），即不是缺数而是经济证据不支持。22条全部有SEC companyfacts URL，下一步按 cash 所需的 OCF/capex/股数原始 fact 与期间条件核对；24条不补数、保留 scenario。没有改阈值或写回快照。


### 第十一轮：22 条 CASH_UNAVAILABLE 缺输入对 reporting units 修复无响应

对这22条用其既有 reporting_currency/per_share_currency 调 `fundamentalsFromFacts` 重取 companyfacts：0 家补上最近三财年 `free_cash_flow_per_share`（原本为空）。所以这些缺的不是币种冲突，需继续查 OCF/capex 的 concept、期间和股数；不能从候选 FCF 直接覆盖。24 条非正 FCF 仍保留 scenario。


### 第十二轮：CASH_UNAVAILABLE 22 家 SEC 原始 fact 存在

22 家都有可访问的 SEC companyfacts；按 reporting_currency 与最近三财年匹配，**22 家都有 OCF 的 FY 事实，11 家同时有 capex 的 FY 事实**。因此缺 FCF 至少部分可补，不是来源不存在。下一步需要按原 `sameFilingCapitalSpending`/`annualConcept` 规则计算 capex，不能漏减法；只有 capex 也能同财年、同 filed 对应的才回填。本轮只做了 fact 存在性计数，没有写 snapshot。


### 第十三轮：FANG 的 capex 缺在未纳入的油气类 concept

NASDAQ:FANG 的 OCF fact 齐全（2023 5.92b、2024 6.413b、2025 8.758b），但 `capex_per_share` null。SEC 里只有 `PaymentsToAcquireOilAndGasProperty`、`PaymentsToExploreAndDevelopOilAndGasProperties`、`PaymentsToAcquireOilAndGasEquipment` 等油气资本支出概念；现有 `CAPEX_CONCEPTS`/`OIL_AND_GAS_CAPEX` 未识别它们（也出现了 `CapitalExpendituresIncurredButNotYetPaid`，不能直接替代现金 capex）。这意味着 22 条中的缺失有一部分是概念映射不足，不是没有来源。下一步需按 same-filing、同年期核对是否能将相关油气概念相加（避免把收购与维护 capex 混淆），先选至少一个 fully-covered 公司验证 FCF 转正再回填。


### 第十四轮：22 条 CASH_UNAVAILABLE 的精确期 SEC 候选值与概念缺口

按 `date` 的月份重新核对 22 条缺输入记录：22 家都有同月 OCF FY fact；只有 11 家有同月 capex 候选，且候选只落在 `CapitalExpendituresIncurredButNotYetPaid`、`PaymentsToAcquireOilAndGasProperty`、`PaymentsToExploreAndDevelopOilAndGasProperties`、`PaymentsToAcquireOilAndGasEquipment`、`PaymentsToAcquireOilAndGasPropertyAndEquipment` 五个 concept；现有 `CAPEX_CONCEPTS` 的常规五类没有一条命中。且“已发生但未付”的 `CapitalExpendituresIncurredButNotYetPaid` 不是现金 capex，需先剔除。候选值存 [v4-sec-cash-candidate-values-2026-12-23.json](../scripts/research/v4-sec-cash-candidate-values-2026-12-23.json)。FANG 的 OCF 6.413B(2024)、8.758B(2025)，`PaymentsToAcquireOilAndGasProperty` 8.92B、5.938B；`PaymentsToExploreAndDevelopOilAndGasProperties` 2.867B、3.523B，直接全加会使 median FCF 仍≤0，需按同 filing 口径并入，不可简单相加。


### 第十五轮：首次实际 FCF 证据回填（RRC / SM）

修 `sameFilingCapitalSpending`：油气公司只报一条 `PaymentsToAcquireOilAndGasPropertyAndEquipment`、没有 `PaymentsToAcquireOtherPropertyPlantAndEquipment` 时不再返回 null；用 staged snapshot 核对 RRC/SM 的年报 FCF 已恢复（RRC 1.6931/1.5411/2.4598；SM 12.2778/-2.7784/17.1913）。只把这两个 snapshot 的 FCF 行和派生的现金流增长字段复制回 public（原 staged 的价格/日期刷新不带入），再 `npm run intrinsic`。

结果：valued 仍921、point165、scenario703；`CASH_UNAVAILABLE` 119→117，发生原因转为：RRC `CASH_SHORTFALL`，SM `MODEL_DISAGREEMENT`（各保留 scenario）。这是本轮首次实际补齐企业 annual FCF 字段，不是资格放宽；未改阈值。v4 artifact hash `d72cf1c9…`，policyHash 仍 `bfd058cf…`。v3-current 因同样快照变化重算到 `f4c2f624…`，其中 RRC v3 值由48.89变40.06、baselineSignal true→false，因此 v3 前瞻 ledger 的 baseline 224→223、v3-only189→188、issuer clusters216→215；候选35不变。


### 第十六轮：22 条 ROUTE_UNVERIFIED 金融公司补齐 SEC SIC 行业证据

为 22 家 SEC 可核的美国金融公司补 `INDUSTRY_EVIDENCE`（source：最新10-K/20-F primary document；SIC：6021/6022 银行、6311 life、6331/6351/6361/6411 insurance、6211 broker、6141 consumer-finance；ARCC 无SIC但10-K为BDC，按 asset-manager）。都设 `financial:true`（JXN/LNC/PRI life:true）。未纳入 SIC6798 REIT、KGC矿业和HK金融10家（需另核）。

结果：**point 165→187（+22）**，scenario703→681，valued921不变；route_unverified 42→20（single37→15）。`v4.json` hash `ecafa520…`；policyHash 仍bfd。v3-current重算为31eb…但 baseline/候选等指标未变（223/215/188?）；signals.json由35条lastQualified变37（新 JXN、LNC），state仍paused/rows0；`pipeline`/ledger candidate35→37, v3only188→186。验证门仍blocked且关键数值不变。签署的review artifactHashes随之更新为panel b911…、score2b60…，validation 5e60…。


### 第十七轮：REIT/矿业分类再加5条：AGNC/NLY/KGC回点、BRX/FR转trial-only

按 SEC SIC6798 的10-K：AGNC、NLY 是 mortgage REIT（financial:true，继续 residual）；BRX、FR 是 equity REIT（按 O/WELL 先例 financial:false, industry=reit）；KGC 是 SIC1040 金矿（financial:false）。实际结果：AGNC、NLY、KGC 从 scenario→point；BRX、FR 因 industry=reit 被现有 `trialOnlyIndustries` 规则判 `INDUSTRY_MODEL_PENDING` 拒绝（valued 921→919、refused198→200，trial only 也计入 refused）。point187→190、scenario681→676；single blocker292→287，route-unverified15→10。retained signals37→39（新增 NLY、KGC）；v3only186→184，candidate39，baseline223/215不变。验证仍 blocked且关键数值不变。最终hash v4 54e3…、v3 bea6…、validation ead25…、score85f0…、panel31377…。
