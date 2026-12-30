# V4 专业估值改进首轮：发布前隔离批次验收（2026-12-30）

状态：**首轮交办的第一批（M0 隔离与本地发布预检）已在本地完成；未推送、未部署。** 公开主张仍为 `research-preview`，自动筛选仍为暂停（当前 0 条）。本批只撤下已确认的问题数字并修正说明，不恢复任何受影响估值，也不替代 58 条复核和全量 1,119 条扫描。

> 后续（2026-12-30 续）：优先队列复核与全量扫描新增 ELV、VICI、ELS，公开批次现为 8 条撤下（929 有值 / 190 拒估）；见 [V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md](V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md)。本页其余数字保留为第一批历史记录。

执行依据：[专业估值工具改进实施方案](VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md) §3.1、§4.3、§5.1 与 §11 首轮交办。

## 1. 冻结基线与问题登记

- 基线提交：`36c005f99b4d1c8361860bbb29ee95a6f62715f6`；批次：`c99f1480…`；政策：`v4` / `04c9ce77…`；生成日：2026-12-29。
- 归档：[baseline-2026-12-29](../scripts/research/baseline-2026-12-29/README.md)。按提交的精确字节保存 v4 工件、当前 v3 比较器、暂停信号、manifest、publish、rates 和五条问题证券的原始快照；`manifest.json` 记录长度、SHA-256 和 Git blob。
- 基线全集 1,119 条（有值 937 / 拒估 182）；暂停信号当前 0 条，`lastQualified` **42 条**。这 42 条是按基线批次当时 V4.4 规则重算的参考清单，**不是暂停前最后批准的名单**；[冻结摘录](../scripts/research/baseline-2026-12-29/known-issue-and-reference-excerpt.json)保留全部旧条目和参考行。
- 五例逐证券登记（含原表、影响字段、发现日、关联证券、处理状态与待核事项）：[known-fact-issue-register-2026-12-30.json](evidence/known-fact-issue-register-2026-12-30.json)。

| 证券 | 已确认问题 | 原公开路径与金额 | 处理 |
| --- | --- | --- | --- |
| NASDAQ:BPOP | 银行控股公司被当作普通企业；SEC 10-Q（2026-09-30）披露为 financial holding company，SIC 6022 | `owner-funding-consistent`，$188.49，边际 +30.26% | 撤下；待按银行模型重建与独立复算 |
| NASDAQ:WTFC | 银行控股公司被当作普通企业；SEC 2025 10-K，SIC 6022 | `owner-funding-consistent`，$154.55，边际 +15.04% | 同上 |
| NYSE:RJF | 银行控股兼证券经纪商被当作普通企业；SEC FY2026 10-K，SIC 6211 | `owner-funding-consistent`，$181.90，边际 +15.22% | 同上 |
| NASDAQ:UBSI | 银行控股公司被当作普通企业；SEC 2025 10-K，SIC 6022 | `owner-funding-consistent`，$38.35，边际 −8.63% | 同上 |
| NASDAQ:IBKR | 剩余收益路径正确，但旧每股有形账面约 $46.01 把合并权益中的非控股权益算给普通股股东；SEC 2025 10-K：母公司权益 $5,363m、非控股权益 $15,109m、合计 $20,472m（百万美元），期末 Class A 445,439,458 股 | 已走 `residual-income`，旧值 $33.88 | 撤下；待母公司权益、交换权、无形资产和期末股数的权益桥及独立复算 |

IBKR 的旧每股账面（$46.01）与「合并权益 ÷ Class A 股数」约 $45.96 的方向一致；母公司普通股权益 ÷ Class A 股数约 $12.04（未扣无形资产，仅用于定位权益范围错误）。**这些都不是修正后的目标值**，不把评审中的 $11.97 或 $14.93 当作修复目标。

## 2. 隔离规则和公开出口

**一条共享规则。** `src/config/knownFactIssues.js` 保存五条事实记录，`src/lib/publicationWithholdings.js` 用同一规则生成撤下后的值、明细/摘要和客户端输入。新增原因码 `KNOWN_FACT_ISSUE_WITHHELD`；它不是模型拒绝原因。模型代码、阈值、政策常量、历史 replay 规则均未改动，政策哈希仍为 `04c9ce77…`。

