# V4 第二轮独立复核（2026-12-23）

结论：**工程层独立复核通过。** `engineering.independentApproval=true`。这只说明源码和证据在工程上自洽，不把实证门禁从 `blocked` 改为通过，也不把公开主张升级为 `validated`。

- 复核对象：本地 `659167c` 起的未提交修复工作树；修复收敛后的 policyHash `bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5`。
- 复核者：DSH fresh-context read-only reviewer 子上下文（`audit-retry` 首轮、`audit-final` 终验）。它们没有参与实现代码的写入；不是人类外部审计机构，也不构成第三方鉴证。
- 原始要求：[ValueProbe-4dc1f9a-评审与实施建议.md](../ValueProbe-4dc1f9a-评审与实施建议.md)；首轮修复记录：[V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。

## 独立复核找到且已修复的两项

1. **IR2-1，终值收敛情景没有自己的外部股权证据。** 原 `terminalReturnScenarios` 的 `converge-to-cost` 只有 mode/terminalReturnPct/value，且顶层 `externalFunding`、`externalEquityFundingPv`、`selfFundedScenario` 只描述主 `maintain` 路径。反例：`{base:10,fundingRoe:11,growth:12,terminalGrowthRate:3,discountRate:10,years:10,yearsOfTerminalGrowth:10}` 时 maintain=121.07 且 externalFunding=false，converge=115.54 且 payoutStart=-0.009174、externalEquityPv=0.09。修复后两个 terminalReturnScenarios（以及 `fundingRoeScenarios`）各自带 `externalFunding` 与 `externalEquityFundingPv`；终验 PASS。
2. **IR2-2，owner 反推扫描遇 null 中间点提前报 invalid。** `base=1,fundingRoe=0.5,discountRate=20,terminalGrowthRate=1,years=20,yearsOfTerminalGrowth=0,price=1.7124775025` 时，g=0 的价值 1.90275、g=0.025 为 1.72840、g=0.05 为 1.55373 已夹住根，但 g≈0.275 起价值为 null，旧扫描立即 `invalid`。修复后将 null 样本视作空洞，继续检查其它已有有限值的区间；该反例返回 `solved`、`growth='0.03'`。终验 PASS，无新 bug；定向单测 15/15。

## 独立复算与验收证据

- 用独立脚本重算 594 条 owner-dynamic 的 converge-to-cost：与 `terminalReturnScenarios[1].value` 全部在 0.01 内一致；maintain 情景全部等于 `value`。
- 594 条中 475 条 maintain>converge、119 条 converge>maintain（fundingRoe 低于折现率时向资本成本收敛会提高价值）、0 条相等；按 reviewer 的验收口径，固定正现金流下 r+0.01pp 的价值不升，577 条全部满足。MHK、UNM 两条因外部股权融资的负分配期而随 r 上升，仍为 scenario 并披露 5.55/5.97 的外部资金现值。
- 全量 17 条 `externalFunding=true` 的 `externalEquityFundingPv>0`，selfFundedScenario 的增长和终值增速均不超过 fundingRoe；6 条 converge 情景自身需要外部股权（已随情景标出）。
- owner 反演抽查 6/6、residual 反演抽查 6/6。补充的回归测试：`tests/unit/v4-independent-review.test.js` 15 项（含上述两条）。原始 `ValueProbe-4dc1f9a-audit.js` 在终态 exit 0，16 条固定重放一致。
- 签名写入 `scripts/research/v4-research-risk-budget.json` 的 `engineering.independentApproval=true` 与 `engineeringEvidence.independentApproval`（reviewer、independence、commands、result、policyHash、protocolHash、freeze/panel/score artifactHashes、两条 finding 处置、本报告路径）。验证报告重建后包含该证据。

## 终态哈希与状态

- policyHash：`bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5`
- v4 工件：`ecafa5209c95e4d8ce69e739219199990bbcd7d5dfedada59484e937a52c6910`
- 验证报告：`5e60a0595924200c3f2f1ddcb289d39499a9571df6ad5dd2a08891881d3e259a`
- protocolHash：`d8f9ebd3613b3588cf632433c4f37a11c07b96e2f7d95048da4ea5adf4261c7c`
- release score：`2b60fefd722012226bb05181b55f86bfa1fef1599a14630233459ca8a090e841`；release panel：`b911b98556daf9f6bcd5114142f563a4adb6f20061067d8ee6f587e6eed13f1e`。
- 终态复跑：`npm test` 116 文件 / 1112 项通过，`npm run verify` exit 0，`npm run test:e2e` 130 passed / 3 skipped，`npm run test:e2e:upload` 7 passed，`npm run research:check` exit 0，`--check-claim` 输出 `independentReviewCompleted=true`、`empiricalGatesPassed=false`。
- 验证报告仍 `status=blocked`，阻断项 `V4_RESEARCH_PRIMARY_MARGIN_NOT_MET`、`V4_RESEARCH_SAMPLE_INSUFFICIENT`；公开主张仍 `research-preview`；`--check-claim` 的 `independentReviewCompleted=true` 而 `empiricalGatesPassed=false`。

## 不在本次复核范围 / 需要继续

- 这是工程实现独立复核，不是新的外部数据审计、第三方鉴证或 LONG VIEW 线上验收。LONG VIEW 仍未提供独立证据；实证门禁仍需未来样本和独立复核结果，不能因本签名称 `validated`。
- 复核开始时未采信实现文档，直接从原始评分要求和源码/工件做数值反证；两项缺陷由独立上下文发现正说明此前的“全完成”自述需要此步。
