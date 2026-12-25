# ValueProbe v4 独立复核问题修复结果（2026-12-24，复核后）

> **历史报告**：本文的 918/201 等工件数字属于 2026-12-24 候选，已被 [V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md](V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md) 的 fundingRoe 增长封顶修复取代；哈希、计数与验证以新报告为准。

状态：本地修复候选已完成，**未推送、未部署**。复核对象是独立评审否决的本地候选 `08de3d5`。本报告取代 [V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md) 的“完成”结论；该旧文件保留为被否决候选的原始记录。比较基线仍是已推送的 `d499203`。

## 1. 最终候选与结果

| 项目 | d499203 基线 | 被复核候选 | 本候选 |
| --- | --- | --- | ---: |
| policyHash | `bfd058cf…` | `a745544d…` | `201cefad…` |
| v4.json SHA-256 | `54e3b11e…` | `a1856e6f…` | `904e91a5…` |
| v3-current.json SHA-256 | `bea6d5d8…` | `0a861f32…`（被复核候选改了） | **`bea6d5d8…`** |
| manifest.json SHA-256 | — | `9893b375…` | `0280db13…` |
| signals.json SHA-256 | — | `23e2208a…` | `1c01bb14…` |
| publish batch | — | `9519c8a0…` | `a46bd142…` |
| valued / refused | 919 / 200 | 918 / 201 | 918 / 201 |
| comparable / scenario / non-comparable | 190 / 676 / 53 | 190 / 674 / 54 | 190 / 674 / 54 |
| pointEstimateAllowed / 正式 margin | 190 / 187 | 190 / 187 | 190 / 187 |
| signals | paused / rows 0 / retained 39 | 同左 | 同左，名单与基线 39 个 symbol 完全相同 |

- 本候选的 `v3-current.json` 与 d499203 **逐字节相同**（`bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7`）；`verify:data` 直接与 `CURRENT_V3_SHA256` 比较。v3-positive 恢复 223（被复核候选的 225 来自被篡改的 v3）。
- 相对被复核候选：**35 条 value 变化**，并全部来自把折现/终值从“报告币种标签”改回“标准化后实际被折现金额币种”。status、comparability、pointEstimateAllowed、正式 margin 全部不变（0 条变化）；reasons 计数不变。逐条 35 条见 `docs/evidence/v4-independent-review-repair-2026-12-24/delta-from-reviewed-candidate.json`。
- 相对基线：valued 919→918、refused 200→201，1 条 status 变化（HKSE:00001），46 条 value 变化；可比池仍 190 个 symbol，正式 margin 187。没有改阈值、系数或 rates。
- 敏感度警示计数因 35 条 value 修正而变：RATE_FALLBACK 7→0（清理 v3 遗留的旧币种 rate warning）、DISCOUNT_FLOOR_APPLIED 84→49、MODEL_DISAGREEMENT 242→243、CASH_SHORTFALL 89→88；其它 warnings 与 reasons 不变。

## 2. 五个复核发现逐项关闭

### 2.1 高｜W4 隐藏状态与 legacy 边界（已关闭）

- `src/lib/stockRecord.js`：删除 `_standardizedAnnual`、`_unitContext`、`standardizedAnnual()`、`unitContextOf()`。`standardizeStock()` 返回带 `kind/schemaVersion/stock/annual/units` 的显式 bundle；`toStock()` 只返回供展示/旧 v3 使用的 stock。
- `src/lib/policy.js` 的 `publishedValue(prepared, options)` 与 `src/lib/valuationV4.js` 的 `evaluateV4(prepared, options)` 只接受该 bundle；stock-only、旧 `(stock, annual, options)` 或任意伪造 kind 抛 `TypeError`，不回落读隐藏状态。
- 当前生产/研究调用已迁移到 bundle；历史快照 v3 仅经独立的 `policyValue()` 基线函数运行。旧 baseline audit 脚本只读取归档基线（已经不能/无需用新 API 重演旧 bug）。
- 新回归：克隆 stock 后调用 throw；`structuredClone` 丢隐藏字段的旧绕过不复存在；修改 bundle 内的 annual 确实改变结果；原数组、`.slice()`、JSON 往返、structuredClone bundle 均为 305.68 / scenario；4 个等价单位变换同值，缺汇率仍 `UNIT_UNRECONCILED`；1,119 条快照从 bundle 全量重算与工件一致。
### 2.2 高｜W1 最终报告仍与旧 mid/band 双算（已关闭）

