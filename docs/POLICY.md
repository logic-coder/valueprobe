# 公开口径 v4（public policy v4）

这份文档说明 `src/lib/policy.js` 里冻结的口径。**代码是唯一事实源**：参数、拒绝码和警告码都从该模块读取；本文的数字若与 `public/data/intrinsic/v4.json` 或 `src/lib/policy.js` 不一致，以代码与发布值文件为准。`public/data/intrinsic/v1.json`、`v2.json`、`v3.json` 是已冻结的发布值，保留复现。v3 的盈利基线与增速、折现、区间、现金核对仍是 v4 的内层基线；v4 只在其上增加现金上调层和可比性分级，**没有替换 v3 的公式**。

v4 是本地实验发布，尚未推送 GitHub Pages。`POLICY_VERSION` 为 v4 后应用程序读取 v4 工件；替换结论、未满足条件和回滚办法见 `RELEASE_V4.md`。v3 仍是研究冻结基线：`policyValue()` 与 `POLICY_V1` 保持 v3 语义，研究脚本按 `POLICY_V3_VERSION` 取版本标签。

修改 `POLICY_V4`（含其共享的 `POLICY_V1` 块）会改变发布数字。必须同时更新 `revision` 修订字段、重算并更新对应的 `POLICY_V4_HASH` / `POLICY_V1_HASH`，再运行 `npm run intrinsic`；否则 `npm run verify:data` 会以 `policy hash pinned` 失败。拒绝码与警告码只增不改：新增用新代码，不复用、不重编号。

当前发布修订为 `official-path-plus-minus-2pp-missing-limits-unknown`、`cash-unreconciled-over-3x-and-cross-listing-gap-review`、`verified-reporting-currency-explicit-per-share-fx-hk-quote-fallback`，并叠加 `ownerModel: cash-upside-only`、`ownerModelWeight: 2/3`、`cashLeadThresholdPct: 10`、`comparability: point-estimate-only-when-comparable`、`terminalShareDisclosed`。v4 政策哈希 `8fd97b88622111b25b4deaba3586bc5a6ba74aaa95743ee27ca5c3e88273eefc`，内层 v3 基线哈希 `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b`。`calGr2fv` 与 v1 / v2 / v3 工件冻结。

## 1. 口径参数

