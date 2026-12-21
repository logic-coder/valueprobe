# ValueProbe V4.4 比价资格统一（第一批 P0）与基线冻结

日期：2026-12-20。报告时是基线 `fdc257e4c99261dafb51be1df38bc5777d69027b` 上的本地候选（当时尚未提交/推送/部署），实现随后进入 `d5b2f58` 等提交。本批只改生产筛选资格与展示，不改估值口径、政策哈希、历史研究工件或部署授权。文中的 12 月 15 日快照计数和历史工件哈希是该报告的基线；[2026-12-21 刷新复核](V4_REFRESH_RELEASE_REVIEW_2026-12-21.md) 记录刷新后的当前值。

## 目标

1. 阻止不具备比价资格的记录进入公开折价列表：个股页已提示单位待核实/情景值时，列表、比较、自选、下载和默认高亮必须给出一致结论。
2. 默认估值与筛选门槛分开：可比记录仍可显示负边际或低于 10% 的边际；只有两臂都可比且都达到 10% 才进入生产信号列表。
3. 旧 V4.3 规则、138 条候选、V3 回退 220 条和前瞻登记继续按冻结输入逐字节复算。

## 规则 V4.4（新标识）

- id: `anchoredCoverageV4.4-comparableBothMargin10`
- version: `v4.4-comparable-both-margin-10`
- parent: `anchoredCoverageV4.3-bothMargin10` / `v4.3-both-margin-10`（候选规格 SHA-256 `548c6af8b5f8990ca6161da379ba15beff59a8ecd2c83e1b6fb3a8cafcb921c4` 未动）
- 入选条件：v3 与 v4 两臂都满足“报价可比”，且证券、报价币种、每股币种、参考价和报价日完全一致；两臂安全边际都至少 10%。v4 臂不再回退 v3.value。
- 报价可比：v4 需 `status === 'ok'`、有限正价值、`inputs.pointEstimateAllowed === true`、`comparability === 'comparable'`、无 `comparisonStatus`、有限正报价、报价日/报告币种/每股币种/数据日/利率日完整、每股币种与报价币种一致、发布边际有限。v3 用显式旧版适配（无 v4 的 pointEstimate 字段，不默认放行）。
- 门槛在计算阶段按整数十进制单位比较 `10 × price <= 9 × value`（`meetsMarginThreshold`，BigInt），多位报价保留原精度（如 HKSE:01093 8.455），最后才按展示规则舍入。10% = 0.1；`marginOfSafety` 为百分数。

共享模块：`src/lib/comparisonEligibility.js`（纯 ESM、无外部 import），`scripts/signal-policy.mjs`、`scripts/lib/policy-delivery.mjs`、`src/lib/watchlistView.js`、`src/lib/marginStress.js`、`src/components/DcfCalculator.vue`、`src/pages/StockDcfPage.vue`、`src/pages/ComparePage.vue`、`src/api/signals.js` 全部调用同一判定。

## 全量结果（2026-12-15 v4 工件、2026-12-13 v3 工件）

| 指标 | 值 |
| --- | ---: |
| universe | 1119 |
| valued（两版均有值） | 907 |
| v3Positive | 220 |
| 旧 V4.3 候选（冻结 138） | 138 |
| 旧候选 v4 点估计/回退 | 88 / 50 |
| 旧候选含比较限制 | 62（unit_unverified 36 + 回退 unit 23 + historical 3） |
| 新 V4.4 信号 | 52（全部 v4 可比，无回退） |
| 相对旧候选移除 / 新增 | 86 / 0 |
| 单条可比 v4（delivery 显示边际） | 344 |

首要排除原因（全 1119 条，primaryTotal 1067）：V4_MODEL_STATUS_NOT_OK 212、V4_MODEL_POINT_ESTIMATE_NOT_ALLOWED 297、V4_QUOTE_UNIT_UNVERIFIED 256、V4_QUOTE_HISTORICAL 10、V4_MARGIN_BELOW_THRESHOLD 284、V3_MARGIN_BELOW_THRESHOLD 8。全部原因计数在 `public/data/signals.json` 的 `policy.exclusions.all`；旧候选 86 条逐条原因在 `legacyAccounting.removed`（首要：point 50、unit 36；其中含 historical 原因 3）。主因按固定 `EXCLUSION_REASON_ORDER` 取唯一一条，总数守恒。

样例：NASDAQ:CMCSA（v4 83.86、comparisonStatus=unit_unverified、边际空）从旧列表移除，个股页保留估值和限制说明，列表/比较/自选边际为空且不参与最佳高亮；HKSE:01109、HKSE:01211（v4 情景值 23.36 / 32.88）不再用 v3 回退值进入默认列表；NASDAQ:MSFT 保持 228.55，改价 200 后边际 12.49%，增长改 10% 后试算 187.45 / −6.70%，恢复默认后回到 228.55 / −92.48%，切到 SHSE:601398 仍为 10.72。

