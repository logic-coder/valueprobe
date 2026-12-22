# 231 个 refused 的第一性原理复盘 — 2026-12-22

> **后续（当天）：P1 年度 EPS 恢复已安装。** 当前工件为 **898 valued / 221 refused**；下文保留为恢复前 231 条基线，后续状态见 [V4_EPS_RECOVERY_ROUND1_2026-12-22.md](V4_EPS_RECOVERY_ROUND1_2026-12-22.md)。

> 基线范围：`public/data/intrinsic/v4.json`，`generatedAt=2026-12-22`，1119 个标的、888 valued、231 refused。策略阈值未动，信号仍暂停。当时可复算账本（现已被 221 状态覆盖，生成器可重放当前）：[`scripts/research/v4-refused-root-cause-2026-12-22.json`](../scripts/research/v4-refused-root-cause-2026-12-22.json)，生成器：[`scripts/research/v4-refused-root-cause.mjs`](../scripts/research/v4-refused-root-cause.mjs)。

## 结论

**231 不是一个问题，而是四种不同认识状态的混合。最根本的约束是：单一所有者盈利模型需要一个“可归到当前每股、为正、可重复”的盈利基数；满足不了就拒绝。** 数据缺失只是其中一小块。

把记录原因先合成互斥类别后：

| 互斥根因 | 数量 | 占 refused | 真正的问题 |
| --- | ---: | ---: | --- |
| 没有可用的正盈利基数 | **140** | 60.6% | 公司过去没有形成正的可重复盈利，或年度 EPS 数据/质量过不了门 |
| 盈利与现金两套估值冲突 | **45** | 19.5% | 不是没有数据，而是两个都为正的估价相差超过约 3 倍 |
| 每股单位未核验 | **43** | 18.6% | 不知道数字是否按报价证券的股数和币种计量，不能把它当估值 |
| 行业方法仍待验证 | **3** | 1.3% | REIT / 炼化需要另一套模型，不是算不出数 |
| **合计** | **231** | 100% | |

第一项 140 中，又分为：`NON_POSITIVE_EPS` 68、`NON_POSITIVE_BASE` 37、`UNSTABLE_BASE_REGIME` 13、`BASE_QUALITY_INSUFFICIENT` 11、真正没有任何年度 EPS 的 `NO_EPS` 11。真正看起来像“缺字段”的只有 11 个；105 个有年度 EPS 数据、但加权正常化基数不为正，13 个是基数有正值但最新一期转负且历史体制不稳定。

所以如果问题是“怎么把 231 降下去”，我的回答是：**不要先降门槛，先修名称、补可直接验证的证据，并把 SBC 的现金口径做成待验证的影子规则。** 这是把覆盖率和真实性同时往前推的顺序。

## 1. 先拆掉重叠，才看得见真实原因

`coverage.reasons` 是可重叠的原始原因，合计 356，不是 231。`NO_GROWTH` 125 个从未单独出现：

- `NON_POSITIVE_EPS` + `NO_GROWTH`：65
- `NON_POSITIVE_BASE` + `NO_GROWTH`：31
- `NO_EPS` + `NO_GROWTH`：11
- `UNIT_UNRECONCILED` + `NO_GROWTH`：14
- `BASE_QUALITY_INSUFFICIENT` + `NO_GROWTH`：4

它们全都已经有另一个阻挡原因。`NO_GROWTH` 不是一个独立修复目标，而是“没有正基数时，增速自然也不可用”的下游标签。同理，`INDUSTRY_MODEL_PENDING` 3 个都在正常盈利样本中，但方法未验证不能出值。

## 2. 发现并修掉一个语义错误：NO_EPS 里其实有 37 个有 EPS

原 `NO_EPS` 48 个中：

- **11 个**确实没有任何可用年度 EPS；
- **37 个**有年度 EPS，但近因加权平均后基数为零或负数。旧代码在 `earningsSide === null` 的分支把它们也写成 `NO_EPS`，页面就说“缺少每股收益数据”。这是错告。

本轮已做最小修正：新增 `NON_POSITIVE_BASE`，含义是“有年度 EPS，但正常化盈利基数不为正”。现在原因计数为：

`NO_EPS 11 · NON_POSITIVE_EPS 68 · NON_POSITIVE_BASE 37 · NO_GROWTH 125 · CASH_UNRECONCILED 45 · UNIT_UNRECONCILED 43 · UNSTABLE_BASE_REGIME 13 · BASE_QUALITY_INSUFFICIENT 11 · INDUSTRY_MODEL_PENDING 3`。

改动前后 **888 / 231 未变，37 条标的 value 与其余输入均未变，只有拒绝原因从 `NO_EPS` 改为 `NON_POSITIVE_BASE`**。`NO_EPS` 的新含义只剩“没有年度 EPS 数据”。这不需要改估值门槛。

## 3. 三个可选解法，哪个真正值得做

### 3.1 单位未核验的 43 个：可以核验，但不能直接删标志

反事实：只把 `unit_unreconciled` 清掉，然后用现有快照重算。

