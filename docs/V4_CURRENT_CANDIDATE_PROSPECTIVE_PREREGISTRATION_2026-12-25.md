# V4 当前候选：新的前瞻预注册样本（2026-12-25）

> **2026-12-26 superseded：** v4-only HK financial-route evidence 改革将 policyHash 从 `dece54a8…` 改为 `04c9ce77…`。本文件仍是旧的 `dece…` 失败预注册，`checkProspective()` 返回 `supersededByPolicyHash`；不得对新政策重绑、重评分或宣称已验证。

状态：**已冻结、结果未见、预读门失败；不是验证通过，也没有改变公开 claim。** 当前 `policyHash` 是 `dece54a8…`，而 `public/research/v4-research-validation.json` 仍绑定旧 `bfd058cf…`、仍为 `blocked`。本文件没有改写那份旧验证。

## 1. 为什么是新的前瞻样本

仓库里没有可真正当作“未触碰”的成熟历史 cohort：2013/2014/2015/2016 的 MidCap、2015 release、SPY 各期、MDY 各期、DIA 2010–2018 等都在模型开发、诊断或此前验证中用过；2015 select-sector、2013 MidCap 和 SPY 2011 也已有结果被看过。重复扫描这些样本会违反 [V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md) 第 6 节，不能产生“新验证”。

这次建立的是**当前快照的前瞻（outcome-unseen）预注册样本**：输入、信号和门禁在 2026-12-25 冻结，结果发生在该日期之后。它不是在历史数据上重新切一刀，也不能称为“历史盲样本”。所有旧样本、旧 validation 原样保留。

## 2. 新冻结的内容

- `registrationId`：`v4-current-candidate-prospective-2026-12-25`
- `registeredAt`：`2026-12-25T10:18:24.000Z`
- `decisionAt`：`2026-12-25`
- 候选：`symmetricBlend`（`policyVersion=v4`），`policySha256=dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d`
- 基准：`v3`（`policyHash=5c2a3859…`），同一快照、同价同日期
- 基础协议：`v4-research-protocol.mjs`，`baseProtocolHash=d8f9ebd3…4261c7c`
- stage 3 子群附加规则：`v4-stage3-subgroup.mjs`，`minimumSectorSignals=5`（underpowered 格中性；全部 underpowered 仍须其它 gate 通过）；同时保留 `v4-research-protocol.mjs` 的 `minimumSubgroupSize=2` 子群回归定义
- 样本台账：`scripts/research/v4-current-candidate-prospective-ledger-2026-12-25.json`，SHA-256 `f42e3528cae5f2c70e0ab438561d5e6625f7ed55c16c7d42bc0b935b0d3ab1d0`
- 预注册协议：`scripts/research/v4-current-candidate-prospective-protocol-2026-12-25.json`，SHA-256 `fbca3a5e5efb374a603d536dcd9559e52b25fd340315f89522f80ed4f7d7a99e`
- SEC SIC 行业证据：`scripts/research/v4-evidence/v4-current-candidate-prospective-sector-map-2026-12-25.json`，SHA-256 `bcc3f0e91875b18b3437f07dad22da4259c3bbedffdb45404f74dbcbe27a16fe`（1009/1009 CIK 有 SIC，1 家 `Unclassified`；采用与旧 gate 相同的 SIC 数字区间，登记时冻结；这是 2026-12-25 的 SEC submissions 快照，不是历史时点行业快照）

样本规则不看估值结果、margin、估值币种或回报：

> 取当前 `public/data/intrinsic/v4.json` 中在 NASDAQ 或 NYSE 上市、且快照 `eps_source` 带十位 SEC companyfacts CIK 的每一条，包含亏损和 v4 拒估。不得用估值状态、margin、回报或结果筛选。

结果：1119 条总覆盖中，非美股 101 条、美股但无 SEC companyfacts CIK 8 条被排除；**1010 条 / 1009 个 CIK 发行人簇**入样（Alphabet 的 GOOG 与 GOOGL 两股共用一个 CIK 簇）。没有按 outcome 或估值结果筛选。

当前快照的已观察计数（尚未看任何结果）：

| 项目 | v4 候选 | v3 基准 |
| --- | ---: | ---: |
| status=ok | 835 / 1010（82.67%） | 796 / 1010（78.81%） |
| refused | 175（17.33%） | 214（21.19%） |
| `pointEstimateAllowed` / `inputs.comparability=comparable` | 167 | —（v3 无此字段） |
| `comparisonCount`（有限 margin，评分器实际用） | 164 | 772 |
| 正安全边际信号 | 36 | 156（严格为正且 margin 可评估；raw `v3.value > v3.price` 为 164，其中 8 条 margin null 不可评估，不算信号） |
| 两臂正信号并集 | 157（157 个发行人簇） | 同左 |

