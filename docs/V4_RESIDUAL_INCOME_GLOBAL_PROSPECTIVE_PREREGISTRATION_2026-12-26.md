# V4 全球 residual-income 金融子模型：post-hoc 前瞻探索性预注册（2026-12-26）

状态：**已冻结、结果未见、可观察预读门通过；post-hoc、非确认性、探索性。** 这是 2026-12-26 v4-only HK 金融路线证据改革后的新 `policyHash=04c9ce77…`；旧 1010 全样本与旧 71 行 residual 预注册均绑定旧 hash 已 superseded，不能重绑或用作新政策的验证。公开 claim 仍 `research-preview`。

## 1. 范围与身份

- `registrationId`：`v4-residual-income-global-prospective-2026-12-26`
- `registeredAt`：`2026-12-26T01:35:11.000Z`；`decisionAt=2026-12-25`
- 候选：`symmetricBlend`（`policyVersion=v4`），`policySha256=04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`
- ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`，SHA-256 `149fe78c22dac368b6389c5757000f91c9d94a24b02a42b0666cbca971663198`
- protocol：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`，SHA-256 `9776e3b79910302d6c5112a56eed2899b26ea0e489fd6af572e8347b7801caeb`（含 2026-12-28T01:34:17Z amendment3；旧 feee0c6d 为 amendment2，a568ab23 为第一次修订）
- sector map：`scripts/research/v4-residual-income-global-sector-map-2026-12-26.json`，SHA-256 `de8239e644d5e981fd0c5112988edc2640e4487baa54cd9216a8d1a45893d445`

范围是当前 v4 artifact 中 **全部 `inputs.model === 'residual'`** 的 95 行（80 valued / 15 refused）：71 家美国、10 家 HK、14 家 A 股；其中候选信号来自 9 家美国、8 家 HK、13 家 A 股（合计30）。它不是按 outcome、margin 符号或回报筛选；但它是在先前全样本预读失败和 2026-12-26 policy 改变之后选择的 post-hoc 模型域，`confirmatory=false`、`inferenceClass=exploratory-post-hoc`。

## 2. 可观察预读门

| 指标 | 值 |
| --- | ---: |
| 宇宙 / CIK 或发行人簇 | 95 / 87（8 组 A/H 同一 issuer） |
| v4 status ok / refused | 80 / 15（拒答率 0.1579） |
| 候选 / 基准 comparable | 80 / 80 |
| 允许损失 | max(5, ceil(80×5%))=5，最低75 |
| 比较覆盖差 | **0，通过** |
| 输出覆盖率差 | **0，通过** |
| 候选信号 / 基准信号 | **30 / 28**（候选发行人簇22） |
| 候选 comparable 发行人簇上限 | 72（`minimumPaired`=20 待 outcome） |

`preReadGate.passed=true`、blockers 空。**这仅是 outcome-independent 预读，不是 outcome 验证通过。** 尚未读取任何 2026-12-25 之后的结果。

## 3. 验证设计与限制

- 沿用原 `v4-research-protocol` 的十年安全边际门禁和 stage3（minimumResolvedSignals 7、max unresolved share .25、economicMargin .02、one-sided .95、refusal .25、missed opportunity .05、subgroup .05、minimumPaired 20、bootstrap 2000/seed7795529、minimumSectorSignals5）。
- 30 个候选信号：至少 **23 个 resolved**、最多 **7 个 unresolved**。`candidateComparable` 为80、发行人簇上限72。stage3 在本次协议中是一个 **modelDomain 单组** 检验（`residual-income-financial-model-domain`，由 `inputs.model=residual` 粗分，不是行业分类，也不是国际发行人的 SEC SIC join；包含 SIC2836 医药 NASDAQ:IMVT 拒估行）；不能声称跨行业泛化。比较覆盖的门槛单位是 **行**（80→75），不是发行人簇；簇口径72→67同样通过。
- 旧 1010 失败预注册和旧 71 行 exploratory 预注册保留原文件并标 superseded；不能把它们重绑到新 hash，也不能拿它们的 outcome 当作本注册。
- 这是同一 2026 snapshot 的 post-hoc 模型域，不是新的未触碰 historical cohort；所有 outcome 年份在 2026-12-25 之后。没有 outcome 被读。即便未来全部通过，也只支持这一狭窄的探索性结果，需新确认证据；`promoted=false`、`publicClaim=research-preview`，不能自动升级 claim。

## 3.1 独立评审与修订（未读 outcome）