| 参数 | 现行值（官方 v4） | 代码常量 |
| --- | --- | --- |
| 内层盈利基线 | `repeatable-earnings`：官方观察使用原始年度每股收益，不构造调整后每股收益。含重大非经营项目或质量未知的年份只按 0.25 降权，且不得用于确认台阶。默认用最多五年完整财年近因加权。最近两年都必须是干净年份并确认持续盈利台阶时，改用最近三年加权（`PERSISTENT_STEP_BASE`）。跨周期均值只作为研究诊断，不再作为正式基数，新工件也不再发出 `THROUGH_CYCLE_BASE`。美股年份只有明确的正面搜索证据（`quality_facts_searched === true`，或白名单字段存在）才能把 N 记为 0 并判为干净；标记缺失、null 或显式未搜索均为未知。非美股未搜白名单质量口径（C）是按上市地给出的显式例外（NYSE、NASDAQ、AMEX、NYSEARCA、BATS 视为美股；缺上市地不享受例外），缺标记或未搜仍可 N=0 并判干净、可确认台阶。没有干净正年份、但最新年度只是质量未知且同一财年、日期明确的现金为正时，非金融企业取该年每股收益与现金中位数的较低者（`BASE_CASH_CONFIRMED`），不再向上取中点；上一年度或日期缺失的现金不得用来清除质量拒绝。已确认非经营或金融机构仍拒绝。近十二个月盈利只展示，不作为正式基数。维护性资本开支按折旧摊销计（M≈D） | `POLICY_V1.basis` / `revision.earningsBase` |
| 一般公司公开值 | v4 现金上调层：先用上面的内层基线算出盈利值，再单独算一个现金值。最近三年连续且都为正的每股自由现金流中位数高于内层基数 10% 时，公开基数改为 `盈利基数 + (现金中位数 − 盈利基数) × 2/3`；现金不高于 10% 时保留盈利基数，现金永不压低估值。现金不齐或金融机构不走上调。`baseKind` 为 `normalized-cash`（上调）或 `earnings-cash-agreement`（有现金但未达 10%）时披露来源 | `POLICY_V4.revision.ownerModel` / `ownerModelWeight` / `cashLeadThresholdPct` |
| 一般公司折现模型 | `owner`：两期折现（`presentValue`），参数与内层基线相同 | `POLICY_V1.model.nonFinancial` |
| 金融机构模型 | `residual`：剩余收益（`residualIncomeValue`） | `POLICY_V1.model.financialInstitution` |
| 第一阶段年数 | `DCF_DEFAULTS.years` = 10 | `POLICY_V1.horizon.years` |
| 第二阶段年数 | `DCF_DEFAULTS.yearsOfTerminalGrowth` = 10 | `horizon.yearsOfTerminalGrowth` |
| 终值增速 | `DCF_DEFAULTS.terminalGrowthRate` = 4% | `horizon.terminalGrowthRate` |
| 历史增速窗口 | 两扇已披露干净窗口先经 0% 下限与 15% 上限，取较慢的一扇；再与留存硬上限 g* 取更慢者，作为发布起点。较快窗口不再进入区间。只有一扇窗时就用那一扇，仍受同一套上限约束 | `growth.windowYears` / `revision.officialGrowth` / `growth.retention` |
| 承保增速上限 | `MAX_UNDERWRITTEN_GROWTH` = 15%（十年窗与五年单独窗口相同） | `growth.cap` |
| 五年作为官方窗口 | 不再设 10% 硬上限；仍标 `SHORT_HISTORY`。不再因为官方窗是五年窗就把区间向 15% 加宽 | `growth.shortHistory` = `disclose-only` |
| 窗口冲突 | 符号相反，或任一窗为负，标 `REGIME_UNCERTAIN`，区间可含终值 0。同向差距不再把未采用的更快窗口纳入区间。`regimeGapPp`（8 个百分点）仅保留为历史参考，不再作为体制阈值，也不再用于加宽 | `growth.regimeGapPp` |
| 拆股清洗后最短年数 | `MIN_CLEAN_YEARS` = 4 | `growth.cleanYears` |
| 负增长 | `zero-start-default-terminal`：长窗口为负时起点 0%，淡出到默认终值 4%，标 `REGIME_UNCERTAIN`；不再把终值机械置 0，也不再发出 `NEGATIVE_HISTORY_ZEROED` | `growth.negative` |
| 无窗口、基数为正 | `zero-start`：起点 0%，终值仍 4%，标注 `NO_WINDOW_ZERO_START` | `growth.missingWindow` |
| 折现率规则 | 全市场同一条：`max(10%, ceil(该企业报告币种十年期) + 6)`，再夹到 0–50。不按个股定制 WACC、beta 或折现参数 | `discount.rule` / `revision.requiredReturn` |
| 股权风险溢价 | `EQUITY_PREMIUM` = 6 个百分点 | `discount.spread` |
| 取整 | `ceil` | `discount.rounding` |
| 利率币种 | `reporting`：跟随企业报告币种。显式 ISO `reporting_currency` 优先；A 股市场默认人民币，美国上市地不代表申报币种、缺失时保持缺失，其他市场回退报价币种。港币代理美元十年期；人民币不用美债。同一企业因输入（报告币种、报表）相同而得到同一折现，不是为某对上市组合写了特例 | `discount.currency` |
| 港币代理 | `USD`：港币用美元十年期作代理 | `discount.hkdProxy` |
| 缺失利率 | `fallback`：照常出值，回退值 + `RATE_FALLBACK` | `discount.missing` |
| 兜底折现率 | `FALLBACK_DISCOUNT_RATE` = 10%；要求回报下限 10% | `discount.fallback` / `discount.floor` |
| 折现率夹取 | 0–50% | `discount.min` / `discount.max` |
| 价格过期提示 | 超过 7 天标 `STALE_PRICE`（不改数字） | `price.marginWarningDays` |
| 基本面过期 | 盈利所属期间距发布日超过 120 天标 `STALE_DATA`（照常出值） | `staleness.fundamentalsDays` |
| 利率过期 | 超过 10 天在校验提示 | `staleness.ratesDays` |
| 区间（v4 层） | v4 在外层用同一组假设各摆四个情景：折现率 ±2 个百分点，并叠加起始增速向下 / 向上 2 个百分点（下不穿 0，上不穿 min(15%, 现金可用时 15%，否则 ROE)）；有现金时每个情景同时算“上调后基数”和“只用盈利基数”两条路径。区间取所有有效情景的最小 / 最大值，再与内层 v3 区间取并集。头条 `mid` 是公开值，不是包络的算术中点。真实无效的一端留空，允许单侧 | `V4_POLICY.discountSpread` / `growthSpread` / `bandOf` |
| 跨市场复核 | 绝对估值差 >25% 必须有未过期且覆盖当前差距的复核；缺失、超限或过期均阻断发布 | `POLICY_V1.crossListing` |
| 可比性分级 | 公开值按证据强弱分 `comparable` / `scenario` / `non-comparable`。只有 `comparable` 允许当点估计排序；没有现金、路由未核验、双模型差距 >50% 或极小价基（值/价 <0.1）分别降为 scenario / non-comparable，仍显示数字但改按情景读取。拒绝记录不进入分级 | `POLICY_V4.revision.comparability` |
| 双模型诊断 | 同参数下另算一个“只用盈利基数、不加现金”的值；对称差距 >50% 标 `MODEL_DISAGREEMENT`，只披露，不改公开值 | `POLICY_V4.revision.diagnosticModel` |
| 终值占比 | 披露；只对非金融有值记录计算 | `POLICY_V4.revision.terminalShareDisclosed` |

实现细节都以代码为准：

