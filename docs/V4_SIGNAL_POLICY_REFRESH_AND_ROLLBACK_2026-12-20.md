# V4.4 信号刷新、暂停与回退链路（§5.2–§5.3）

日期：2026-12-20。基线提交 `0ab65f4df77e57164f589e09deeeb02cdacba5e5`；本报告记录其上的当时本地候选改动（当时尚未推送或部署），实现随后进入 `39f308b`。它不改变估值权重、政策哈希、历史研究输入或独立审批状态。文中的工件哈希、计数和 release 是 2026-12-20 快照的历史值；[2026-12-21 刷新复核](V4_REFRESH_RELEASE_REVIEW_2026-12-21.md) 记录了刷新后的当前值。

## 本批解决什么

- 生产筛选与单股详情不再分别算两套：当前报价批次同时派生 v4 工件、当期 v3 对照和选中的信号文件；缺报价给排除原因，不再让“有值条数等于有报价条数”报错。
- 信号状态只有 active / paused 两种。暂停不是把 220 条研究回退当作生产回退：暂停后保留已核验个股页、上一批参考名单的只读展示和下载，生产信号数为 0。恢复需显式 `signals:active`。
- 发布资源带同一 release 的筛选分片：`meta.json` 的 `release`、`signals` 指针、`<release>/signals.json` 与旧下载路径 `data/signals.json` 都由同一选中工件派生。
- 旧错误 V3 回退快照仍逐字节保留；另存修正版（父版本 v3），只修 151 条的锚值与边际自洽，不覆盖历史原件。

## §5.3 暂停、修正与恢复

| 项 | 结果 |
| --- | --- |
| 原 `v4-option3-v43-rollback-snapshot.json` | SHA-256 `e5c3cd1903b519155233d5ba09e99e7ad3cc081ab6cb37051929370b3cc80eb3`，未动 |
| 修正版 | `scripts/research/v4-option3-v43-rollback-snapshot-corrected-2026-12-20.json`；`policy.id=V3-positive-corrected`，`version=v3-corrected-1`，`parentVersion=v3` |
| 修正差异 | 220 条中 151 条 `anchoredMargin` 改变，其余字段除上述政策/勘误元数据外逐条相同；修正后所有行 `anchorValue===v3Value`、`anchorSource==="v3"`、`anchoredMargin===v3Margin` |
| 示例 HKSE:00001 | 旧：价格 65.25、v3Value=anchorValue=98.56、`v3Margin=0.338`，但 `anchoredMargin=0.2071`；修正后 `anchoredMargin=0.338` |
| 生产暂停工件 | `policy.id=screeningPaused-noQualifiedRule`，`version=screening-paused-1`；`rows=[]`、`summary.signals=0`、`summary.retainedSignals=52`、`lastQualified.sha256` 指向刚复算的 active 工件 |
| 恢复 | `selectSignalArtifact(active, previous)` 对明确 active 或旧 active 输入才恢复，保留暂停时 `pausedAt` 语义按选择器测试；CLI 必须显式 `--select active` |

关键边界：旧 V3 回退/前瞻 220 条只是研究对照，不是公开 V4.4 回退策略；公开回退没有通过资格的旧策略，采用暂停筛选。`scripts/signal-policy.mjs` 的 `--rollback-v3` 只生成研究快照；`--select paused` / `--select active` 才改生产选择的 `public/data/signals.json`。

实现文件：`src/lib/signalPolicyState.js`、`src/lib/signalPolicyArtifact.js`、`scripts/signal-policy.mjs`、`src/api/signals.js`、`src/pages/SignalsPage.vue`、`src/App.vue` 及两份 i18n。暂停页显示“筛选已暂停”、保留上一批 52 行的参考表及下载；标题和文档标题同步，不把 52 条参考行计为当前信号。

## §5.2 一条生成链与同一 release

