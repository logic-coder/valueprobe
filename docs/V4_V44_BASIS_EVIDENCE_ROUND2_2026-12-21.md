# V4.4 股本科比证据修复落地：2026-12-21 批次

本轮目标不变：**不改 V4.4 双边际 10% 阈值**。在 2026-12-21 同日把「最新 SEC 封面股数」加入单位核验，替代只看年度加权平均股数所导致的假未知；修复后通过发布门禁并安装。代码与数据都在研究分支 `research/v44-basis-validation`，尚未推送。

## 现在生效的数据（本次安装）

- 新批次 `6778f4bb507b536d2420bb74db0b0883639f4430573537033bcb267fb1ffe8cc`，`publish.status=partial`，`blocked=[]`，62 个 `kept fundamentals` 披露项（41 个 share-basis review 未解决 + 21 个其他保留/失败项）；上一下载批次 `4fcb68a0…`。
- 数字对比：

| 指标 | 修复前 | 修复后 |
| --- | ---: | ---: |
| valued | 901 | 887 |
| refused | 218 | 232 |
| V4.4 信号 | 26 | 85 |
| valued 中 `unit_unverified` | 773 | 9 |
| `SHARE_BASIS_UNVERIFIED` warning | 983 | 57 |
| `SPLIT_UNVERIFIED` warning | 22 | 62 |
| refused `UNIT_UNRECONCILED` | 10 | 44 |
| publish partial 条目 | 22 | 62 |
| V3-positive | 224 | 220 |

- 信号集新增 59 只，移除 0 只；新增中有 2 只同时被旧的 138 条 V4.3 名单保留（`NYSE:GIS`、`NYSE:WMS`），因此「旧候选移除」从 112 改成 55。
- 与修复前相比，15 个原来 valued 的美股改用正确的股数证据后变成 refused，`NYSE:EQNR` 从 refused 变成 valued。签名的 84→85 变化、以及 26→84→85 之间都含报价日期刷新（101 个港/A股价更新至 2026-12-21），不是模型提升。

## 做了什么

1. `src/data/providers/edgar-xbrl.js` 读取 `dei:EntityCommonStockSharesOutstanding` 的最新有效日期值，另存为 `outstandingShares/AsOf/Filed`，不再把它与年度每股加权平均 `filingShares` 混为一谈。
2. `scripts/lib/snapshot-transport.mjs` 的 `shareBasisShares()` 只在最新封面申报在快照日前 450 天内时优先用它；若最新封面比例不能解释报价而年度加权平均可以（多类别公司只报某一类等），回退年度口径；否则仍按原规则送审。它只选用于股数核验的参考值，不创造或改进模型数值。
3. `scripts/snapshot.mjs` 用该参考股数计算 `shareRatio` 和 `quoteSplitFactor`；当 EastMoney 主源不给 `marketCap` 而 Tencent 同日回退行有通过守卫的市值时，改用有市值证据的回退报价。
4. 保留原有 fail-closed：仍有 41 条无法解释（27 条在年度口径、14 条在最新封面口径）继续是 `share basis needs verification` → `UNIT_UNRECONCILED`。没有放宽 0.8–1.25 的既有容差，没有改 V4.4 0.10 阈值。
5. 把旧测试中为 26 信号、71 个“delivery 显示可比边际”写的数值更新到新 artifact：现在 delivery 摘要中显示非空安全边际的条目从 71 增至 619（`tests/unit/production-signal-consistency.test.js` 的独立可比判定）；仍需再过 V4.4 的 10% 双门槛才进入 85 条信号。`tests/e2e/signals.spec.js` 也从实时候选集读取条数/日期/最大边际名称，不再钉 26。

## 本轮修改前为何曾被拦

第一轮 stage（`tmp-v44-basis-us`）只用 Tencent `qt[45]` 市值、仍用年度加权平均股数，valued 864 / refused 255 / signals 84；`publish.blocked=['refused count rose by 37 (allowed 23)']`。82 条 basis review 中 30 条接近已知拆股、7 条接近倒数，许多是差一年股数/多类别/千股单位。加入 SEC 最新封面股数后，第一轮 82 条中的 41 条直接解除（余下可能真实的拆股/ADR/更复杂问题仍安全拒绝），refused 只增加 14（1 个回流），通过门禁。

## 验证

- `npm run verify:data -- --check-lineage`：通过；policy hash 未变 `d4373998…`，envelope 重算一致、1119 declared/entries 一致、manifest 1123 文件一致；`publish.status=partial`、batch `6778f4bb…`。
- `npm run signals:check`：active 85，85 both-arms comparable and point-estimate allowed，exclusions 守恒。
- `npm run lint` 通过；108 个测试文件、1061 条单元测试通过（新加 cover-share、tiny split、别名/统计断言更新）。
- 尚未完成：跨样本身份回放（仍只是候选+档案证据，尚未改 entry/outcome）、未触碰独立 cohort 的预注册 V4.4 检验。

证据：`scripts/research/v4-v44-basis-repair-stage-2026-12-21.json`（第一轮 blocked 记录）与本文件；新批次细节见 `public/data/publish.json` / `public/data/intrinsic/v4.json`。