# V4 研究预览本批验收（2026-12-29）

状态：**本地验收完成，公开主张仍是 `research-preview`；未推送、未部署。** 内部一致性通过，但按验收日的日期，本批 1119 条报价全部超过 7 天，因此决定暂缓推送。

> 后续更新（2026-12-29 晚）：报价/利率刷新后的二次验收与发布收尾见 [V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md](V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md)。本记录的“本次不推送”是首轮验收决定，已被该发布收尾批次替代；本文件保留为历史记录。

## 1. 验收对象

- 用 `VITE_BASE=/valueprobe/`、`VITE_TRANSPORT=direct` 和 `VITE_SITE_URL=https://logic-coder.github.io/valueprobe/` 构建拟发布 `dist/`。
- 批次标识：`publish.batch=892f23ab6f6a5ef6f2e34139eb8531d314fe3448eb45ae50a970b0e20045cd52`；构建后的交付 release `99d122e118936ad21f00`；数据 `generatedAt=2026-12-24`，上游核对 `2026-12-22T09:04:41.069Z`。
- 政策 `v4`，政策哈希 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；1119 条记录，937 有值、182 拒估。
- 发布状态 `rebuilt`、`blocked=[]`；`npm run research:v4:published-candidate:check-claim` 为 `publishedClaim=research-preview`、`releaseAllowed=true`、历史验证 `matchesCurrentPolicy=false` / `status=blocked`。可作研究预览，不是已验证证据。

## 2. 本批修复的验收缺陷

### 2.1 折现率说明仍是 v3 的取整规则

- v4 的 `v4RateEvidence()` 使用 `yield + 6`，再夹在 10%–30%；v3 的旧说明才写 `ceil(yield) + 6`。JPM 的真实 v4 记录是 4.98% + 6 = 10.98%；按旧说明 `ceil(4.98) + 6 = 11%`。
- 参数弹窗现在由 `discountRateDescriptionKey(meta.policyVersion)` 选择 `discount_rate_desc_v4` 或 `discount_rate_desc_v3`，没有可用版本时回落到当前政策版本。
- 同一页面方法说明的 `method_limit_body`（中英文）也改成直接加 6、10%–30%；删除不再使用且仍写取整的旧 `rate_live_note`。
- 回归：`tests/unit/discount-rate-copy.test.js`（2 项）直接读取真实 `public/data/intrinsic/v4.json` 中的 JPM，校验 4.98 / 6 / 10.98 与取整路径的 11，并锁定 v3/v4 两套说明；`tests/e2e/dcf.spec.js` 打开真实 JPM 页面的要求回报率帮助，断言 10.98 与“不向上取整”说明。

### 2.2 暂停筛选页写死了旧的参考行数

- `signals_evidence_note_paused` 原文写“下方 85 条”，但当前 `signals.json` 的 `lastQualified.rows` 是 47 条。改为 `{count}` 占位符，由页面当前参考行数传入；中英文同步。
- `tests/e2e/signals.spec.js` 新增对当前/模拟暂停页显示条数的断言；构建后的上传门前置检查也验证了暂停页的 0 条当前 / 47 条参考。

## 3. 拟发布批次本地预检结果

数据层检查由 `scripts/preview-release-preflight.mjs` 完成，证据为 `docs/evidence/v4-preview-release-preflight-2026-12-29.json`，`ok=true`、`issues=[]`：

- 元数据：release / policy hash / publication 相互一致，batch 重算等于 `892f23ab…`，信号文件 SHA-256 与 `meta.signals.sha256` 一致。
- 详情与 summary：1119 条详情全部读取；value、margin、comparisonEligible、状态标签（按 `publishedRow` 的实际规则）无差异；没有任何 margin 出现在不合格记录上，拒估记录没有 value/margin。
- 展示状态（按自选/对比的优先标签先行）：可比点估计并显示安全边际 197；带具体 comparisonStatus 的记录 25（股份单位待确认 10、现金流情景 1、历史估值 14）；情景 652；不可点估 63；暂无估值 182。四类同时属于原 non-comparable 且带具体 comparisonStatus 的记录仍按设计显示具体原因。
- 报价日期：按记录数为 `2026-12-21` 146 条、`2026-12-18` 971 条、`2026-12-01` 1 条、`2026-12-02` 1 条；无缺失，1119 条全部与对应快照 `quote_as_of` 相同。
- 批次生成日（2026-12-24）看，超过 7 天的是 2 条，且恰为带 `STALE_PRICE` 的 TECH、AES；无警告与日期不一致。
- 验收日（2026-12-29）看，1119 条全部超过 7 天（最早 2026-12-01，最新 2026-12-21）。
- 暂停筛选：`state=paused`，当前筛选 0 条，参考 47 条；`meta.signals.state` 同为 paused，文件哈希匹配。

## 4. 浏览器与构建门禁

- 构建后的 dist 上传门前置检查：`npm run test:e2e:upload`，**9 passed**（含 JPM 折现率说明、暂停筛选展示、拒估与不可点估的既有检查）。
- `npm run smoke:pages -- --built`：静态主机检查全部通过。
- 定向 Playwright `dcf / signals / watchlist / compare`：**60 passed (1.4m)**。
- 全量 `npm run verify` 结果见 `docs/DEVIATIONS.md` D137。
- 未改动 `public/data`、公开主张、冻结协议或阈值。

## 5. 推送决定

**本次不推送。** 研究预览的内部验收通过，但验收日是 2026-12-29，而本批所有报价日都在 2026-12-21 或更早，1119 条全部超过站点的 7 天价格提示窗口。先等新的报价刷新/新批次和再次验收；届时不需修改阈值或隐藏日期，只需按同一套预检重跑。

## 6. 文件

- `src/lib/discountCopy.js`、`src/components/DcfCalculator.vue`、`src/i18n/{zh-Hans,en-US}.json`、`src/i18n/legal-messages.js`
- `src/pages/SignalsPage.vue`、`tests/e2e/signals.spec.js`、`tests/e2e/dcf.spec.js`、`tests/e2e/upload-gate.spec.js`
- `scripts/preview-release-preflight.mjs`、`docs/evidence/v4-preview-release-preflight-2026-12-29.json`