- 15 个会得到估值（6.5% 的 refused），其中 5 个 comparable / point-estimate，9 个 scenario，1 个 non-comparable；
- 21 个仍因别的根因拒绝：8 个 `NON_POSITIVE_EPS`、6 个 `CASH_UNRECONCILED`、1 个 `BASE_QUALITY_INSUFFICIENT`、3 个真正 `NO_EPS`、3 个 `NON_POSITIVE_BASE`；
- 7 个仍是单位未核验，原因是没有可用的每股对报价汇率/换算（NASDAQ:TCOM、NYSE:AMX、NYSE:IX 等）。

**解读**：43 不是 43 个可恢复的估值。先对 43 条逐一做来源份额/币种核验；若核验成立，最多先拿 15 个值（5 个可点估）。其余不能直接删除标志，尤其是 7 条仍缺跨币种换算的。

### 3.2 盈利/现金冲突的 45 个：最可能的共同原因是股份支付被现金口径加了回来

45 个中，**40 个现金估值高于盈利估值，5 个相反**。它们全部在快照中出现 SBC（股份支付）字段，其中 43 个最近三个年度有同期间 SBC 数据。

系数的会计问题：EPS 已扣 SBC；但 `free_cash_flow_per_share = OCF − capex`，OCF 通常把 SBC 当非现金费用加回。拿“未扣 SBC 的现金”去和“已扣 SBC 的盈利”比较，天然会把现金估得偏高。例如 NYSE:HUBS 的 EPS 0.09、FCF 10.82、SBC 9.93：扣 SBC 后 FCF 仅 0.89。

影子反事实（只做诊断，不改值）：把每年 `FCF − SBC` 后重算，45 个现金冲突中 43 个可同期间比较：

- **16 个**会变成可估值（占 43 个可测的 37.2%），其中 7 个 comparable / point-estimate；
- 27 个仍是 `CASH_UNRECONCILED`；2 个最近三年没有同期间 SBC 数据（NASDAQ:MIDD、NYSE:HAL），无法这样测。

这不是局部小修：把同样口径推到所有有匹配 SBC 年份的 887 个条目，**687 个原估值会按新口径重算，其中 390 个变动超过 10%**；同时 3 个已出值公司反转为拒绝（NASDAQ:ISRG、NASDAQ:TSLA、NYSE:DY）。所以它是一个概念上更正确、但必须影子验证后再切换的大改动，不能作为一次性调参。

### 3.3 140 个没有正基数的：不要用 TTM 或负 EPS 硬算

- 68 个是窗口内至少一个已知非正 EPS、且没有干净正年；60/68 最近五年没有正 EPS。
- 37 个有正 EPS 年，但近因加权基数为零或负；11 个连年度 EPS 都没有；11 个是质量证据不足；13 个是正常化基数为正但最新一期 EPS 转负、盈利体制不稳定。
- 很多有正 FCF，但这不能证明利润已经可持续。过去版本曾用 TTM 回退和跨周期均值，已经因“把一次性反弹当常态”的代价改回年度、去质量、近因加权。**继续保留拒绝比用 TTM 填坑更诚实。**

## 4. 最优解：有序的“证据修复”，不是追求 0 refused

1. **已做（本轮）**：把 37 个 `NO_EPS` 改名 `NON_POSITIVE_BASE`；让界面/原因表不再把有年度 EPS 的公司说成缺 EPS。没有改任何 value、band、price、margin。
2. **下一步，低风险、可直接验证**：修复 11 个真正没有年度 EPS 的提取（SEC 10-K 报表兜底/公司事实补全），以及 43 个 share-basis 未核验；只做逐项证据核验，核验失败仍保持 UNIT。单位类若核验成立，最多可多 15 个有值（其中 5 个可点估）。这些是独立的影子结果，类别间的数字不可直接相加。
3. **最大潜在收益，先做影子**：把“所有者现金”统一为 FCF − SBC，再做同一套 Q/C/Q 重算和预注册验证。目标不是把 16 个直接改成 ok，而是确认这 16 个值、7 个可点估是否被旧样本/前瞻证据支持。390 个价值变化超过 10%，沿用它前先做好版本和回滚。
4. **不改**：`NO_GROWTH` 不需要独立行动；`INDUSTRY_MODEL_PENDING` 3 个等行业模型验证；没有正基数的 140 个保持拒绝。可以把它们的状态写得更可操作（缺什么、怎么样再算），但没有证据前不要出点值。
5. **用语料解释“拒绝”**：它是“这个模型在当前证据下不能识别出一个可重复的正所有者盈利和一致的估值”，不是“公司没有价值”。信号在 SPY 2011 预注册确认失败后保持暂停；覆盖率提高不能当作模型正确性的证据。

## 5. 复现

- `npx vite-node scripts/research/v4-refused-root-cause.mjs --check`：账本可复算；
- `npx vitest run tests/unit/v4-refused-root-cause.test.js tests/unit/refusal-semantics.test.js`：互斥分因、标签和探针不变量；
- 账本中的两个探针均为 `read-only-replay` 影子算术：没有把它们的数值发布进 v4。

边界：本轮没有修改任何估值阈值，没有新增公共估值结果，没有重启信号；`NO_EPS` → `NON_POSITIVE_BASE` 是语义修复，不是覆盖增长。`SBC` 探针仍待正式验证。