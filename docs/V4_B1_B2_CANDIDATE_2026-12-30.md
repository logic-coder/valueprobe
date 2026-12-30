# V4 B1/B2 候选实现与影子诊断（2026-12-30）

> 后续（2026-12-30）：B2 银行证据补证已更新 BPOP、WTFC、UBSI 的候选组件与同期股数，RJF、IBKR 仍待核；本页“四家银行均未决”和旧影子台账中的 0 条 B2 ready 为前一轮状态。见 [V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md](V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md)。

状态：**B1/B2 候选层已在本地实现并验证，未推送、未部署。** 公开主张仍为 `research-preview`，自动筛选继续暂停（当前 0 / 参考 39）；公开批次仍为 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`（929 有值 / 190 拒估 / 8 条 `KNOWN_FACT_ISSUE_WITHHELD`），政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`。**本批没有接入当前 hashed v4 模块，没有改写公开工件，也没有恢复任何已撤下金额。**

依据：[专业估值工具改进实施方案](VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md) §4.1–§4.2。范围是四家银行、ELV、VICI/ELS、IBKR、CME/TW/TPL 及身份/筛查负控制。

## 1. B1：主体、业务与适用模型

候选证据在 [issuerRouteEvidence.js](../src/config/issuerRouteEvidence.js)，解析器在 [issuerRouteResolution.js](../src/lib/issuerRouteResolution.js)。记录把证券身份、业务类别和适用模型分开，保存 SEC 直接原文、filing 日期、期间、accession 和生效日；SIC/submissions 只作筛查线索，不参与模型判定。

当前 11 条已复核记录的候选结论：

| 分组 | 标的 | 候选决定 |
| --- | --- | --- |
| 银行/券商，residual-income | BPOP、WTFC、RJF、UBSI、IBKR | `verified-route`；企业身份和适用模型均有直接证据 |
| 保险承保，模型仍待核 | ELV | `pending-model`；financial=true；residual-income 只是候选，不产生正式资格 |
| REIT，行业模型仍待核 | VICI、ELS | `pending-model`；financial=false；`industry-model-pending` |
| 非银行/保险/券商资产负债表业务，owner route | CME、TW、TPL | `verified-route`；`owner-funding-consistent`，financial=false |

关键实现行为：

- 证据按 `availableAt` 生效；早于证据日期不可用。默认使用当时可得记录，历史记录与当前记录的差异显式列在 `conflicts`；同一天出现不同签名（业务 financial 标志、模型、适用性或 ticker）则返回 `evidence-conflict`。
- 当前 SEC CIK 与快照发行人 CIK 不同时返回 `identity-conflict`；当前 ticker 无映射返回 `identity-unavailable`；报价证券与主体普通股 ticker 不匹配返回 `security-class-unverified`。
- 只有 `sec-filing` / `issuer-filing` 直接证据可支撑路由；只有 SIC、名称、第三方分类或结构字段只能到 `screening-only`，且 `screening.usedForDecision=false`。
- 业务缺失、缺少发行人标识、以及“financial=true 却走 owner 模型且声称 verified”都退出高可信。证据摘录已与对应 SEC 10-K/10-Q 原文核对；B1 证据 URL 指向的具体 filing 可在登记记录中逐条打开。
- IBKR 使用首报原始 10-K（accession `0001381197-26-000062`，2026-02-27）；2026-03-31 的 10-K/A（`0001381197-26-000072`）仅修正 Item 9A 控制意见日期，不改财报，也不作为首报证据。

身份控制保持待核，没有被当作已清理：BEP、SYY 为 `identity-conflict`（快照 CIK 与当前 SEC ticker 映射发行人不同）；AES、TECH 为 `identity-unavailable`（2026-12-14 提交 15-15D/15-12G，当前 SEC ticker 表无映射）。

## 2. B2：母公司普通股权益桥

候选模块在 [equityBridge.js](../src/lib/equityBridge.js)。共同入口是 `equityBridgeFromFacts(companyfacts, options)`；纯函数入口是 `buildEquityBridge(input)`。它独立于当前 hashed policy，输出 `scope: 'parent-common-stockholders'` 和 `reviewStatus: 'candidate-shadow'`。

