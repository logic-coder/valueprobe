# 发布主张门

2026-12-22 起，Pages 上传前判断的是：**公开页面正在作的主张，有没有被现有证据支持**。这不是“研究是否已经全面验证”的门。前者决定能不能用研究预览的方式发布；后者决定能不能使用“已验证”“已独立复核”等结论。

## 三个独立状态

| 状态 | 来源 | 决定什么 |
| --- | --- | --- |
| 工程可发布性 | `npm run verify`、冻结回放、数据血缘、构建和上传前浏览器检查 | 工件、代码、数据和页面是否一致、可复现。失败时不接受上传。 |
| 实证门禁 | `public/research/v4-research-validation.json` 的 `status`、`promotion.blockers`、`finalHoldout.tenYearSafetyMargin` 和 `releaseSample` | 能称为“已验证”之前还缺哪一层证据。 |
| 独立复核 | `riskBudget.engineering.independentApproval` 及 `engineeringEvidence.independentApproval` | 能否称为“已独立复核”。它不是实证是否成立的同义词。 |

`status=eligible-for-independent-review` 只表示**下文列出的实证门禁全部通过，可以交给独立复核**。它不再要求复核已经完成。独立复核未开始时是 `eligible-for-independent-review`，不是 `blocked`。复核完成也不改变实证结果；`promoted` 始终为 `false`，完整替换仍由 `npm run research:v4:go-gate` 判断。

## 当前主张

`scripts/lib/release-claim.mjs` 从报告推导支持的最强主张：只有实证门禁通过、十年安全边际通过、独立发布样本通过、独立复核完成，才是 `validated`；任一证据缺失都只能是 `research-preview`。

当前报告：实证门禁通过，十年安全边际通过，独立发布样本未通过，独立复核未完成；推导值为 **`research-preview`**。页面声明的 [`V4_PUBLICATION_CLAIM`](../src/lib/publicationClaim.js) 也是 `research-preview`，方法页据此显示研究预览说明。

证据坐标：

- 报告 `status=eligible-for-independent-review`，`promotion.blockers=[]`。
- `finalHoldout.tenYearSafetyMargin.passed=true`。
- `releaseSample.passed=false`；比较覆盖、拒答率、未解决比例和组内回归仍有失败项。
- `engineering.independentApproval=false`，独立复核记录为空；所有者工程见证不等于独立复核。

## CI 做什么

工作流的“Published valuation claim matches its research evidence”步骤运行：

```bash
npx vite-node --script scripts/research/v4-published-candidate-replay.mjs --check-claim
```

它检查报告契约、政策哈希和复核记录格式；页面可以保守地只声明较低一级，但声称 `validated` 时四层证据必须全过，否则阻断上传。`research-preview` 允许发布，并由页面如实显示边界。旧命令名 `--require-ready` 仍保留为同一检查的别名。`VALUEPROBE_V4_EXCEPTION_SHA` 精确 SHA 例外分支已删除：普通 `main` 推送即可得到正确结果，不需要绕过一条永远会红的研究门。

工程门禁（单测、冻结回放、数据血缘、构建、上传前 e2e）仍然硬阻断。研究主张门不替代它们。

信号是否显示仍单独由 `signals:check` 和 `public/data/signals.json.state` 决定；V4.4 未通过 SPY 2011 一次性确认，因此仍为 paused。发布研究预览不等于恢复信号。

## 要升级成 `validated` 时

1. 补齐独立发布样本等实证缺口，重跑并提交新报告；
2. 由非实现者完成独立复核并填入可核对的记录，`npm run research:v4:go-gate` 应通过；
3. 把 [`V4_PUBLICATION_CLAIM`](../src/lib/publicationClaim.js) 改为 `validated`，确认方法页与报告同时变化；`--check-claim` 才能通过。

禁止为了让 `validated` 过门而把 `independentApproval` 当作实证 blocker，或把缺失证据当作失败实证而禁止研究预览。