## 基线冻结（§5.1）

- `scripts/research/baseline-2026-12-20/manifest.json` 记录 15 个冻结输入（v3/v4 工件、旧 signals、publish、manifest、catalog、rates、V4.3 候选规格、旧回滚快照、影子快照、前瞻协议/台账/状态、cutover 记录、V4.3 release manifest）的 SHA-256、字节数、Git blob 与角色；`files/` 保存逐字节副本（6,635,049 字节），不进入公开站点。
- `scripts/research/baseline-archive.mjs` 提供读取、校验与物化；`verifyBaselineArchive()` 当前 `ok`、15 文件。
- 历史脚本输入根切到冻结来源：`v4-option3-v43-forward-shadow-ledger.mjs` / `-status.mjs` 读 baseline，输出与已提交台账/状态逐字节一致（220 行、138 候选、88 point、82 v3-only、awaiting-outcomes）。
- 旧 V4.3 规则复演与 V3 回滚快照：`node scripts/signal-policy.mjs --legacy-v43 --out <path>` 与 `--rollback-v3` 均从 baseline 读取，重建与基线/已提交回滚快照完全相等。
- 门禁：`signals:check` 校验 baseline 档案、生产规则全量复算、字节一致、来源哈希匹配当前工件、证券键唯一、无非 v4 锚、两臂 10% 整数判定、排除账本守恒；基线快照下预期 52 条。篡改一条 v4 报价→生产列表 51 条且旧 V4.3 回演仍 138；篡改 baseline 归档→校验抛错（tests/unit/signal-policy.test.js）。

## 页面与接口

- `public/data/signals.json` 新规则（当时 55710 字节；加入显式 active 状态后的当前值见刷新复核）。SignalsPage 显示 V4.4 标题/规则/摘要/首要排除原因/报价日与原币/参考价/v3 交叉检查/v4 评估值与边际；下载同一 JSON。
- `policy-delivery` summary/detail 增加 `comparisonEligible` / `comparisonReasons`，保留 `inputs.pointEstimateAllowed` 原始模型判断；不可比记录边际为空，可比但低于门槛的仍显示边际。
- 方法页/文案：连续折现（收益率+6pp、10–30%、不向上取整、fallback 10%）、对称现金 2/3（±10% 两个方向）、终值增速按报告币种（CNY 3%、USD/HKD 4%）、区间与 v3 并集、对称 baseKind 标签、cross-listing 当前约 10.9%。

## 验证（本地）

- `npm run lint` 通过。
- `npx vitest run tests/unit`：99 文件 / 1011 测试通过。
- `npm run test:real`：17 通过；`signals:check` 通过；`research:v4:v43-forward-check` 通过；`verify:data` 通过（报告时政策哈希 `d4373998216b…`、v4 工件 SHA `31a0d629cb63…` 未变、publish `rebuilt` 批次 `a619fdd16b79…`）。
- `node scripts/research/v4-option3-v43-release-verify.mjs` 仍通过（历史 V4.3 release manifest 未动）。
- `npm run smoke:pages`：构建成功；本机 4173 端口被系统保留（EACCES），用 `PW_PREVIEW_PORT=14173` 运行 `--built` 全部静态检查通过。
- Playwright：`tests/e2e/signals.spec.js` 1 通过；`dcf/watchlist/compare/fidelity` 61 通过；新增 `tests/e2e/eligibility.spec.js` 3 通过（CMCSA 个体限制与列表/比较/自选一致、01109/01211 情景无默认边际、MSFT 改价/改增长/恢复/切股）；`test:e2e:upload` 7 通过。
- `--require-ready` 仍按预期失败：既有验证报告仍为 `blocked`（独立复核/第二样本未过），本批没有改动该研究状态；部署走既有授权流程。

## 未做 / 后续批次

- 未部署、未改 GitHub 变量、未推送；未改任何估值权重、政策哈希、历史研究哈希或独立批准状态。
- §4 历史证券身份修复（SPY 2013Q1 的 CCZ/BNY/PFH/SLMBP/BKR 错配、通用匹配器、公司行动、跨组扫描）；§5.2–5.3 刷新/回退链已由 [V4_SIGNAL_POLICY_REFRESH_AND_ROLLBACK_2026-12-20.md](./V4_SIGNAL_POLICY_REFRESH_AND_ROLLBACK_2026-12-20.md) 交付（含旧回滚快照 151 条 margin 修正、同批信号/清单与三阶段真实浏览器演练）；§7.2 的移动布局/信息层级和自动验收已由 [V4_UI_ACCEPTANCE_2026-12-20.md](./V4_UI_ACCEPTANCE_2026-12-20.md) 交付，未读代码者三分钟试用仍待执行；§6 现金/会计/行业口径；§8 模型实验均待后续。
- 注意：旧 V4.3 cutover 文档描述的是历史 138 条线上状态；2026-12-20 之后的当前生产信号以本文件和 `public/data/signals.json` 为准。
