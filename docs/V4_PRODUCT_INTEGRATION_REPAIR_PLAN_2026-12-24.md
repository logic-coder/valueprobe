# ValueProbe 产品一致性与数据契约修复实施方案（修订版）

日期：2026-12-24。状态：待执行，本轮只修订方案。

基线：`main` = `d499203072a36026c26e70f010756ef5c2129cd0`（已推送、线上版本）。依据：2026-12-24 第二份独立评审、第一份评审、以及本日在 `d499203` 工件上重新读取的计数。本版替代上一版方案，不替代任何代码、工件或研究记录。

## 1. 决策摘要

- **本轮唯一目标是让同一个估值决定只被构造一次、解释一次、计算一次。** 不再增加模型、系数、阈值，不调整资格规则。
- 先统一 `ValuationContext` 与唯一估值入口 W1，清掉拒估记录的 v3 残留 W2；再让标准化结果成为显式值 W4，逐家校正币种并统一四层币种证据 W3；最后让反推解回代正向融资约束 W5。执行顺序固定为 **G0 → W1 → W2 → W4 → W3 → W5 → G5**。
- 基线不是目标覆盖率。919 有值、190 可点估、187 有正式 margin 只用来做前后对账；修复后有任何变化，必须能归因到具体错误契约，不能用调阈值、挑公司或改期望值换回原来的计数。
- 任何时刻保持：信号 `paused`、当前 rows 0、retained 39；研究验证 `blocked`；公开 claim `research-preview`。不推送、不部署，最后是否发布由所有者决定。

## 2. 基线与问题的确切边界

### 2.1 计数只是对账锚点

| 指标 | `d499203` 工件 |
| --- | ---: |
| universe | 1,119 |
| valued | 919 |
| refused | 200 |
| comparability: comparable / scenario / non-comparable | 190 / 676 / 53 |
| pointEstimateAllowed=true | 190 |
| marginOfSafety 非空（正式安全边际） | 187 |
| 信号 | paused；rows 0；retained 39 |
| 研究验证 | blocked；`promoted=false` |

190 与 187 的 3 条差是 `NASDAQ:NTES`、`NYSE:VIPS`、`NYSE:ZTO` 的 `QUOTE_UNIT_UNVERIFIED`，不能把 `pointEstimateAllowed` 直接当作“已有正式 margin”。

有值记录必须按 **`valuationPath`**，不能按 `inputs.model` 路由：

| valuationPath | valued | pointEstimateAllowed=true | marginOfSafety 非空 |
| --- | ---: | ---: | ---: |
| `owner-funding-consistent` | 594 | 120 | 117 |
| `residual-income` | 80 | 70 | 70 |
| `cash-conversion-proxy` | 154 | 0 | 0 |
| `assumed-payout-proxy` | 91 | 0 | 0 |
| 合计 | 919 | 190 | 187 |

其中 839 条 valued 的 `inputs.model` 都是 `owner`，包括 245 条代理路径。所以 `inputs.model` 只能当旧展示分类，不能充当模型路由。`valuationV4.js` 还能产生 `reported-payout-proxy`、`unfunded-growth-proxy`；路由函数必须覆盖全部六种取值，对未知值明确失败，不能落回 `presentValue`。

### 2.2 已确认的缺陷和量级

