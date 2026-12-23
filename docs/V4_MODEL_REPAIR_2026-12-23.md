# v4 模型恒等式修复 — 2026-12-23

> 后续独立评审发现单位错位、折现率阈值路径切换、再投资时点、等效基数试算和现金代理自证；本页是上一轮记录，当前口径以 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md) 为准。

这一轮不再把「v4 比 v3 低」当作错误，也不以贴近旧值或市价为目标。动机是：v4 的再投资基数用了不闭合的恒等式，现金口径被赋予固定权重而缺少现金流质量区分，最后还把 `comparable` 当作点估计可信度的同义词。

## 根因与修正

1. **派息随增长淡出。** 旧 v4 在起点用 `payout = 1 − g / ROE` 算一次，随后十年增速从起始值淡出到 3–4%，窗口和永续期却继续使用初始派息率。例：AMZN 的起点 ROE 18.26%、g 15%、payout 17.9%；到永续 4% 增长仍只派 17.9%，隐含终端 ROE 只有 4.9%。修正后的 `fundingConsistentOwnerValue()` 每年用同一个 `fundingRoe` 重算 `payout_t = max(0, min(1, 1 − g_t / fundingRoe))`，增长、再投资与分配用同一条恒等式直到终值。
2. **不再按固定权重混入现金。** 旧 v4 把「留存盈利」与「三年 FCF 中位数」按 2/3、1/3 合成一个基数；两者是不同口径的估计，不是同一可加金额。现在所有者盈利路径是唯一新闻值来源；现金路径只做交叉核对，差距过大进入 `scenario`，不再把任意权重埋进点值。
3. **现金证据按口径标风险。** 港股的现金序列是「经营现金流 + 全部为负的投资现金流」，包含收购和金融投资，不等同于资本开支后的所有者现金。新增 `CASH_BASIS_BROAD` / `V4_CASH_BASIS_BROAD`，将这类现金标为弱交叉核对；即使接近也只能由盈利路径给出点值，且该源数据不用于改善点值。
4. **终值增速不随短期 regime 归零。** 5/10 年增速符号冲突会把起始增速归零，但终值仍按报告币种取长期增速；短期不确定性由增长淡出表达，不外推成永续名义零增长。`REGIME_UNCERTAIN` 和更宽区间继续保留。
5. **编辑默认值与发布值保持到分。** 页面试算仍用单一水平基数；v4 用 `equivalentLevelBase()` 找到与淡出派息路径相同的水平基数并保存到 `inputs.eps`，使发布值和试算默认值到分一致。`reinvestedBase` 现在只是第一年的可分配金额，`payoutTerminalRatio` 单独披露。

## 模型修正的直接影响

同一批快照、同一折现与增长数据；比较 `v3-current` 到修复后 v4：

| 标的 | 修复前 v4 | 修复后 v4 | 修复后现金路径 | 分类 |
| --- | ---: | ---: | ---: | --- |
| 小米 HKSE:01810 | 3.51 | **16.81** | 3.79 | scenario（现金口径宽、与盈利差 126%） |
| 阿里 HKSE:09988 | 25.76 | **66.18** | 7.42 | scenario（现金口径宽、与盈利差 160%） |
| AMZN | 56.14 | **95.46** | 70.96 | scenario（现金低于盈利 25% 以上） |

小米的起始派息从旧值的 0.1 下限回到恒等式的 1.6%（`payout=0.016`），终端回到 74.1%；阿里从 25.76 变为 66.18，主因是不再用 16/24 现金权重下拉，且终值用报告币种 3%；AMZN 从 56.14 变为 95.46，主因是终端派息从 17.9% 回到 78.1%。三者的 `pointEstimateAllowed` 都从 true 变为 false；这是因为修复后的交叉核对显示 `comparable` 不等于「可直接点估」。

全量：898 有值、221 拒绝不变；`comparable` 644→**470**、`scenario` 205→**376**、`non-comparable` 49→**52**，`pointEstimateAllowed` 644→**470**。旧的 `ownerModelWeight` 字段删除，`POLICY_V4.revision.ownerModelPath=funding-consistent-payout-fade`、`cashEvidence=cross-check-only`、`regimeTerminal=currency-terminal-through-fade`。

## 证据与发布状态

- 十年安全边际检验：**未通过**。`status=blocked`，阻断 `V4_RESEARCH_PRIMARY_MARGIN_NOT_MET`、`V4_RESEARCH_SAMPLE_INSUFFICIENT`。修复后 19 配对（门槛 20，underpowered），可判定正信号 5（门槛 7），经济优势 −2.22pp（门槛 ≥2pp），遗漏机会回归 33.33pp（≤5pp），比较覆盖差 −13 条（≥−6）。原来的 10/10 通过属于旧模型。
- 独立发布样本（2015-12-31 锁定 194 家）：仍 `passed=false`；本轮后为 minimumResolvedSignals 7 通过、unresolved 41.67% 失败、economic margin −2.68pp 失败、refusal 34.02% 失败、subgroup 失败、comparisonCoverage −65（容差 −6）失败；minPaired 20 通过、pairedNull 通过、missedOpp 3.14pp 通过。
- 公开主张仍为 **`research-preview`**；`--check-claim` 通过，方法页展示研究预览文字；独立复核已完成（`independentApproval=true`，2026-12-23）。这轮修复不恢复已验证资格，反而使十年主检验在本轮重新计分后失掉。
- 暂停的旧 V4.4 参考表由 85 行变为 **54 行**（规则阈值不变，点估计资格收紧）；重新登记了 outcome-unseen 前瞻账本 `v4-option3-v44-forward-shadow-ledger-2026-12-23.json` / `protocol-2026-12-23.json`（224 条 V3 正值、170 条仅 V3、54 个候选）。2026-12-21 的旧账本保留为历史。
- 数据：v4 工件 SHA-256 `91090ad5…752ade`，验证报告 `e2251aca…1860bb`，signals `e3b96f99…0db463`，publish batch `5a85828d…`，previousBatch `45a024b9…`；policyHash `fc48ae6e…04c50`。`v3.json` 冻结字节未动，`v3-current` 同批重建。

## 仍未解决 / 不该再说的话

绝对估值的校准仍没有独立证据；新点是自洽的会计恒等式，不等于被市场验证。不能用这次数值上升来证明新模型更「真」。下一步的外部校准应比较实现收益/长期价格与预先声明的 ROE、再投资率和终值路径，而不是再调一个贴近市价的系数。

相关：`docs/CALCULATION.md`、`docs/POLICY.md`、`docs/DEVIATIONS.md` D76、`docs/RELEASE_V4.md`。