**发布出口。**

- `scripts/lib/policy-artifact.mjs` 在 v4 工件写出前应用规则；只有 v4 当前发布工件应用，当前 v3 比较器和历史工件各自按原规则复算。
- 撤下条目 `status='refused'`、`inputs.model='withheld'`；`value/band/extendedBand/cash/terminalShare/marginOfSafety/scenarioMarginOfSafety/comparisonStatus/pointEstimateAllowed` 全部不可用。
- 输入只保留报价/币种/单位口径、费率来源和原因元数据；`eps/base/growth/discountRate/tangibleBook/valuationPath/fundingRoe/valueDrivers/cashBridge/成本诊断` 等可执行估值输入不进入公开条目。报价、名称、报价日、证券代码、业绩日期和费率来源保留。
- `scripts/lib/policy-delivery.mjs` 的明细与摘要使用同一规则；被撤下条目的 `pe/pb` 也不发布，摘要中带 `withheld` 记录与具体原因。
- 开发服务器和 dist 构建中的五条快照由 Vite 插件按同一规则截断（保留报价/证券信息，删除财务、图表和试算字段）；仓库原始快照保留用于日后按原表重建。源 manifest 仍记录原始快照哈希。

**客户端与旧输入回退。**

- `src/api/policy.js` 在明细与摘要读取处再次应用规则，因此新版客户端即使读到旧 release body 也不会恢复旧金额。
- `src/api/stock.js`、`src/api/indicator.js` 在 `resolve()` **之后**应用掩码：live、缓存回退和快照回退都走同一道门；财务表/图表的空状态与详情一致。
- `DcfCalculator.vue` 对五条记录清空默认试算种子（EPS、增长、折现率、终值、年限、账面）；保留报价。用户完整填写输入后仍可手动试算。旧值不再进入反推、压力、敏感性、桥图和试算默认值。
- 个股页在发布详情加载失败时给出重试按钮；`StockDcfPage.reload()` 先清除发布元数据的内存读取缓存再重新读取，使重试和重连后的读取重新核对当前批次。
- 撤下页面显示具体原因、问题编号和 SEC 原始披露链接；报价与证券身份继续可见；不再展示旧默认值、区间、压力、反推或图表。

**参考清单。**

- 暂停信号工件重建后当前筛选仍为 0 条；参考表由 42 条变为 39 条：移除 `NASDAQ:BPOP`、`NASDAQ:WTFC`、`NYSE:RJF`；UBSI 与 IBKR 原本不在参考表。
- `reference.kind='recomputed-reference'`、`notApprovalRecord=true` 写进暂停信号 JSON；页面与中英文文案明确写「按 {date} 工件重算的参考清单」，不再称「上一批 V4.4 筛选结果」。客户端还按同一规则过滤旧 release body 中的问题条目。

## 3. 主区间与现金对照说明

- 当前 v4 的 `valuation_band_note` 改为：同一模型在折现率上下、起始增速上下（受模型上限约束）的四种组合下得到的范围，**不是概率或置信区间**；**现金估值只作单独对照，不并入主区间**。
- v3 旧义保留为 `valuation_band_note_v3`，由发布版本选择；v4 使用 `warning_CASH_MIDPOINT_v4` 说明旧中点含义不再适用于 v4，旧 `warning_CASH_MIDPOINT` 仍供历史 v3 文件阅读。
- `MethodPage` 与 `PolicyProvenance` 都按版本选文案；`comparability_desc` 改为说明模型适用性或数据条件不足，不再把情景状态归因于「随现金口径变化」。

## 4. 批次差异

[publication-withholding-diff-2026-12-30.json](evidence/publication-withholding-diff-2026-12-30.json) 记录逐条旧/新对比：