- 折现率：`yieldForStock()` 按 `reportingCurrency()` 取该企业报告币种的十年期（`src/lib/riskFree.js`）→ `policyDiscountRate()`（ceil+6，再套 10% 下限）→ 夹到 0–50。取不到该币种利率时 `policyValue()` 用 10% 兜底并加 `RATE_FALLBACK`。港币报告币种代理美元十年期；人民币报告币种只用人民币利率，不用美债。公式全市场同一条，不为单只股票或某一对 A/H 上市写例外参数。
- 增速：官方值在 `toStock()` 时用同一套 `windowGrowth()`（低谷年向前移，十年窗至少 7 年、五年窗至少 4 年）从年度序列重算，必要时先经过 `cleanGrowth` 后缀；重算失败时为空，不再回退到快照缓存。然后 `officialGrowth()`（`policyValue()`、`buildDefaults()` 与页面播种共用）：两扇窗口都存在时，先各自经过 0% 下限与 15% 上限，取较慢的一扇；再与可持续增速 g* = max(0, RR × ROE) 取更慢者作为发布起点（金融机构不走这条留存硬约束）。RR 为 1 减去最多八年、至少三年完整财年的平均派息率；现有快照的每股分红字段普遍为空，派息不可用时不编造派息率，RR 回退为 1（只保留 15% 帽，这是最松的上限）。ROE 用官方混合后基数除以最近一期每股有形账面；有形账面缺失、近零或为负时 g* 不可用，不强套。g* 绑定后标 `GROWTH_ABOVE_RETENTION`。只有一扇窗口（包括仅有五年历史）时就用那一扇，仍受同一套上限约束。五年单独窗口不再另设 10% 硬上限，只标 `SHORT_HISTORY`，也不再因此把区间向 15% 加宽。十年与五年窗口符号相反，或任一窗为负时，点估计用较慢的已裁剪窗口（负窗口为 0%），标 `REGIME_UNCERTAIN`，区间可含终值 0，但不再把未采用的更快窗口重新纳入。无窗但有报告盈利且基数为正时起点取 0%、终值仍 4%，标 `SHORT_HISTORY` 与 `NO_WINDOW_ZERO_START`。长窗口为负时起点 0%、淡出到默认终值 4%，标 `REGIME_UNCERTAIN`；旧码 `NEGATIVE_HISTORY_ZEROED` 与 `NEGATIVE_HISTORY_GROWTH` 保留定义以读取历史工件，新发布不再发出。一年增速只供对照。不设 5% 楼板。发布起点仍为 15% 时标 `CAPPED_GROWTH`；若窗口曾触到 15%、但起点已被 g* 收紧到 15% 以下，只保留留存警告。没有报告盈利、也无法形成窗口时仍为 `NO_GROWTH`（维萨因缺未加维度的摊薄每股收益走这条，不编造，也不再用现金冒充官方基数）。
- 公开值：`publishedValue()` 先调用内层 `policyValue()` 得到 v3 结果，再调 `evaluateV4()`。v3 拒绝时 v4 原样保留拒绝，不改原因、不出值。v3 有值时，v4 只在非金融、现金中位数可用且高于内层基数 10% 时把公开基数上调（权重 2/3）；金融机构、现金不足或现金不高时公开值等于内层值。随后按证据强弱分级：值/价 <0.1 为 `non-comparable`；缺现金、路由未核验、双模型差距 >50%、极小价基任一为 `scenario`；否则 `comparable`。只有 `comparable` 的 `pointEstimateAllowed` 为 true。警告 `CASH_UNAVAILABLE` / `ROUTE_UNVERIFIED` / `MODEL_DISAGREEMENT` / `TINY_PRICED_BASE` 与分级对应；现金差距绝对值 ≥25% 另加 `CASH_DIVERGENCE`。全部只披露，不改公开值。
- 模型：`policyModel()` 只读归一化记录上的 `financial_institution` 标记；判定启发式在同一入口 `stockRecord.js` 的 `toStock()` 里执行一次（快照 provider、浏览器与发布值文件构建共用），所以页面与 artifact 不会对同一代码给出不同模型。内层区间仍由 `valueBand()` / `residualIncomeBand()` 生成（v3 语义），v4 外层的并集规则见上表。所有 `mid` 都等于公开点估计，必须落在区间内。
- 价格只进入安全边际。价格缺失给 `PRICE_MISSING`，过期给 `STALE_PRICE`，交易日无法确认给 `QUOTE_DATE_UNKNOWN`。使用历史快照报价时，安全边际随报价状态标注。刷新时美股财报链失败但报价成功，会沿用上次每股数据只更新报价并标 `SPLIT_UNVERIFIED`：其间若发生拆股，价格与每股数据可能不同口径；若失败原因明确是股份比例需要核验，还会把该记录标记为 `unit_unreconciled=true`，下一次官方构建必须拒绝，不能继续发布未经核验的报价单位。
- 快照：`toStock()`（`src/lib/stockRecord.js`）统一做拆股清洗与金融机构标记，浏览器和发布值文件构建走同一条路径。

## 2. 拒绝码（REASON）

一条记录要么是“数字 + 若干 warning”，要么是 `null` + 至少一个 reason。

