# ValueProbe v4 产品一致性与数据契约修复：实施结果

> **后续更正（2026-12-24）**：独立复核否决了这个候选（W4 边界、W1 重复计算、W3 金额/币种不一致、v3 门禁）。本文保留为被复核版本的原始记录，不应作为当前验收依据。修复后的候选见 [V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md](V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md)。`a745544d…` / `a1856e6f…` 是已被否决的候选，不再是当前候选。

日期：2026-12-24。状态：本地候选，代码、工件和本地验证完成，**未推送、未部署**。

方案：[V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md)。比较基线：`d499203072a36026c26e70f010756ef5c2129cd0`（已推送版本）。

## 1. 结果摘要

W1–W5 已按修订版方案实现并重生成候选工件。候选的 `policyVersion=v4` 不变，但哈希必须变化：

| 项目 | d499203 基线 | 本候选 |
| --- | --- | --- |
| `policyHash` | `bfd058cf…` | `a745544d…` |
| `v4.json` SHA-256 | `54e3b11e…` | `a1856e6f…` |
| `v3-current.json` SHA-256 | `bea6d5d8…` | `0a861f32…` |
| `manifest.json` SHA-256 | `00b7802d…` | `9893b375…` |
| `signals.json` SHA-256 | `43aa743d…` | `23e2208a…` |

完整哈希和前后计数在 `docs/evidence/v4-product-consistency-2026-12-24/`：`baseline.json`、`after.json`、`currency-change-ledger.json`、`hk-reporting-currency-evidence.json`，可用 `npm run audit:product:after` 重算 after。

| 计数（artifact） | 基线 | 候选 |
| --- | ---: | ---: |
| universe | 1,119 | 1,119 |
| valued | 919 | 918 |
| refused | 200 | 201 |
| comparable / scenario / non-comparable | 190 / 676 / 53 | 190 / 674 / 54 |
| pointEstimateAllowed | 190 | 190 |
| 正式 marginOfSafety 非空 | 187 | 187 |
| signals | paused；rows 0；retained 39 | paused；rows 0；retained 39（同一 39 个 symbol） |
| 研究验证 | blocked；promoted=false | 原封未动，仍只绑定旧指纹；不是新候选的验证 |

`valued` 少 1 来自币种证据修正后的 `HKSE:00001 长和`：正确 HKD 口径下由 13.98 变为 `V4_NO_POSITIVE_VALUE`，没有为恢复计数而调阈值。可比较池仍是原有 190 个 symbol（集合未换人，不是调参恢复）；`HKSE:00016 新鸿基地产` 因 5.96 的结果从 scenario 变为 non-comparable，加之 00001 离开 valued，使 scenario 676→674、non-comparable 53→54；可点估仍 190，正式 margin 仍 187。

## 2. 各工作包落地

### W1（P0）`ValuationContext` 与唯一入口

- 新增 `src/lib/valuationContext.js`：`buildPublishedContext`、`buildTrialContext`、`withOverrides`、`runValuation`、`runReverse`。`valuationPath` 是唯一路线判别；覆盖 owner、residual 以及四类 proxy，proxy 默认折现 `reinvestedBase` 而不是 `eps`，未知 route 不回落。
- `evaluateV4` 的证据选择结束后构造 context，最终 value、band、terminalShare 由同一个 `runValuation` 返回；生成器仍从前到后保留原因、warning 与可比性判定。
- `DcfCalculator.vue` 的默认、改价、改假设、band、敏感性、反推、压力/延续压力全部走 `currentValuationContext` + `runValuation` / `runReverse` / `withOverrides`，不再直接 import 定价内核。`sensitivity.js` 只做坐标 → `withOverrides` → `runValuation`。价格和正式资格没有进入 context。
- 旧的前端参数拼装、`fundingOwnerPath` 定价开关不再决定价格；切换模型/现金流口径经显式 trial context，官方资格不因此增加。
- 结果：敏感性中心的 645 条差、117 条正式边际口径差、9 条方向翻转、7 条跨 10% 门槛全部→0；918 条当前 valued 的默认 value、band、terminalShare 与工件全等，context 缺失 0；QCOM 中心回到正式 152.00。