- 纯计算：`computeComparableSignalPolicy({ v3, v4, legacy, rule, batch })` 接受显式规则和内存工件；`buildComparableSignalPolicyFromArtifacts` 保留磁盘/基线校验。`buildSignalArtifactForBatch` 选择 active/paused；`buildCurrentV3Artifact` 用同批数据按 v3 规则生成当期对照。fixture 传不同 `generatedAt` 或利率会由共同批次标志暴露，不能仅凭“数量仍为 52”认定同批。
- 新文件 `public/data/intrinsic/v3-current.json` 文件 SHA-256 `c375177749bb8f3f8dbedcc80bad14400d44cad7dc3eed59f2b9ae08612fe331`（其 `policyHash` 为 `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b`）是当期 v3 对照；冻结的 `public/data/intrinsic/v3.json` 仍是历史输入。两者角色在信号的 `sources.v3` 里可区分。
- `scripts/snapshot.mjs` 在临时批次里先写 v4、v3-current 与选中信号，再写带 `SIGNAL_MANIFEST_EXTRAS` 的 manifest/publish；`scripts/policy-values.mjs` 的普通重建走同一个 `buildSignalArtifactForBatch`。`snapshot-install` 的发布物清单加入两项，安装备份/恢复覆盖它们；`scripts/verify-data.mjs` 校验两项及 manifest 哈希。当前 manifest 1123 个文件。
- 老信号文件被新工件/旧内容或不一致批次篡改时 `verifySignalPolicy` 报 `committed signal artifact differs from deterministic rebuild`；缺 v4 报价按排除原因记录。测试把 HKSE:00001 价格 65.25 改为 66.00，同批重建后 v3Margin=0.3304、v4Margin=anchoredMargin=0.198，v4 与 v3-current 的来源哈希跟新工件一致，旧 baseline `inputsMatchBaseline=false`。新工件配旧 signals 会失败；写入新批次后通过。

### 发布与旧缓存

`scripts/lib/policy-delivery.mjs` 的 release id 覆盖选中信号字节：当前 active `966fb89084edac1f6ebc`（信号 SHA-256 `5ccfc10d31278453166e47a09f938adc52a8c96a024cbce9fbe45cc3f09d25a9`），最终一次演练的 paused `d30f64b03412a4bfcb87`（SHA-256 `de7ea31657c1a0bc26e1e04368a5cbc3a60b6c1a4e61cb62d31eecf084aba19f`）。暂停文件记录当次 `pausedAt`，所以不同演练时刻的 paused 字节和 release id 会不同；活动文件按规则确定性重算，恢复后与最初 active 字节相同。`meta.signals={file:"signals.json",state,sha256}`；`<release>/signals.json` 与 `data/signals.json` 字节相同，旧 release 不返回新状态文件。开发服务器与构建共用同一响应函数。
最终工作树（包含本节缓存修正）已重跑三阶段演练：报告时间 `2026-12-20T12:53:52.993Z`，四项 checks 全 true；active/restored 的 release 为 `966fb89084edac1f6ebc`，paused 为 `d30f64b03412a4bfcb87`。

客户端 `getSignalArtifactRelease` 每次强制重新校验 `/data/valuation/meta.json`（仍用 `cache: no-cache`）；meta 指向新 release 时 `withRelease` 清掉旧 release 的 pending 缓存。缺少新状态旧 release 文件时只重试一次 meta，不自动 reload，试用状态不丢。新增单测模拟“页面先读到 active 旧 release，部署后旧 release 信号文件 404、meta 改为 paused”：第二次读取得到 paused，状态 ref 与下载 URL 同时切换；还比对了旧 release URL 不再被使用。这个修正避免 SPA 驻留时继续显示已暂停前的 active 列表。

## 故障注入与验证

- `tests/unit/signal-batch.test.js`：2 条。改一条真实报价后全链按规则变；同批 v4/v3-current/signals 来源哈希匹配；旧 signals 配新快照被拒；暂停期间刷新保持暂停并只更新参考名单，按显式选择可逐字节恢复。
- `tests/unit/snapshot-refresh.test.js`：12 条。含在写 `signals.json` 时模拟安装中断→恢复上一批并删除新条目；首次升级没有旧文件→失败时清掉新 release；暂存缺 `signals.json`→安装前拒绝，整批旧数据保持可读；锁已存在→第二次刷新失败且不写入；恢复重复执行第二次返回 false/幂等。
- `tests/unit/signal-policy.test.js`：修正快照 220 条/151 差异、原快照哈希、暂停验证/篡改/幂等、CLI 在临时根选 active/paused/恢复。`tests/unit/valuation-delivery.test.js`：release 绑信号、无效/过期选择拒绝、缓存从 active 刷到 paused。`tests/e2e/signals.spec.js`：真实页面在 active、暂停、下载和恢复间切换。
- `node scripts/research/v4-signal-rollback-cycle.mjs`：从 selected 状态起做三次独立 Vite 生产构建（`VITE_BASE=/valueprobe/`、`VITE_TRANSPORT=direct`）、子路径静态服务器、Chromium Playwright 与静态下载检查。报告 `scripts/research/v4-signal-rollback-cycle-2026-12-20.json`，`status=cycle-pass-not-deployed`。active→paused→active；每阶段标题、表格、请求的 release 信号、旧 release 404、`#/stock/SHSE:601398/dcf` 的 ¥10.72 详情、逐阶段 build tree SHA 与信号 SHA 均核对；末阶段字节与最初 active 完全相等。
- `npm run lint` 通过；`npm test` 全量结果见本报告末。`npm run signals:check`、`PUBLISH_HISTORY_HEAD=$(git rev-parse HEAD) npm run verify:data -- --check-lineage`（基线检查必要时用基线 HEAD；改动未提交时为本地谱系模式）、`npm run test:real` 的最终结果见末。