| 代码 | 含义 |
| --- | --- |
| `NO_SNAPSHOT` | 没有可用的本地快照。 |
| `NO_EPS` | 快照里没有每股收益。 |
| `NON_POSITIVE_EPS` | 每股收益不为正，折现模型不出值。 |
| `BASE_QUALITY_INSUFFICIENT` | 有年度每股收益，但窗口内没有可形成正正式基数的干净完整财年，且不满足现金兜底：最新年度已确认非经营、同一财年且日期明确的现金不可用，或属于金融机构。 |
| `NO_GROWTH` | 没有可用的历史增速，且不符合「无窗但有报告盈利、基数为正则按 0% 起点」的条件。 |
| `NO_BOOK` | 金融机构需要正的每股有形账面价值。 |
| `NOT_FINITE` | 计算结果不是有限正数，不出值。 |
| `V4_INPUT_MISSING` | v4 上调层拿不到折现率、增速、正基数、终值或年数，拒绝出值。v3 已拒绝时优先保留 v3 原因。 |
| `V4_NO_POSITIVE_VALUE` | 上调后的基数在同一组假设下算不出正数，拒绝出值。 |
| `INDUSTRY_MODEL_PENDING` | REIT 或炼化的行业口径仍待验证，仅供试算，不出公开值。 |
| `CASH_UNRECONCILED` | 选定官方基数后，盈利估值与现金估值的对称差距大于 200%（更大边超过较小边约 3 倍），拒绝发布。50%–200% 改为取中点并发布。金融机构不走此现金核对。 |
| `UNSTABLE_BASE_REGIME` | 增速体制不确定（`REGIME_UNCERTAIN`：历史为负或窗口符号相反），且最近一期每股收益不为正，拒绝发布。同向差距不触发此码（如 Fiserv）。最近一期为正（如佳品零件）仍可出值。 |
| `UNIT_UNRECONCILED` | 全宇宙通用门禁：报价币种、企业申报币种或每股数据币种缺失/冲突；或每股数据币种与报价币种不同且没有正的有限 `per_share_fx_to_quote`；或快照显式标记源单位冲突。此时不出默认价，也不公开可执行估值 inputs，不展示拒绝态的历史每股图表。不得按 symbol 开名单例外，不得猜测汇率，也不得只按存托比例缩放仍为本币的数字。 |

## 3. 警告码（WARNING）

警告只披露，不改变计算；带 warning 的记录照常发布数字。