- 只改变五条条目，其余 1,114 条工件条目逐字节相同；源快照未改。
- 覆盖：有值 937 → **932**，拒估 182 → **187**，新增原因计数 `KNOWN_FACT_ISSUE_WITHHELD=5`；模型计数 `withheld=5`。
- 当前批次：`1840ef63a65ad4b6140a7a1b44fcc1de8c70c40ef7f1ced31030839198dbfca2`（`previousBatch=c99f1480…`）；`generatedAt=2026-12-29`，`publish.status=rebuilt`，`mode=intrinsic`；旧批次/旧工件冻结保留。
- 工件 SHA-256：`9986b8dd10fd77a3b3c931fa9a11091d827092aa9724df1eda38658dc54a8e2c`；manifest `65f629fb7ffe6a1f670cd3721c493f34399bf82c4b414d95b32720cb417c3ced`；signals `30f749a368c79195c5813939eb46604bb10e67a26e38255a93093b86a284231e`。
- 政策哈希：`04c9ce77…` 未变；当前 v3 比较器摘要仍为 `a261d12a…`。

## 5. 测试与本地发布预检

**最终结果。**

- `npm run verify` 退出 **0**：lint；**160 个文件 / 1314 项单测**；`test:real` **17/17**；`signals:check`；`verify:data`；prospective 检查、公开主张检查与 bank 系列检查；`smoke:pages`；全部通过。
- `npm run research:check` 退出 **0**；`research:kernel` **8/8**；`research:cash-path -- --check` 通过；`verify:data -- --check-lineage` 通过。
- 最终构建使用 `VITE_BASE=/valueprobe/`、`VITE_TRANSPORT=direct`、`VITE_SITE_URL=https://logic-coder.github.io/valueprobe/`；`npm run smoke:pages -- --built` 通过；`npm run test:e2e:upload` **10/10**（含新增的 dist 快照/BPOP 交付与页面检查）。
- 本地预检：[v4-publication-isolation-preflight-2026-12-30.json](evidence/v4-publication-isolation-preflight-2026-12-30.json)，`ok=true`、`issues=[]`；release `7e07a3e2c2d7bc297b32`，batch `1840ef63…`；读取 1,119 个 detail 与 summary 行；当前状态计数：`eligible 192`、`scenario 653`、`nonComparable 62`、`comparisonStatus 25`、`refused 187`；暂停信号当前 0、参考 39，元数据哈希一致。
- 全量 Playwright（开发服务器）：**139 passed / 3 skipped**；3 个 skipped 中，2 个是子路径/离线场景（已用 `PW_BASE=1 PW_DIST=1` 单独运行 `base-path.spec.js`，**2 passed**），1 个是仅由 `rehearse:pages` 提供的快照 variant。本批 5 项撤下、旧缓存、失败重试、旧 release body 和全手输试算场景均通过；`npm run test:e2e:upload` 另有 10 项通过（含 dist 快照和交付 JSON 安全检查）。

新增/更新的定向回归：

- `tests/unit/professional-isolation.test.js`：冻结基线字节、四条错误路由与 IBKR 权益反例复现、shared rule 对值/输入/压力/上下文/图表的清理、当前工件与参考表撤下、版本化文案。
- `tests/unit/publication-delivery.test.js`：发布明细/摘要撤下，以及新版客户端读取旧 release body 的再次门控。
- `tests/e2e/publication-withholding.spec.js`：BPOP 详情无旧金额、保留报价；旧缓存与旧图表不恢复；详情失败后页内重试；全手输试算仍可计算。
- `tests/e2e/upload-gate.spec.js`：构建后的 dist 快照和交付 JSON 不泄露旧试算字段/金额。

## 6. 边界与后续

- **五条仍未恢复**：B1 身份/路由和 B2 权益/股数桥的源表重建、输入变化、影响范围和独立复算尚未完成；本批只交隔离，不把隔离当修复完成。
- 58 条正边际含参考记录以及 UBSI、IBKR 的逐条复核、全量 1,119 条主体/路由/权益风险扫描不在本批；按方案后续执行。
- 当前 v3 比较器仍按原有规则生成，是信号规则的比较臂/研究对照，不是五条证券的当前页面估值；参考表已排除问题条目。公开主张仍 `research-preview`，自动筛选暂停。
- 当前政策的历史验证仍无匹配证据；未读取新 outcome；未改预注册、阈值、模型或政策。
- 本批不推送、不部署；上线需后续明确授权和独立复核。
