# v4 独立复核与批准包

- 状态：待独立批准。验证报告 `public/research/v4-research-validation.json` 为 `blocked`，风险预算的 `engineering.independentApproval` 为 `false`。
- 需要谁：没有参与 v4 实现的人；外部复核者更佳。
- 需要批准什么：当前算法就是研究登记里的候选 `symmetricBlend`，本地发布管理口径也是它。批准只翻独立批准字段，不直接晋级。
- 重要：只补独立批准不会让状态变成 `eligible-for-independent-review`。主检验仍未过（十年可配对 17 组 < 20，正信号 2 条 < 7），安全边际按样本量记 underpowered，样本不足仍是阻断项。

## 冻结对象

| 对象 | 值 |
| --- | --- |
| 算法口径 | v4 shadow `v4-shadow-12`，候选 `symmetricBlend` |
| 政策哈希 | `aa7cde546e990d6440dfde4a297822bbc997794c40d5e135cf88a2650e4a89be` |
| 代表性工件 | `public/data/intrinsic/v4.json`（2026-12-13 批次），SHA-256 `96465fc33d80a4f99b838ae43b7a50a642e26ab838c5bfe67a054fb034c8cf1b` |
| 验证报告 | `public/research/v4-research-validation.json`，SHA-256 `4d253bda3f7af5cba5a628664e1284b1c48c70efa780c30d3325235621b809ed` |
| 独立发布样本评分 | `public/research/v4-release-sample-outcome-score.json`，SHA-256 `222e586c14acd7b6893d761ab34883249eb10fe5b177dd3dd70a57f235dc6242` |
| 发布样本面板 | `scripts/research/v4-release-outcome-panel-2015.json`，SHA-256 `e7ce9382d6f819c114f4884fac905da5752c96f9475e56993403d6e2e53efed9` |

政策全文与逐条理由见 [RELEASE_V4.md](RELEASE_V4.md) 和 [DEVIATIONS.md](DEVIATIONS.md) 的 D65；参数与字段见 [POLICY.md](POLICY.md)。v3 可比值冻结未动，回滚目标仍是 v3。

## 独立复核要看的点

- [ ] 政策哈希与工件哈希与上表一致；`public/data/intrinsic/v3.json` 未被改动。
- [ ] 发布值只由快照、冻结 v3 与参数决定，价格不改变内在值；同一经济权益的 A/H 折现一致（9 组全部对齐，仅 BYD 因投入资本证据差 −41.04%）。
- [ ] 留存按增量回报定，回报低于要求时只保留 10% 下限；零增速全额派发且终值归零；金融机构淡出仍按十年，ROE 高于要求的连续财年最多加五年。
- [ ] 现金对称混合：现金低于留存盈利时压低基数，低于 25% 降为 scenario；双模型差距按现金路径计算。
- [ ] 拒绝集合与 v3 相同；只有 `comparable` 可点估；不可点估 335 条、non-comparable 52 条都在工件里可见。
- [ ] 一年期封存留出结果（SMAPE 0.4096 对 v3 0.536，下界 +0.0403）与十年结果（17 配对、2 信号、8 项检查未过）没有被选择性引用。
- [ ] 独立发布样本的失败结论：211 条锁定成员、176 家有事实、141 家有价格、40 家合格；配对 11 组、候选覆盖比 v3 低 39.77pp、`passed=false`、underpowered。该样本在读取结果前已封存，评分逻辑与十年检验同一套，不按价格调参。
- [ ] 没有新的关键缺陷；已知缺口仍被文档承认（无独立批准、样本不足、覆盖退化、派息率派生、拆股日靠推断、`shortcut:` 简写仍在）。

## 复现命令

```
npm ci
npm run verify
npm run research:check
npm run research:v4:research:audit
npx vite-node --script scripts/research/v4-release-outcome-panel.mjs --check
npm run test:e2e
```

`verify:data` 会重算 v4 工件与政策哈希；`research:check` 会重算协议、面板、验证报告和发布样本。任何一项不一致都按未通过处理。

## 签署方式

复核者在 `scripts/research/v4-research-risk-budget.json` 的 `engineering.independentApproval` 改为 `true`，并在 `engineeringEvidence.independentApproval` 写明日期、复核者、跑过的命令与结论；在本文件顶部补一行签名，然后：

```
npx vite-node --script scripts/research/v4-research-validation.mjs
npm run verify && npm run research:check
```

验证报告会重新生成（仍为 `blocked`，阻断项少了独立批准）。之后仍需补足十年样本或达到门槛，才谈完整替换。

## 不要批准的情形

- 政策、工件或验证哈希对不上，或 v3 字节被改。
- 复核者本人改过本批实现且无人再看一遍。
- 用改了价格或窗口的样本重算过分数，却当作冻结结果。