### 2.1 计算契约与门

- 优先直接使用已披露的母公司权益；只有母公司权益缺失且同一期间、同一口径的合并总权益与非控股权益都明确时，才用 `totalEquity − noncontrollingInterest` 重建。直接值、派生值和分项都保留来源、标签、原单位、报告期、accession 和 filing 日期。
- 母公司权益只扣同范围的优先股、永久资本或其他非普通股股东权益。合并商誉/无形资产只有在母公司范围、未来 NCI 明确为零，或有明确 NCI 分配时才扣除。缺项不当作零；真实披露为零以 `reported-zero` / `reported-absent` 记录。
- 每股账面只使用实际流通普通股：`period-end-outstanding` 或同 filing 的 `cover-date-outstanding`。封面日晚于财年末会记录日期并阻止本次候选的 `pointEstimateReady`；早于期末、缺失、按加权平均、权利不明或含不同经济权类别都不得作为正式分母。
- 商誉、无形资产、优先股及 NCI 分摊必须同归属范围；拆股因子以来源股数基准只应用一次。重述/修订保留原期和报出日期；默认首报，可用 `selection: 'latest-filed'` 显式选择截至决策日前已提交的后续版本。
- 流量字段只取约 300–400 天的年度期间。EPS 同时检查基本和稀释两对（分子、分母、报告值）；高 EPS 允许报告中四舍五入到分的相对误差（`max(0.015, |reported|×0.5%)`），其余差异标 `mismatch`。任一事实在同一选定 filing 日期有冲突值则标 `FACT_CONFLICT`，阻止正式点估。

`pointEstimateReady` 还要同时满足：权益桥完整、有形账面完整、EPS 两对（可取得时）核对、无单位/负值冲突、无事实冲突、无未放置的夹层/可赎回权益，且股数没有晚于财年末。**满足该标志也只是 B2 候选合格，不授权发布；当前五个 residual 候选没有一条满足。**

### 2.2 IBKR 首报回归