## 未完成 / 仍需后续批次

- 本批只覆盖 §5.2–§5.3。§4 历史身份（全量 500 行去向、跨组/公司行动/独立统计复核）；§6 现金、会计与行业证据；§8 M1–M4 模型实验仍未完成，不应写成已通过。§7.2 的界面与自动验收见 [V4_UI_ACCEPTANCE_2026-12-20.md](./V4_UI_ACCEPTANCE_2026-12-20.md)；未读代码者三分钟试用仍未执行，不能把 §7.2 写成全部通过。
- 未推送、未部署、未变更 GitHub 变量；无独立财务/统计复核签字。§9 的全套 lint/test/real/verify/e2e/audit/rehearse 命令尚未全部在本轮运行，已跑项如下，未跑项保持待办。

## 本轮实际运行记录（最终工作树）

- `npm run lint` 通过。
- `npm test` 全量 102 文件 / 1034 测试通过（见本报告提交前运行记录）。
- `npx vitest run tests/unit/valuation-delivery.test.js`：6 通过；`npx vitest run tests/unit/snapshot-refresh.test.js tests/unit/signal-batch.test.js`：14 通过。
- `npx playwright test tests/e2e/signals.spec.js`（最终源码）：2 通过（active 列表、暂停参考/下载与恢复）。
- `npm run signals:check`：`ok=true`、`state=active`、`summary.signals=52`、`bothArmsComparableSignals=52`；`npm run verify:data -- --check-lineage`：全部通过，快照 1119、manifest hashes 1123、lineage `f7c6bd0dc1cb03549dc1d0776b9cd2d2493b01b4fdc069f1191f593dee20a5c2`。
- `npm run test:real`：17 通过；`npm run research:kernel`：8 通过；`npm run research:cash-path -- --check`：退出 0（fixture 单列结果，不当作新业绩证据）；`npm run research:v4:v43-forward-check`：两份 `ok=true`（220 行，resolvedOutcomes 0）；`node scripts/research/v4-option3-v43-release-verify.mjs`：退出 0，状态 `ready-for-operator-cutover`，12 个工件哈希及语义检查通过，`productionCutoverExecuted=false`。
- `PW_PREVIEW_PORT=14173 npm run smoke:pages`（`VITE_BASE=/valueprobe/`，真实构建并预览）：`all static-host checks passed`；含 release summary/detail 同版本与发布态 rebuilt。`npm run verify` 的各组成项已分别通过（等价覆盖，未把多次运行冒称单次 `verify`）。
- `node scripts/research/v4-signal-rollback-cycle.mjs`：最终源码退出 0，`cycle-pass-not-deployed`，四项 checks 全 true，三阶段浏览器 52 行、暂停当前 0 条/参考 52 条、单股 ¥10.72；active/restored 字节与开始时相同。

## 变更入口

`scripts/lib/snapshot-install.mjs`、`scripts/lib/policy-artifact.mjs`、`scripts/lib/policy-delivery.mjs`、`scripts/lib/signal-batch.mjs`、`scripts/snapshot.mjs`、`scripts/policy-values.mjs`、`scripts/verify-data.mjs`、`scripts/signal-policy.mjs`、`scripts/research/v4-option3-v43-rollback-drill.mjs`、`scripts/research/v4-signal-rollback-cycle.mjs`；前端 `src/api/policy.js`、`src/api/signals.js`、`src/lib/signalPolicyArtifact.js`、`src/lib/signalPolicyState.js`、`src/lib/comparisonEligibility.js`、`src/pages/SignalsPage.vue`、`src/App.vue`、两份 i18n；`.github/workflows/pages.yml` 与 `package.json` 的 policy gate/CLI。
