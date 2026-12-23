# 证据补全实验一：多窗口增量 ROE（2026-12-23，未采纳）

**假设。** 314 条 `FUNDING_ROE_LEVEL_ONLY` 中，有些只是因为最新 5 年窗口的 EPS 遇到周期或一次损失。把最近 10 个年度收盘的每个连续 4–6 年窗口都套用同一 `incrementalReturnOnEquity` 公式；至少两个窗口通过（增量账面权益>5%、增量 EPS>0、ROE 2–100%）时，用这些窗口的均值作为次级 evidence，并标 `marginalRoeBasis='multi-window-mean'`、`fundingRoeSource='multi-window-incremental'`。未改任何阈值、资格条件或已验证的现有数据。

**实验实现（已回退，不留在当前工作树）。** `src/lib/valuationV4.js` 新增 `smoothedIncrementalReturnOnEquity(annual)`；`marginalRoe` 仅在直接增量 ROE 为 null 时采用次级值；政策 revision 记录 `fundingReturnEvidence='latest-window-or-two-window-mean-if-latest-invalid'`；policyHash `76a69b21…`。

**结果（旧数据、未预注册盲样本）。**

- valued 921→925，pointEstimateAllowed 165→214（+49），scenario 703→659，non-comparable 53→52。fundingRoeSource 变为 multi-window-incremental 98 条，level-only 314→226。
- `signals.json` 重选后 39 条符合停用筛选的 legacy条件，已再次 `signals:pause`，state=paused、rows=0、summary.signals=0、retainedSignals=39（原35）。
- 验证仍是 `blocked`：final holdout paired0/20、resolved0/7、遗漏机会回归33.33pp、比较覆盖−33；release sample paired0/20、resolved0/7、refusal30.93%、comparison coverage−105。全部关键 blocker 数值与实验前相同，只有覆盖面扩大。

**决定：不采纳为发布候选。** 它增加了49条可点估，但对已用过的验证报告没有改善任何最低样本/覆盖 blocker；且新39条“signals”基于旧样本未盲测，不能据覆盖增加就晋级。候选改动完整回退到 signed baseline（policyHash `bfd058cf…`、point165、valued921、retained35），保留本实验记录；等有原始财报补证的字段后重做。此文件记录的是实验结果，不改变当前工件。

**需要避免的误读。** 新增49条点估来自更早窗口的平均历史回报，不等于这些公司今天新增资本仍能赚同样回报；要取得盲测信任，必须在独立新样本上冻结后评分一次。