| 代码 | 含义 |
| --- | --- |
| `CAPPED_GROWTH` | 发布起点仍触到承保上限 15%。若起点已被留存能力收到 15% 以下，不再发此码。 |
| `NEGATIVE_HISTORY_GROWTH` | v2 旧义：历史增速为负，仍按负值外推并标注。新发布不再使用此码。 |
| `NEGATIVE_HISTORY_ZEROED` | 历史工件用语：负历史曾把起点和终值都传入 0%。新发布不再发出此码，改为 `REGIME_UNCERTAIN` 且终值仍为默认 4%。定义保留以便读取 v2 / 旧 v3 工件。 |
| `SHORT_HISTORY` | 发布增速只用了五年窗，或在没有窗口时按 0% 起点处理。五年单独窗口不再另加 10% 硬上限，也不再因此把区间向 15% 加宽。 |
| `REGIME_UNCERTAIN` | 长窗口为负，或十年与五年窗口符号相反。点估计仍按规则给出，区间可含终值 0。同向差距不再把更快窗口纳入区间，也不发此码。 |
| `OWNER_BASE_GAP` | 所有者收益模型下快照缺少可用的折旧摊销，因而无法单独核验 M≈D；基数仍用正常化收益，只披露不拒绝。 |
| `NO_WINDOW_ZERO_START` | 没有十年或五年窗口，但可重复盈利为正：起点 0%，再淡出到默认终值 4%。不是「永远零增长」。 |
| `GROWTH_ABOVE_RETENTION` | 历史窗口高于留存收益乘以回报所能支持的速度，发布起点已按再投资能力收紧。 |
| `RATE_FALLBACK` | 取不到当地十年期利率，折现率回退为 10%。 |
| `DISCOUNT_CLAMPED` | 折现率被夹到 0–50% 的公开区间。 |
| `PRICE_MISSING` | 快照里没有价格，安全边际留空。 |
| `STALE_PRICE` | 价格已经过期，只标注，不改变内在价值。 |
| `SPLIT_UNVERIFIED` | 沿用上次每股数据、只更新了报价；其间若发生拆股，两个数字可能不在同一口径。 |
| `SHARE_BASIS_UNVERIFIED` | 报价源没有市值，申报股数无法与报价单位交叉核对；待有市值源时复核股本总数。它只披露缺少交叉核对，不等于已证明股份比例或币种错配。已按核验表换算到报价单位的存托凭证，默认价不再停留在申报普通股单位，但股本总数仍未交叉核对。新增证券缺少可核验报价单位证据时不会仅靠此警告放行，而是 fail-closed 为 `UNIT_UNRECONCILED`。 |
| `STALE_DATA` | 估值采用较早的盈利期间。 |
| `EARNINGS_DATE_UNKNOWN` | 当前快照无法确认盈利期间。 |
| `QUOTE_DATE_UNKNOWN` | 快照报价的交易日无法确认。 |
| `MODEL_CAVEAT` | REIT 或炼化企业，模型口径仍属试算。 |
| `TERMINAL_CAPPED` | 终值输入高于折现率减 2 个百分点，按有效增速封顶。 |
| `CASH_DIVERGENCE` | v4 现金核对值与公开值的对称差距绝对值 ≥25%，只披露仍发布。v3 内层仍按自己的 25–49% / ≥50% 规则处理。 |
| `CASH_UNAVAILABLE` | 非金融但有值记录拿不到“最近三年连续且都为正”的现金，无法现金上调；该记录降为 scenario。 |
| `ROUTE_UNVERIFIED` | 金融机构 / 所有者模型的路由证据不足（缺行业列，且无营收加经营利润或现金流证据）；该记录降为 scenario。 |
| `MODEL_DISAGREEMENT` | 只用盈利基数与上调后公开值的对称差距 >50%，两种读法分歧大；该记录降为 scenario。 |
| `TINY_PRICED_BASE` | 公开值低于价格 10%，价基极小；该记录降为 non-comparable。 |
| `CASH_MIDPOINT` | 两边都能形成正估值且对称差距 50%–200%，公开值取中点；区间覆盖这两套估值。 |
| `LATEST_FY_BASE` | 历史工件用语：盈利与现金流同步抬升时两边曾改用最近完整财年。新政策不再发出此码，改为 `PERSISTENT_STEP_BASE`。定义保留以便读取旧工件。 |
| `PERSISTENT_STEP_BASE` | 最近两年均为干净年份并确认新盈利平台，基数改用最近三年加权正常化盈利。 |
| `THROUGH_CYCLE_BASE` | 历史工件用语：曾把高波动完整财年改用最多 10 年简单平均作为正式基数。新政策不再发出此码；检测函数仍保留作研究诊断。定义保留以便读取旧工件。 |
| `TTM_NONOPERATING` | 近十二个月盈利含重大非经营收益，未用于正式基数。 |
| `TTM_QUALITY_UNKNOWN` | 近十二个月盈利的非经营质量无法确认，未用于正式基数。 |
| `CASH_PERIOD_LAG` | 近十二个月盈利比年度现金截止日晚 180 天以上；仅提示，同期间年度现金仍可参与核对。 |
| `BASE_HISTORY_SHORT` | 完整财年不足三年，按短历史正常化。 |
| `BASE_QUALITY_REDUCED` | 部分完整财年被标为非经营或质量未知，已按 0.25 降低权重，且不得用于确认台阶。 |
| `BASE_CASH_CONFIRMED` | 没有干净正年份，但最新年度只是质量未知，且同一财年、日期明确的现金为正；基数取该年每股收益与现金中位数的较低者，不向上取中点。上一年度或日期缺失的现金不得用来清除质量拒绝。 |
| `CLASSIFICATION_UNVERIFIED` | 仅因缺列归入某一模型，且另一模型结果差异较大。 |
| `NORMALIZED_EPS` | 发布基数是可重复盈利，与最近一期报告每股收益相差 25% 或以上。 |
| `LIFE_BOOK_QUALITY` | 寿险公司的有形账面可能受债券未实现损益和递延获客成本扭曲，剩余收益结果应谨慎阅读。 |

UI 翻译键约定为 `reason_<CODE>` / `warning_<CODE>`，文案在 `src/i18n/legal-messages.js`，由 `src/main.js` 合并进 i18n。数据校验拒绝未知代码。

## 4. 发布值文件与 manifest

两个文件都只能由 `npm run intrinsic`（即 `scripts/policy-values.mjs`）生成，不要手改。构建函数在 `scripts/lib/policy-artifact.mjs`，写入与校验共用这一个函数，所以同一份输入得到同一份字节。

路径约定：`ARTIFACT_PATH` 由 `POLICY_VERSION` 派生为 `public/data/intrinsic/<version>.json`；`scripts/pages-smoke.mjs`、方法页下载链接与本文仍需同一次更新。`public/data/intrinsic/v1.json`、`v2.json`、`v3.json` 是已冻结的发布值，保留复现，不再被应用读取。v4 的变化与替换限制见 `RELEASE_V4.md`；v3 归档见 `RELEASE_V3.md`，v2 归档见 `RELEASE_V2.md`。

`public/data/intrinsic/v4.json`（`ARTIFACT_PATH`）：

