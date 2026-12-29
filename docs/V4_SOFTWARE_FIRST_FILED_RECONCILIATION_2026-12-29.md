# 成熟软件首报对账与口径敏感性（2026-12-29）

状态：**development-only 诊断，不是验证，不改当前模型、信号或公开主张。** 固定样本为 ADBE、ADSK、CRM、NOW、PAYC 五家。未读取任何 post-2026-12-24 的申报、结果或未来预期；自动筛选保持暂停，公开主张仍为 `research-preview`。

结论：五家的当前 v4 值、可比/情景状态和阻断原因都能从冻结工件精确复现。首报对账没有发现能解释这些状态的取数错误：15/15 个年度的 FCF/股、SBC/股、D&A/股都能在约 $0.001/股以内复现；Paycom FY2024 的负 SBC 是申报中的真实一次性 reversal，不是供应商符号错误。当前最大的共性问题是**现金口径把 SBC 加回、而 owner earnings 将 SBC 计入费用**，以及**三家公司因有形账面为负无法进入 funding-consistent owner 路径**。SBC 口径单独改变时，可比发行人从 PAYC 换成 NOW，但点数覆盖仍为 1/5；不是发现了更多可用点估的样本。**本轮不建议建设软件专用模型；建议先独立评审一个跨行业的 SBC 一致性影子方案。**

## 1. 固定样本、时点与输入

- 模型基线：本地 v4 工件 generatedAt **2026-12-24**，policy version `v4`，文件 SHA-256 `c41e9c7262e338cf7a69f5ceda9ae317dcde2ff8e22c345d934cf952ec58f967`。模型输入快照与官方 entry 在 2026-12-29 冻结。
- 样本固定为五家、不按结果替换：ADBE、ADSK、CRM、NOW、PAYC。五家都处于成熟软件样本候选；本次不扩展到未点名的公司。
- 模型与来源切点：2026-12-24。对每家公司取截至该日已提交的**最近三个完整财年**的 **10-K 首次申报**；每个财年先锁定最早提交的 10-K，再用该 accession 的无维度年度上下文取数。2026-12-29 只是审计/证据生成日。
- 固定样本文件：[v4-software-sample-freeze-2026-12-29.json](../scripts/research/v4-evidence/v4-software-sample-freeze-2026-12-29.json)，SHA-256 `47530f9cc38e4a866d24859950bea083548d416aba39310d9d0b976430563828`。含每家 3 份 10-K 的 accession/filed 日期、模型基线、快照与 v4 哈希。
- 首报来源：[v4-software-first-filed-source-2026-12-29.json](../scripts/research/v4-evidence/v4-software-first-filed-source-2026-12-29.json)，SHA-256 `3d3ad61e180039a8baa8175ec6dd143f757c0a8baa7cf2a7343b8e74f60ac970`。包含 15 份 10-K 的报表/实例 URL 与哈希、原始 XBRL 标签值、拆分调整和市场上下文。
- 机器可读证据：[v4-software-first-filed-reconciliation-2026-12-29.json](evidence/v4-software-first-filed-reconciliation-2026-12-29.json)。

| 公司 | 三个首报财年期末 |
| --- | --- |
| ADBE | 2023-12-01、2024-11-29、2025-11-28 |
| ADSK | 2024-01-31、2025-01-31、2026-01-31 |
| CRM | 2024-01-31、2025-01-31、2026-01-31 |
| NOW | 2023-12-31、2024-12-31、2025-12-31 |
| PAYC | 2023-12-31、2024-12-31、2025-12-31 |

补充：NOW 于 2025-12-17 生效的 **5-for-1 拆股**，其 2025 年 10-K 追溯重述了股数和每股数；冻结的首报来源保留 FY2023/FY2024 原始申报的拆股前数字，比较时按 5 倍调整股数，不改现金流总额。其余四家在本窗口没有拆股。

## 2. 当前模型为什么给出可比值或情景值

