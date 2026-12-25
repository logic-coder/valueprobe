> **2026-12-25 后续：** 价值驱动诊断升级只新增诊断字段、不改任何 headline value；policyHash 与 v4 字节已更新为 [V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md](V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md) 记录的新值。

# V4 所有者增长资金自洽修复（2026-12-25）

状态：本地候选，**未推送、未部署**。本轮从会计恒等式出发修复上一轮复核暴露的终值符号异常，并补上中芯国际 A/H 的 v4 专用诊断。上一轮报告 [V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md](V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md) 的 918/201 等计数是本次修复前的历史结果。

## 1. 最本质原因：终值假设违反资金恒等式

下一年的增长来自当年留存再投资：`g = ROE × retention`，也就是 `payout = 1 − g / fundingRoe`。当 `g ≤ fundingRoe` 时这一定义的派息非负；当 `g > fundingRoe` 时，payout 就变成负数——“给股东的分红”实际是股东持续注资。单期显式预测可以如此建模，**永续终值不可以**：若把 `gT > fundingRoe` 继续外推，`payoutTerminal` 永久为负，终值本身变成负数，`terminalShare` 可以小于 0。

修复前的真实结果：918 条有值记录中 13 条 `terminalShare < 0`（最小 −5.1423），3 条 `> 1`；21 条 `externalFunding=true`。中芯国际 H 股 `fundingRoe=3.1518%`、终值增速 4%、`payoutTerminal=−0.2691`，终值项为负，最后 H 股价值仅 HK$0.25；A 股 ¥3.26，汇率折算后 A/H 相差 15.2 倍。新鸿基地产（5.96）、长实集团（5.64）、华虹宏力（1.24）也是同一机制。这不是个股问题，也不是应该把阈值调一调：是公式默认允许了一个永远需要新股东输血的“永续”。

## 2. 修复

### 2.1 在写出所有者路径前把两个增长率封顶到 fundingRoe

- `src/lib/valuationV4.js` 的 `evaluateV4`：对可淡出派息的所有者路径（`canFadePayout`），若起始增长或终值增速高于 `fundingRoe`，用于估值的 `g` / `terminal` 分别封顶为 `fundingRoe`。
- 原始输入不丢：新增 `inputs.growthRequested`、`inputs.terminalGrowthRequested` 及 `growthCappedByFundingRoe`、`terminalGrowthCappedByFundingRoe`。原假设仍触发 `V4_GROWTH_EXCEEDS_FUNDING_ROE`，该记录仍只作 scenario，不成为点估。
- 这是恒等式约束而不是新的估值阈值：没有用 `r` 去切换经营路径（保持“折现率只折现”），没有改折现率、终值默认表、门槛或其它参数。封顶后的 payout 非负；当前全量 937 条有值记录 `externalFunding=false` 且 `externalEquityFundingPv=0`，`terminalShare` 全部落在 `[0,1]`。
- 原始核 `fundingConsistentOwnerEarnings()` 保留外部股权反例：反推用当前价格找到的“需要发股”场景仍是 `funding-required`；公开 writer 不再把这个反例当默认 owner 路径的头条。`selfFundedScenario` 字段为兼容保留，当前为 null。
- 封顶会丢掉原假设的信息，所以原请求值、封顶布尔和时间序列均留在 artifact 中，页面和审计可以指出被 cap 的是哪一段。

### 2.2 精确边界与浮点零派息

`g = fundingRoe` 时 payout 恰为 0；旧浮点运算会得到 `−2.22e−16` 并误置 `externalFunding`。`src/lib/dcf.js` 现在把绝对值 <1e−12 的 payout 记为 0，并让 `payoutTerminal` 使用已归一化的 `terminalPayout`；不改公式，只清掉数值假阳性。

### 2.3 SMIC A/H：把真实不一致暴露出来，不用强制相等掩盖

- 新增 v4-only 的 `V4_LISTING_GROUPS`（含 SHSE:688981 / HKSE:00981）；`LISTING_GROUPS` 的 9 组不动，v3-current 仍逐字节是基线。
- v4 工件新增 `SMIC` 行：`valueA=3.26`、`valueH=2.18`、`valueHInA=1.8652`、`valueDiffPct=−42.79%`（修复前 H 0.25，折算差 −93.44%）；`reasons=[EPS_BASIS, VALUE_GAP]`，`status=input-mismatch`，两侧 `pointEstimateAllowed=false`。
- 剩余 42.79% 的输入桥：EPS 差 13.13%（A ¥0.562，H 折算 ¥0.6358），账面仅差 −0.09%，增速都为 0，折现率差 0.98pp。EPS 的差异源于数据口径（A 用 `EPSKCJB` 扣非基本 EPS，H 用 `DILUTED_EPS`），不是本轮终值公式能修正的；没有因“要让两列相等”去改数。
- 同轮把 cross-listing gap gate 收敛到“有点估的行才阻塞”：已有 scenario/non-comparable 行的差异继续在 `crossListing` 里报告，但不会让整个工件构建失败。SMIC 两侧都非点估，故该行可见但不制造 gate bypass。

