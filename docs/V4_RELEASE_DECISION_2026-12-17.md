# V4 发布决策（2026-12-17）

## 决策

**公共替换：NO-GO。**

- 生产基线继续使用 **V3**；
- V4（`v4-shadow-12`，`symmetricBlend`）保持 **shadow / research candidate**，不替换生产；
- 这不是停止研究，而是停止用“把 2015 诊断门禁修绿”来替代发布判断；
- 重新考虑 GO 的条件是：新的独立预注册样本完成一次正式评分，且由未参与实现的独立复核人真实签署。

## 当前证据

1. **官方 2015 发布样本**：`passed=false`。失败门禁为 `maximumUnresolvedShare` 0.5556、`maximumRefusalRate` 0.3402、`maximumSubgroupOverturnRegression`、`comparisonCoverageNonInferiority` −41；V4 信号 18、可判定 8、comparison 64、primaryRate 0.625。
2. **证据修复后的 2015 诊断样本**：仍 `passed=false`。失败门禁为 refusal 0.3247、pairedNull −0.0599、subgroup、comparison −23；V4 信号 22、可判定 18、comparison 85、primaryRate 0.500。unresolvedShare 与 economicMargin 通过，但代价是证据口径改动；阶段 3 的 subgroup 口径也仍只是提案。
3. **2016 final holdout**：十年级安全检查通过，但只有 36 家、已用于此前验证，不能单独支持公共替换。
4. **候选新样本**：`select-sector-2015-03-03-v4-shadow-12`，143 家 roster、93 家可用入场行、13 个 V4 正信号；结果预演显示 10 个可判定，其中 supported 0、overturned 9、continuation-dependent 1，另有 3 个未决。该预演已有假设且尚未封存评分，因此这个样本已经看到过 V4 结果，应视为 development，不能充当最终确认样本。
5. **独立复核**：`independentApproval=false`，验证报告 `status=blocked`。

## 根因判断

- 2015 样本上的 refusal、比较覆盖和 pairedNull 不是单纯的数据缺口；它们与 V3 继承的拒绝/scenario 规则、小样本功率以及候选自身的增量优势不足有关。
- 继续逐条修证据可以揭示问题，但已证明不能自动把这些门禁一起修绿；2015 样本仍是诊断样本。
- 候选在已有结果上的优势偏弱：修复版 primaryRate 0.500，新样本预演 9/10 个可判定信号为 overturned。需要重新检验候选，而不是继续降低门禁或重标结果。

## 冻结

- 冻结候选 `symmetricBlend` / policy `v4-shadow-12` / policy hash `d4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152`；
- 冻结 base protocol hash `d8f9ebd3613b3588cf632433c4f37a11c07b96e2f7d95048da4ea5adf4261c7c`；
- 当前证据修复口径（available-to-common EPS、component capex、拆股调整 entry shares、解耦资格、SIC 报表证明、渐进股数漂移、金融企业 capex 派生零、阶段 3 subgroup 提案）只作为 2015 诊断/开发口径；若进入最终确认协议，必须重新预注册；
- 冻结的官方 2015 工件不变：freeze hash `1b78fca1…`、panel hash `8fd7e21d…`、score hash `1e1a87a3…`；
- 不再在 2015 样本上继续调整阈值、样本成员或 label；任何改动都记录为偏差。

## 唯一决定性下一步

选一个新的独立样本（候选：2013 MidCap 400，需在首次读取 V4 结果前为该候选建立预注册 arm；若功率不足则另取新 cohort），完成 V3/V4 paired 结果对比与预注册门禁；只有在候选通过且非实现者独立复核完成之后，才重新讨论 GO。若 V4 仍不优于 V3，保留 V3 生产并推进模型改进，而不是强行 GO。

**后续登记（2026-12-17）**：已建立 `scripts/research/v4-confirmatory-preregistration-2013-midcap-v4.json`，把 2013 MidCap 400（`decisionAt=2013-01-30`）登记为 V4 的唯一新确认样本，登记时点早于任何 V4 入场值/结果计算。该 cohort 的 V3 与 `v3ContinuationCap2` 入场信号此前已由 continuation 研究使用，但未读取 V4 候选结果；这一点已写入预注册。2015 select-sector 样本继续作为 development，不再充当确认样本。

**后续进展（2026-12-17）**：MidCap 入场公司事实已从 SEC 快照/API 补回，V4 入场值为 13 个正信号；UFS、ENDP、JNS 的三条 claim path 之后，又补齐 MDP 的 2021-12-01 现金并购路径（Gray $16.99 + Dotdash $42.18 = $59.17/股，8-K 0001193125-21-345548；terminal claim 只计 explicit PV，不计并购后永续）。V4 outcome 预演现有 10 个可解析（1 supported、6 overturned、3 continuation-dependent）、3 个未决（DST、XLS、ASNA），unresolvedShare 0.2308，首次同时满足最低 7 个 resolved 和 25% 上限。V3 baseline 的 17 个正信号中仅 10 个可解析（7 个未决：ACI、ASNA、CNL、DLX、DST、XLS、ESI），paired 门禁还缺 V3 侧 outcome 覆盖。下一阶段先补 V3 baseline outcome 与配对，再做密封 outcome score 的 V3/V4 paired、经济优势、拒绝率、组内回归等全部门禁，之后是独立复核；在此之前仍不应宣称 GO。随后全输出覆盖预检显示：100 家有 V3/V4 输出，34 家两边 outcome 均 resolved，其中 22 家 V4 pointEstimateAllowed=true（候选 minimumPaired=20 刚满足），66 家 unresolved；已解析信号的未加权 primaryRate 粗算 V4 0.600 vs V3 0.500（economicMargin −0.100），正式 sealed score 尚未生成。 未封存预检：paired outcome 可判 34 家、V4 pointEstimateAllowed 且 outcome resolved 22 家（minimumPaired 20 的边缘）；comparison shortfall 代理 −49（允许 −5）、economicMargin −0.100，均初步不利；missedOpportunityRate 两者同 0.5，128 entryRows 下 V4 refusalShare 代理 0.2188。stage3 sector 映射和 paired bootstrap 仍未算。

## 明确不再做

- 不降低阈值；
- 不把 scenario 改 comparable、unresolved 改 resolved；
- 不用所有者自验替代独立复核；
- 不再为“让门禁变绿”增加无决策价值的新检查；
- 不再把已看过的 2015/select-sector 预演样本当作独立确认样本。