| 公司 | v4 值（区间） | 路径 | 有形账面/股 | funding ROE | 状态 | 阻断原因 |
| --- | --- | --- | ---: | ---: | --- | --- |
| ADBE | 271.82（193.99–417.65） | `cash-conversion-proxy` | −4.0492 | — | 情景 | `V4_PROXY_PATH`、`V4_CASH_PROXY_UNINDEPENDENT` |
| ADSK | 63.45（49.66–96.23） | `assumed-payout-proxy` | −7.9860 | — | 情景 | `V4_PROXY_PATH` |
| CRM | 161.58（114.86–249.24） | `cash-conversion-proxy` | −5.8724 | — | 情景 | `V4_PROXY_PATH`、`V4_CASH_PROXY_UNINDEPENDENT` |
| NOW | 35.32（24.94–51.56） | `owner-funding-consistent` | 7.8963 | 28.2892% | 情景 | `V4_MODEL_DISAGREEMENT` |
| PAYC | 160.51（113.36–234.01） | `owner-funding-consistent` | 29.2644 | 29.7178% | 可比 | 无 |

- 五家都有 v4 值（5/5 有值、0 拒估）。基线只有 PAYC 通过点估许可；其安全边际为 **−51.39%**。其余四家的情景边际分别为 ADBE +24.55%、ADSK −240.38%、CRM +2.43%、NOW −125.06%。
- ADBE、ADSK、CRM 的共同结构是**有形账面为负**，因而没有正的 funding ROE，无法走 funding-consistent owner 路径。ADBE、CRM 没有可报告的股利，v4 用 FCF/base 推算 payout（`cash-conversion`），同一个现金观测既决定 payout 又充当现金核对，所以除 `PROXY_PATH` 外还触发 `CASH_PROXY_UNINDEPENDENT`。这不是数据陈旧，也不是本应可取数却漏取。
- ADSK 同样因 funding ROE 不可得，且增长为 0，所以走 `assumed-full` 的假定派息路径；它的独立现金核对不能使它越过 `V4_PROXY_PATH`。
- NOW 有正账面和正 funding ROE，主值是 owner-funding-consistent 的 35.32；但现金交叉核对值 75.83，模型自身的比较差距为 **72.89%**（阈值 50%），触发 `V4_MODEL_DISAGREEMENT`。只允许的 `V4_BASE_TREND_ADJUSTED` 不阻断点估。
- PAYC 没有阻断原因。其 owner-cash 诊断显示 `incomplete`，缺失项标为 `share_based_comp_per_share`；原因是 FY2024 SBC 为 −$22.9m（见第 3 节）。该诊断不参与当前 v4 资格或主值。

## 3. 首报对账：现金流、股权激励、净股数和再投资

### 3.1 供应商值与首报值

对本节所用字段，15/15 个年度都能从首报 10-K 直接取得。以首报绝对金额除以首报精细稀释股数（NOW 按 5 倍拆股调整）后，供应商的 FCF/股、SBC/股、D&A/股全部在 **$0.001/股**以内一致：最大绝对差为 FCF **$0.0009**、SBC **$0.0001**、D&A **$0.0008**。供应商的三年现金中位数 5/5 与冻结 v4 现金基准一致；首报 FCF 中位数也 5/5 一致。

唯一接近容忍边界的差额是 PAYC FY2023：后续 10-K 把最初以千美元列示的数四舍五入为百万美元（OCF $485.037m→$485.0m，capex $192.587m→$192.6m，SBC $129.806m→$129.8m，D&A $113.948m→$113.9m）。这是精度/版本差异，不是经济差异，也不改变中位数。所有首报标志和原始哈希记录在证据文件中。

### 3.2 现金流、SBC、回购与股数（三个财年合计）

单位：百万美元；净股数为期末实际股数（NOW 已拆股调整）。