使用的原始证据在 [IBKR 权益事实切片](../scripts/research/v4-evidence/ibkr-equity-bridge-facts-2026-12-30.json)，公司事实来自 [SEC companyfacts CIK0001381197](https://data.sec.gov/api/xbrl/companyfacts/CIK0001381197.json)，首报为 [2026-02-27 10-K](https://www.sec.gov/Archives/edgar/data/1381197/000138119726000062/ibkr-20251231.htm)。

| 项目 | 首报数值（USD，除股数） | 来源/处理 |
| --- | ---: | --- |
| 母公司股东权益 `StockholdersEquity` | 5,363,000,000 | 2025-12-31 资产负债表 |
| 合并总权益（含 NCI） | 20,472,000,000 | `StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest` |
| 非控股权益 `MinorityInterest` | 15,109,000,000 | 恒等式 5,363 + 15,109 = 20,472 |
| 优先股 | 0 | 10-K 资产负债表无优先股项目，companyfacts 无 `PreferredStockValue`；作为 `reported-absent` 记录 |
| 商誉 | 0 | 10-K 无商誉项目，companyfacts 无 `Goodwill`；作为 `reported-absent` 记录 |
| 无形资产净额（合并口径） | 52,000,000 | 内部开发软件 94 + 其他无形资产 4 − 累计摊销 46；NCI 分摊未披露 |
| 期末实际流通普通股 | 445,439,858 | 2026-02-23 封面日：Class A 445,439,458 + Class B 400 |
| 母公司普通股权益 | 5,363,000,000 | 5,363 − 0 优先股 |
| 母公司普通账面/股 | **12.0398** | 5,363,000,000 ÷ 445,439,858 |
| 母公司有形账面/股 | 未决 | 52,000,000 是合并数，NCI 对无形资产的分摊未核实 |
| 稀释加权平均股数（EPS 用） | 443,859,546 | 与账面分母分开使用 |

旧路径的 `$46.0055` 已精确复现为 `(20,472,000,000 − 52,000,000) ÷ 443,859,546 = 46.0055`：它把含 NCI 的合并权益当作母公司账面，再用稀释加权平均股数作分母。冻结基线中旧 IBKR 值为 `$33.88`、估值路径 `residual-income`、`pointEstimateAllowed=true`；当前候选：`pointEstimateReady=false`。

有形账面因无形资产 NCI 归属未核实而未决。仅就此单一披露范围，母公司有形账面/股被约束在 **$11.9230–$12.0398**（假设全部 52,000,000 从母公司权益扣除或全部不扣）；这是**披露范围诊断，不是估值目标**，也不采用外部单因素 `$11.97` 或 `$14.93` 作为修复目标。

EPS 核对：基本 984,000,000 ÷ 440,931,909 = 2.2316，报告 2.23；稀释 984,000,000 ÷ 443,859,546 = 2.2169，报告 2.22，均核对。10-K 说明 2025-06-16 的 four-for-one 拆股（每持有 1 股获发 3 股）已对所有比较期股数、每股金额和激励工具追溯调整；样本中封面股数已是拆股后基准，模块记录 `split.applied=false`，避免重复乘以 4。

母公司普通股与 IBG LLC 份额：2025-12-31 母公司持有 445,612,825 个 IBG LLC 会员权益，Holdings 持有 1,250,737,416 个，共 1,696,350,241 个（26.3% / 73.7%）；Holdings 份额对应 NCI，不是已发行普通股。母公司份额与 2026-02-23 封面日普通股的 172,967 差额是跨日期比较，不能当作已解释差异或额外分母。作为独立诊断，期末总权益 ÷ 总会员权益为 $12.0683/单位；因缺少配对的加权平均总会员权益数/总会员收益，不能形成全经济口径的 EPS 或估值，保持诊断、不用于点估。

### 2.3 四家银行与 IBKR 的影子结果

银行原始事实切片在 [bank-equity-bridge-facts-2026-12-30.json](../scripts/research/v4-evidence/bank-equity-bridge-facts-2026-12-30.json)。下表是候选层原始计算结果，**不是公开值、不是估值、不是投资目标**：

| 标的 | 财年末 | 母公司权益 | 优先股 | 母公司普通股权益 | 普通账面/股 | 实际流通股数（日期） | 候选结论 |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| BPOP | 2025-12-31 | 6,249,079,000 | 22,143,000 | 6,226,936,000 | 94.7504 | 65,719,385（2025-12-31） | 有形账面待核：商誉/无形资产 NCI 分摊未核实 |
| WTFC | 2025-12-31 | 7,258,715,000 | 缺项 | — | — | 66,974,913（2025-12-31） | 不完整：优先股证据缺项，且商誉/无形资产 NCI 分摊未核实 |
| RJF | 2026-09-30 | 13,128,000,000 | 0 | 13,128,000,000 | 68.3717 | 192,009,147（2026-09-30） | 总权益 13,204,000,000 与 NCI 76,000,000 对账；有形账面待 NCI 分摊 |
| UBSI | 2025-12-31 | 5,495,983,000 | 0 | 5,495,983,000 | 39.4205 | 139,419,485（2026-01-31 封面日） | 无形资产证据缺项，商誉 NCI 分摊未核实；封面股数阻止正式点估 |
| IBKR | 2025-12-31 | 5,363,000,000 | 0（披露为无） | 5,363,000,000 | 12.0398 | 445,439,858（2026-02-23 封面日） | 有形账面待 NCI 对 52,000,000 无形资产的分摊；封面股数阻止正式点估 |

四家银行的基本及稀释 EPS 两对均核对（RJF 高 EPS 的分位舍入在相对容差内）；它们仍因上表原因全部为 `pointEstimateReady=false`。银行 NCI 是否为零、无形资产是否存在或为零、WTFC 优先股是否存在，都需要后续 10-K 原表/附注明确定证，不能切换到 0。

### 2.4 反例与测试

新增测试：[equity-bridge.test.js](../tests/unit/equity-bridge.test.js)（13 项）、[issuer-route-resolution.test.js](../tests/unit/issuer-route-resolution.test.js)（10 项）、[v4-b1-b2-shadow.test.js](../tests/unit/v4-b1-b2-shadow.test.js)（7 项）。

B2 覆盖方案要求的五类反例：

1. 合并权益历史比母公司更长：直接权益优先，不按序列长度选用总权益。
2. 同一事实的修订与重述：首报默认；显式 `latest-filed` 可选择后续版本，保留原期和报出日期；历史回放按 decision date 的 filed 日期过滤。FY2024 在首报与 2026 年追溯拆股重述下分别核对 6.93（109,002,938 股）和 1.73（436,011,752 股）。
3. 无非控股证据：只有总权益而无 NCI 时不得派生；只有母公司权益、合并范围内有形资产但 NCI 缺失时，有形账面保持未决。
4. 优先股与 NCI 同时存在：从直接母公司权益中只扣一次优先股，并把 NCI 保留在合并权益对账中。
5. 可比会计期间不同/封面日股数：加权平均股数不得用于账面分母；早于期末的股数判为过期；晚于期末记录日期并阻止正式点估；UBSI 与 IBKR 的封面日样本已验证。

另有：商誉/无形资产按明确 NCI 金额分摊、未分摊时保持未决；拆股 pre-split 仅乘一次、post-split 不再乘；不同经济权利类别（tracking）退出分母；零/负值、单位错配、EPS 基本/稀释分子分母差异、重复年度值冲突、季度值混入、未放置夹层权益。

## 3. 影子台账与复算

输出：[v4-b1-b2-shadow-2026-12-30.json](evidence/v4-b1-b2-shadow-2026-12-30.json)。生成脚本：[v4-b1-b2-shadow.mjs](../scripts/research/v4-b1-b2-shadow.mjs)。命令：

```text
npm run research:v4:b1-b2-shadow
npm run research:v4:b1-b2-shadow:check
```

台账摘要：B1 11 条记录中 8 条 `verified-route`、3 条 `pending-model`；4 条身份控制仍冲突/不可用。B2 只对 5 条 residual 候选（四家银行 + IBKR）运行，4 条为 `book-complete-tangible-pending`、1 条不完整，**0 条 `pointEstimateReady`**。B1 的 8 条 verified 包括 3 条 owner route 和 5 条 residual route；它不会解除任何 `KNOWN_FACT_ISSUE_WITHHELD`。

## 4. 边界与下一步

- 本批没有修改 `financialInstitution.js`、`stockRecord.js`、`valuationV4.js`、`edgar-xbrl.js` 或任何 hashed policy 模块，因此当前 v4 政策哈希、公开批次、信号暂停状态和历史复算都保持不变。
- 激活 B1/B2 需要新的政策版本、把证据解析与权益桥接入 EDGAR 标准化/估值链、重建受影响序列并完成独立复核；不能只把候选文件导入当前 v4。
- 银行 B2 优先补：WTFC 优先股是否存在、BPOP/RJF 的 NCI 与商誉/无形资产归属、UBSI 的无形资产与 NCI 证据。IBKR 需要独立核验无形资产 NCI 分摊，以及是否能在同一日期、同一经济口径下建立全经济所有权口径的流量分母。
- 剩余 95 条基线 residual-income 仍未完成 B2 覆盖；优先队列 29 条仍为 `equity-bridge-pending`。BEP、SYY、AES、TECH 等身份待核项未清理。
- 仍不推送、不部署；公开主张仍 `research-preview`，自动筛选暂停。

## 5. 验证结果

- 新增候选测试 **3 个文件 / 30 项**：B1 10 项、B2 13 项、影子台账 7 项。
- `npm run verify` 退出 **0**：lint；**164 个文件 / 1349 项单测**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:b1-b2-shadow:check` 和 `npm run research:v4:semantic-scan:check` 均通过。
- 公开指纹保持不变：批次 `571bc304…`，工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`；929 有值 / 190 拒估 / 8 条撤下；信号暂停、当前 0 / 参考 39。
- 本批没有改动 UI 或公开工件，没有重跑 Playwright/上传门禁；上一批已记录完整浏览器结果 139 passed / 3 skipped 与 upload gate 10/10。