独立 `prereg-reviewer-global` 返回 **CONCERNS**：无 P0/数值门禁缺陷。P1：沿用 USD-only 的 outcome discount 文案在 CNY 行上歧义；若误用 ~10.98 而非冻结 CNY 10.00 会改变分类。修订：每行新增 `outcomeDiscountRatePct`（取冻结 `v3-current.inputs.discountRate`，与两臂共同的 canonical v3 policyDiscountRate 一致：CNY 14 行为 10.00、USD/HKD 78 行为 11.00、3 拒估为 null）；另存 `candidatePolicyDiscountRatePct`（v4 自身费率，10.00/10.98/11 等）仅作审计，**不**用于 outcome。`discountRateDefinition` 不再说 literal DGS10。

P2：移除从父协议继承但无意义的 `independence.releaseSampleDecisionAt` / `decisionDateDifferentFromRelease`；移除未用的 `gates.minimumSubgroupSize=2` / `maximumSubgroupRegression`（实质阈值未改，stage3 最小5保留）；把 `Financials` 改名为 `modelDomain=residual-income-financial-model-domain`，并注明包含 SIC2836 的 refused NASDAQ:IMVT；写明比较覆盖的门槛口径是行。另加 `outcome.constructFitLimitation`：10年 CFO−capex 是 owner-earnings式现金，未必适合银行/保险的 residual-income 实现，冻结为唯一 construct，不按结果事后改。

`amendedAt=2026-12-26T02:20:00.000Z`，`outcomeReadAtAmendment=null`；ledger/protocol/sector 新 hash 为本页顶部三值，所有修改在未读 outcome 前完成。

**复审 PASS（a9205b7）。** 同一 `prereg-reviewer-global` 只读复核确认：ledger/protocol/sector hash 与文档一致；95 行 `outcomeDiscountRatePct` 与 `v3-current` 零错配（10×14、11×78、null×3，null 为 refused TPG/BCH/RKT），`candidatePolicyDiscountRatePct` 与 v4 独立一致；移除字段确认不存在，实质阈值与 membership/预读门未变；modelDomain/NASDAQ:IMVT 说明、amendment/outcomeRead 状态均正确。**无剩余 P0/P1。**


## 3.2 现金流 capex mapping amendment2（2026-12-26T05:32:41Z，未读 outcome）

独立 `capex-extension-reviewer` 对 WAL/ALLY provisional 给 CONCERNS：ALLY 前两个 capex filing references 被错误标为 filed日期较晚 companyfacts fact（P1，已改回 FY2017/FY2018 原始10-K，数值不变）；WAL 的 `PaymentsForProceedsFromProductiveAssets` 是 net-of-proceeds，使用会变成 cfo−purchases+disposal proceeds，非 gross cfo−capex，**拒绝计入 primary**，仅敏感度。

修订：protocol `outcome.capexMapping` 增加一条 **post-hoc、outcome-unseen、one-issuer** 的 financial-specific capex definition extension：仅 **NYSE:ALLY** 加入 counted derived series（operating-lease fleet vehicles 的 `Purchases of operating lease assets`，XBRL `PaymentsToAcquireLeaseReceivables`，2016–25 first-filed；FY2016 原10-K、FY2017 原10-K accn0000040729-18-000035、FY2018 原10-K accn0000040729-19-000010；固定 DEI股本300,017,687；USD→USD fx1）。**counted derived series 从21→22/30，still short1 of required23 outcome-resolved；outcomeResolved=0、gatePassed=false**。thresholds、30-signal membership、discount、timing、missing-outcome rule、confirmatory=false/inference class 均不变。2016–2025仍是 source-depth audit，不是 outcome window；未写 snapshot，未读 outcome，public claim research-preview。

`amendedAt` 更新为 2026-12-26T05:32:41.000Z，`amendment2.outcomeReadAtAmendment=null`，保留首次 amendment 历史。protocol SHA 见页首 feee0c6d…；ledger仍 `149fe78c…`，v4/ledger membership未改。


## 3.3 capex mapping amendment3：NLY direct-MSR 现金购买（2026-12-28T01:34:17Z，未读 outcome）

独立 reviewer 对 NLY 线索初次回复 CONCERNS，列出必须先解决的事项；落实并复核后 **PASS on substance，无剩余 P0/P1**。amendment3 仅增加 `outcome.capexMapping.nly`：**NYSE:NLY** 的第23条 derived series，capex = **gross cash Payments on purchases of direct MSR**（`us-gaap:PaymentsToAcquireMortgageServicingRightsMSR`，2025/24/23 = USD882.834/863.117/396.806m），长寿命合约型 servicing operating asset，不是 generic PP&E；post-hoc、outcome-unseen、one-issuer extension。

