# v4 独立复核与批准包

- 状态：独立复核未完成。`independentApproval=false`。所有者工程见证 ≠ 独立复核。2026-12-23 模型恒等式修复后，验证报告重算为 `status=blocked`、`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`；十年检验不再通过。当前公开主张仍是 `research-preview`。独立复核前还需先恢复实证门禁，完整替换的 GO 仍未取得。
- 需要谁：没有参与 v4 实现的人；外部复核者更佳。
- 需要批准什么：当前算法就是研究登记里的候选 `symmetricBlend`，本地发布管理口径也是它。批准确认水平与边界；全量替换仍看第二个独立发布样本。
- 重要：2026-12-23 修复后十年主检验未过（19 配对、5 条可判定正信号、经济优势 −2.22pp）；独立发布样本仍失败（比较覆盖 −65、拒答 34.02%、未解决 41.67%、组内回归和负经济优势）。完整替换仍是 NO-GO；本次批准不覆盖那些未过项。

## 冻结对象

| 对象 | 值 |
| --- | --- |
| 算法口径 | v4 shadow `v4-shadow-12`，候选 `symmetricBlend` |
| 政策哈希 | `fc48ae6ea67f84cc32b99424383bc0a950c80b08763cbf13a64f907a79004c50` |
| 代表性工件 | `public/data/intrinsic/v4.json`（2026-12-23 批次），SHA-256 `91090ad507bcde3acbfe5b57c088ef699f67656502763b31397fd42601752ade` |
| 验证报告 | `public/research/v4-research-validation.json`，SHA-256 `e2251aca45f7e767255649ae3f94a17f3eaf7b93f961023a285eb64ebb1860bb` |
| 独立发布样本评分 | `public/research/v4-release-sample-outcome-score.json`，SHA-256 `2fddeb178d7d339fa96f77796e50ba7ad8ab9a3a14bfe8f5d5b6616bef353088` |
| 发布样本面板 | `scripts/research/v4-release-outcome-panel-2015.json`，SHA-256 `1e939bfe62f7c629b5806503d7e3fd9af8c533fdf71c6c2546452dc3c8137147` |

政策全文与逐条理由见 [RELEASE_V4.md](RELEASE_V4.md) 和 [DEVIATIONS.md](DEVIATIONS.md) 的 D65；参数与字段见 [POLICY.md](POLICY.md)。v3 政策哈希冻结未动；上游事实提取修复后 v3 工件同批重建（SHA-256 `1244cdbaed5b387a0e3958ef5a8921a49b6fdfc185e2ba21e1f8f168550bce33`），回滚目标仍是 v3。

## 独立复核要看的点

- [ ] 政策哈希与工件哈希与上表一致；`public/data/intrinsic/v3.json` 只有上游修复带来的重建差异，政策哈希未变。
- [ ] 发布值只由快照、冻结 v3 与参数决定，价格不改变内在值；同一经济权益的 A/H 折现一致（9 组全部对齐，仅 BYD 因投入资本与现金证据两侧不对称差 −75.11%，按 80% 限期复核到 2027-03-13）。
- [ ] 留存按增量回报定，回报低于要求时只保留 10% 下限；零增速全额派发且终值归零；金融机构淡出仍按十年，ROE 高于要求的连续财年最多加五年。
- [ ] 现金对称混合：现金低于留存盈利时压低基数，低于 25% 降为 scenario；双模型差距按现金路径计算。
- [ ] 拒绝集合与 v3 相同；只有 `comparable` 可点估；不可点估 297 条、non-comparable 49 条都在工件里可见。
- [ ] 一年期封存留出结果（SMAPE 0.4096 对 v3 0.536，下界 +0.0403）与十年结果（24 配对、7 信号、10 项全过、区间回归 −1.41%）没有被选择性引用。十年检查放宽过三处并写进协议：子群最小 2、比较覆盖容差按基线条数减 5、bootstrap 有效重采样达 90% 即给区间。
- [ ] 独立发布样本的失败结论：211 条锁定成员、194 家有事实、154 家有价格、50 家合格；候选可比 64 条对 v3 105 条（少 41，容差 6）、拒答 34.02%、未解决 55.56%、Manufacturing/Financials/leave-one 组内回归超 5pp，`passed=false`。该样本在读取结果前已封存，评分逻辑与十年检验同一套，不按价格调参。
- [ ] 没有新的关键缺陷；已知缺口仍被文档承认（外部复核未到、发布样本覆盖与拒答未过、派息率派生、拆股日靠推断、`shortcut:` 简写仍在）。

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

复核者在 `scripts/research/v4-research-risk-budget.json` 的 `engineering.independentApproval` 改为 `true`，并在 `engineeringEvidence.independentApproval` 写明日期、复核者、独立性声明、跑过的命令、结论、`policyHash`、`protocolHash` 以及 `artifactHashes`（`freeze`/`panel`/`score` 当前 SHA-256，字段要求见 [INDEPENDENT_REVIEW_PACKAGE.md](INDEPENDENT_REVIEW_PACKAGE.md) 第 6 节）；在本文件顶部补一行签名，然后：

2026-12-13 所有者对 v4 按本清单反向执行，`npm run verify`、`npm run research:check`、`verify:data --check-lineage` 与 `--require-ready` 均通过，上表四个哈希核对一致；作为工程见证登记，外部复核仍待。

2026-12-16 所有者工程见证：`npm run verify`、`npm run test:real`、`npm run verify:data -- --check-lineage`、`npm run research:v4:research:check` 均通过；`engineering.independentApproval = false`（所有者参与了 v4 实现，属所有者工程见证而非独立复核）。

2026-12-16 复核修正：`independentApproval` 改回 `false`，验证报告重建为 `blocked`，`--require-ready` 预期失败。独立复核仍待非实现者完成。

```
npx vite-node --script scripts/research/v4-research-validation.mjs
npm run verify && npm run research:check
```

验证报告当前为 `status=blocked`（十年检验未过），独立复核未完成另由 `independentApproval=false` 表示。先修复十年检验的实证缺口，再由独立复核完成 `independentApproval=true` 并填好可核对证据；届时才能把公开主张从 `research-preview` 升级为 `validated`。

## 不要批准的情形

- 政策、工件或验证哈希对不上，或 v3 字节被改。
- 复核者本人改过本批实现且无人再看一遍。
- 用改了价格或窗口的样本重算过分数，却当作冻结结果。
