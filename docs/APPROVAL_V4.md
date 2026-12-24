# v4 独立复核与批准包

- 状态：**独立复核已完成（fresh-context reviewer，2026-12-23）**，`independentApproval=true`。复核发现两项残余缺陷，修复后终验 PASS；见 [V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md](V4_INDEPENDENT_REVIEW_ROUND2_2026-12-23.md)。实证验证仍 `status=blocked`、`promotion.blockers=[V4_RESEARCH_PRIMARY_MARGIN_NOT_MET, V4_RESEARCH_SAMPLE_INSUFFICIENT]`；最终留出配对 0/20、可判定正信号 0/7，独立发布样本 0 个可比较信号。公开主张仍是 `research-preview`。
- 需要谁：没有参与 v4 实现的人；外部复核者更佳。
- 需要批准什么：当前算法就是研究登记里的候选 `symmetricBlend`，本地发布管理口径也是它。批准确认水平与边界；全量替换仍看第二个独立发布样本。
- 重要：2026-12-23 独立评审修复后的严格资格把可比较信号降到 0：十年主检验 0 配对、0 可判定正信号，比较覆盖 −33；独立发布样本 v4 有值 134 但可比较 0、配对 0，非拒绝率 30.93%，比较覆盖 −105。完整替换仍是 NO-GO。详见 [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md)。

## 冻结对象

| 对象 | 值 |
| --- | --- |
| 算法口径 | v4 shadow `v4-shadow-12`，候选 `symmetricBlend` |
| 政策哈希 | `bfd058cfcdb72883f7ce297910c5657b0a52046020f73c197431fffde7accda5` |
| 代表性工件 | `public/data/intrinsic/v4.json`（2026-12-23 批次），SHA-256 `54e3b11ef516e09c9d6754cdcab6d439018dd7a714e3c7a04d25772638fb9245` |
| 验证报告 | `public/research/v4-research-validation.json`，SHA-256 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9` |
| 独立发布样本评分 | `public/research/v4-release-sample-outcome-score.json`，SHA-256 `85f06f59823b16853546c6b83b95b51d2aa203f22ab88f6d77a2e757404402f8` |
| 发布样本面板 | `scripts/research/v4-release-outcome-panel-2015.json`，SHA-256 `31377cb72fc078b5f6b5f5264ac08d22a2eae184fde7d9e60d2e57fc94f5315c` |

政策全文与逐条理由见 [RELEASE_V4.md](RELEASE_V4.md) 和 [DEVIATIONS.md](DEVIATIONS.md) 的 D65；参数与字段见 [POLICY.md](POLICY.md)。v3 政策哈希冻结未动；上游事实提取修复后 v3 工件同批重建（SHA-256 `1244cdbaed5b387a0e3958ef5a8921a49b6fdfc185e2ba21e1f8f168550bce33`），回滚目标仍是 v3。

## 独立复核要看的点

- [ ] 政策哈希与工件哈希与上表一致；`public/data/intrinsic/v3.json` 只有上游修复带来的重建差异，政策哈希未变。
- [ ] 政策哈希与工件哈希与上表一致；`public/data/intrinsic/v3.json` 的 v3 政策哈希未变。
- [ ] 单位：`standardizeStock()` 同时给出股票、换算后年表、units；等价 0.5/2/10 倍变换不改变值、现金值、区间、资格和边际；缺汇率仍拒绝。
- [ ] 回报率与折现率分离：`fundingRoe` 由连续年度的增量回报决定，不由 r 阈值切换；缺新增资本证据标 `V4_FUNDING_ROE_LEVEL_ONLY`；回报率高于或等于 r、增长超过 R、零终值都有验收。
- [ ] 再投资时点：E₁=E₀(1+g₁)、Iₜ=(Eₜ₊₁−Eₜ)/R、Dₜ=Eₜ−Iₜ；零超额回报（R=r）下 E₁/r 与终值增速取值无关；负分配代表外部股权，标 `V4_GROWTH_EXCEEDS_FUNDING_ROE`。
- [ ] 共享内核：发布、页面试算、敏感性与 `impliedOwnerGrowth()` 同一模型；`inputs.eps` 是实际E0，不是 equivalentLevelBase；反推限定 [0,R] 并识别无解/多解/未收敛。
- [ ] 资格：只有 comparable 的点估可进 `marginOfSafety`；`scenario`/`non-comparable` 为 null 且差额在 `scenarioMarginOfSafety`。`comparable` 165、scenario 703、non-comparable 53、pointEstimateAllowed 165。
- [ ] 现金只作交叉核对：主 band 不含 cash/v3；`extendedBand` 单独保存。`cash-conversion` 代理标同一观测 scenario；`V4_CASH_SHORTFALL` <75%、broad `invest` cash 继续降为 scenario；原 v3 `CASH_UNRECONCILED` 不再自动继承。
- [ ] 折现率证据：一次解析 yield/来源/as-of/premium/floor/cap/fallback；CNY 报告不再带 USD proxy；0/负 yield 按 10% 下限披露；缺失本地 yield 是 fallback 10 并带 RATE_FALLBACK。
- [ ] 验证状态：最终留出配对0/20、可判定正信号0/7、比较覆盖−33−>blocked；独立发布样本 passed=false/powered=false，可比较0、配对0、比较覆盖−105。`research-preview` 与 `--check-claim` 通过；`independentApproval=true`（工程复核通过，不等于实证通过）。
- [ ] 不是已验证：严格新增资本证据/场景分级使配对较前一轮下降；不得用数值接近市价或在样本内调权重来恢复。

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

2026-12-16 复核修正：`independentApproval` 改回 `false`，验证报告重建为 `blocked`，`--require-ready` 预期失败。

2026-12-23 fresh-context 独立复核：只读复核从原始评审要求与源码/独立数值反例开始，先发现两项残余缺陷（终值收敛情景缺自身外部融资字段、owner 反推扫描遇 null 中段误报 invalid），修复后的终验 PASS，无新增阻塞发现。签名字段已写入 `scripts/research/v4-research-risk-budget.json` 的 `engineeringEvidence.independentApproval`，验证报告重建并内嵌此声明。工程复核完成不改实证 `blocked`；公开主张仍为 `research-preview`。

```
npx vite-node --script scripts/research/v4-research-validation.mjs
npm run verify && npm run research:check
```

验证报告当前为 `status=blocked`（十年检验未过）；独立复核已完成并填好可核对证据（`independentApproval=true`）。要升级公开主张为 `validated`，仍需先通过实证门禁。

## 不要批准的情形

- 政策、工件或验证哈希对不上，或 v3 字节被改。
- 复核者本人改过本批实现且无人再看一遍。
- 用改了价格或窗口的样本重算过分数，却当作冻结结果。