| ID | 基线事实 | 说明 |
| --- | --- | --- |
| W1 | 敏感性中心值有 645/919 与正式值不一致；117 条正式资格/边际口径不一致；9 条方向翻转；7 条跨 10% 门槛。 | QCOM 正式 152.00 / −11.1%，敏感性中心 170.72 / +1.1%。当前 UI 的 `buildSensitivityGrid(...)` 是另拼参数：漏传 `ownerEarnings`、`fundingRoe`，而且对代理路径用了 `eps` 而不是 `reinvestedBase`。 |
| W2 | 200 条 refused 中 17 条仍带数值 `marginOfSafety`，全部是 `V4_NO_POSITIVE_VALUE`。 | 例 HKSE:03690 −2043.96、NASDAQ:AEIS −417.98。`publishedValue` 的 refused 分支 `...v3` 继承了旧结果；清掉 value/band 不等于清掉所有衍生字段。 |
| W3 | 44 条 valued 港股的 `inputs.reportingCurrency=CNY` 与 `inputs.unitBasis.reportingCurrency=HKD` 冲突；HSBC 三处报告币种线索不一致。 | 当前币种选择会回退到 `fundamentals_currency` 或上市地。HSBC 的 USD 复算 97.83 → 92.61 只是待证据复核的探针，不是可预填的正确答案。 |
| W4 | `standardizedAnnual()` 查 `UNIT_MEMORY` 并以 `supplied === memory.rawAnnual` 判断是否已转换；同一数组 `.slice()` 就绕过。 | MSFT 合成反例：原数组 305.68 / scenario；浅拷贝 464.47 / comparable。是对象身份依赖，不是两套财务事实，也不表示线上 MSFT 已错报。 |
| W5 | `impliedOwnerGrowth` 只解数值根，不检查正向 `externalFunding`。 | base=10、g0=1%、fundingRoe=3.9%、gT=4%、r=10% 时，正向有外部股权现值约 2.45，反推仍给出 solved / g=1%。起点增速低于 R 也可能因终值 gT>R 触发。 |

## 3. 改后的契约：先定结构和不变量，再写代码

### 3.1 五个边界清楚的量

| 名称 | 内容 | 禁止包含 / 禁止依赖 |
| --- | --- | --- |
| 标准化输入 `PreparedStock` | 一次标准化同时得到的 `{ stock, annual, units }`，三者不可拆开传递，可 JSON 往返和 `structuredClone`。 | 不靠 WeakMap、闭包、对象引用或 Vue reactive 包装表示“已经标准化”。 |
| `ValuationContext` | 一次已决定的估值路线、数量假设、币种和来源（含 policy 版本/哈希、symbol 等身份字段）。由发布时的证据选择结果构造，也可由显式手工试算构造。 | **不含报价、margin、资格、呈现文本，也不读取 UI 表单或当前行情。** 同一 context 重算不得重新选择路线。 |
| `ValuationOverrides` | 用户主动改的少量假设，如基数、增长率、折现率、终值增速、年期。白名单字段、逐项校验；只生成派生 context，不修改原 context。 | 不能通过改假设隐式更换路线；不能借 override 改 policy/route/阈值。 |
| `ValuationResult` | 由 `runValuation(context, overrides)` 返回：未舍入值、按统一规则舍入的展示值、同模型 `band`、各现值组成、实际生效终值、可行域状态（如 `externalFunding` / `externalEquityPv`）及状态码。 | 不能顺带产出“正式 margin”；正式资格不属于价格计算。 |
| `QuoteView` | 用报价对 `ValuationResult` 做的独立比较层：报价日期、试算 margin、是否可进入官方比较及其理由。 | 不能回写经营假设。正式资格只认发布工件的判定；试算 margin 永远不冒充正式资格。 |

数据流固定为：

```text
snapshot → standardizeStock(raw) → { stock, annual, units } → publishedValue(prepared)
                                     发布证据选择只做一次，留下 inputs / value
                                                │ buildPublishedContext(entry)
                                                ▼
                                       ValuationContext ── overrides ──► runValuation
                                                │                         │
                                  sensitivity / band / reverse / stress ◄─┤
                                                                          ▼
                                                              ValuationResult
                                                                          │
                                                    quote（只在比较时进入）─┴─► QuoteView
```

`buildPublishedContext(entry)` 只从已经发布、已经舍入的 `inputs` 和元数据构造一个规范化值，不扫描 annual 来重新决定模型，也不重新取行情。默认上下文落在这个工件上。若某条旧 `inputs` 不足以无损表达计算，才把缺失字段写入发布侧（持久化），并同时给回填测试；不能让 UI 自己猜。

### 3.2 路线分派表（W1 的实现准绳）

