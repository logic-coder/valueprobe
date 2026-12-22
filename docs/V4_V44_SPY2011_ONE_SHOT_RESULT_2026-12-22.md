# V4.4 未触碰 SPY 2011-09-30 队列：一次性预注册检验结果

日期：2026-12-22。结论：**按预注册只读一次，V4.4 未获确认，decision = `retain-v3`**。这不是把 V4.4 阈值改掉：两臂 10% 阈值、可比性要求、九道 gate 的阈值以及分母定义都与预注册一致。

## 一次结果

- 预注册在读取任何该队列 outcome 之前提交为 `45a62c4eba5f00574379b2dff6209371046a8a22`（registeredAt `2026-12-22T01:50:36.944Z`；`scripts/research/v4-option3-spy-2011q3-preregistration.json` SHA-256 `93236f11…a829b`）。outcome facts 在其后取回，分数文件 `scripts/research/v4-option3-spy-2011q3-score.json`（SHA-256 `5476b74e…9d2c8`，生成于 01:57:43Z）。
- 队列：SPY 2011-09-30 N-30D 的 500 条普通股；同时接受（更晚 UTC 同一日）的 N-30D/A 只有税项附注一个数字从 934 改到 935，500 行股数/市值/总额完全一致。决策日 2011-11-29，十位 SIC 行业标签只是当前 SEC submissions 快照，不是时点 GICS。
- 入池：500 条普通股 → 239 条 name/CIK lead → 233 条同日 archive 普通股报价（六条身份证据已在注册前更正：PFH→PRU、BNY→BK、BKR→BHI、AVGO→BRCM、CEG/FIS 为同发行人截断别名）→ 233 个 entry facts → 192 个 V3 估计（41/233=17.60% refusal）→ 128 个 V4 point allowed → **26 个 V4.4 candidate**。其余 261 条 identity-unresolved 和 6 条 quote-not-found 仍留在 roster，未补价或替换。
- 结果分母：V3-positive 60 条；26 个 V4.4 candidate 是 V3-positive 的子集；outcome-resolved 的 union clusters=51（19 V3 overturned、22 continuation-dependent、10 supported、9 insufficient-evidence）。V4.4 的 24 个 resolved 为 **4 supported / 12 continuation-dependent / 8 overturned / 2 insufficient-evidence**（MS、PRU unresolved，未补值、未从分母剔除）。
- 主指标：baseline V3 overturn rate 19/51 = **37.25%**，V4.4 rate 8/24 = **33.33%**，差值 = **+3.92pp**（方向有利）；预注册的一侧 95% bootstrap lower95 = **−8.47pp**（seed 7795529，2000 次 replicate，有效 2000），不满足 lower95>0，所以 **primary fails**。
- 唯一失败的 safety gate 是 **maximumMissedOpportunityRegression**：16 个 supported estimates 中 V4.4 漏掉 12 个（75%），V3 只漏 6 个（37.5%），regression = **+37.5pp > 5pp**。其余八道 safety gates 通过：resolved=24≥7；unresolved share=2/26=7.69%≤25%；economic margin=3.92pp≥2pp；refusal=17.60%≤25%；Stage-3 最大 subgroup regression=0.0471≤0.05（一个 powered sector 为 Manufacturing 13 个，八个 powered leave-one-sector-out 均过）；minimum powered-sector signals=13≥5；paired=51≥20；comparison coverage sizing 通过。
- 因此按预注册的 AND 规则，**primary 与 safety 均未全部通过 → decide `retain-v3`**。V4.4 在这个独立的 SPY 2011-09-30 cohort 上没有获得样本外确认。

## 如何复算

- `npx vite-node scripts/research/v4-spy-2011q3-entry-replay.mjs` 产生 entry（`spy-500-v4-entry-replay-2011q3.json`）；它在同一对象上保存 `evaluateSignalEligibility` 的 `eligible/reasons/margins`，并用 `v44Signal` 标识候选。
- `npx vite-node scripts/research/v4-spy-2011q3-outcome-preview.mjs` 在所有 outcome facts 回来后生成 `spy-500-v4-outcome-preview-2011q3.json`；随后 `npx vite-node scripts/research/v4-option3-spy-2011q3-score.mjs` 生成唯一一次 score。score 的 hashes 绑定 registration/entry/outcome/sector facts。
- `npx vitest run tests/unit/v44-spy2011-one-shot.test.js` 断言 26 个 candidate、26 个 V4.4 点估计/可比字段、注册与分数的 SHA、以及 primary/lower95 与 missed-opportunity gate 的数值。

## 适用范围与边界

