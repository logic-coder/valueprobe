# V4.44 UNIT_UNRECONCILED 核验（43 条）— 2026-12-22

> 承接 [EPS 恢复](V4_EPS_RECOVERY_ROUND1_2026-12-22.md) 的下一步：只读核对 43 条 unit refused。当前 `v4.json` 仍是 898 valued / 221 refused；本轮**没有改阈值、没有清 unit 标志、没有改 live data**。逐项账本：[`scripts/research/v4-unit-refusal-audit-2026-12-22.json`](../scripts/research/v4-unit-refusal-audit-2026-12-22.json)。

## 核验结果：43 条不是“币种都错了”

用现有缓存重跑一个只读 staging（`--rates=keep`），读刷新器的 `shareRatio`、来源和 fundamental error：

| 核验状态 | 条数 | 说明 |
| --- | ---: | --- |
| 股数基准仍失败 | **40** | `share basis needs verification`，没有一条能清掉 |
| 每股/报价币种不同 | **7** | TCOM、AMX、BCH、IX、PKX、SBS、WF；`per_share_fx_to_quote` 都为 `null` |
| 股数基准已通过、只因币种仍拒绝 | **3** | TCOM、AMX、IX |

40 个股数基准失败按来源分：`latest-annual-weighted-average` 26 条、`latest-dei-cover` 14 条；40 条的 `shareRatio` 全部落在 0.8–1.25 的核验容差外：**小于 0.8 的 10 条，大于 1.25 的 30 条**。比例 = 行情隐含股数 ÷ 采用的申报股数；`>1` 表示市场 implied shares 多于当前申报基准，`<1` 相反。

7 个币种问题里另有 4 个同时有股数失败：BCH、PKX、SBS、WF。它们的 ratio 为 BCH 0.005(1/200)、PKX 4、SBS 5.04、WF 0.333；这些数与 ADR/普通股比例形态一致，但在 20-F 证据逐项确认前**只是候选**，不能直接写进 verified 列表。TCOM、AMX、IX 的股数基准已能通过（AMX 已有 20:1 的已验证 ADR 系数，cover ratio 0.05），仍缺显式每股→报价币种汇率。

## 清掉标志会怎样（只是反事实）

基于当前 v4 规则，仅把 `unit_unreconciled` 清掉、其余原样重算：**15 条会 valued**（其中 5 条 `pointEstimateAllowed`），21 条因其它原因仍拒绝，7 条仍会因 unit 拒绝。15 条候选为：DBX、KMB、SNDK、SUPN、VNOM、BBUC、EGO、EQX、HZN、KNTK、QSR、RKT、SF、TKO、VMRK。

注意：15 只是“假如股数核验成立”的上限，不是可以现在清零的清单。30 个 ratio >1.25 的样本里有极端值（TEM≈1147、SNDK=8、COKE≈7.07、SBS≈5.04、SKYD≈4.71、V≈3.97、PKX=4）；它们更像拆股、多类别、ADS 或股数量级问题，不应按一个统一倍率静默缩放。10 个 <0.8 的包括 BCH≈0.005、WF≈0.333、TKO≈0.373、LB≈0.387、TPG≈0.466、GLXY≈0.516、ARES≈0.727、FWONA≈0.749、QSR≈0.762、DBX≈0.789。

## 下一步（按证据强度排序）

1. **先补 7 个跨币种的显式换算**：为 TCOM、AMX、IX 等找到可date的每股报价币种换算；若同时是 ADS 还要存 ordinarySharesPerAdr 和来源。需同时满足股数/汇率两门，才能解除。
2. **逐项核对 40 个 share-basis 失败**：先看最近的拆股/分拆、双类别/子公司股数、10-K 封面日期是否过期，再看单位是否按千股或百万股填报。应当给每条留来源和换算，不能把 quote 隐含股数直接当事实。
3. **不动其余状态与阈值**：43 条保持 UNIT_UNRECONCILED；不重启信号；SBC 影子规则仍未采用。

这轮把 43 条从“一个模糊的单位拒绝”变成了可执行的 40+7（交集4）核验队列，并保留了 15 条的可恢复上限；这是下一步最该先啃的数据工作。

核验工件：`tmp-unit-audit/report.json` 的 `outcomes` 给出每条的 ratio、source 和 fundamentalError；已提炼到 `v4-unit-refusal-audit-2026-12-22.json` 的 rows/summary。计数器与 EPS 恢复前相同的 `v4-refused-root-cause` 账本也给出清标志反事实汇总。