### W2（P1）拒估白名单

- `publishedValue` 的 v4 refused 分支改为从允许保留的身份、价格、原因、警告和证据字段构造；不再 `...v3` 继承任何历史衍生字段。v3 margin、band、cash、extended/reverse 等旧值不会透出。
- 结果：基线 17 条带 margin 的 refused→0；候选 201/201 refused 的 value/band/terminalShare/cash/marginOfSafety 均为空，无 scenarioMarginOfSafety、extendedBand 或 reverse 数值。拒绝原因、warnings 和 inputs 证据保留。
- 新增 `tests/unit/refused-value-contract.test.js` 从 17 个原有泄漏 symbol 的原 `publishedValue` 输出复核。

### W4（P1）显式标准化 bundle

- `src/lib/stockRecord.js` 删除 `UNIT_MEMORY` WeakMap、`supplied === memory.rawAnnual` 身份分支；`standardizeStock` 返回 `{stock, annual, units}`，`units` 为最终合并后的统一记录。`toStock`/`unitContextOf`/`standardizedAnnual` 仅是同一 bundle 的兼容视图，不再决定是否换算。
- `scripts/lib/policy-artifact.mjs`、`scripts/verify-data.mjs`、`src/data/providers/snapshot.js` 从一次标准化的 bundle 传 `annual`；`publishedValue` 接受 bundle（保留旧 call shape 供既有研究脚本读取已标准化序列）。新增的 `valuationContext.js`、`currencyBasis.js` 也纳入 `ALGORITHM_MODULES` 的哈希。
- 结果：用于验证的 MSFT 2×/0.5× 合成反例，原数组、`annual.slice()`、JSON 往返、`structuredClone`、bundle 均 305.68 / scenario / margin null；基线 464.47 / comparable / +2.65% 的复制触发现象消失。0.5/2/10 等价变换保持 value、band、资格和 margin；缺汇率仍拒绝为 UNIT_UNRECONCILED。全部 1,119 个快照用标准 bundle 重建的 status/value/band/margin 与工件一致。

### W3（P1）四层币种证据与 HK 44 条核实

- 新增 `src/lib/currencyBasis.js`：每个 valued 的 `inputs.currencyBasis` 有 `reporting`、`perShare`、`quote`、`valuation` 四层、code 和来源。全量 918 条有 basis、reporting 与 unitBasis 无冲突、rate.currency 与 valuation 一致。
- `v4ReportingCurrency` 对 HK 不再回退报价币种/供应商 fundamentals 币种；无显式已核实 reporting_currency 的 HK 记录以 UNIT_UNRECONCILED 关闭。`reporting` 现在写回真实报表币种，`unitBasis.reportingCurrency` 同源；折现/终值仍由 policy 的 reporting currency 表选择。
- `docs/evidence/.../hk-reporting-currency-evidence.json` 逐家记录原始 44 条 valued 冲突的结论（32 CNY、7 HKD、5 USD），另把同样缺报表币种的 refused `HKSE:03690 美团-W` 记为 CNY，避免把它的旧拒绝理由误换成币种拒绝。每行有文档名、来源 URL、依据说明与核实日期。`scripts/snapshot.mjs` 在后续刷新中回填这些已核实字段。
- 结果：44 个 reporting↔unitBasis 冲突→0；基线 44 条中 12 条结果变化：`HKSE:00001`→refused（V4_NO_POSITIVE_VALUE），另 11 条 value 变化，全部在 `currency-change-ledger.json`：00002 42.94→37.48、00005 97.83→92.61（USD、折现10.98%、终值4%）、00016 28.14→5.96（同时 scenario→non-comparable）、00027 42.67→40.92、00066 32.57→31.30、00388 240.29→229.58、00981 2.59→0.25、01113 17.30→5.64、01299 36.99→35.41、01347 4.01→1.24、01928 11.77→11.32。
- **对方案的一处实证修正**：同一数据修正也进入重建的 `v3-current` 比较器（政策哈希仍 `5c2a3859…`，896 条 valued 不变，33 条 value 变化），不能声称“v3 历史值不变”。保留旧 v3 数会与修正后的当前快照不一致，也会让 v3/v4 对照使用两套币种事实；因此接受并记录此变化，不把它当作新研究证据。

