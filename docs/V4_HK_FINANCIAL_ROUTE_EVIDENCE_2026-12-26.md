# V4 HK 金融路线证据改革（2026-12-26）

状态：**本地候选 `policyHash=04c9ce77…`；原 v3 字节未动；旧验证/旧预注册不被重绑；公开 claim 仍 `research-preview`，未推送。**

## 1. 改了什么

新增 `src/config/v4FinancialRouteEvidence.js`：为 10 家 HK 银行/保险业发行人提供可引用的 2025 年报/业绩来源（HSBC、建行、农行、AIA、工行、平安、太保、国寿、交行、中行）。`valuationV4.js` 的 `routeEvidence` 仅在 **v4** 中读取这份 evidence，将 `classification_basis='name'` 的未验证金融路由改为 `'industry'` 的已证实验证路由；没有改共用 `industryEvidence`/v3 classifier。证据与 `industry`/`financial:true`/`source` 一并写入 `inputs.v4FinancialRouteEvidence`，可逐条追溯到 artifact。

`src/lib/valuationV4.js`、`src/lib/policy.js` 与 `scripts/lib/policy-artifact.mjs` 的哈希模块清单更新，因此新 `policyHash`：**`04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`**。

## 2. 结果（与改革前逐字段比较）

- 只改了这 10 个 symbol：`HKSE:00005, 00939, 01288, 01299, 01398, 02318, 02601, 02628, 03328, 03988`。它们的 `value`、`status`、`band`、`cash` 等估值数值/资格之外字段未变；`inputs.comparability` 由 `scenario` 变 `comparable`、`pointEstimateAllowed` false→true、`marginOfSafety` null→有限值，`ROUTE_UNVERIFIED` 从它们的 warnings 中消失并留下证据字段。
- 全 1119：valued 937→937、refused 182→182；`comparable` **190→200**；`pointEstimateAllowed` **190→200**；非空 `marginOfSafety` **187→197**；正 margin **52→60**；`ROUTE_UNVERIFIED` warning **16→6**。
- global `inputs.model='residual'`：95 行（80 valued、15 refused），comparisonCount **70→80**（基准可比 80）；候选信号 **22→30**（基准信号 28）。至少满足后续 global residual-income 预读的比较覆盖门槛 75。
- 冻结 v3 comparator 的 SHA-256 仍是 `bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7`；没有重建或放宽 v3。
- `signals.json` 仍 `state=paused`、`rows=0`；重新计算的参考 `lastQualified` 由 39→47，逐项 diff 确认新增 8 个 HK 银行（00939、01288、01398、02318、02601、02628、03328、03988），移除 0 个；没有恢复筛选。
- 新工件：`v4.json` `c41e9c72…`，manifest `3bafacdd…`，signals `b50ed1fc…`，publish batch `892f23ab…`。

## 3. 验证

- 更新了受影响测试中的计数/hash（190→200、187→197、39→47 等）并新增 `tests/unit/v4-hk-financial-route-evidence.test.js`（3 tests）：证据仅10家、仅 v4 路由 verified、artifact 带 provenance、residual comparable 80/80、global residual signals 30。
- 旧 1010 全样本预注册与 71 行 residual submodel 注册都绑定旧 policyHash `dece54a8…`，**被新政策 superseded，不可重绑**。它们仍作为历史记录；`--check` 返回 `supersededByPolicyHash` 而不删除/改写。
- 旧验证报告保持 blocked；旧 `research validation` 仍只属于旧 hash。公开 claim 不变。
- 本轮没有读取任何 2026-12-25 之后的 outcome；已另立 [全球 residual-income 预注册](V4_RESIDUAL_INCOME_GLOBAL_PROSPECTIVE_PREREGISTRATION_2026-12-26.md)。原 1010 样本的比较覆盖仍是 164 对 733，未受这些 HK 行影响；因此不能把本轮 HK 改革说成 full-candidate 覆盖问题已修复。

## 4. 复跑

```powershell
npm run intrinsic -- --generated-at=2026-12-24
npx vitest run tests/unit/v4-hk-financial-route-evidence.test.js
npm run verify
```

注意：本轮是授权后的模型/数据来源改革；不得把旧预注册当新政策证据，也不要将 10 条 HK 新可比行冒充 full candidate 覆盖修复（full candidate 的 164→? 未解决，仍由未来新模型/新预注册决定）。
