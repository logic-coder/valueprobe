# 发布主张门

2026-12-22 起，Pages 上传前判断的是：**公开页面正在作的主张，有没有被现有证据支持**。这不是“研究是否已经全面验证”的门。前者决定能不能用研究预览的方式发布；后者决定能不能使用“已验证”“已独立复核”等结论。2026-12-23 模型恒等式修复后，十年检验重新计分未过，报告回到 `blocked`；随后独立评审修复又清掉阈值切换与伪独立现金交叉，严格的点估资格使可比较信号进一步降到 0。公开主张仍是 `research-preview`，所以门照常通过。

2026-12-28 当前状态：2026-12-26 的 v4-only HK 金融路线证据改革把当前 policyHash 改为 `04c9ce77…`，而历史验证报告仍绑定 `bfd058cf…` 且 `status=blocked`。`--check-claim` 不应因此阻断**更弱、且如实声明研究预览**的发布；它只把政策不匹配记录为 `validationReport.matchesCurrentPolicy=false`。`validated` 分支不变：必须有同政策版本、同 policyHash、artifact 契约有效且四层证据全部通过的报告。

## 三个独立状态

| 状态 | 来源 | 决定什么 |
| --- | --- | --- |
| 工程可发布性 | `npm run verify`、冻结回放、数据血缘、构建和上传前浏览器检查 | 工件、代码、数据和页面是否一致、可复现。失败时不接受上传。 |
| 实证门禁 | `public/research/v4-research-validation.json` 的 `status`、`promotion.blockers`、`finalHoldout.tenYearSafetyMargin` 和 `releaseSample` | 能称为“已验证”之前还缺哪一层证据。 |
| 独立复核 | `riskBudget.engineering.independentApproval` 及 `engineeringEvidence.independentApproval` | 能否称为“已独立复核”。它不是实证是否成立的同义词。 |

`status=eligible-for-independent-review` 只表示**实证门禁通过，可以交给独立复核**；它不表示复核已经完成。实证门禁未过时也可以是 `blocked`，那和“没有复核人”是两件事。复核完成也不改变实证结果；`promoted` 始终为 `false`，完整替换仍由 `npm run research:v4:go-gate` 判断。

## 当前主张

`scripts/lib/release-claim.mjs` 从报告推导支持的最强主张：只有实证门禁通过、十年安全边际通过、独立发布样本通过、独立复核完成，才是 `validated`；任一证据缺失都只能是 `research-preview`。

历史验证报告（2026-12-23 独立评审修复重算后，绑定旧 policy `bfd058cf…`）：实证门禁未通过，十年安全边际未通过，独立发布样本未通过；独立复核已完成（`independentApproval=true`）。页面声明 [`V4_PUBLICATION_CLAIM`](../src/lib/publicationClaim.js) 仍是 **`research-preview`**，方法页据此显示研究预览说明。该报告不重写、不重绑到新 policy；当前 policy `04c9ce77…` 没有匹配验证报告，这不支持任何更强的公开主张。模型修复见 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。

证据坐标：

- 报告 `status=blocked`，`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`（配对 0、可判定正信号 0，低于 20 和 7）。
- `finalHoldout.tenYearSafetyMargin.passed=false`；可比较信号 0，遗漏机会回归 33.33pp、比较覆盖 −33 仍未过；经济优势因没有配对而为 null。
- `releaseSample.passed=false, powered=false`；194 家中 v4 有值 134、非拒绝率 30.93%，可比较与正信号均为 0，比较覆盖 −105；只有 coverageNonInferiority +3.09pp 通过。
- `engineering.independentApproval=true`：2026-12-23 fresh-context 独立复核已完成并带有可核验证据；这不改变实证 blocker。

## CI 做什么

工作流的“Published valuation claim matches its research evidence”步骤运行：

```bash
npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check-claim
```

它按页面声明分两支：

- **`research-preview`**：不要求存在匹配验证报告；缺失、旧政策或不匹配的报告都可如实放行，并输出当前 policyHash、报告 policyHash、`matchesCurrentPolicy`、报告契约状态、`bindingIssues` 和 `releaseAllowed=true`。只有 policy 匹配、artifact 契约有效、候选绑定和独立复核证据也有效时才展示 `supportedClaimForCurrentPolicy`；不匹配或绑定无效时为 null，不会把旧/无效报告误当当前政策的证据。
- **`validated`**：必须存在可读报告；报告契约有效；注册评估候选与十年报告候选都等于发布候选；`policyVersion` 与所选政策一致；`releaseCandidatePolicySha256` 等于当前 policyHash；独立复核证据有效；`status=eligible-for-independent-review`、无 promotion blockers、十年安全边际和独立发布样本全部通过且独立复核完成。任一缺失或仅换 policy 都失败。

`research-preview` 允许保守地低于可用证据，并由页面如实显示边界。旧命令名 `--require-ready` 仍保留为同一检查的别名。`VALUEPROBE_V4_EXCEPTION_SHA` 精确 SHA 例外分支已删除：普通 `main` 推送即可得到正确结果，不需要绕过一条永远会红的研究门。2026-12-28 起 `npm run verify` 也包含 `npm run research:v4:published-candidate:check-claim`；真实入口的回归在 `tests/unit/release-claim-entry.test.js`，它直接执行 `--check-claim` 并用同一判定函数覆盖缺失/旧政策/契约/政策匹配/全证据分支。

工程门禁（单测、冻结回放、数据血缘、构建、上传前 e2e）仍然硬阻断。研究主张门不替代它们。

信号是否显示仍单独由 `signals:check` 和 `public/data/signals.json.state` 决定；V4.4 未通过 SPY 2011 一次性确认，因此仍为 paused。发布研究预览不等于恢复信号。

## 要升级成 `validated` 时

1. 补齐独立发布样本等实证缺口，重跑并提交新报告；
2. 由非实现者完成独立复核并填入可核对的记录，`npm run research:v4:go-gate` 应通过；
3. 把 [`V4_PUBLICATION_CLAIM`](../src/lib/publicationClaim.js) 改为 `validated`，确认方法页与报告同时变化；`--check-claim` 才能通过。

禁止为了让 `validated` 过门而把 `independentApproval` 当作实证 blocker，或把缺失证据当作失败实证而禁止研究预览。
