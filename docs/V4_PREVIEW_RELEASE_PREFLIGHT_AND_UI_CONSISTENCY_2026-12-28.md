# V4 研究预览：发布预检与三页面状态一致性核对（2026-12-28）

状态：**检查与 UI 一致性修复记录；未推送、未部署。** 当前公开主张仍是 `research-preview`。

## 1. 最新提交的发布预检结果

命令：`npm run research:v4:published-candidate:check-claim`

```json
{
  "policyVersion": "v4",
  "publishedClaim": "research-preview",
  "currentPolicySha256": "04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4",
  "validationReport": {
    "file": "public/research/v4-research-validation.json",
    "present": true,
    "policySha256": "bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5",
    "matchesCurrentPolicy": false,
    "contractValid": true,
    "contractIssues": [],
    "bindingIssues": [],
    "status": "blocked"
  },
  "supportedClaimForCurrentPolicy": null,
  "evidenceForCurrentPolicy": null,
  "releaseAllowed": true,
  "reason": "No matching validation report for the selected policy; research-preview makes no validated-evidence claim."
}
```

结论：`releaseAllowed=true` **只表示当前政策允许以 `research-preview` 表述研究预览**，不表示当前 policy 有匹配的已确认验证，也不表示 182 个拒绝估值的记录通过了验证。历史报告绑定 `bfd058cf…`，当前 policy `04c9ce77…`，`matchesCurrentPolicy=false`、`supportedClaimForCurrentPolicy=null` 是诚实的研究预览状态。未执行 push/deploy。

## 2. 三页面状态核对

核对对象：发布 artifact `public/data/intrinsic/v4.json`（2026-12-24 数据快照）、个股页的 `DcfResultBar/DcfCalculator`、自选页和对比页共用的 `publishedRow()`。artifact 中的状态计数：

- 可取可比点估计并带安全边际：197；
- 可取可比点估计但暂不显示安全边际（comparisonStatus 阻断）：3；
- 有估值但情景值（scenario）：670，其中现金流情景 1；
- 有估值但不可点估（non-comparable）：67；
- 拒估（refused，无 value）：182。

| 状态 | 个股页 | 自选 / 对比页（修复后） | 安全边际 |
| --- | --- | --- | --- |
| 可比点估计 | 显示默认估值；`pointEstimateAllowed` 与 `comparisonEligible` 均通过时显示安全边际 | 同一发布记录显示估值和安全边际，参与对比排序 | 显示 |
| 情景/不可点估 | 显示估值；有“情景值/不可点估”标签和解释；不给安全边际 | 显示估值、可见状态标签；不给安全边际 | 不显示 |
| 拒估 | “暂无估值”与原因；不显示 fair value/margin | **本轮修复**：显示可见“暂无估值”标签，而不是只有 n/a；不显示 margin | 不显示 |
| 现金流量/历史/股份单位待确认 | 顶部分别显示具体状态；不给安全边际 | **本轮修复**：优先显示具体状态（如“现金流情景/历史估值/股份单位待确认”）；不给安全边际 | 不显示 |

### 2.1 本轮修复的实际不一致

1. 自选和对比页对拒估记录原先只显示 fair value `n/a`、margin `n/a`，没有个股页的“暂无估值”标签；现在 `publishedRow()` 对 `status !== 'ok'` 或 value 非有限数的记录设置 `comparisonLabel='policy_refused_title'`。
2. 自选和对比页原先把 `cash_scenario` 的 fair value 置空，但个股页会用“现金流情景”显示该 value；现在三个页面都显示该情景 value 并标注“现金流情景”，但仍不给安全边际。
3. 自选和对比页原先没有一句统一说明为什么“有估值却不给安全边际”；现在两页都显示 `list_margin_note`，个股页的 `comparability_desc` 也补上“只有可比点估计显示安全边际并进入排名”。

### 2.2 为什么有估值却没有安全边际

`quoteAllowsComparison(entry)` 只有同时满足以下条件才允许安全边际和排名比较：

- 模型状态为 `ok`，有正的 value；
- `inputs.pointEstimateAllowed === true`，且 `inputs.comparability` 不是非 comparable；
- 没有 `comparisonStatus` 阻断（现金流情景、历史估值、股份单位待确认等）；
- 报价为正、有报价日期、每股/报表/报价币种完整且对齐、有财报和利率日期；
- artifact 中存在有限的安全边际。

因此 `value` 存在只代表模型给出一个数值，不代表它达到点估计/可比/报价单位完整性的门槛。情景值、不可点估、历史数据、现金流情景和股份单位待确认都能显示数值，但安全边际一律空；这是设计上的条件显示，不是漏算。修复后三个页面用同一组条件说明和标签表达这些状态。

## 3. 回归测试与复算

- `tests/unit/watchlistView.test.js`（9 tests）：真实发布记录、拒估、情景/不可点估、现金流情景、报价/单位条件缺省时 margin 为空。
- `tests/unit/preview-state-consistency.test.js`（5 tests）：遍历 artifact 的拒估/情景/具体 comparisonStatus，验证 list 标签与 margin 条件；检查三页解释 copy。
- 端到端定向：`npx playwright test tests/e2e/watchlist.spec.js tests/e2e/compare.spec.js tests/e2e/dcf.spec.js`：**55 passed (1.3m)**。
- 全量 `npm run verify` 结果见 D134。

## 4. 文件

- UI：`src/lib/watchlistView.js`、`src/pages/WatchlistPage.vue`、`src/pages/ComparePage.vue`、`src/i18n/zh-Hans.json`、`src/i18n/en-US.json`
- 状态规则：`src/lib/comparisonEligibility.js`
- 发布预检：`scripts/research/v4-published-candidate-replay.mjs --check-claim`
- 证据：`public/data/intrinsic/v4.json`、`public/research/v4-research-validation.json`

本文件不改变公开主张、不宣称 validated、不执行推送或部署。