- **First-filed OCF discontinuity**：2016 为原FY2016 10-K continuing-operations tag 6,855.863m，2017为6,932.239m；后来FY2018/FY2019 10-K comparatives按ASU2016-15把这2016/17 restate为1,580.863m/1,632.239m。按 outcomeVersion 用 first-filed，明确2016–17与later years不可比。
- **Scope**：direct-MSR-only，按现金投资支出，gross且sales proceeds分离不净额；**排除** FY2025 payments on purchases of interests in MSR 32.240m（另类资产/另行列；若含入FY2025 capex/share1.1205→1.1614、FCF−0.2411→−0.2820）、FY2025 noncash MSR Transfers28.072m、sales、以及FY2016 Hatteras与FY2018 MTGE business-combination中的MSR。FY2019/20 capex为reported zero，非缺失。
- **Shares/fx/formula**：787,862,972股（DEI 2026-10-23，filed10-28，accn0001043219-26-000083），USD→USD fx1，round4(rawOCF/固定股数)、round4(abs(rawCapex)/固定股数)、FCF一次取整。FY2016 8.7018/0.2211/8.4808；FY2025 0.8795/1.1205/−0.2411。
- **count**：derived series 22→23/30（230 annual rows），arithmetic threshold23；但 **outcomeResolved=0、gatePassed=false**，23 derived series不是23 outcome-resolved，更不是validated。thresholds、membership、discount binding、timing、missing-outcome rule、confirmatory=false、inference class均未改；2016–2025只是source-depth audit，不是outcome window。
- `amendedAt=2026-12-28T01:34:17.000Z`、`amendment3.outcomeReadAtAmendment=null`。见页首protocol SHA 9776e3b7…；ledger仍149fe78c…；sector map/ledger不变。


## 3.4 正式读取时间表与 outcome-blind 守卫（2026-12-28）

- 协议最早正式读取日 `outcome.earliestFormalReadAt=2036-12-25`（日期门，不是 outcome gate）。`interimCheckpoints` 2027-12-25、2029-12-25、2031-12-25 均为 **descriptive only**，不能 pass/fail 或改变 formal read（`outcome.interimRule`）。
- outcome window 为每行冻结 `priceDate` 之后连续十个财年。30个候选信号行（22个发行人簇）全部是12-31财年，priceDate 为2026-12-18（8行）/12-21（22行），所以这十个财年是 **FY2026–FY2035**：FY2026 是入场后的不完整财年，按继承的 base protocol 规则以 entryAt 之后 inclusive 实际天数 / 财年 inclusive 天数 prorate CFO 与 capex；之后 FY2027–FY2035 为完整财年。最后 FY2035 年报在2036年首次提交，和 `earliestFormalReadAt=2036-12-25` 一致。2016–2025 的230行只是 source-depth audit，不是 outcome。
- 当前（asOf 2026-12-28）：`outcomeRead=null`、`outcomesResolved=0`、`gatePassed=false`、`publicClaim=research-preview`、`confirmatory=false`，距协议日期3650天。30信号门槛为 unresolvedShare≤0.25 且 minimumResolvedSignals≥7，即最多7 unresolved、至少23 resolved；当前已计入 derived series 恰为23，其余7个候选在现行 evidence 中没有计入的 capex series（WAL 已明确拒绝，其余6个未找到合规的 issuer-disclosed gross cash capex）。因此“零余量”是一个**条件性证据可行性警示**：假设这7个候选在 outcome 时没有新增合规 derived-capex evidence、且已计入的23条最终全部 resolved，则23条中任何一条再 unresolved 都会使 unresolvedShare 超过0.25。不是预注册事实，也不改变 gates；gate 仍按 outcome-resolved signals 计。
- 新增 `scripts/research/v4-residual-income-global-formal-read-status.mjs` 与 `docs/evidence/v4-residual-income-global-formal-read-status-2026-12-28.json`（protocol SHA `9776e3b7…`，ledger SHA `149fe78c…`）：只读冻结协议、台账与时钟，不联网、不抓取/读取/评分任何 outcome；2036-12-25 之前（不含当日）`formalReadOpen=false`、`outcomeReadAllowedNow=false`、`mayPassFail=false`；interim 只标 `descriptiveOnly=true`。它提供 `assertGlobalFormalReadOpen` 与 `--require-open` 供未来 reader/scorer 调用，但本注册尚无 outcome scorer，因此当前是 **outcome-blind 状态 helper**，不宣称已接入读取路径成为强制门。新增3个 unit tests 与 `research:v4:residual-income-global-formal-read-status[:check]` 命令。它不改变任何门禁、预注册、阈值、snapshot 或 claim。

## 4. 复跑

```powershell
npm run research:v4:residual-income-global-prospective
npm run research:v4:residual-income-global-prospective:check
npm run research:v4:residual-income-global-formal-read-status
npm run research:v4:residual-income-global-formal-read-status:check
npx vitest run tests/unit/v4-residual-income-global-prospective.test.js
npx vitest run tests/unit/v4-residual-income-global-formal-read-status.test.js
```