| 公司 | OCF | capex | SBC | 并购净现金 | 回购现金 | SBC/OCF | 期末股数变化 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ADBE | 25,389 | 722 | 5,493 | 17 | 25,181 | 21.64% | 455m→413m，−9.23% |
| ADSK | 5,372 | 114 | 2,174 | 895 | 3,049 | 40.47% | 214m→212m，−0.93% |
| CRM | 38,322 | 1,988 | 9,479 | 12,084 | 28,045 | 24.74% | 971m→929m，−4.33% |
| NOW | 13,109 | 2,414 | 5,305 | 1,479 | 3,074 | 40.47% | 1,023.62m→1,047.28m，+2.31% |
| PAYC | 1,697.8 | 656.4 | 225.6 | 0（未见行） | 734.9 | 13.29% | 56.53m→54.80m，−3.06% |

- SBC 的规模普遍很高。按 OCF 计，ADSK 与 NOW 约 40%，CRM 约 25%，ADBE 约 22%；PAYC 的数字被 FY2024 的负 SBC reversal 压低，不代表经常性水平。
- 回购现金不包含股权激励代扣税；ADBE、ADSK、NOW、PAYC 三年都有独立的代扣税现金，CRM 只在 FY2026 有单独代扣税事实。回购现金是现金流表的回购付款，与权益表累计值略有差异。
- 并购现金是 `PaymentsToAcquireBusinessesNetOfCashAcquired`（首报）；PAYC 三年都没有这条现金流事实，收购敏感性中按 0 处理并在覆盖检查中逐行标出，不等于声称它从未做过并购。
- 股数方面：ADBE、ADSK、CRM、PAYC 期末在外股数减少；NOW 是唯一净增加。以首报加权平均稀释股数看也同方向：ADBE −6.99%、ADSK −0.46%、CRM −2.85%、NOW +1.82%、PAYC −3.20%。供应商的股数选值、NOW 拆股调整和首报一致；没有发现股数或稀释股数的取数错误。

### 3.3 资本化软件与再投资

- **没有发现任何一家在现有 capex 之外还有可加的资本化软件现金支出。** 因而本轮不设“资本化软件加回 capex”口径；把它当作第五个实测杠杆会重复计算。
  - ADSK：FY2026 10-K 明示截至 2026 和 2025 年 1 月 31 日没有重大资本化软件开发成本或内部使用软件开发成本；XBRL `CapitalizedComputerSoftwareGross/Net` 在 FY2025/FY2026 为 0。
  - NOW：10-K 的政策段说明软件开发成本在技术可行性前的支出费用化，且期间没有重大资本化金额。
  - ADBE、CRM：在三份 10-K 的现金流和关键字检索中没有发现单独的资本化软件现金支出；现有 `PaymentsToAcquirePropertyPlantAndEquipment` 是唯一 capex 行。没有依据再加一笔。
  - PAYC：首报披露资本化软件开发成本 FY2023/FY2024/FY2025 为 **$96.7m / $125.7m / $152.9m**，并说明包含在物业设备中；供应商的 capex 正是该现金流行。非现金的资本化软件 SBC 在附注中另披露，不能把毛增加额再加一遍。
- 现有 capex 口径明显不等于 D&A：三年平均 D&A/股与 capex/股分别为 ADBE 1.91 vs 0.54、ADSK 0.79 vs 0.18、CRM 3.80 vs 0.68、NOW 0.60 vs 0.77、PAYC 2.57 vs 3.86。ADBE/ADSK/CRM 若把 D&A 当维护性 capex 代理，会高估再投资；NOW、PAYC 的 D&A 代理则低于已报告 capex，现有 reported-capex envelope 对它们更重要。CRM 的 D&A 还受收购无形资产摊销推动，不是维护性 capex 的良好代理。
- 现有 owner-cash 诊断只在 funding-consistent 路径计算。基线中 NOW 完整、PAYC 不完整（负 SBC）；ADBE、ADSK、CRM 为未计算（不是数据缺失）。即使手工沿用同一 D&A/报告-capex 公式，得到的结果也只是诊断，不应替换当前主值。

### 3.4 每股现金桥（首报口径）

下表是用于比较的每股口径。FCF、扣 SBC、再扣并购均为三年中位数；earnings base 是当前 v4 输入的 earnings base。