- 这是本地记录中的首次使用（没有先前的 SPY 2011-09-30/2011Q3 文档或脚本），不是全球无先例的证明；它在 2011-11-29 的日期上独立于九个 V4.3 样本、2013 MidCap 补测、DIA 面板和 2016 MidCap screen。
- 结果是一次性预注册的历史确认检验，不是 identity-corrected sensitivity，也不是 2026-12-21 的前向 V4.4 shadow。未通过后没有改阈值、换 cohort、补 outcome、换分母或再跑一次。
- 该样本仍有 261 条 name lead 未能解析、6 条 lead 无报价；39 条已报价行未能 v3 估值（25 refused、16 input missing）；2 个 V4.4 candidate outcome 未解。鉴于 candidate 的 gate 要求，报告保留这些缺口如预注册。
- 主文件：`scripts/research/v4-option3-spy-2011q3-score.json`；预注册 `scripts/research/v4-option3-spy-2011q3-preregistration.json`；entry `scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3.json`；outcome `scripts/research/v4-evidence/spy-500-v4-outcome-preview-2011q3.json`；sector map `scripts/research/v4-evidence/spy-500-sector-map-2011q3.json`；outcome facts `scripts/research/v4-evidence/spy-500-outcomefacts-2011q3.json.gz`。

## 事后治理动作 — 2026-12-22（本地 main，未 push）

- 用户批准优先建议后，本地 `main` 从 `34b27ab` fast-forward 到 `8b442ca`；随后的治理改动在工作区/新提交，未推送。
- 按预注册结果 `retain-v3` 走仓库已有的**可逆暂停**：`node scripts/signal-policy.mjs --select paused`。当前 `public/data/signals.json` 为 `state=paused`、`policy.id=screeningPaused-noQualifiedRule`、`summary.signals=0`、`summary.retainedSignals=85`、`pausedAt=2026-12-22T02:25:00.878Z`；`lastQualified` 仍是 85 行 active 工件，sha256 `55e6faea…1ea48`。没有把 220 条 V3 研究回退当成已合格的生产回退；仓库规则是暂停而不是发布 V3。
- 暂停同时重建 `public/data/manifest.json` 的 signals 哈希（signals.json 64866 bytes, sha256 `052f64bd…e398`）并把 `publish.batch` 更新到 `33d2ab642fb8569510c8834e61c6be981d59871922f35d22f47e69c398a7be01`（previousBatch=`6778f4bb…ffe8cc`），仍保持 `status=partial` / 62 条 kept；v4/v3-current 估值和 generatedAt 2026-12-21 未变。`verify:data` 通过。
- 本次只做本地提交；没有 push、没有远端部署。恢复显式运行 `node scripts/signal-policy.mjs --select active`；选择器现在会同步更新 `manifest.json` 的 signals 哈希与 `publish.json` 的 batch/previousBatch，随后运行 `npm run verify:data -- --check-lineage` 验证。

Follow-up (still exploratory, not confirmatory): `docs/V4_V44_SPY2011_EXPLORATORY_DIAGNOSTICS_2026-12-22.md` decomposes the failed gates by the 60/26/34 signal groups, the 12 missed supported names, threshold/point exclusions, unresolved MS/PRU, and the LUV/HOG v4 outlier flags. No frozen primary inputs or thresholds changed.

## 事后单位修正 — 2026-12-22（不改变原预注册读数与决策）

原预注册 entry/score 文件保持冻结。事后检查发现共享 EDGAR 归一化器无法处理“年度股数全部以百万或千股申报”的序列；修复后 LUV 的历史 v4 值从 5,272,371.68 变为 7.30，HOG 从 20,677.94 变为 26.08。重算的 entry 与 score 另存为 `scripts/research/v4-evidence/spy-500-v4-entry-replay-2011q3-unit-correction.json`（sha256 `a7908175…af1`）和 `scripts/research/v4-option3-spy-2011q3-score-unit-correction.json`（sha256 `560ae1da…f159`）。26 个候选完全不变；v3 estimates 192→193（YUM 恢复估值），v4 outputs 192→193，v4 point estimates 128、v3 positive 60、primary 差值 +3.92pp 与 lower95 −8.47pp、九道 gate 的 pass/fail 和 `retain-v3` 决策均不变；`maximumRefusalRate` 17.60%→17.17% 仍通过，唯一失败仍是 missed-opportunity regression。该重算属于事后单位修正，不替代原预注册 score，也不是新的确认检验。

同日其后，对余下 26 个股数异常候选用完整报价+基本面模式复核，22 个刷新成功并安装（batch `8b3f1d7b…`，仍 888 有值，估值 value 不变），4 个因 share-basis 检查失败保持原样。详见 [DEVIATIONS.md](DEVIATIONS.md) D70；改造后的剩余风险候选数与限制也记在那里。