| 字段 | 含义 |
| --- | --- |
| `schema` | 固定为 1。 |
| `policyVersion` / `policyHash` | `POLICY_VERSION` / `POLICY_V4_HASH`。 |
| `generatedAt` | 生成日期（`YYYY-MM-DD`）。 |
| `rates` | `{ asOf, CNY, USD, HKD }`；每行 `{ value, asOf, source, proxy? }`，HKD 为 `usd_proxy`。 |
| `universe` | `{ declared, snapshots, missing[] }`。 |
| `coverage` | `{ valued, refused, reasons{}, warnings{}, models{}, currencies{} }`，按稳定顺序排列。 |
| `crossListing` | 9 组 A/H 对照：`{ id, a, h, status: aligned|input-mismatch|not-valued, valueA, valueH, fxToA, valueHInA, epsFxDiffPct, growthDiffPp, valueDiffPct, bridge{eps{a,hInA,diffPct}, growth{a,h,diffPp}, book{a,hInA,diffPct}, discountRate{a,h,diffPp}}, reasons[] }`。H 的 EPS、账面值和估值先按 `fxToA` 折成 A 股币种；`valueDiffPct = (valueHInA / valueA − 1) × 100`，负值表示 H 更低。`aligned` 只表示 EPS 差不超过 5%、增长差不超过 2 个百分点且财报期间相同，不代表折现率或估值相同。只报告差异，不平均、不回写。`abs(valueDiffPct) > 25%` 另加 `VALUE_GAP` 并归为 `input-mismatch`；发布校验要求有未过期且覆盖当前差距的复核记录，否则阻断。当前 BYD 临时复核上限 55%、复核窗口 2026-11-27 至 2027-02-25（含首尾）；它是通用门禁下的限期披露，不是永久按 symbol 放行。 |
| `entries` | 以 `EXCHANGE:CODE` 为键，值来自 `publishedValue()`：`{ symbol, name, status, value, band, terminalShare, cash, price, priceDate, marginOfSafety, reasons[], warnings[], inputs{}, asOf, earningsDate, earningsPeriod, earningsSource, ratesAsOf }`。`cash` 为 `{ value, base, gapPct } | null`，是现金中位数按同一组假设算出的对照值，`gapPct` 为正表示现金值更高；不替代 `value`。`inputs` 含 v3 全部披露字段（`model, basis, eps, epsLatest, epsNormalized, cashMedian, baseKind, growth, growthWindow, growthCap, growth10, growth5, discountRate, terminalGrowthRate, years, yearsOfTerminalGrowth, tangibleBook, addToFairValue, currency, rate` 等），另加 v4 的 `ownerBase, cashModelBase, comparability, pointEstimateAllowed, crossModelGapPct`。`eps` 是实际用于折现的公开基数（v4 上调后）；`baseKind` 额外允许 `normalized-cash` / `earnings-cash-agreement`。`comparability` 为 `comparable` / `scenario` / `non-comparable`；`pointEstimateAllowed` 只有 comparable 为 true。估值区间是 v4 假设情景与内层区间的并集。 |

`public/data/manifest.json`（`MANIFEST_PATH`）：

| 字段 | 含义 |
| --- | --- |
| `schema` / `policyVersion` / `policyHash` / `generatedAt` | 与发布值文件一致。 |
| `dataAsOf` | 利率表日期。 |
| `universe` / `counts` | 与发布值文件的覆盖清单（`universe`）一致；`counts = { snapshots, valued, refused }`。 |
| `rates` | 与发布值文件的 `rates` 相同，便于页面单独读利率。 |
| `files[]` | `{ name, bytes, sha256 }`：`catalog.json`、`rates.json` 和清单内快照；发布值文件由校验重算比对。 |

### 4.1 发布状态 `public/data/publish.json`

每次刷新写出候选批次的状态与内容摘要，随发布安装和回滚。它不是页面输入，只供发布闸门与 CI 审计。

| 字段 | 含义 |
| --- | --- |
| `schema` / `status` | 结构版本；`ok`、`partial`、`verified-unchanged`、`rebuilt` 或 `blocked`。 |
| `blocked[]` / `partial[]` | 阻断与披露原因；blocked 时暂存不安装。 |
| `mode` / `scope` | 刷新模式（all/quotes/fundamentals）与范围（all/targeted/candidates）。 |
| `rates` | `{ requested, live[], kept[], failed[] }`；显式 `--rates=keep` 时 `requested=false`。 |
| `generatedAt` / `upstreamCheckedAt` / `latestPeriod` | 工件生成日、上游实际核验时刻、工件内最大报告期。刷新批次的核验时间不早于生成日。离线重算沿用已有核验时间，缺少记录时为 `null`。 |
| `batch` / `previousBatch` | artifact 与 manifest 对应字节的摘要及 Git 历史中上一不同批次。重复生成同批次保留其前序，回退可恢复原批次链。 |

`npm run snapshot` 在建好暂存工件后判定：所需链路全失败、定向代码失败、估值数低于上一批 90%、拒绝数增加超过 max(5, 声明数 2%)、任一市场失去全部估值、没有可用利率、存在 artifact 构建问题（含未经有效复核且绝对估值差超过 25% 的跨市场配对），或现金等模型门禁失败时为 `blocked`；局部失败保留旧记录与真实期间/日期并记 `partial`；供应商成功而期间未更新记 `verified-unchanged`。失败保留的报价或财报不改变旧行日期。手工 `npm run intrinsic` 写 `rebuilt`。阈值取自上一发布批次的覆盖，不用 120 天统一线。

## 5. 刷新、发布与校验