### W5（P2）反推融资可行性回代

- `impliedOwnerGrowth` 在得到候选根后用同一正向 `fundingConsistentOwnerEarnings` 复验。`externalFunding=true` 的根不入 feasible 集；没有可行根时返回 `status: "funding-required"`、`growth: null`，保留 `candidateGrowth` / `externalEquityPv` / `candidates` 为诊断；`solved` 仍必须过未舍入残差与 `externalFunding=false`。
- `DcfCalculator` 的 `reverseState` 和 en/zh i18n 增加 `reverse_funding_required` 文案；用户改价仍从同一 context 重算。
- 结果：评审反例（base10、R3.9、gT4、r10、g0=1%）从 `solved`→`funding-required`，`growth=null`，PV 2.45；全部 593 条 owner-funding-consistent 的当前价格反推中 275 solved、318 outside，**0 条 solved 带 externalFunding**。原来的数值扫描 hole 仍被找出但按新规则拒绝，不再误报 solved。

## 3. 验证结果

- `npm run lint`：通过。
- `npm run test` / `npm run test:unit`：122 个文件、1,134 个测试通过。新增 `valuation-context`、`refused-value-contract`、`currency-basis`、`standardization-bundle`、`reverse-funding` 等回归。
- `npm run verify`：exit 0；依次通过 lint、test、test:real、signals:check、verify:data、smoke:pages。`verify:data` 输出 `artifact reproducible`、`current v3 comparator reproducible`、`manifest hashes`、`selected signal policy paused 0 current / 39 retained` 等全部通过。
- `npm run audit:product:after`：当前候选 context 中心差 0，band 差 0，terminalShare 差 0，margin/方向/10% 门槛差均 0；refused 数值估值泄漏 0，currency basis 缺失 0、reporting↔unitBasis 冲突 0、rate valuation 币种不一致 0；副本标准化仍 305.68 / scenario；反例 `funding-required`。
- `npm run test:e2e`：135 个测试中 132 通过、3 个既有跳过。新增两条浏览器回归：QCOM（owner）与 AVGO（cash-conversion-proxy）敏感性中心＝公布 headline；QCOM 改折现率后中心＝`dcf-trial-value`，恢复默认后回到公布值。既有页面默认/改价/改假设/恢复/残差/敏感性/压力/无障碍检查全过。

## 4. 保留的边界与未完成项

- 这是新的候选 policyHash，因此旧 `public/research/v4-research-validation.json`（`releaseCandidatePolicySha256=bfd058cf…`）以及 release sample 只证明旧版本；没有把它们改写成新候选的验证，也没有在本轮重跑已看过的 holdout。研究验证仍 `blocked`、`promoted=false`；公开 claim 仍 `research-preview`。
- `signals.json` 的 state 仍 `paused`、rows 0、retained 39，且 retained 名单的 39 个 symbol 与基线完全相同；仅按新工件重建其来源指纹。没有恢复筛选。
- `runValuation` 是主值/区间/反推/敏感性的统一入口；v4 的 cash 交叉核对仍由 `evaluateV4` 的年度数据证据计算并作为诊断展示，不在 trial context 中重算，这一轮没有把它改成 trial 数值。
- 没有改门槛、系数、policy limits、公开 claim、独立复核结论或历史研究记录。没有推送、没有部署。
