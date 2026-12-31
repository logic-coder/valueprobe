# V4 优先队列美国 8 条 B2 组件（第三阶段：LNC / NLY / RNR / WAL）（2026-12-30）

> 后续（2026-12-31，第四阶段）：WAL 已通过来源覆写消除 0.1 百万美元舍入对账差并成为候选可出值；RNR 已消费可赎回 NCI placement 与 EPS 参与股分配，商誉/无形资产 NCI 分摊仍待核。见 [V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md)。

状态：**8 条美国优先标的的 B1/B2 来源复核全部完成。** 本轮补齐 LNC、NLY、RNR、WAL 的原始 10-K 组件与对账；阶段候选计数为 `sourceReviewed=8`、`pointEstimateReady=3`（JXN、LNC、NLY）。WAL 的账面与有形账面完整，但仍剩 100 千美元 XBRL 舍入对账；RNR 仍有三项来源明确的桥契约缺口。公开政策哈希、公开数值、撤下名单和信号状态均未改变；未推送、未部署。

前序：[第一组件阶段](V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md)、[第二阶段 AGNC](V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md)、[B1 候选复核](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md)。前两阶段台账保留不改。

## 1. 本轮来源证据

来源：[priority-us8-remaining-equity-components-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-remaining-equity-components-2026-12-30.json)。每项均带原始 10-K 的 accession、filed 日期、位置与摘录。

### LNC

- 合并资产负债表：优先股 Series C 与 Series D 各 `$493m`，合计 `$986m`；Total stockholders’ equity `$10,906m`；没有 noncontrolling interest 行。
- Goodwill `$1,144m`；Note 8 说明 gross `$1,744m` 减累计减值 `$600m` 后为 net `$1,144m`。
- Note 8 的 specifically identifiable intangible assets：gross `$712m` 减累计摊销 `$301m`，净额 **`$411m`**。
- 190,051,477 股为 2025-12-31 已发行且流通，等于报表口径；EPS 已对账。
- 候选桥：母公司普通股权益 `$9,920m`；普通账面/股 **`$52.1964`**；有形普通股权益 `$8,365m`；有形账面/股 **`$44.0144`**；状态 `complete`、`pointEstimateReady=true`。
- 两个未决口径问题：优先股按账面价值还是清算优先权扣除（本候选按账面价值）；DAC、VOBA、DSI 合计 `$12,827m` 是单列保险资产，当前 B2 契约不将其计入 intangibles，是否应扣除留给后续政策。

### NLY

- 合并财务状况表：Preferred stock `$1,802,480` 千美元；Total stockholders’ equity `$16,090,772` 千美元；Noncontrolling interests `$69,139` 千美元；Total equity `$16,159,911` 千美元。
- 资产没有 goodwill 行，10-K 也没有 goodwill 余额或附注。
- Intangible assets, net `$6,726` 千美元；Note 11 说明这是 2020 年 management internalization 中由 **Company** 确认的 assembled workforce，属于公司层面的无形资产；余额表将 NCI 单独列示，没有该无形资产的 NCI 分摊。
- 706,972,452 股为 2025-12-31 已发行且流通；EPS 已对账，parent+total+NCI 对账为零差异。
- 候选桥：母公司普通股权益 `$14,288,292` 千美元；普通账面/股 **`$20.2105`**；有形普通股权益 `$14,281,566` 千美元；有形账面/股 **`$20.2010`**；状态 `complete`、`pointEstimateReady=true`。

### RNR

- 合并资产负债表：Preference shares `$750m`；Total shareholders’ equity attributable to RenaissanceRe `$11,608,657` 千美元；Common shares 43,961,539 股（2025-12-31）。
- Redeemable noncontrolling interests 为 **`$7,602,092` 千美元**，列在负债之后、股东权益之前；Note 10 分列为 DaVinci、Medici、Vermeer、Fontana，属于母公司普通股之外的可赎回权益。
- Note 4：consolidated goodwill, net `$300,534` 千美元；other intangible assets, net `$332,553` 千美元；合计 `$633,087` 千美元。按类别明细表合计 `$332,736` 千美元，包含 `$183` 千美元的 equity-method intangibles；所以 companyfacts 的 `$332,736` 千美元不能直接当作合并资产负债表的 intangible 行。
- Note 13：净收入 available to common `$2,646,959` 千美元，扣除分配给参与普通股股东的 `$42,424` 千美元后，用于 EPS 的 numerator 为 `$2,604,535` 千美元；basic shares 46,316 千股、diluted 46,483 千股，重算 basic `$56.23` / diluted `$56.03` 与披露一致。
- 剩余数据契约缺口：① 当前适配器只从 companyfacts 读取 redeemable NCI，不能消费来源复核的 outside-parent-equity placement；② 当前 EPS 核验未扣除参与股分配，仍报 mismatch；③ 10-K 未披露 `$633,087` 千美元商誉和无形资产在母公司与可赎回 NCI 之间的分摊。
- 候选桥：母公司普通股权益 `$10,858,657` 千美元；普通账面/股 **`$247.0036`**；状态 `book-complete-tangible-pending`、`pointEstimateReady=false`，四项 gap 与上述来源一致。