- `evaluateV4` 在证据选择结束后只构造一次 `buildTrialContext(...)`，`runValuation(pricedContext)` 返回 headline、band、terminalShare、externalFunding；删除旧 `earningsAt`、`bandOf`、`cashAt` 及 `report.currency` 路径。
- `mid = priced.value`、`band = priced.band`，`crossModelGapPct`、`tiny`、`cashShortfall`、`comparability` 全读该 priced.value。现金交叉核对另用显式 present-value trial context 走同一 runner。旧 `fundingConsistentOwnerBand` 不再参与 writer。
- 当前 artifacts：context missing 0、centerMismatch 0、bandMismatch 0、terminalShareMismatch 0、marginMismatch 0、directionFlips 0、floorCrossings 0。新增结构性的单路径测试（源码 + 全量 valued 的 mid/value/资格），防旧路径回归。
- 保留的显式诊断/场景仍调用同一个 DCF 内核函数（如 fundingRoeScenarios、convergeOwner）；它们不是 headline/资格的第二套计算。

### 2.3 高｜W3 币种口径与真实性（已关闭，证据仍有明确等级）

- 以前候选把 `valuation.code` 设为 `reporting`，但被折现的每股金额实际是 HKD。现改成 `valuation = perShare = quote = 标准化后实际折现的金额币种`，`inputs.valuationCurrency` 同步；`reporting` 只作披露。rate、终值增速、fallback 全部使用同一 `valuationCurrency`。
- `standardizeStock()` 的 `units.currencyPath` 记录真实路径：港股 43 条 valued 是 snapshot-provider 在标准化前做的 CNY→HKD（`fundamentals_currency=CNY`、`fx_to_quote=1.1688`、已 round4），然后 `per_share_currency=HKD` 无二次换算。`currencyBasis.perShare` 给出 code/originalCode=HKD/CNY、fxToQuote=1.1688、stage、appliedByStandardize=false 与 asOf；`valuation.derivedFrom` 明确为 perShare。
- 918 valued 全部有完整四层、`basisMissing=0`、`valuationVsPerShare=0`、`rateMismatch=0`、`reportingVsUnitBasis=0`。40 条 valued 的 reporting 与 valuation 不同：32 CNY→HKD、5 USD→HKD、2 CNY→USD、1 TWD→USD，另有 6 条 HKD→HKD 不变；这些差异被明确记录而非被硬编码为相同。例：HSBC reporting USD、standardized/valuation HKD（rate currency HKD，usd_proxy）；TSM reporting TWD、valuation USD；A/H 对比中 A 端 CNY、H 端 HKD。
- 报告期/日期：`reporting.period` 现在来自逐家 evidence 的年度报告期（如 HSBC FY2025），不再冒用 `eps_as_of`；旧的错误 `reporting.asOf`（快照日）已从 currencyBasis 中移除，证据日期保留在 `verifiedAt`。`perShare.asOf` 明确标为 snapshot 日期（fx_to_quote 没有单独报价时间，已在 conversion 内标注）。
- 45 条 HK evidence 现带 `sourceType/sourceTier/evidenceStatus/sourceSha256`，并保留 URL、document、basisNote。32/45 在各来源原文中有 excerpt+PDF 页或 HTML 文本定位；本轮的 `currencyBasis.reporting` 带 `evidenceStatus`，**对有原文的标 `source-text-located`，未取得原文的 13 条保留 `screened-claim`，不再把它们称作“已逐家核实”**。另有 875 条非港股仅以既有 SEC XBRL/market 字段为 `metadata-only`。由于 reporting 已不再用于定价，“screened-claim / metadata-only” 只限制披露措辞，不会把一个未证实的报告币种冒充估值币种。
- 已同步修改所有中英文用户文案与 `docs/POLICY.md`：不再声称“折现率/终值按报告币种”；改为标准化每股币种/valuationCurrency。

### 2.4 高｜G2 v3 历史对照被自行改写（已关闭）

- 将候选写入快照的 `reporting_currency` / `reporting_currency_source` 恢复为 d499203 原值（HK 为 null），真实报表证据迁到新字段 `statement_currency` / `statement_currency_evidence`。v3 可见的旧字段与 v3 policy 均未改；`v3-current.json` 字节恢复为 `bea6d5d8…`。
- `scripts/verify-data.mjs` 新增 `CURRENT_V3_SHA256` 字节校验；`tests/unit/v3-freeze-regression.test.js` 断言不可变、重新构建哈希仍同、快照仅有新字段让 v4 使用。
- 结果：v3-valued/v3-positive 回基线；signals 仍 paused、rows 0、retained 39，且 39 个 symbol 与 d499203 名单全等；没有把旧对照重生成到被复核候选的值。
- 被复核候选 D99 中“v3 变化可接受”的表述撤销；旧结果报告有显著更正横幅。

