# 跨行业 SBC 现金口径影子评估（2026-12-29）

状态：**诊断影子，不是验证，不改任何已发布值、区间、资格、policy 或信号。** 未读取 post-2026-12-24 申报或未来结果；自动筛选保持暂停，公开主张仍为 `research-preview`。

结论：在 857 家所有者路径公司上，把自由现金流里的股权激励（SBC）作为现金成本扣除后，**71 家估值/区间下降（无一家上升）**，**28 家可比资格翻转**（20 家失去、8 家恢复点估资格），99 家 margin 变化。变化高度依赖估值路径与 payout 封顶，**不与 SBC 大小成正比**。扣 SBC 与预测未来稀释是捕捉同一成本的两种替代方式；本影子用“扣 SBC + 稳定股数”，明确不叠加未来稀释预测，因此不重复计入。

## 1. 目的与范围

- 问题：若把 FCF 中的 SBC 作为现金成本扣除（“扣 SBC 现金”口径），v4 所有者路径的估值、区间、可比资格会如何变化？
- 范围：v4 工件（generatedAt 2026-12-24）中全部 `status=ok` 且 `valuationPath` 非 `residual-income` 的所有者路径公司，共 **857 家**（937 有值中排除 80 家金融机构 residual-income）。跨行业，不限于软件。
- 基线时效核对：857 家全部用当前快照重放基线，与已发布工件逐家一致（**currency 0 失配**），影子建立在有效基线上。

## 2. 方法

- 变体：对每一同时有 `free_cash_flow_per_share` 与 `share_based_comp_per_share` 的年度，设 `FCF = round4(FCF − SBC)`；**股数保持不变**。缺任一年度输入的年份不变并计数；负 SBC（冲回）按原值扣除（增加现金）。
- 比较：变体与同一快照的 fresh 基线重放比较（同口径）；fresh 基线又与已发布工件比较（时效核对）。
- 不预测未来稀释：股数用快照的加权平均稀释股数，不加未来稀释、期权存量或回购预测。
- 证据：[v4-sbc-cash-shadow-2026-12-29.json](evidence/v4-sbc-cash-shadow-2026-12-29.json)；脚本 `scripts/research/v4-sbc-cash-shadow.mjs`。

## 3. 结果

### 3.1 总体

| 指标 | 数值 |
| --- | ---: |
| 所有者路径有值公司 | 857 |
| 至少一年可同时扣 SBC | 713 |
| 无可扣 SBC 数据 | 144 |
| 扣减触及现金基数并产生下游影响 | 627 |
| 扣减落在现金基数窗口外、无任何影响 | 86 |
| 估值/区间变化 | 71（全部下降，无上升） |
| 可比资格变化 | 28（20 失去 / 8 恢复） |
| margin 变化 | 99 |
| MODEL_DISAGREEMENT 新增 / 移除 | 28 / 53（净移除 25） |

估值降幅最大（均为 cash-conversion-proxy）：DY −40.88%、AVGO −28.12%、PTC −25.24%、WEX −23.42%、CSCO −23.05%、HPE −21.77%、CHTR −20.86%、FICO −20.35%。**无任何公司估值上升**（最大变化 0%）。

### 3.2 按估值路径

| 路径 | 家数 | 估值变化 | 可比资格变化 |
| --- | ---: | ---: | ---: |
| owner-funding-consistent | 481 | 2 | 28 |
| cash-conversion-proxy | 148 | 69 | 0 |
| assumed-payout-proxy | 84 | 0 | 0 |

### 3.3 估值变化的两个来源

1. **cash-conversion-proxy（69 家）**：payout 由 `cashBase / base` 推导并夹在 [0.1, 1]。扣 SBC 降低 cashBase → 降低 payout → 降低估值。这是估值变化的主体。
2. **cash-confirmed 盈利基数（2 家：NWSA −6.83%、MRK −3.75%）**：当最新年度质量不足时，盈利基数 = `min(eps, cashBase)`（`CASH_CONFIRMED_FALLBACK`）。扣 SBC 降低 cashBase；若现金基数是约束项，则盈利基数随之下降 → 估值下降。这是模型既有行为，**非缺陷**。同机制下 BIIB、FAF、FHN、INVH、PFE 的 eps 为约束项，故估值未变。

### 3.4 可比资格翻转的机制

