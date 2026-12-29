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
| 现金结果未变（值/区间/可比资格/margin/现金基数均不变） | 86 |
| 估值/区间变化 | 71（全部下降，无上升） |
| 可比资格变化 | 28（20 失去 / 8 恢复） |
| margin 变化 | 99 |
| MODEL_DISAGREEMENT 新增 / 移除 | 28 / 53（净移除 25） |

估值降幅最大（均为 cash-conversion-proxy）：DY −40.88%、AVGO −28.12%、PTC −25.24%、WEX −23.42%、CSCO −23.05%、HPE −21.77%、CHTR −20.86%、FICO −20.35%。**无任何公司估值上升**（最大变化 0%）。

86 家“现金结果未变”的归因（修正此前“落在窗口外”的说法，证据 `aggregates.noEffectCategorization`）：**80 家现金基数原本不可用**——基线 cashBase 为 null，扣减无可改变；其中 **76 家最近三个有现金流的年度确有非零扣减**，现金基数仍为 null 是因为 v4 现金基数的对齐/连续财年/中位数为正等条件未满足，并非扣减落在窗口外。**4 家确实落在窗口外**（ALV、ETN、RLI、RRC：现金基数非空，但近三年现金年度无非零 SBC）。**2 家中位数未变**（SFD、SARO：扣减在窗口内但未移动三年中位数）。76 + 2 = 78 家近三年现金年度有非零扣减，与人工核对一致。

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

### 3.6 三个作用点的分开归因

扣 SBC 只改一个量——现金基数 cashBase——但 cashBase 在引擎里有三个消费点。把 713 家可扣公司按作用点拆开（证据 `aggregates.mechanismSummary` 与逐家 `mechanism`）：

| 作用点 | 适用家数 | 发生变化家数 | 说明 |
| --- | ---: | ---: | --- |
| 现金交叉核对（cashAlternativeValue / 模型分歧） | 713 | 627 | 所有所有者路径都用 cashBase 做交叉核对；其中 642 家估值未变，其资格变化是纯交叉核对效应 |
| 派息比例（cash-conversion payout） | 148 | 69 | 仅 cash-conversion-proxy 用 cashBase 推导 payout；69 家 payout 与估值同动 |
| 现金约束盈利基数（CASH_CONFIRMED_FALLBACK） | 7 | 2 | 仅质量不足时用 `min(eps, cashBase)` 定基数；NWSA、MRK 的基数与估值同动 |

估值变化的归因：**69 家由派息比例驱动，2 家由现金约束盈利基数驱动，642 家估值不变**。对那 642 家估值未变的公司，扣 SBC 只移动了现金交叉核对，是干净的“只改现金交叉核对”样本。需要说明：对同一家公司同时受多个作用点影响时（如 cash-conversion 公司既动 payout 又动交叉核对），仅凭快照输入无法把交叉核对与估值变化完全拆开；要真正“只改一个作用点”的隔离变体，需要引擎级诊断钩子，属于下一步。缺失年度、明确零值与一次性冲回在变体中分别处理：缺 SBC 的年度不扣减并计数，明确零值扣减零，负 SBC（冲回）按原值扣减（增加现金）。

## 4. 如何避免把扣 SBC 与预测未来稀释重复计入

SBC 是股权激励，有两个经济效果：(a) 真实薪酬成本（减少现金/经济利润）；(b) 增加股数（稀释）。捕捉这两个效果有两种**替代**方式，不能叠加：

- **口径 A（现金成本）**：从自由现金流扣除 SBC，股数保持当前/基线稀释股数。
- **口径 B（稀释）**：FCF 不扣 SBC，但预测未来股数增加。

本影子采用**口径 A**，股数固定在快照稀释股数，**明确不另加未来稀释预测**。若同时做 A 和 B，会把同一成本计两次。

为什么口径 A 不会在 v4 主值里重复计算：v4 主值用的盈利基数 E0 已把 SBC 计入费用；现金核对原本把 SBC 加回。扣 SBC 使现金核对与盈利基数口径一致——主值用盈利基数，现金只作交叉核对，不重复。对 cash-confirmed 基数公司，`min(eps, cashBase)` 中 eps 已含 SBC 费用，cashBase 扣 SBC 后两者口径一致，取 min 不会重复扣。

因此：**扣 SBC（口径 A）+ 稳定股数**即为避免重复计入的处理。若未来改用口径 B（预测稀释），必须停止从现金扣 SBC，否则双重计入。

## 5. 决定与边界

1. 本轮为诊断影子：**不采纳口径、不改任何已发布值、不恢复自动筛选、不注册验证。**
2. 下一步（用户 2026-12-29 已认可立研究提案、暂不改公开估值）：首版提案先评估“扣除 SBC 后的现金交叉核对”，把派息比例与现金约束盈利基数的变化单列（见 3.6）。提交独立评审前的两项前置已完成——**冻结输入**（证据 `inputManifest` 钉住 v4 工件与 857 家快照哈希）与**修正 86 家归因**（见 3.1）。股数口径必须明示，避免扣 SBC 与未来稀释重复计入（见第 4 节）。
3. 边界：目的性诊断，非验证；扣 SBC 是一种口径选择，不证明其经济正确；并购支出、一次性 SBC 冲回、资本化软件未单独标准化；86 家现金结果未变中 **80 家为现金基数原本不可用**（其中 76 家近三年现金年度确有非零扣减）、**4 家确实落在窗口外**、**2 家中位数未变**，已如实分列（见 3.1 与证据 `noEffectCategorization`），不再笼统归为“落在窗口外”。

## 6. 工件与复算

- 证据：[v4-sbc-cash-shadow-2026-12-29.json](evidence/v4-sbc-cash-shadow-2026-12-29.json)（含 857 家逐家记录、聚合、`noEffectCategorization`、`mechanismSummary` 与 `inputManifest`）。
- 输入冻结：影子读取已提交的 v4 工件与 `public/data` 快照；证据 `inputManifest` 钉住本次运行的 v4 文件哈希与 857 家快照哈希，快照刷新可被检测——刷新后应重新生成得到新诊断，而不是静默复用本结果。857 家快照全文约 30MB+，不宜逐字节入库，故以“已提交证据 + 输入清单”方式冻结。
- 脚本：`scripts/research/v4-sbc-cash-shadow.mjs`；`npm run research:v4:sbc-cash-shadow` 生成，`npm run research:v4:sbc-cash-shadow:check` 验证确定性重建。
- 单测：`tests/unit/v4-sbc-cash-shadow.test.js`（轻量读证据核对不变量；不在测试套件内重放 857 家，避免拖慢全量测试）。
- 上游油气样本与数据盘点见 [V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md](V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md)（已完成，停在盘点）。
