# V4 优先队列美国 8 条 B2 机器首轮覆盖（2026-12-30）

> 后续（2026-12-30）：B1 候选复核已完成，这 8 条按原始 10-K 与既有 INDUSTRY_EVIDENCE 均为 `verified-route` / residual-income；本页的 B1 pending 为上一阶段状态，B2 缺口未变。见 [V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md)。

状态：**这是持续目标中的首轮机器覆盖，不是完成态。** B1 原文复核尚待进行；B2 只使用首报 companyfacts 中的可选标签，没有人工组件 overlay。公开批次、政策哈希、公开数值和暂停信号均未改变；本批不恢复撤下估值，不推送、不部署。

当前目标：继续推进 M1/P0-B 优先队列权益桥覆盖。优先队列 60 条中有 29 条 residual-income 待补 B2：8 条美国挂牌、21 条港股或 A 股挂牌。本轮先做 8 条美国挂牌的 B1/B2 起点。

## 1. 范围与方法

范围：AGNC、ARCC、JXN、LNC、NLY、RNR、SYF、WAL。来源：[priority-us8-equity-facts-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-equity-facts-2026-12-30.json)，从 SEC companyfacts 抓取后保留 10-K/10-K/A 的相关标签与封面股数；每家公司来源 URL、完整抓取 SHA-256 和切片规则见文件。

机器桥使用 [equityBridge.js](../src/lib/equityBridge.js)：首先按 selected filing 解释期间，再选择首报母公司权益、优先股、NCI、商誉、无形资产、期末实际股数和 EPS 两对；缺项不当作零。脚本：[v4-priority-us8-b2-shadow.mjs](../scripts/research/v4-priority-us8-b2-shadow.mjs)；台账：[v4-priority-us8-b2-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-shadow-2026-12-30.json)。

B1 状态：全部 8 条均为 `pending-primary-source-review`。SIC 和现有公开 route 只作筛查背景，本页不把它们当成已复核的业务或模型结论。

## 2. 首轮结果

| 标的 | SIC/行业背景 | 当前公开路径与边际（未改） | B2 机器状态 | 母公司普通账面/股 | 首要缺口 |
| --- | --- | --- | --- | ---: | --- |
| AGNC | 6798 抵押 REIT | residual-income；$8.68，+6.34% | book-complete-tangible-pending | 9.4122 | 商誉 NCI 分摊未核实；无形资产证据缺项 |
| ARCC | SIC 缺失（BDC，筛查背景） | residual-income；$19.54，+5.83% | incomplete | 无 | 优先股、商誉、无形资产证据缺项 |
| JXN | 6311 寿险 | residual-income；$148.39，+23.22% | book-complete-tangible-pending | 140.9639 | 商誉、无形资产证据缺项 |
| LNC | 6311 寿险 | residual-income；$62.73，+36.31% | incomplete | 无 | 优先股证据缺项；商誉 NCI 分摊未核实；无形资产证据缺项 |
| NLY | 6798 抵押 REIT | residual-income；$20.79，+13.23% | book-complete-tangible-pending | 20.2105 | 商誉证据缺项；无形资产 NCI 分摊未核实 |
| RNR | 6331 再保险 | residual-income；$356.83，+7.13% | book-complete-tangible-pending | 247.0036 | 可赎回 NCI 展示位置未核实；商誉/无形资产缺口；EPS 基本/稀释对账不符 |
| SYF | 6199 消费金融 | residual-income；$64.93，+1.77% | book-complete-tangible-pending | 44.7954 | 商誉、无形资产 NCI 分摊未核实 |
| WAL | 6022 银行 | residual-income；$69.90，+8.64% | book-complete-tangible-pending | 66.9645 | 母公司+ NCI 与合并权益差 100,000 未对平；商誉/无形资产 NCI 分摊未核实；封面股数晚于期末 |

表中的公开路径和边际是当前公开批次的基线，仅用于识别优先队列；这些数值没有在本轮被修改。母公司普通账面/股是 B2 候选计算，不是估值目标或公开值。

计数：8 条中 **0 条 complete、6 条 book-complete-tangible-pending、2 条 incomplete、0 条 `pointEstimateReady`**。

缺口计数（同一标的可有多项）：

| 缺口 | 数量 |
| --- | ---: |
| GOODWILL_EVIDENCE_MISSING | 4 |
| GOODWILL_NCI_ALLOCATION_UNVERIFIED | 4 |
| INTANGIBLES_EVIDENCE_MISSING | 4 |
| INTANGIBLES_NCI_ALLOCATION_UNVERIFIED | 4 |
| PREFERRED_EQUITY_EVIDENCE_MISSING | 2 |
| REDEEMABLENONCONTROLLINGINTEREST_CLAIM_PLACEMENT_UNVERIFIED | 1 |
| PARENT_TOTAL_NCI_RECONCILIATION_MISMATCH | 1 |
| EPS_DILUTED_RECONCILIATION_MISMATCH | 1 |

## 3. 首轮要点

- **缺少事实与真实为零分开。** AGNC、ARCC、JXN、LNC、NLY 的商誉或无形资产存在“无标签”情况，首轮均保留缺项；没有把缺项填成 0。
- **部分公司已有直接权益数据。** JXN 的母公司权益 9,953 百万美元、合并权益 10,342 百万美元、NCI 389 百万美元与优先股 533 百万美元可对账；NLY 的合并权益 16,159.911 百万美元与 NCI 69.139 百万美元可对账；但二者仍缺商誉/无形资产 NCI 或范围证据。
- **优先异常需要原文核对。** RNR 出现可赎回 NCI 展示位置待核与 EPS 差异；WAL 的母公司权益 + NCI 与合并权益相差 100,000 美元（未对平），且使用 2026-02-18 封面股数；这些都不进入点估。
- **B1 风险背景。** 这 8 条包含抵押 REIT、BDC、寿险、再保险、消费金融和银行；SIC 6798 同时覆盖不同经济实质的 REIT。按方案要求，B1 必须读发行人原文、区分主要业务与模型适用性，不能只沿用当前 residual-income 路径。ARCC 的 SIC 缺失本身就是不能仅靠筛查字段确认的案例。

## 4. 下一步（同一目标内）

1. 对 8 条标的核对 SEC 原始 10-K 的发行人、业务描述、监管身份与适用模型，建立 B1 候选记录；对保险、抵押 REIT、BDC 的适用性分别处理。
2. 用原始 10-K 补优先股、NCI、商誉/无形资产、可赎回 NCI、期末股数和 EPS 的组件证据；对 RNR/WAL 的具体差异先做原表对账。
3. 之后盘点 21 条非美国挂牌优先标的的现有年报数据和 B1/B2 数据契约缺口，不跨市场强行套用美国 companyfacts 口径。
4. 激活仍需新政策版本与独立复核；本轮不改变公开政策、数值或自动筛选。

## 5. 验证

新增测试：[v4-priority-us8-b2-shadow.test.js](../tests/unit/v4-priority-us8-b2-shadow.test.js)（6 项）。

- `npm run verify` 退出 **0**：lint；**166 个文件 / 1364 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- 本批新增 **6 项**测试；`npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:priority-us8-b2-shadow:check`、B1/B2 银行证据影子检查和旧 B1/B2 影子检查均通过。
- 公开指纹保持不变：批次 `571bc304…`，工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`；929 有值 / 190 拒估 / 8 条撤下；信号暂停（当前 0 / 参考 39）。
- 本轮未改 UI 或公开数据，未重跑 Playwright/上传门禁。