| valuationPath | 真正被折现的数量起点 | 主值内核 / 区间 | 反推内核（同一路线的逆） |
| --- | --- | --- | --- |
| `owner-funding-consistent` | `base = inputs.eps`；再传 `fundingRoe` 与逐期形成的能力约束 | `fundingConsistentOwnerEarnings`；`fundingConsistentOwnerBand` | `impliedOwnerGrowth`，解后必须回代正向检查 |
| `residual-income` | `base = inputs.eps`、`tbv = inputs.tangibleBook`、`fadeYears = inputs.residualFadeYears` | `residualIncomeValue`；同一模型的 residual band | `impliedResidualGrowth`，用同一组参数 |
| `cash-conversion-proxy`、`assumed-payout-proxy`、`reported-payout-proxy`、`unfunded-growth-proxy` | **`inputs.reinvestedBase`，不是 `inputs.eps`**；`tbv=0`、`addToFairValue=false` | `presentValue(...)`，沿用同一增长淡出、年期和终值；对应比例来自发布输入 | `impliedGrowth` 也必须用同一个折现基数，不能另拿 `eps` |

- 主路线是 owner 时，UI 的 `ownerEarnings` 布尔开关由 `route === owner-funding-consistent` 直接决定，不再由 `model === owner && basis === eps && valuationPath === ...` 拼出来。
- `terminalReturnMode=maintain` 是发布主路线；`converge-to-cost` 是同一 context 的具名诊断，不许在边界微调时自动换入。
- 改基数：owner/residual 的基数就是新基数；代理路线必须按已保存的可分配比例/同一关系同时重算 `reinvestedBase`。默认锚点取发布值的 `reinvestedBase`，不让二次四舍五入把中心值挪走。需要专项测试覆盖“改基数后再恢复”。
- 用户若显式选择另一种模型或现金流口径，必须用 builder 生成一个新的、标为试算的 context，再走同一 runner；它不是官方 context 的两种内部算法，也不能获得正式资格。手工 DCF 同样如此，保留其可用性但不宣称是发布路径。
- `marginStress.js`、`continuationStress` 等由已发布 context 推导的压力值不留自己的公式分支；压力变动是带名称的 override。没有 pointEstimateAllowed 的条目不能因为重算就有机会进入正式排序。

### 3.3 要有自动断言的不变量

| 编号 | 不变量 |
| --- | --- |
| I1 | 对发布工件中所有 valued 记录（G1 基线为 919 条），发布值 = 由发布 inputs 构造的 context 默认重算值 = 无 override 的敏感性中心值（按发布精度到分）。trials、grille、reverse、stress 不另造中心；W3 后记录数变化不改变这条不变量。 |
| I2 | 默认 context 的 band / terminalShare / cash / effectiveTerminalGrowth 等已有派生字段与工件一致；只有最终允许比较的记录才有正式 margin（基线 187 条），其他记录没有新的“正式 margin”。所有差异都列为字段差异，不能只看 headline。 |
| I3 | 改价只改 margin、反向求解目标和比较层，不改 value、band、route、任何经营假设，也不能改敏感性表的数值。 |
| I4 | 仅复制、序列化、再次反序列化 `{stock, annual, units}` 不得改变任何值、band、资格或 margin；同一经济事实的等价单位变换同值。 |
| I5 | 任一 `status=refused` 都没有数值化的估值、区间、现金、margin 或反推字段；拒绝原因和证据仍保留。 |
| I6 | 任何带 `growth` 或终值增速超过资金回报率的反推，只要同参数正向返回 `externalFunding=true`，就不能是 `solved`。`solved` 必须同时过残差和正向复验。 |
| I7 | 资格是独立比较层的结论；数值存在不等于允许点估，也不等于有公开 margin。所有列表、详情、导出、比较、压力表都只读一个资格来源。 |
| I8 | 官方工件的默认结果只能由发布 context 生成；UI 不从 `policyInputs` 各字段另拼模型参数。 |

## 4. 工作包

### W1（P0）统一 `ValuationContext` 与唯一估值入口

**文件**：新增 `src/lib/valuationContext.js`（可再拆一个 `valuationRun.js`）；`src/lib/sensitivity.js`、`dcf.js`、`valuationV4.js`、`marginStress.js`、`src/components/DcfCalculator.vue`、相关 store/provider、unit/e2e/fixture。