| 公司 | FCF 中位数 | FCF − SBC 中位数 | FCF − SBC − 并购中位数 | v4 earnings base |
| --- | ---: | ---: | ---: | ---: |
| ADBE | 17.51 | 13.43 | 13.43 | 14.87 |
| ADSK | 7.22 | 4.07 | 2.36 | 5.02 |
| CRM | 12.77 | 9.50 | 6.69 | 7.79 |
| NOW | 3.28 | 1.60 | 1.47 | 1.94 |
| PAYC | 6.06 | 5.16 | 5.16 | 8.69 |

这张表没有把 owner cash 的“平均值”与现金中位数混在一起。它显示：把 SBC 当作现金成本后，五家的现金基准都降到 earnings base 以下或附近；但模型对哪一条路径给点估许可，还取决于有形账面、payout 来源和固定阈值。PAYC 的 −$22.9m FY2024 SBC 是首报及 FY2025 比较列共同披露的 **$117.5m reversal**（1.61m 限制性股票在 2024-02-07 被没收），不是供应商错把正数写成负数。

## 4. 单一口径敏感性

所有变体都用当前 v4 引擎和冻结输入重放；每次只改一个现金/股数口径。`情` = 情景值，`可` = 可比值（有点估许可与可显示 margin）。表中的数值是 v4 中点值。

| 口径 | ADBE | ADSK | CRM | NOW | PAYC | 有点估许可者 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 基线 | 271.82 情 | 63.45 情 | 161.58 情 | 35.32 情 | 160.51 可 | PAYC |
| 现金扣 SBC | 245.49 情 | 63.45 情 | 161.58 情 | 35.32 可 | 160.51 情 | NOW |
| 现金扣并购 | 271.82 情 | 63.45 情 | 161.58 情 | 35.32 情 | 160.51 可 | PAYC |
| SBC+并购（补充） | 245.49 情 | 63.45 情 | 138.82 情 | 35.32 可 | 160.51 情 | NOW |
| 期末股数口径 | 271.82 情 | 63.45 情 | 161.58 情 | 35.32 情 | 160.51 可 | PAYC |

| 口径 | 有值 | 拒估 | 可比（点估许可） | margin 可用 | owner-cash 诊断 完整/不完整/未计算 | 有点估许可者 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| 基线 | 5 | 0 | 1 | 1 | 1 / 1 / 3 | PAYC |
| 现金扣 SBC | 5 | 0 | 1 | 1 | 1 / 1 / 3 | NOW |
| 现金扣并购 | 5 | 0 | 1 | 1 | 1 / 1 / 3 | PAYC |
| SBC+并购（补充） | 5 | 0 | 1 | 1 | 1 / 1 / 3 | NOW |
| 期末股数口径 | 5 | 0 | 1 | 1 | 1 / 1 / 3 | PAYC |

- **SBC 单独改动。** ADBE 仍是情景值，但中点下降 **9.69%**，区间 193.99–417.65 → 175.20–377.19；现金基准 17.5072→13.4311，payout 从 1 降到 0.9031。CRM 中点不变（现金基准 12.7659→9.4979，payout 仍被 1 封顶）。ADSK 主值不变。NOW 转为可比（现金核对值 75.83→37.06，比较差距 72.89%→4.81%），原为情景边际 −125.06% 的位置现在成为点估许可的同一数值；PAYC 转为情景，阻断原因是 `V4_CASH_SHORTFALL`（现金核对值 140.17→119.30，低于中点价值的 75% 阈值）。
- **并购现金单独改动。** 所有主值、区间和资格不变。现金基准变化为：ADSK 7.2212→5.6111、CRM 12.7659→9.5691、NOW 3.277→3.1686；ADBE 与 PAYC 不变。原因是主值路径不使用该现金值，或 payout 被上限吸收。这个结果不表示并购现金不重要，只表示当前 v4 只把它放在交叉核对中，单一改动还不足以翻越资格阈值。
- **SBC+并购（联合透镜）。** 这是补充说明而非单一口径归因：CRM 中点 161.58→138.82（−14.09%），区间 114.86–249.24 → 98.68–214.13；NOW 的联合现金基准 1.4685，保持可比。合并后会改变 CRM 的 payout 到 0.8591，说明现金基准和 payout 路径的交互可能跨过单一口径看不出的阈值。
- **期末实际股数口径。** 只用期末实际在外股数替换 FCF/股的加权平均稀释股数，不改其他输入。现金基准为 ADBE 17.8526、ADSK 7.3224、CRM 12.9252、NOW 3.3077、PAYC 6.1002；没有任何主值、区间或资格改变。
- **覆盖。** 五个变体下均有值 5、拒估 0、可比/点估许可 1、margin 可用 1。变化的是唯一可比公司的**身份**（PAYC ↔ NOW），不是点估覆盖数量。owner-cash 诊断覆盖也一直是 1 完整（NOW）、1 不完整（PAYC）、3 未计算（ADBE/ADSK/CRM）。没有变体使拒估增加。
- **资本化软件。** 无额外现金可加，故单项影响恒为 0，覆盖不变。

