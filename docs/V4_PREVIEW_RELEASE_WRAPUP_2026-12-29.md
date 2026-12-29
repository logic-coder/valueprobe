# V4 研究预览发布收尾（2026-12-29 二次验收）

状态：**发布门禁全部通过，按授权推送 `main` 以替换线上；公开主张仍是 `research-preview`，自动筛选保持暂停。** 本轮只做发布收尾，不更改公开估值口径、阈值、研究预注册或未来结果读取；Alphabet、SBC、油气研究不阻塞本批。

## 1. 发布批次

- 刷新：`npm run snapshot -- --mode=quotes`（默认 8 workers 起步较慢，按文档用 24 workers、`--resume=1 --stage=... --install=1` 续跑完成）。
- `generatedAt=2026-12-29`，`mode=quotes`，`publish.status=ok`，`batch=c99f1480f3046715f38349378596d53f7444b1719675019c1c31e6680f82dd03`，`previousBatch=892f23ab6f6a5ef6f2e34139eb8531d314fe3448eb45ae50a970b0e20045cd52`，上游核对时间 `2026-12-29T12:23:02.074Z`。
- 1119 条记录，`universe={declared:1119,snapshots:1119,missing:[]}`；v4 工件 937 有值 / 182 拒估；政策 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`。
- 利率：CNY 十年期 **1.5313%**（2026-12-29）、USD 十年期 **5.04%**（2026-12-28）；HKD 使用 USD 十年期代理 5.04%。工件内利率日期 2026-12-29。
- 报价日分布：2026-12-29 101 条、2026-12-28 1013 条，2026-12-23、2026-12-24、2026-12-18、2026-12-01、2026-12-02 各 1 条；无缺失报价。
- 构建：`VITE_BASE=/valueprobe/`、`VITE_SITE_URL=https://logic-coder.github.io/valueprobe/`、`VITE_TRANSPORT=direct`；dist release `b59882d90bf5068834b4`。
- 预检证据：[v4-preview-release-preflight-refreshed-2026-12-29.json](evidence/v4-preview-release-preflight-refreshed-2026-12-29.json)，`ok=true`、`issues=[]`。工件 SHA-256 `6474bbf7…`、manifest `a6b5c6fb…`、signals `36918c25…`。
- 页面展示状态（预检）：197 条可比点估计显示安全边际；653 条情景值；182 条拒估；62 条不可点估；25 条带具体 comparisonStatus。四类合计 937 条有值。
- 暂停筛选：`state=paused`，当前 0 条、参考 42 条（上一批参考 47 条）；`referenceGeneratedAt=2026-12-29`，`pausedAt=2026-12-23T06:34:11.768Z`，`meta.signals.state=paused`，文件哈希匹配。

## 2. 阻塞修复

1. **研究验证历史版本绑定。** `research:check` 的旧验证报告原来按当前政策 `04c9ce77` 重建，和绑定的 `bfd058cf` 冲突。现用冻结的 36 行最终 holdout 发布值 + `bfd058cf` 重放旧报告（旧报告字节与 SHA-256 未改）；当前政策的 4 个 holdout 值差异另存诊断。2015 release sample 的 intake 和标准 outcome score 也同样固定在 `bfd058cf`，不再用当前政策改写。详见 [DEVIATIONS.md](DEVIATIONS.md) D153。
2. **报价与利率刷新。** 旧批 1119 条报价在 2026-12-29 全部超过 7 天；新批 1116 条在 7 天内。仍有 3 条旧日期报价：NASDAQ:TECH（2026-12-01）、NYSE:AES（2026-12-02）、NASDAQ:MKTX（2026-12-18），三者继续带 `STALE_PRICE` 警告并保留真实交易日；刷新过程 0 个报价错误，没有伪造或隐藏日期。
3. **硬编码门禁测试。** JPM 折现率测试改为用 `V4_POLICY` 和真实发布记录校验“收益率连续相加 + 6pp，夹在 10–30%”，e2e 从已发布资产动态取值；筛选参考条数不再写死 47/39，相关单测和 e2e 改为核对独立扫描、summary/rows/legacy 账目、暂停引用列表和批次内实际数据。报价/利率刷新牵出的其他当前批次数值锚点也改为规则或批次内一致；历史研究证据保持冻结。
4. **批次元数据。** 快照刷新重建了当前 v3 比较器，`CURRENT_V3_SHA256` 更新为 `a261d12a45d7021498106acf6b622f9dd64338a3525143a5a312145566e8a0fa`；测试验证其政策身份和可复现摘要，不再要求它是 2026-12-24 的旧字节。