**实现步骤**
1. 定义纯值、可序列化的 route 判别联合：`valuationPath` → 所需字段；写 `buildPublishedContext(entry)`、`buildTrialContext(...)`、`withOverrides(ctx, overrides)`、`validateContext(ctx)`。不放 Vue reactive 对象进去，不把 context 的构造写到组件里。
2. 写唯一的 `runValuation(context, overrides)`：按上表路由；返回 `rawValue`、统一舍入的 `value`、`band`、同模型组成、`effectiveTerminalGrowth`、约束状态。`externalFunding` 只是结果状态，不改变 route。未知 route、缺必需字段或 override 不合法时返回明确失败，**不许 fallback**。
3. 让正式生成器的证据选择结束于一个 context，并用同一个 runner 计算 value、主 band 和 diagnostics。证据选择（边际 ROE、ROE fade、基础数据选择、风险补偿）仍只在发布时做一次；UI 默认值完全取自已发布的 context，不重新做这些判断。
4. 改调用关系：`buildSensitivityGrid(context, override?)` 只做“坐标 → withOverrides → runValuation”的循环，自己不再 import DCF 内核；中心格子与无 override 的默认计算调用同一个函数。`valueBand`、三个反推选择、`marginStress` / `continuationStress` 均由 runner/context 提供。组件中删除 `presentValue`、`residualIncomeValue`、`fundingConsistentOwnerEarnings`、`implied*` 等直接定价 import，用结构测试卡住。
5. 表单仍是编辑缓冲，但提交给 runner 的只能是 `overrides`；默认基线、改价、改假设、恢复默认、切情景、切模型都走同一条构造路径。不要只修 `buildSensitivityGrid` 调用点后保留别的第二套公式。

**验收（先失败测试，后修复）**
- 全量审计：919 中心值差 0；645/117/9/7 全归零。口径定义沿用评审基线和首个审计提交，先写死定义再对账。
- 919 默认重算与发布值到分相等；band/mid、band/low、band/high、terminalShare、cash.value、effectiveTerminalGrowth 逐字段对账；不能重建的旧记录单列说明，不能默认为“相等”。
- 具名回归：QCOM 中心回到正式 152.00（−11.1% 对 +1.1% 的翻转消失）；伯克希尔、小米、AMZN、腾讯、阿里、MSFT、NVDA、招行同断言。至少各一条 owner、residual、cash-conversion-proxy、assumed-payout-proxy：四条路线都验证中心、band、反推与一次基数修改。
- 浏览器 e2e：默认页面、改价、改折现率、改增长、改终值、改年限、恢复默认；默认值等于敏感性中心；改价不改变中心；恢复后与发布值、band 逐项一致；代理路线改基数后不回到 `eps` 直乘；owner 路径跨 fundingRoe 不得静默换模型。至少一次现金代理、一次 residual、一次 owner。
- 阶梯与回归：同一输入重复计算确定；与未改造前独立逐期现金流表核对公式与组成为同一路线；此前 v3 历史输出的行为不改（见 §6）。

### W2（P1）拒估记录从“覆盖部分字段”改成白名单

**文件**：`src/lib/policy.js` 的 `publishedValue` v4 refused 分支（约 653 行）、发布侧 `entryOf` 与 `verify-data`、unit tests。

**改法**
- 不再返回 `{ ...v3, ...再覆盖 }`。先从**允许保留**的字段构造拒绝对象：身份、拒绝原因和顺序、警告、输入证据、行情和日期、率来源、as-of 等；再把全部估值衍生字段统一置为 null 或省略（同一约定）。明确覆盖 `value`、`band`、`terminalShare`、`cash`、`marginOfSafety`、`scenarioMarginOfSafety`、`extendedBand` 以及任何反推/排名资格字段。
- `price`、`priceDate` 和 `inputs` 中的证据数值不是估值输出，保留；不要为了“清干净”连拒绝原因、输入证据和警告也删掉。`comparisonStatus` 也不能把 refused 重新变成可比较。
- 校验要有结构性的“白名单之后不得出现未知顶层估值字段”断言；只把 17 条 margin 改 null 不算完成。

**验收**
- 200/200 refused：`value=null`、`band=null`、`terminalShare=null`、`cash=null`、`marginOfSafety=null`；`scenarioMarginOfSafety`、`extendedBand` 及任何 reverse 字段无有限数值。17 条泄漏→0。
- 在旧 v3 margin/band/cash 非空的输入上打回归，并把伪造的旧衍生字段直接塞进候选对象，测试白名单能挡住它。
- 全量 JSON 断言不只看 margin：所有 refused 的顶层数值字段只有报价、日期、率/输入证据等非估值字段。列表、详情、导出、比较/排序层另各有一个拒绝项用例。