所有者路径主值由 funding ROE 驱动，扣 SBC 不直接改主值，但改变现金交叉核对值，从而可能翻越 50%（MODEL_DISAGREEMENT）或 75%（CASH_SHORTFALL）阈值。方向取决于现金原本领先还是落后盈利值：

- **comparable→scenario（20 家）**：现金原本落后于盈利值（如高资本开支的 AMZN、META），扣 SBC 进一步压低现金核对值，新增 MODEL_DISAGREEMENT 或 CASH_SHORTFALL，失去点估资格。含 AMZN、META、WMT、GME、PAYC、PINS、XYZ、DXCM、FIVE、KRYS、MPWR、PODD、RMBS、VICR、DKS、FCN、LEVI、MATX、MOD、UHS。
- **scenario→comparable（8 家）**：现金原本领先于盈利值，扣 SBC 把现金核对值拉低、靠近盈利值，移除 MODEL_DISAGREEMENT，恢复点估资格。含 NOW、VRTX、ZM、MTSI、EPAM、EVR、HLI、TTC。

### 3.5 按 SBC 重要性分层（SBC/OCF，近三年均值）

| SBC/OCF | 家数 | 估值变化 | 可比资格变化 |
| --- | ---: | ---: | ---: |
| <10% | 507 | 56 | 7 |
| 10–30% | 129 | 15 | 15 |
| 30–60% | 45 | 0 | 2 |
| ≥60% | 16 | 0 | 4 |
| 无 SBC 数据 | 16 | 0 | 0 |

估值变化**不与 SBC 大小成正比**：高 SBC 公司多在所有者路径（主值不受现金影响）或 cashBase/base 扣减后仍 >1（payout 被封顶），故估值不变；变化集中在 payout 对现金基数敏感、且未被封顶的公司。这说明“扣 SBC”口径的影响由估值路径与封顶交互决定，而非 SBC 绝对额。

## 4. 如何避免把扣 SBC 与预测未来稀释重复计入

SBC 是股权激励，有两个经济效果：(a) 真实薪酬成本（减少现金/经济利润）；(b) 增加股数（稀释）。捕捉这两个效果有两种**替代**方式，不能叠加：

- **口径 A（现金成本）**：从自由现金流扣除 SBC，股数保持当前/基线稀释股数。
- **口径 B（稀释）**：FCF 不扣 SBC，但预测未来股数增加。

本影子采用**口径 A**，股数固定在快照稀释股数，**明确不另加未来稀释预测**。若同时做 A 和 B，会把同一成本计两次。

为什么口径 A 不会在 v4 主值里重复计算：v4 主值用的盈利基数 E0 已把 SBC 计入费用；现金核对原本把 SBC 加回。扣 SBC 使现金核对与盈利基数口径一致——主值用盈利基数，现金只作交叉核对，不重复。对 cash-confirmed 基数公司，`min(eps, cashBase)` 中 eps 已含 SBC 费用，cashBase 扣 SBC 后两者口径一致，取 min 不会重复扣。

因此：**扣 SBC（口径 A）+ 稳定股数**即为避免重复计入的处理。若未来改用口径 B（预测稀释），必须停止从现金扣 SBC，否则双重计入。

## 5. 决定与边界

1. 本轮为诊断影子：**不采纳口径、不改任何已发布值、不恢复自动筛选、不注册验证。**
2. 下一步：评审聚合与按路径变化，决定是否值得就“扣 SBC 现金”口径提正式提案；若提，需冻结影子并经独立评审后才动 headline。股数口径必须明示，避免扣 SBC 与未来稀释重复计入。
3. 边界：目的性诊断，非验证；扣 SBC 是一种口径选择，不证明其经济正确；并购支出、一次性 SBC 冲回、资本化软件未单独标准化；86 家扣减落在现金基数窗口外、无影响，已如实计数。

## 6. 工件与复算

- 证据：[v4-sbc-cash-shadow-2026-12-29.json](evidence/v4-sbc-cash-shadow-2026-12-29.json)（含 857 家逐家记录与聚合）。
- 脚本：`scripts/research/v4-sbc-cash-shadow.mjs`；`npm run research:v4:sbc-cash-shadow` 生成，`npm run research:v4:sbc-cash-shadow:check` 验证确定性重建。
- 单测：`tests/unit/v4-sbc-cash-shadow.test.js`（轻量读证据核对不变量；不在测试套件内重放 857 家，避免拖慢全量测试）。
- 上游油气样本与数据盘点见 [V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md](V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md)（已完成，停在盘点）。