### 2.4 可复现性

`scripts/policy-values.mjs` 增加 `--generated-at=YYYY-MM-DD`；本轮用 `--generated-at=2026-12-24` 重放原批次日期，恢复 v3 的逐字节冻结（`bea6d5d8…`）。默认仍取当日。

## 3. 结果与影响

| 指标 | 修复前（0613a76） | 修复后 |
| --- | ---: | ---: |
| valued / refused | 918 / 201 | **937 / 182** |
| comparable / scenario / non-comparable | 190 / 674 / 54 | **190 / 680 / 67** |
| pointEstimateAllowed / 正式 margin | 190 / 187 | **190 / 187（同一集合）** |
| terminalShare 越界（<0 或 >1） | 13 / 3 | **0 / 0** |
| externalFunding=true | 21 | **0** |
| 起始增长封顶 / 终值增速封顶 | 无 | **14 / 31 条** |

- 从修复前 918 条有值里，**26 条 value 变化**；此前 19 条 refused 变为 valued（18 条由终值 cap、1 条由起始增长 cap），因此 valued 937。新增的有值均为 scenario/non-comparable，**没有一个变成 comparable**；190 个可点估 symbol 和 187 个正式 margin symbol 与修复前完全相同，margin 的数值也未动。
- 代表对照：中芯国际 H `0.25→2.18`（terminalShare −5.1423→0）；新鸿基地产 `5.96→21.37`；长实集团 `5.64→11.76`；华虹宏力 `1.24→2.77`；李宁 `4.04→6.71`；Saia `53.87→70.13`。
- 本轮不改阈值、折现率、默认增速、rates 或数据快照；重新生成后 policy hash、artifact、manifest、signals 与 publish batch 均更新（见 §5）。

## 4. 正 margin 端：同一轮复核，但不是一个可乱调的算术 bug

修复后正 margin 没有消失，这是预期的：它们主要来自剩余收益（residual income）模型对“账面 ROE 向要求回报收敛”的标准假设。190 条 comparable 的 70 条 residual-income 中，有 **25 条** `fundingRoe < discountRate`，他们的 value 高于当期 EPS/r 的部分，来自模型假设 ROE 在显性期内向上回到 r。例：民生银行 fundingRoe 4.9992%、r=10%，value 10.74、EPS/r≈6.56；浦发 5.8627%→value 19.37、EPS/r≈13.37。若把这段“恢复”拿掉，估值会更低，但那是另一个模型假设，且会重新引入 `fundingRoe < r` 的阈值跳变（此前独立复核明确要求不按 r 切换路径）。本轮没有凭空改成“宣布收回”。

这份要解释的是：这些正 margin 是“低估值 + 假设 ROE 均值回归”的合成，不是贴现公式的符号错误；若要下调，需要先另立关于 ROE 恢复的证据/方法政策并做全量重放，不应藏在这次资金恒等式修复里。非银行的格力、泸州老窖、中国太保、中国石油等正 margin，同样来自各自 normalize 后盈利与 ROE 的模型假设，不是本轮终值溢价的直接产物。此项仍是开放的方法假设，留给 owner 决定是否另开一轮模型政策。

## 5. 最终工件与验证

- policyHash `a3c62d6ec395149891ea8d8960f6d2b0c191df9124724e14f0083a19327f566b`
- `public/data/intrinsic/v4.json` SHA-256 `78806ddbbb59170e6eaaceab86cd5462c985c5c6e0ed750ead34fe9b4565e87c`
- `public/data/intrinsic/v3-current.json` SHA-256 `bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7`（d499203 逐字节相同）
- manifest `5b4a9021d8341beebc7516374b66b07c4eb0892561dec6980525a8d4340fd0f1`；signals `dcb88e3b67bd026021564e4499a5351adb50b77a16866dc0228bffa72bf49066`；publish batch `6af3db7cf32f6b80a4b72d69cce9d9b1ed4e6962ba6b793c2ab3653296711815`。
- signals 仍 paused / rows 0 / retained 39 个同基线 symbol；旧研究验证仍 blocked、未刷新，不能把它宣称为已对新 hash 的实证验证。
- 新增 `tests/unit/v4-funding-consistency.test.js`（边界、全量不变量、SMIC）；更新被旧 negative-payout 锁住的断言、ledger pin、signal summary、publish batch；e2e 的 funding-required 场景现在显式把 trial 终值增速调回 4% 再验证。
- - `npm run verify` **exit 0**：eslint 通过；124 个 test files / 1,144 tests 全部通过；test:real 17/17；signals:check ok（paused / retained39）；verify:data 全通过；pages smoke 全通过。
- `npm run test:e2e` **exit 0**：136 tests，133 passed / 3 skipped；funding-constrained 反向 DCF 用例显式设定终值 4% 后通过。
- 证据：[summary.json](evidence/v4-funding-consistency-2026-12-25/summary.json)、[verify.txt](evidence/v4-funding-consistency-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-funding-consistency-2026-12-25/e2e.txt)。