### W4（P1）去掉 WeakMap 引用依赖，显式标准化 `{ stock, annual, units }`

**执行顺序先于 W3**：币种证据要落在唯一的标准化记录上，不能先修币种再替换承载体。

**文件**：`src/lib/stockRecord.js`（`UNIT_MEMORY` 约 109 行、`standardizedAnnual` 129–135 行）、`src/lib/policy.js`、`src/lib/valuationV4.js`、`src/data/providers/snapshot.js`、store/调用方、`scripts/lib/policy-artifact.mjs`、`verify-data` 与测试。

**改法**
- `standardizeStock(raw, options)` 的输出 `{stock, annual, units}` 是估值入口的**完整输入**。annual 只能来自这一组，`units` 就是上下文里的单位依据。删掉 `UNIT_MEMORY`、`standardizedAnnual(stock, supplied)` 的引用身份分支以及按对象查单位的 `unitContextOf(stock)`。
- 建议把估值入口改成只接收 prepared bundle（`publishedValue(prepared, options)`，内部可以保留私有同名辅助函数），持久化、artifact 生成、verify-data 和 UI 全部从同一 bundle 走；`toStock(raw)` 若保留，只供展示/兼容，绝不再把 `toStock(raw)` 与另取的 `raw.financials.annual` 拼成估值输入。
- snapshot provider 的两次调用不能分别 `toStock(data)` 一次、`fetchFinancials` 又返回未转换的原始 financials。由一次标准化返回准备好的 `{stock, annual, units}`（或一个内部持有同组数据的对象），跨缓存、跨 JSON 加载不能再用对象引用猜。
- 数量转换保持单次：ADR、拆并股、来源已经换算的字段不重复乘；缺换算依据时保持已有拒绝（例如 `UNIT_UNRECONCILED`），不补猜测值。

**验收**
- MSFT 反例：原数组 / `.slice()` 浅拷贝 / `structuredClone` / JSON 往返后的 bundle，value、band、资格、margin 完全相同；原数组仍 305.68 / scenario，不得为了“一致”把它改成 464.47。
- 0.5、2、10 倍等价的每股金额加换算系数变换，含 ADR、拆股、缺汇率各一组：经济等价输入同值、同 band、同资格；缺汇率仍被拒。仓库目前没有 Worker 计量入口；不要另造 Worker 当“覆盖”，用真实 snapshot store/provider 往返做等效用例。
- 生产构建与测试用 data：官方工件的 919 条值、band、资格不应因 W4 改变。若发生改变，停在 W4 查清是谁仍在拆开匿名传递；不能把它当作“修好了币种”。可以变的只有显式记录的 policyHash/版本元数据（见 §6）。
- 结构检查：生产估值入口不能调用 `standardizedAnnual`；`UNIT_MEMORY` 与身份比较被删除；`toStock` 不得作为 `publishedValue`/`evaluateV4` 的入参。

### W3（P1）四层币种证据与 44 条港股逐家核实

**文件**：`src/lib/valuationV4.js`（`v4ReportingCurrency` 约 150 行、`v4RateEvidence` 约 267 行）、`policy.js`、`stockRecord.js`、`valuationV4` 的 input/unit 输出、snapshot 元数据、币种数据校验与测试。

**先把概念定死，防止再次用错一层**
- **reporting**：发行人的经审计合并财务报表列报币种，决定利润/现金流口径。
- **perShare**：每股指标及它们从报表币种到报价币种的换算记录（含汇率、日期、ADR/拆股依据）；来源已换算的字段只能记一次。
- **quote**：交易报价币种；只用于报价比较与展示每股价格的单位。
- **valuation**：被折现的企业现金流、折现率、终值增长所选用的币种；当前 v4 模型按报表币种选择折现率和终值增速，不随上市地改变，它不等于结果展示的报价单位。每股结果展示若为 quote，必须显式标明换算，不能因此说折现率是 quote。
- 用 `currencyBasis`（建议放在 inputs 内）一次产出：`reporting {code, source, period, asOf, locator}`、`perShare {code, fxToQuote, source, asOf}`、`quote {code, source, asOf}`、`valuation {code, source, derivableFrom}`。每个字段有代码、来源类别/日期或文件定位；派生字段写明来自哪个原字段与公式。