## 5. 共用修复候选与决定

本轮**没有改动任何 v4 主值、区间、fit/资格、policy、信号或公开主张**。根据上面的证据：

1. **不建议现在建设软件专用模型。** ADBE、ADSK、CRM 的阻断原因是负有形账面导致 funding-ROE owner 路径不可用；这对其他无形资产密集、回购导致负权益的公司同样存在。它需要资本/回报锚点的模型设计，不是软件披露的特殊字段。
2. **先评审跨行业的 SBC 现金一致性修复。** 拟议方向：现金交叉核对和 cash-conversion payout 使用与 earnings 一致的扣 SBC 现金，而不是把 SBC 加回后再与已扣 SBC 费用的 earnings 比较；把现有 owner-cash 诊断从 only-funding-consistent 覆盖到 proxy 路径；明确并固定股数口径。样本中这会降低 ADBE 主值约 9.7%，把唯一可比公司从 PAYC 换成 NOW，但点估覆盖仍为 1/5。这是质量/一致性问题，不是增加覆盖的修复；需独立评审和更广样本影子评估后才能进入 headline。
3. **把并购现金作为第二层 reinvestment envelope，不自动进 headline。** CRM 的三年并购净现金 $12.084b 是实质规模，ADSK、NOW也有；但并购可能是成长投资。先加透明诊断或“扣 SBC 与并购”的第二现金 envelope，让 policy owner 决定是否影响主值。
4. **PAYC 的负 SBC 是个别披露事件，不是共享数据错误。** 保留逐家说明；现有诊断把它列为 missing 不够准确，建议诊断层区分“负值/一次性 reversal”和“字段缺失”，但不据此改主值或重写首报金额。
5. **本轮未发现资本化软件或股数取数错误。** 不为此开设新的软件专用 capex 修补；净未来稀释仍是未建模假设，而不是本窗口的数据差异。
6. **下一步：先决定是否批准影子 SBC 一致性评审，再决定是否进入上游油气。** 在收到明确范围确认前，不启动 E&P，也不恢复自动筛选。长期回报收敛、十年公允价精度和自动筛选恢复仍需各自独立证据，本轮均未验证。

## 6. 工件、复算与边界