```bash
npm run snapshot     # 刷新 public/data/*.json、rates.json 与 publish.json（本机运行，闸门可阻断安装）
npm run intrinsic    # 生成 intrinsic/<version>.json、manifest.json 与 rebuilt 状态
npm run verify:data  # 数据与发布状态校验
npm run verify:data -- --check-lineage  # 同时对照 Git 历史的前序摘要
npm run audit:policy:diff                # 离线输出 v1 到 v2 的全量逐标的差异
npm run refresh      # 暂存生成快照与估值，随后校验
npm run verify       # lint → test → test:real → verify:data → smoke:pages
```

`npm run verify:data`（`scripts/verify-data.mjs`）逐项检查：

1. `POLICY_V4` 的 sha256 等于 `POLICY_V4_HASH`；内层 `POLICY_V1` 仍须等于 `POLICY_V1_HASH`；
2. committed artifact/manifest 可由已提交文件重算且字节一致（否则 `run npm run intrinsic`）；
3. `publish.json` 存在且状态允许发布。`batch` 与重算的 artifact/manifest 字节一致，`generatedAt` 与 artifact 相同，`latestPeriod` 等于工件最大报告期。刷新批次的 `upstreamCheckedAt` 须不早于生成日，`rebuilt` 可沿用此前的核验时间或记录为未知。部分刷新及离线重算的未知核验时间会产生提示。
4. `generatedAt` 距 120 天（`staleness.fundamentalsDays`）以内；超过只打 `warn`，不使校验失败（口径是“保留并标注”，过期由数值上的 `STALE_DATA` 披露）；
5. CNY/USD/HKD 都有利率行；`asOf` 超过 10 天（`staleness.ratesDays`）同样只 `warn`；缺利率行本身仍是硬失败；
   这样 `verify:data` 的结果只取决于已提交文件，不取决于运行当天的日期（CI 不会在刷新后第 11 天开始因无关提交变红）；
6. `scripts/watchlist.json`、已提交快照、`catalog.json`、artifact entries 四者集合一致；
7. manifest 里每个文件的 bytes/sha256 与磁盘一致；
8. 每条 entry 的 reason/warning 都是已知代码，且带 `inputs.rate`；
9. 快照 schema 的必需键存在；9 组 A/H 对照齐全；抽样重算 `SHSE:601398`、`NASDAQ:AAPL`、`NYSE:TSM` 一致（用 `publishedValue()` 带年度序列）。

CI（`.github/workflows/pages.yml`）与本地 `npm run verify` 跑同一链；冒烟与浏览器套件另列。

## 6. 覆盖清单与替换

公开覆盖以 `scripts/watchlist.json` 为准。快照、搜索目录和发布值的证券集合必须一致，拒绝估值的证券保留条目和原因。

替换记录（只换标的，不改口径）：

- `HKSE:00823`（领展房产基金）：东方财富没有可用数据，换成 `HKSE:00002`（中电控股）。
- `NYSE:XOM`：2026 年该 ticker 指向新的控股实体，SEC facts 不可用，换成 `HKSE:00066`（港铁公司）。

扩容先走[暂存流程](DATA_SOURCES.md)，通过核验后同步覆盖清单和生成数据。正式刷新用 `npm run refresh`；新增或替换后必须通过覆盖集合一致性检查。