**改法**
- `v4ReportingCurrency` 只消费一份已校验的 `currencyBasis.valuation`，删掉多级隐式兜底：不能用 `fundamentals_currency`、`report_currency`、上市地或报价币种自动充当财报币种。缺证据或有矛盾 → `currencyBasis` 保持 null/unresolved，`pointEstimateAllowed=false`，并在公开状态里写明原因；不得填一个看起来合理的币种继续算点估。
- 折现率来源只解析一次：`inputs.rate.currency`、折现率、收益率/风险补偿/上下限必须来自同一个 valuation 币种。代理（例如 USD yield 对 CNY）必须在原字段标 `proxyCurrency`，不能把代理数字贴成当地原始证据；10% 下限必须仍显示它是模型最低要求。
- 选终端增长、reported payout 等任何币种相关阈值时也只读这个 basis。UI 标签、`inputs.reportingCurrency`、`inputs.unitBasis.reportingCurrency`、rate.currency 由同一 basis 生成，冲突时校验报错而不是以后者覆盖前者。

**44 条的核实协议（先证据、后值）**
1. 先建逐家清单：`symbol`、发布的两套币种、当前 value/band/资格、最终报告币种、证据（年报/20-F 的审计合并报表名称、URL/文件、报告期、页码/表名或一句可复核的原文定位）、核实人/日期、备注。只用 listing/quote/fundamentals 字段互相抄不算证据。
2. 以该发行人的经审计合并报表为准逐家改 `reporting_currency` + source。HSBC 预期是 USD，但必须以报表来源落到记录；不能用评审的 92.61 当输入或回归期望来反求币种。
3. 在 W4 的 prepared bundle 上更新币种，重新生成候选发布结果并输出 44 条变更表：旧 value/band/资格 → 新值、币种、rate currency、变动原因。`inputs.reportingCurrency = inputs.unitBasis.reportingCurrency = valuation.code`，discount rate currency 同源。
4. 核实不了的公司不猜：保留 unresolved 原因，至少退出点在估；其值不能作为“有值且可比”。因此成功标准是“有数值的条目 0 条无来源/冲突”，不是硬凑 44 条都恢复成正数。

**验收**
- 44 条有逐家证据结论；原先的 44 个 CNY→HKD 冲突在有值条目中→0。剩余 unresolved 的必须失去点估资格/被拒绝，不能带着矛盾继续参与排序。
- 全量有值：`currencyBasis` 四项有来源或明确派生链；`reporting == valuation`，`inputs.rate.currency == valuation`，rate 数值/日期/上下限/proxy 同源；`unitBasis.reportingCurrency` 与 reporting 一致；quote/perShare 的换算记录存在且只应用一次。缺/冲突有明确 reason，没有任何自动猜币种的 fallback。
- 前后差异全部归档；所有资格变化逐条给出币种证据或扣分理由。不能拿 190/187 作回滚门槛，也不能在核实前把 USD 92.61 当“目标值”。

### W5（P2）反推解出后回代正向融资约束

**文件**：`src/lib/dcf.js` 的 `impliedOwnerGrowth`（约 236 行）、统一 runner 的反推适配与 `DcfCalculator.vue` 的 reverseState、i18n、tests。

**改法**
- 把反推改为 context 的具名函数（例如 `impliedGrowthForContext`）：只接受由同一 context 生成的 owner 参数，调用现有求解后，**用同一个规范化 context/override** 调正向 `fundingConsistentOwnerEarnings` 全量复验。比较未舍入残差；不能只验证 `rawFairValue` 相等就宣称融资可行。
- 复验条件是正向结果的 `externalFunding === false`。若为 true，候选根只能是诊断候选，返回新的 `status: "funding-required"`（`growth: null`，可带 `candidateGrowth`、`externalEquityPv` 等单独诊断字段），UI 不进“隐含增长已解出”状态，显示融资约束不满足。已有 `outside` / `flat` / `multiple` / `unconverged` 不改名不混淆。
- 边界原因要覆盖：起点增速与逐年路径用 `returnAt`，终值可行域可能比起点更窄，因此 g0≤R 不够；gT 经上限截断后仍可能使 terminal payout 为负。扫描多个根时必须逐个做融资资格过滤，不能只验第一个；不要用二分扩大搜索域。
- UI `reverseState` 加 `funding-required` 分支中英文提示。不能在无解时写“市场一定高估”。