### 2.5 W5 浏览器 e2e 与新状态（已关闭）

- 新增 `tests/e2e/dcf.spec.js` 用例：进入 HKSE:01113，切到“每股折现”，把参考报价改为 4.91，并做一次很小的显式 trial 改动（折现率 10.99）以让 scenario 条目显示反推；原生 `[data-testid="reverse-growth"]` 必须为 `data-state="reverse_funding_required"`，显示“在此价格与当前假设下，隐含增长路径需要外部股权融资…”且不显示百分比。和函数级 W5 检查互补。
- 原反例仍：base=10、fundingRoe=3.9、r=10、g=1、gT=4 → funding-required，growth=null，externalEquityPv=2.45；全量 593 条 owner 当前价反推无 solved+externalFunding（上轮已验证，本轮不改该逻辑）。

## 3. 新验证记录

- `npm run verify`：exit 0；lint → 123 个 unit 文件 / 1,140 个测试全过 → test:real 17 过 → signals:check（paused 0 current / 39 retained）→ `verify:data`（artifact reproducible、v3 historical digest pinned `bea6d5d8…`、data gate all checks passed）→ smoke:pages 全过。
- `npm run test:e2e`：136 个测试，133 通过、3 个既有跳过；新增 HKSE:01113 的 reverse funding-required 浏览器用例通过。
- 本轮 unit suite 含新增 v3 冻结、W1 单路径、bundle 严格性、币种实际路径。
- `npm run audit:product:after`（资源：`docs/evidence/v4-independent-review-repair-2026-12-24/after.json`）：context 0 差；refused 数值估值泄漏 0；currency 4 项 0 缺/冲突；legacy bundle rejected=true；bundle/JSON clone=305.68/scenario；funding-required。
- 研究 gate `npm run research:v4:go-gate` 仍退出 1、ready=false（旧验证只绑定旧 hash；没有篡改或把旧 blocked 洗成新验证）。
- 全部改动是本地提交，未推送，未部署；最终状态的工作树干净。

## 4. 已知边界（不当作“已验证”）

1. **报告币种披露仍有证据等级**：45 条 HK reporting 证据中，28 条有原文摘录定位（其中多为官方 HKEX/发行人页面），13 条只有早期 URL/document/basisNote 级别的 `screened-claim`（00027、00175、00388、00883、01113、01398、02015、02318、02331、03988、06862、09618、03690）。它们是 reporting 披露，**不再是 discount / terminal / valuation 的依据**；不能称“45 家全审计级核实”。要升级为审计级，需逐家获取限定页/链接的报表原文并抽取，不改变本候选的数值。
2. 非港股 875 条 valuation 由其标准化 per-share 金额币种直接推出（US=AAPL 等为 USD，A 股为 CNY）；reporting 仍来自既有 SEC XBRL/market metadata（`metadata-only`），并非本轮逐家重读的原始审计报告。但原始估值金额的币种来自同一条标准化 bundle 路径，非 report label。
3. 旧研究验证/SPY 等只属于旧 policy hash，仍是 blocked/promoted=false；本候选没有经过新的独立样本验证。公开 claim 继续 research-preview，signals 继续 paused。
4. 任何新改代码仍必须重算 policyHash、v4 SHA、manifest/signals 与本报告所列 pin；不能只为通过测试修改期望值。

## 5. 参考文件

- 对比与证据：`docs/evidence/v4-independent-review-repair-2026-12-24/{after.json,delta-from-reviewed-candidate.json}`；HK 币种证据：`docs/evidence/v4-product-consistency-2026-12-24/hk-reporting-currency-evidence.json`。
- 代码：`src/lib/stockRecord.js`、`src/lib/valuationV4.js`、`src/lib/currencyBasis.js`、`src/lib/policy.js`、`scripts/verify-data.mjs`。
- 测试：`tests/unit/standardization-bundle.test.js`、`tests/unit/valuation-context.test.js`、`tests/unit/currency-basis.test.js`、`tests/unit/v3-freeze-regression.test.js`、`tests/e2e/dcf.spec.js`。