本批扩容保留了原有 150 只的快照及默认估值，用同一份利率计算新增 350 只美国上市证券。新增名单以 2026 年 6 月底 Vanguard 500 Index Fund 权重排序，通过 2026 年 11 月 18 日 SPY 持仓的 CUSIP 与代码核对；收盘价使用 11 月 18 日的公开历史行情，财报按 SEC CIK 核验。存在未核实股本事件或无法对齐证券与财报的候选留在暂存报告中。[权重原表](https://www.sec.gov/Archives/edgar/data/36405/000003640526000473/0000036405-26-000473-index.htm) · [SPY 官方持仓](https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-sp-500-etf-trust-spy)

## 7. 当前发布（示例）

以下数字随 `npm run refresh` 变化，**以 `public/data/intrinsic/v4.json` 为准**：

- v4 工件 `generatedAt` 2026-12-05，政策哈希 `8fd97b88622111b25b4deaba3586bc5a6ba74aaa95743ee27ca5c3e88273eefc`，文件 SHA-256 `20b664f825be496f6aa02b614a518213ca3d6f88e7f3d955994c91a21f63a270`。本批只用现有 1119 条快照离线重算，没有新的网络刷新；`publish.status` 为 `rebuilt`、`mode=intrinsic`、`scope=all`，沿用真实上游核验时间 `upstreamCheckedAt` 2026-11-28T00:31:09.502Z，无 `partial` / `blocked`。
- 利率沿用 2026-11-25 快照：CNY 1.5914、USD 4.85、HKD 4.85（美元代理），`rates.asOf` 2026-11-26。官方折现率仍是人民币 10%、美元与港币 11%。当前已提交快照没有经核验的 `reporting_currency`，读时派生；这是数据缺口，不是为 A/H 写特例。
- 声明、快照与估值条目仍各 1119 条，有值 907 条、拒绝 212 条，与 v3 工件的 907 / 212 相同：v4 只改变公开值和披露，不改变覆盖。拒绝原因：`NO_GROWTH` 127、`NON_POSITIVE_EPS` 76、`NO_EPS` 54、`CASH_UNRECONCILED` 46、`UNSTABLE_BASE_REGIME` 13、`BASE_QUALITY_INSUFFICIENT` 13、`UNIT_UNRECONCILED` 7、`INDUSTRY_MODEL_PENDING` 3。同一证券可能有多个原因。
- 可比性：`comparable` 558、`scenario` 323、`non-comparable` 26；349 条有值的 `pointEstimateAllowed` 为 false，页面标“情景值”或“不可点估”，对比页最佳值只从 `comparable` 里选。`scenario` 的来源互有重叠：`CASH_UNAVAILABLE` 267、`ROUTE_UNVERIFIED` 48、`MODEL_DISAGREEMENT` 33、`TINY_PRICED_BASE` 26。现金核对值存在 567 条（含未触发上调的一致记录）；差距绝对值 ≥25% 的 `CASH_DIVERGENCE` 186 条只披露。
- 公开基数构成：`normalized-cash` 279、`earnings-cash-agreement` 288、`normalized` 319、`persistent-step` 58、`median-fallback` 17、`midpoint` 6、`short-history` 2；拒绝记录无基数。模型仍为 `owner` 1032、`residual` 87。增长率中位数 5.96%。
- 有值且有价的 907 条中，安全边际为负（高于价）335 条，中位 −43.85%，p10 −192.78%，p90 +38.35%；v3 同口径为 353 条、−48.47%、−209.16%、+35.08%——上调使高估程度略收窄，但不是全面转正。
- 警告：`STALE_PRICE` 1119（报价日 2026-11-25 距工件日 10 天）、`STALE_DATA` 261、`SHARE_BASIS_UNVERIFIED` 595、`CASH_PERIOD_LAG` 753、`NORMALIZED_EPS` 497、`PERSISTENT_STEP_BASE` 292、`REGIME_UNCERTAIN` 200、`SHORT_HISTORY` 216、`CAPPED_GROWTH` 153、`NO_WINDOW_ZERO_START` 148、`BASE_QUALITY_REDUCED` 75、`GROWTH_ABOVE_RETENTION` 56、`CLASSIFICATION_UNVERIFIED` 25、`OWNER_BASE_GAP` 25、`TTM_QUALITY_UNKNOWN` 19、`EARNINGS_DATE_UNKNOWN` 16、`TTM_NONOPERATING` 14、`RATE_FALLBACK` 7、`BASE_CASH_CONFIRMED` 7、`BASE_HISTORY_SHORT` 4、`MODEL_CAVEAT` 3、`LIFE_BOOK_QUALITY` 3。`CASH_MIDPOINT` 仍 133 条（内层 v3 路径）。现行工件不发出 `NEGATIVE_HISTORY_ZEROED`、`NEGATIVE_HISTORY_GROWTH`、`LATEST_FY_BASE` 或 `THROUGH_CYCLE_BASE`。
- 币种覆盖仍是报价侧：CNY 50、USD 1018、HKD 51。REIT/炼化的 O、WELL、PSX 仍为 `INDUSTRY_MODEL_PENDING` + `MODEL_CAVEAT`，仅试算。
- 前后差异、未满足的替换条件与回滚见 [RELEASE_V4.md](RELEASE_V4.md)。本批没有改报价日期、财务数值或 `as_of`。

## 8. 默认估值的适用边界与升版验证

v4 是实验发布层，不是已验证的新估值理论。独立复核（`eval/V4_REPLACEMENT_REVIEW_20261128.md`）给出的替换准备度为 2.1/5：完整替换 v3 为 NO-GO，只能作为本地预览或影子口径继续验证。已满足的是工件重建、数据校验、回滚退回 v3、可比性分级披露和冻结回放；未满足的是完整浏览器链路、独立价格/现金目标检验、达到预定样本量的安全边际检验，以及 349 条情景值在生产链路里被当作点值的历史习惯。满足条件和证据缺口以该复核为准。

个股页、自选与对比共用每家公司在同一时点的一个默认公允价值。适用路径由系统按企业经济特征与数据质量确定。方法页提供[历史研究数据](../public/research)。

公开默认估值由发布脚本依据财务数据与版本化规则生成。按财务特征和数据条件选择适用的估值方法，新增股票的常规成本是补齐并验证数据源。默认估值的增长率、折现率或现金流加回比例由适用规则导出。实际财报中的数据修订仍可附原始来源记录。

新口径用多家公司和多个披露时点验证。每次复算仅使用当时可取得的财报与市场数据，对照现行 v1 和不增长的简单基准，检查现金流或盈利预测偏差、相近输入下估值是否稳定、币种及股本口径、缺数据时的结果，以及能持续生成默认估值的比例。公司个例可用来定位异常和检验规则的边界。覆盖资格取决于数据和模型适用性，无需逐只研究员审批。

股价只参与安全边际。测试应覆盖交易日无法确认、上一交易日有可用价格和报价已过期的情况。基本面估值、近期报价及手动试算分别记录输入。公开默认值与页面修改参数后的试算使用同一套可复算方法。