**验收**
- 评审反例（base=10、g0=1%、fundingRoe=3.9%、gT=4%、r=10%）不再 `solved`；返回 `funding-required`，无 `growth` 上市值，披露外部股权现值。
- 所有返回 `solved` 的基准与合成用例：同 context 正向 roundtrip 在未舍入容差内还原目标价，且 `externalFunding=false`；`multiple` 时每个根都过此门槛，不能有过滤后剩余一根本应 solved 却报 multiple 的情况。
- 边界矩阵：g0 略低于/等于/略高于 fundingRoe；gT 略低于/等于/高于 fundingRoe 且经过 r−2 截断；零增长；目标在域外、平段、多根、未收敛。原来的状态和容差测试得到保留或有意更新，不得因新状态吞掉。
- 改价后反推从同一 context 重新算，经营假设中心不变；失败候选不进入默认显示、不进入任何排序/导出。

## 5. 顺序、门禁与停止条件

| 门 | 执行内容 | 必须看到的通过证据 | 未过就停止 |
| --- | --- | --- | --- |
| G0 基线 | 在 `d499203` 冻结输入与工件哈希，先落只读审计脚本和回归夹具，不改模型。 | 计数 1119/919/200/190/187 和 645/117/9/7、17、44、WeakMap 305.68→464.47、W5 反例全部可复现；命令、Node 版本、哈希入档。 | 复现不了就不开工：先证明评审哪个定义/输入不同，不能改审计口径迁就数字。 |
| G1 W1 + W2 | 先 W1，再 W2；各自要有先失败的测试。 | I1–I3、I7、I8；919 中心差 0，645/117/9/7→0，17→0；全部 unit；浏览器默认/改价/改假设/恢复、三个路线族；拒估白名单。 | 一例中心值不符、拒估仍有数值 margin、UI 仍保留第二套公式，不进入 W4。 |
| G2 W4 | 去 WeakMap，换显式 bundle，迁完生产调用。 | I4；原数组/`.slice()`/JSON/structuredClone/真实 provider 往返同值同资格；等价变换、缺汇率；官方 919 非预期变化=0。 | 复制改变 eligibility、值、band 或资格，或仍有生产估值入口用旧匿名 pair，不进入 W3。 |
| G3 W3 | 先完成 44 条证据表，再改币种；由同一 basis 生成所有相关字段。 | 有值记录 currency basis 无冲突且来源完整；44 条逐家结论和 before/after；rate currency 同源；unresolved 不点估。 | 不能用来源证明币种或有矛盾未消除，不得过 G3；个别公司可如实标 unresolved 并失去点估资格，但不能从证据表里消失。 |
| G4 W5 | 反推融资复验和 UI 新状态。 | 反例不 solved；所有 solved roundtrip 且 externalFunding=false；状态矩阵；无解提示准确。 | 任一 solved 正向仍 external，或原有无解状态被吞，不进入 G5。 |
| G5 候选发布包 | 从生成器重出工件/清单/哈希，标准验证、数据审计、e2e、claim/gate 全部归档；等待所有者批准。 | 见 §6；每条差异可归因；研究 claim 不升级；RELEASE 记录写明新候选 digest。 | 不能解释的计数/值/资格变化，或试图用放宽阈值恢复覆盖率，则回退本批，不推送。 |

**硬停止条件（贯穿全程）**：同一经济输入得到两个中心值或两套资格；页面试算又一次自选模型分支；refused 带数值 margin/band/cash/reverse；复制、序列化或取整路径让资格翻转；币种来源缺失/冲突仍出点估；带 `externalFunding=true` 的反推仍 `solved`。出现任一项，就停在所属工作包，不得用“只是 P1/P2”“覆盖率更低”“以前也这样”放行。

**允许的变化**：W3 证据修正后某些 value/资格会变，甚至更少可比项；W5 会减少 solved 数量；W1 会让敏感性中心从旧错误值回到正式值。这些都是预期修复，逐条列出即可，不能把它们当作回退，也不能拿基线覆盖数作目标。

## 6. 版本、工件和证据治理（修订新增）