## 3. 门禁结果

- `npm run verify` 退出 **0**：lint 通过；unit **158 files / 1299 tests** 全过；`test:real` **17/17**；`signals:check` 通过（paused，0 当前 / 42 参考）；`verify:data` 数据门通过；prospective、published-claim、bank 等检查通过；静态 smoke 通过。
- `npm run research:check` 退出 **0**（含冻结验证报告、当前政策诊断、release sample intake、标准 release outcome 和 research data audit）。
- 其他 Pages 主分支检查：`research:kernel` 8/8；`research:cash-path -- --check` 通过；`verify:data -- --check-lineage` 全部通过；prospective check 通过；`research:v4:published-candidate:check-claim` 为 `releaseAllowed=true`、公开主张 `research-preview`、当前政策无匹配验证（历史验证仍 blocked）。
- 构建后检查：`npm run smoke:pages -- --built` 全部静态主机检查通过；`npm run test:e2e:upload` **9 passed**。
- 浏览器：全量 Playwright **134 passed / 3 skipped**（3 个是仅在 `PW_BASE=1` 下运行的 base-path 场景）；`npm run rehearse:pages` 的 `VITE_SNAPSHOT=off/on` 两轮共 6 项通过；`npm run audit:contrast` 38 个采样全部通过。

## 4. 发布决定与边界

- 本批作为现有 **`research-preview`** 研究预览替换线上；不宣称验证通过、不改变公开估值口径或任何阈值。
- 自动筛选保持暂停；唯一公开参考列表是 `lastQualified`，条数随批次实际数据变化（本批 42 条），页面展示为参考，不是新筛选结果。
- 当前政策的历史验证资格仍为 `blocked`（十年安全边际与样本量门未过）；当前政策诊断不晋升、不写成验证报告。
- 首轮验收记录 [V4_PREVIEW_ACCEPTANCE_2026-12-29.md](V4_PREVIEW_ACCEPTANCE_2026-12-29.md) 中的“本次不推送”只代表首轮决定，已由本文件替代。
- 3 条旧日期报价是已知残余数据限制；站点按既有 7 天规则显示警告，不调整阈值、不隐藏。

## 5. 相关记录与文件

- [DEVIATIONS.md](DEVIATIONS.md) D153（历史证据冻结与当前政策诊断）与 D154（二次报价/利率刷新发布批次）。
- 预检证据：[v4-preview-release-preflight-refreshed-2026-12-29.json](evidence/v4-preview-release-preflight-refreshed-2026-12-29.json)。
- 研究诊断：[v4-research-validation-current-policy-diagnostic-2026-12-29.json](evidence/v4-research-validation-current-policy-diagnostic-2026-12-29.json)；冻结验证值 `scripts/research/v4-evidence/v4-research-validation-frozen-policy-bfd058cf.json`；冻结 2015 发布样本值 `scripts/research/v4-evidence/v4-release-sample-2015-frozen-published-values-bfd058cf.json`。
- 代码与测试：`scripts/research/v4-research-validation*.mjs`、`v4-release-sample-intake.mjs`、`v4-release-outcome-panel.mjs`、`v4-residual-income-*-provisional.mjs`、`v4-residual-income-cash-per-share.mjs`、`v4-residual-income-global-prospective.mjs`、`scripts/signal-policy.mjs`、`scripts/verify-data.mjs`、`tests/unit/v4-*-version-binding.test.js` 及本轮修订的门禁测试。
- 数据：`public/data` 的快照报价、`rates.json`、`intrinsic/v4.json`、`intrinsic/v3-current.json`、`signals.json`、`manifest.json`、`publish.json`（1119 条快照报价刷新，生成日 2026-12-29）。