信号定义保持现状：v4 正信号为 `status=ok && inputs.pointEstimateAllowed=true && finite marginOfSafety>0`；v3 基准为 `status=ok && finite marginOfSafety>0`（研究 scorer 的 strictly-positive assessable margin；单纯 value>price 但 margin 为 null 的 8 条不是信号）。没有新增阈值、没有把 scenario fallback 成点估。

## 3. 预注册协议与预读门

协议原样沿用当前 V4 research 的十年安全边际定义和门禁，并绑定原 stage 3 子群附加规则（每格至少 5 个可判定候选信号）：候选正信号至少 7 个有 resolved outcome、未解决占比 ≤25%、经济优势 ≥0.02、拒答率 ≤0.25、遗漏机会回归 ≤0.05、分组 overturn 回归 ≤0.05、配对 ≥20、one-sided 95% 配对下界 ≥0（同时点估计 >0）、比较覆盖至少是基准比较数减去 `max(5, ceil(5% × 基准))`。bootstrap 仍为 2000 次、seed 7795529。comparison 覆盖定义与现有 scorer 一致：`status=ok` 且 `marginOfSafety` 为有限值；候选另要求 `pointEstimateAllowed=true`。

**只看登记时已经存在的输入，还没看任何 outcome，预读门已经失败：**

| 与 outcome 无关的门 | 观察 | 门槛 | 结果 |
| --- | ---: | ---: | --- |
| 最大拒答率 | 0.1733 | ≤0.25 | 过 |
| 输出覆盖率非劣 | +0.0386 | ≥−0.05 | 过 |
| 比较覆盖非劣 | **−608** | ≥−39（ceil(772 × 5%) = 39，并至少 5） | **失败** |

也就是：基准 772 个比较资格，按协议允许损失 39 个，候选至少要有 733 个；当前候选只有 164 个。这个差距在结果发生之前就已由输入层确定，不靠等待或结果读取来修复。因此冻结的 protocol `status` 是 `pre-registered-pre-read-gate-failed`，`preReadGate.blockers=["comparisonCoverageNonInferiority"]`，并由 `stoppingRule` 明确要求：**停止，不做 outcome scoring，不改 cohort、门禁、标签或分母来救活它。** 其他依赖 outcome 的门未填，也没有被声称通过。

## 4. outcome 规则与禁令

- 以每条台账的冻结 `priceDate` / `price` 为入场，之后取**连续十个完整财年**的首份年报现金；用该时点的冻结折现率；公司行动、股数、可归属现金按既有 V4 十年安全边际规则处理。
- 未取得或无法核验的证据保留为 unresolved，计入 `maximumUnresolvedShare`，不补零、不换公司；不读 amendment/restatement。
- 最早正式读取不早于 2036-12-25；2027/2029/2031 的中期检查只作描述，不能提前通过/失败。
- 这份 protocol 的 `promoted=false`、`publicClaim="research-preview"`、`supersedes=null`。它不会修改 `public/research/v4-research-validation.json`、不会把 claim gate 跑绿，也不是新 policy 的“已验证”结论。
- `v4-go-readiness` 未改读这份新文件，仍读旧的 `v4-release-new-sample-preregistration.json` 并继续报旧 policy mismatch / not scored；这不误把新文件当 GO 依据。新样本未 scored，而且预读门已失败，不具备写入 GO 资格。
- 这不是 issuer 全新的历史 holdout：允许旧样本 issuer 重叠，独立性来自**所有 outcome 年份均在登记之后**。由于预读门已失败，收紧措辞：它是“登记后未读结果的候选确认计划”，不是已通过的确认证据。

## 5. 可复验命令

```powershell
npm run research:v4:prospective          # 从当前 v4/v3 工件和 SEC SIC 映射重建 ledger + protocol
npm run research:v4:prospective:check    # 字节级确定性检查 + policy/protocol 哈希绑定
npx vitest run tests/unit/v4-current-candidate-prospective.test.js
```

`--check` 不联网、不读任何 2026-12-25 之后的结果。它会重读当前 `public/data/intrinsic/v4.json`、`v3-current.json`、manifest、signals、catalog、SIC 映射和 snapshot 元数据（只用于 `eps_source` CIK），重建台账并逐字节比对。