- 样本冻结：[v4-software-sample-freeze-2026-12-29.json](../scripts/research/v4-evidence/v4-software-sample-freeze-2026-12-29.json)（SHA-256 `47530f9c…`）；首报来源：[v4-software-first-filed-source-2026-12-29.json](../scripts/research/v4-evidence/v4-software-first-filed-source-2026-12-29.json)（SHA-256 `3d3ad61e…`）；复算归档：[v4-software-reconciliation-archive-2026-12-29.json](../scripts/research/v4-evidence/v4-software-reconciliation-archive-2026-12-29.json)（SHA-256 `29b6e2b8…`，含五家原始快照全文、五条 v4 估值条目、利率与模型元数据）；证据：[v4-software-first-filed-reconciliation-2026-12-29.json](evidence/v4-software-first-filed-reconciliation-2026-12-29.json)。
- 复算脚本：[v4-software-first-filed-reconciliation.mjs](../scripts/research/v4-software-first-filed-reconciliation.mjs)，`npm run research:v4:software-first-filed` 生成，`:check` 验证确定性重建；单测 [v4-software-first-filed-reconciliation.test.js](../tests/unit/v4-software-first-filed-reconciliation.test.js)。
- 历史复算只读上述冻结归档，不读实时 `public/data`：日常行情或快照刷新不会改变本复算结果（验收 P1 修正）。差额判定按 matched / mismatched / missing-first-filed / missing-provider / missing-both 分态，只有两边都是有效数值才计入匹配；明确为零与缺失分开记录（验收 P2 修正）。
- 15 份 10-K 的 primary/instance 文档 URL 和 SHA-256 均在首报来源中；本次审计未读取 post-2026-12-24 的申报。原始 SEC 文档未复制进仓库，但 accession、URL、哈希和提取值均已冻结。
- 限制：这是五家目的性样本，不是随机样本或验证；只对最近三个完整财年的年度 10-K 进行首报核对，当前 v4 的 TTM 仅作基线背景，没有单独审计；SBC/并购/股数敏感性是口径诊断，不是已批准的经济处理；股数口径不包含未来稀释、期权存量或未来回购预测；PAYC reversal 使 SBC 不能当作经常性水平。
- 验证：`npm run verify` 退出 0：**154 test files / 1274 tests**，test:real **17/17**，lint、数据检查与静态 smoke 通过；本行业单测 11 个。`npm run research:v4:software-first-filed:check` 通过。未推送或部署，没有改动现有 v4 工件或信号文件。

## 7. 验收修正（2026-12-29）

验收复核发现两项工程问题，均已修复并通过回归测试；本修正不改变任何对账数值、敏感性结果或决定，只增强复算的确定性与缺失语义。

1. **[P1] 历史复算不再依赖实时数据。** 旧复算直接读取实时更新的 `public/data/intrinsic/v4.json` 和五家公司快照并要求哈希与历史批次一致，正常行情刷新（即使只改样本外公司报价）会让全量单测失败。现新增冻结归档 `v4-software-reconciliation-archive-2026-12-29.json`，内含五家公司原始快照全文、对应五条 v4 估值条目、利率与模型元数据；复算只读该归档，证据 `modelState.liveDataRead=false`，实时数据变化不再影响历史结果。归档 SHA-256 `29b6e2b8…` 写入证据。
2. **[P2] 缺失不再被算成零差异。** 旧逻辑把缺失字段以 `?? 0` 参与差额，两边都缺时差额为 0 并被判匹配。现按 matched / mismatched / missing-first-filed / missing-provider / missing-both 分态，只有两边都是有效数值才进入匹配计数；`firstFiledStatus` 区分 fact-present / fact-zero / fact-absent，并购现金缺行继续按“已披露缺失按零处理”单独标记（`acquisitionStatus=disclosed-absent-treated-as-zero`）。回归测试删除 ADBE FY2023 首报 D&A 后，匹配数由 15 降为 14，且该行判为 missing-first-filed。
3. **[小修] 缺失值传递到现金桥与摘要。** 验收发现同一缺失案例仍会算出每股股东现金、摘要仍写“15 行全部匹配”，且“标签在但金额为 `null`”的首报记录被当作“明确披露为零”。现修复：`asNumber` 与 `daCandidates` 不再把 `null` 金额经 `Number(null)=0` 当成有效值——标签在、金额为 `null` 判为 `fact-absent`（并购另设 `label-present-amount-null`）；现金桥在所需组件缺失的年份把 owner-cash / capex-envelope 均值置空并记录 `missingFirstFiledCoreFields`；摘要 `providerReconciliation` 改为按实际匹配计数动态生成（如“14 of 15 rows match”），与对账表结论一致。五家冻结数据的数值与匹配结果不变（仍为 [271.82, 63.45, 161.58, 35.32, 160.51]、15 行全匹配）。

定向单测由 7 项增至 11 项（新增 compareProviderField 分态、归档来源不读实时数据、缺失字段不计匹配、null 金额传递到现金桥与摘要四项）。