### WAL

- 合并资产负债表（四舍五入至百万美元）：Preferred stock `$295m`；Total Western Alliance stockholders’ equity `$7,653m`；Noncontrolling interest in subsidiary `$293m`；Total equity `$7,946m`。
- 股东权益变动表显示更细的 0.1 百万美元口径：preferred `$294.5m`、NCI `$293.3m`、total equity `$7,945.9m`，据此 parent equity 为 `$7,652.6m`。当前桥读取 XBRL 的 parent `$7,653.0m` 与 NCI `$293.0m`，对 `$7,945.9m` 仍差 **`-$100` 千美元**；这是来源精度/可覆写契约缺口，不是经济差异。
- 资产负债表给出 112,491,068 股已发行与 2,981,687 股库存股，因此 2025-12-31 精确流通股为 **109,509,381 股**。本候选使用期末精确股数；封面 2026-02-18 的 109,879,137 股是之后日期。
- Note 9：goodwill `$527m`；无形资产 gross `$178m` 减累计摊销 `$56m` 得 net `$122m`；合计 `$649m`。NCI 来自 REIT 子公司发行的 `$293m` 优先股。公司 MD&A 的 tangible common equity 表先扣除优先股和 NCI，再扣除全部 `$649m` goodwill 与 intangibles；本候选据此将 NCI 对 goodwill/intangibles 的份额记为零。
- 候选桥：普通股权益 `$7,358m`；普通账面/股 **`$67.1906`**；有形普通股权益 `$6,709m`；有形账面/股 **`$61.2642`**；状态 `complete`、`pointEstimateReady=false`，唯一 gap 为 `PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH`。

## 2. 当前 8 条状态

| 标的 | B2 来源状态 | B2 状态 | pointEstimateReady | 主要未决项 |
| --- | --- | --- | --- | --- |
| AGNC | reviewed | complete-with-date-disclosure | false | 封面股数晚于期末；优先股账面/清算优先权口径 |
| ARCC | reviewed | complete-with-date-disclosure | false | 精确股数为晚于期末的封面股数 |
| JXN | reviewed | complete | true | 无 |
| LNC | reviewed | complete | true | 优先股口径、DAC/VOBA/DSI 政策问题 |
| NLY | reviewed | complete | true | 无 |
| RNR | reviewed | book-complete-tangible-pending | false | redeemable NCI placement、商誉/无形资产 NCI 分摊、EPS 参与股分配 |
| SYF | reviewed | complete-with-date-disclosure | false | 精确股数为晚于期末的封面股数 |
| WAL | reviewed | complete | false | 100 千美元 XBRL 舍入对账 |

阶段计数：`sourceReviewed=8`、`sourcePending=0`、`complete=4`、`completeWithDateDisclosure=3`、`bookCompleteTangiblePending=1`、`incomplete=0`、`pointEstimateReady=3`。

## 3. 下一步契约问题

- WAL 需要允许来源复核的 `parentEquity`、`totalEquity`、`noncontrollingInterest` 覆盖，以使用 0.1 百万美元口径并消除舍入差额。
- RNR 需要让适配器消费 redeemable NCI 的 placement 覆盖，并支持 EPS 参与股分配核验；商誉和无形资产的 NCI 分摊仍需进一步来源。
- 随后盘点 21 条非美国挂牌优先标的的 B1/B2 数据契约缺口。

## 4. 验证

- `npm run verify` 退出 **0**：lint；**170 个文件 / 1387 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；104 个源事实文件恢复，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **7 项**第三阶段测试；第一、第二、第三阶段 B2 组件影子复算均退出 0。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号当前 0、参考 39。
- 冻结验证报告 SHA-256 仍为 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`；本轮未改 UI 或公开数据，未重跑 Playwright/上传门禁。