1. **哈希会变，阈值不会变。** `policyHash()` 会对 `valuationV4.js`、`dcf.js`、`stockRecord.js`、`riskFree.js`、`policy.js`、`comparisonEligibility.js` 的源码取哈希；本轮只要改到其中任一文件就要记录新候选的哈希。新候选必须记录旧 `bfd058cf…` → 新计算哈希，更新 `POLICY_V4_HASH`、manifest 与发布记录中的 digest；这只是身份变更，不是放宽或收紧阈值。若新增直接参与定价的模块（如 context runner），将它加入 `ALGORITHM_MODULES` 再取新哈希；不要为了保住旧 hash 而绕过模块。绝不手改工件数字或哈希。
2. **v3 是历史对照，不能跟着改。** `v3-current` 及其 hash 是旧政策对照。共用底层函数重构后必须验证 v3 历史输出 bytes/字段不变；若变了，先隔离旧路径或停下解释，不能重生成旧对照来让它匹配。v4 候选文书记录 `v4` 新值/哈希，不覆盖旧研究证据。
3. **旧研究结论只属于旧政策哈希。** 现有 `public/research/v4-research-validation.json` 的 `releaseCandidatePolicySha256` 等绑定旧哈希；改代码后不能把旧 blocked 直接改绿，也不能重新扫同一批已看过的 holdout 后声称新政策被验证。保留旧工件，候选结果明确标“这套证据不适用于新哈希”；研究状态仍 blocked、promoted=false、公开 claim 仍 research-preview。需要新的验证是另行预注册的工作，不在本轮用“跑绿检查”解决。若 `research:check` 因旧绑定报错，按证据失配记录，不通过修改旧结论掩盖。
4. **筛选状态保持暂停。** 生成新候选快照/摘要时，任何来源 digest 更新都不得改 `state=paused`、rows 0、retained 39；不得由回归脚本顺手运行 signals 选择器恢复信号。更新后的派生清单要人工 diff 核对。
5. **每批一份可回滚提交。** 每批只含该批的测试、最小实现、审计结果和文档编号（沿用 D98 索引）；不要把 W1–W5 混成一个不可归因提交。失败时只回退该批，不动 G0 基线快照，不强行推送到 Pages。

## 7. 交付物与完成定义

- G0：一份可重复运行的只读审计命令和机器可读基线（含输入/工件 sha256、计数、标准/字段定义）；它是“改前”证据，修复后仍可对照，不随修复改写。
- 每个工作包：失败测试 → 最小实现 → 全量 before/after 表 → 被修改文件与本地 commit → 对应验证命令的实际输出；表中的每一类差异（值、band、资格、方向、10% 门槛、拒绝原因）都要有条数及具名例子。
- 代码完成时新增一个结果报告（沿用 2026-12-24 的命名和 README/D98 索引），同时列：已修、剩余、未验证范围、政策哈希如何变化、是否改变任何对外主张。不得把“方案写完”写成“缺陷修好”。
- **只有以下同时成立才算本轮完成**：I1–I8 全量成立；W1–W5 各自验收通过；G5 验证记录齐全；审查者可以只凭归档的基线工件和命令复算前后差异。任何一项目未达，以“未完成/停在哪一项”报告，不发布。
- 本轮结束前不推送、不部署；本轮不改模型、阈值、rates、signals 或公开 claim。

## 8. 立即执行顺序

1. **G0**：在 `d499203` 写只读审计脚本，先复现 645/117/9/7、17、44、WeakMap 和 W5 反例；锁定输入哈希。
2. **G1**：实现 `ValuationContext` 与 `runValuation`（按 valuationPath，含代理的 `reinvestedBase`），让敏感性中心调用同一个无 override 的路径，再做 W2 白名单。
3. **G2**：改为显式 `{stock, annual, units}` bundle，迁完 artifact、provider、UI 和 verify 调用，消除引用依赖。
4. **G3**：证据表先行，逐家核 44 条港股的 reporting/valuation currency，再统一 rate/terminal/unit 的 basis。
5. **G4**：反推后回代正向 `externalFunding`，补 `funding-required` 状态与 UI 文案。
6. **G5**：只从生成器重建新候选工件，跑标准验证、数据审计、e2e、claim/gate 检查并记录新 policyHash；仍不推送。
