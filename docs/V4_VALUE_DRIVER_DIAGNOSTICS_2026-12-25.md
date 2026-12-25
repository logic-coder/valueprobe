# V4 专业内容升级：价值驱动与市场隐含预期诊断（2026-12-25）

状态：本地候选，未推送、未部署。页面不变；这一轮改的是内部估值上下文能回答的问题。

后续一步：[V4_OWNER_CASH_BRIDGE_2026-12-25.md](V4_OWNER_CASH_BRIDGE_2026-12-25.md)（OCF-derived owner cash bridge 与全部证据）。

## 1. 审阅目标

上一版价值驱动只有“模型给出一个 V4 价值和 ±2pp 的参数带”。对专业读者，缺三类基本追问：

- V4 价值里，多少是**现有盈利按资本成本资本化**、多少来自假设的**增长**？
- 当前价格**已经隐含**了多少增长，或同一条现金流路径反推出的折现率是多少？
- 当价格超过模型可解释范围时，模型能不能直说“这个价格在我这个模型里无解”，而不是留一个看似精确的数？

本轮新增 `inputs.valueDrivers`（仅 owner-funding-consistent 有值记录）作为**内部诊断层**，不进入 headline、band、资格或 margin，因此历史值和筛选结论不变。

## 2. 参考的真实做法与设计约束

- **Buffett（1986 年致股东信，Owner Earnings）**：所有者收益不是报表净利润，也不是 EBITDA：是 (a) 报表盈利 + (b) 折旧、损耗、摊销及其他非现金费用，减 (c) 为维持长期竞争位置和单位销量所必需的**年均资本开支**，并考虑增量营运资金。[1] 这要求把盈利基底与再投资/现金转换分开看，而不是只对一个 EPS 做倍数。**但必须说清：v4 目前没有实现这个 Buffett owner-earnings 桥。** v4 的 `owner-funding-consistent` 是“股东可分配路径”的称呼，基数仍是 trend-adjusted normalized EPS，不含 D&A/maintenance capex/WC/SBC 的逐项桥。本轮不把两者混为一谈；这是评审后保留的 next gap。
- **Damodaran（价值与增长）**：不是增长本身创造价值，而是**超额回报下的增长**。稳定期增速不能超过经济增速；如果增长需要以低于资本成本的回报再投资，增长毁价值。[2][3] 这要求至少把无增长反事实和增长差额分开，并让模型对“收益率低于资本成本时的增长”给出可见结果。
- **McKinsey Valuation 的价值驱动公式**：价值由增长和投入资本回报率 (ROIC) 相对资本成本共同决定；预期增长只有在对新资本产生超过成本的回报时才增加价值；持续价值最终前提是 ROIC 与资本成本收敛。[4] 这要求把“增长贡献”、终值依赖和超额回报假设作为可解释字段，而不是埋在公式内部。
- **专业 DCF 的常见错误**：错配现金流与折现率、终值增速不设上限、把不稳定的盈利能力线性外推、终端年份前缺少再投资一致性。现有 v4 已有现金交叉核对、`g ≤ fundingRoe` 的资金恒等式与终值回报情景；本轮继续把这些约束反映到诊断层，而不制造另一套虚构的主值。

## 3. 新增的诊断（同一 valuation context）

`src/lib/valueDrivers.js`：

- `noGrowthValue`：用同一 context、同一折现率，把起始增速与终值增速都设为 0（payout = 1）得到的**零增长反事实**，等于 `normalized EPS E0 ÷ r`。它**不是 earnings-power floor，不是清算价值，也不是通常定义的 PVGO 基准**（通常 PVGO 用 E1/r 起点，而这里的 V4 现金流以 E0 为基点）。612 条 owner 中 value 低于它的有 130 条（最低 growthShare −3983.67%），这正是模型在说“假设的增长毁价值”，而不是“价值有底”。
- `growthValue = value − noGrowthValue`；`growthSharePct = growthValue / value × 100`。它只是“与同模型零增长反事实的差额”，不要直接叫作 PVGO；负值说明在模型自己的 fundingRoe / 增长假设下，增长毁价值。`growthSharePct` 没有上界：模型价值接近0时分母极小会把占比放大（NBIX 的值 $0.98、零增长反事实 $40.02 → −3983.67%），金额差 −$39.04 才是可读量，极端百分比不能当“毁价值强度”的证据。
- `impliedGrowthAtPrice`：在模型内反解起始增长使价值=现价。`status=solved` 给 `growthPct`；`status=outside` 是**双边**状态：`side=above-high` 是现价高于可行域上界（固定其他假设、只在起始增长 0..fundingRoe 的扫描域内无根；这不代表必须提高ROE或增长——也可能由更低折现率解释，如GOOGL），`side=below-low` 是现价低于可行域下界（隐含起始增速为负）。338 条 outside 中 297 条 above-high、41 条 below-low；同时也保存 `low`/`high`/`roe` 诊断区间。
- `impliedDiscountRateAtPrice`：保持同一条现金流路径，只反解使价值等于现价的折现率（模型现金流的 IRR 等价物）。**它不是风险调整后的预期收益率，也不是公司特定 cost of equity。** 模型统一折现率 10.98% 只是 policy hurdle（4.98% 国债 + 6pp、10/30 夹逼），因此“7.143% vs 10.98%”只能读成同一条 policy 现金流下反解出的折现率；低于 policy 10.98% 代表价格高于模型价值（估值压力/负安全垫），高于才是估值缓冲，不能读成预期回报差。有效终值增速 ≤ 折现率−2pp 才不改变终值路径；域内无根时明确返回 `not-bracketed-in-model-domain`（439 solved / 173 无解）。

示例（全部来自已发布 V4 同 context，非另一套模型）：

| 公司 | V4 价值 $ | 零增长反事实 $ | 增长差额 $ | 增长占比 | 现价隐含起始增长 | 现价隐含折现率 |
|---|---:|---:|---:|---:|---:|---:|
| 苹果 AAPL | 148.40 | 74.32 | 74.08 | 49.92% | 31.88% | 7.143% |
| Alphabet GOOGL | 149.52 | 75.94 | 73.58 | 49.21% | above-high（217.49 < 282.49） | 7.9452% |
| 英伟达 NVDA | 93.50 | 39.32 | 54.18 | 57.95% | 26.17% | 8.7467% |
| 微软 MSFT | 305.68 | 146.77 | 158.91 | 51.99% | 26.65% | 8.902% |
| 亚马逊 AMZN | 91.86 | 53.84 | 38.02 | 41.39% | above-high（100.42 < 264.38） | 6.7578% |
| Meta | 448.09 | 210.29 | 237.80 | 53.07% | 28.57% | 8.5761% |
| 特斯拉 TSLA | 10.70 | 18.43 | -7.73 | -72.24% | above-high（10.7 < 393.33） | 模型域内无解 |
| 沃尔玛 WMT | 38.94 | 23.55 | 15.39 | 39.52% | 40.26% | 6.2892% |
| 美光 MU | 574.31 | 243.58 | 330.73 | 57.59% | 24.22% | 9.088% |

（AVGO 不是 owner-funding-consistent 路径，`valueDrivers=null`，不以 ROE 模型硬造零增长价值；其 V4 价值来自 cash-conversion proxy，仍是 scenario。）

## 4. 自审和独立评审抓到并修掉的问题

1. **反解折现率的搜索域一开始是错的。** 初版把下界设成 `terminalGrowth + 0.01`，但 `fundingConsistentOwnerEarnings` 的有效 `gT = min(input, r−2)`。当 r 降到 6% 以下时，搜索会改变终值增长路径，再反解出来的“回报”已不是同一条现金流路径的 IRR。现在搜索只在 `r ≥ terminalGrowth + 2` 的路径保持域内进行。评审又指出边界是严格 `>`/`<` 会漏掉恰在边界的根、上限 30 只是任意搜索界；已改包含边界并自动把上界翻倍（直到 runValuation 还能返回正值）。合成边界根 pct=4、price=1 → 811.8905% 有解；但 price=0.001 这种极端价会因 runValuation 的分币舍入变成 0 而提前 stop，所以上界不是“数学上 1e7”，这是 P2 诊断边界。数值只报 4 位小数并做回代验证：全量 439 条 solved 的 rounded pct 回代 |误差| 最大 0.000024，全部 <0.1%。
2. **先前把 `below-terminal-growth` 当状态名会是错误的经济表述。** 那个“无解”并不是市场预期回报低于终值增长，而是 runValuation 的 gT 护栏使低于该域的解不再对应同一路径。已改名并在字段语义/报告里解释。`impliedReturnAtPrice` 也改为 `impliedDiscountRateAtPrice`，避免被读成风险调整后的预期收益。
3. 边界自检：`noGrowthValue` 在合成例中正好是 `base/r`（10/0.10=100）；同价回代折现率 10%；`impliedGrowthAtPrice` 回到模型采用的 5%。
4. **独立评审对 headline 的质疑：** headline 的 `terminalReturnScenarios[0]` 是 maintain-excess-return-forever，文中已增加 maintain 与 converge-to-cost 双情景表、fundingRoeSource、fundingRoeScenarios 区间；没有把 converge 设成默认，也不会把 terminalShare 55–65% 的 headline 单独当保守值。
5. **独立评审对“owner earnings”的质疑：** 已删掉 “earnings-power floor” 及把此诊断等同于 Buffett owner earnings 的暗示；v4 尚未有 D&A/maintenance-capex/WC/SBC 的 owner cash bridge，列入未完成。
6. **独立评审对折现率的质疑：** 全文改称“policy hurdle / 模型统一折现率”而非 cost of equity；band 的 ±2 只作参数敏感性，不声称为公司风险定价。

## 5. 证据、影响与验证

- 新增 `tests/unit/value-drivers.test.js`（7 个测试）：合成例的零增长反事实、增长差额、现价隐含增速/折现率、边界、双边 outside、全部439条 rounded 回代。全量 612 条 owner 有值都有合法诊断；非 owner 不伪造该字段。
- 本轮只新增字段：value/status/comparability/margin **0 条变化**。still valued 937 / refused 182 / comparable190 / point190 / margin187；612 owner 有值里有 439 条 `impliedDiscountRateAtPrice=solved`，173 条 `not-bracketed-in-model-domain`；338 outside 中 297 above-high /41 below-low。
- 上一轮的资金自洽字段未变、v3 仍 bea6d5d8…。评审后重建的最终 policyHash `864edbc85102c89f7de49af9cec9e0b260d7d75ccc75852c8593b6f2bad1de5f`，v4 SHA `53bf0515…`，manifest `990d71f3…`，signals `b00f3672…`，publish batch `164749d7…`。
- 最终验证：`npm run verify` exit 0——eslint、126 个测试文件 / 1,155 tests、test:real 17/17、signals:check（paused, retained39）、verify:data 全通过、pages smoke 全通过；`npm run test:e2e` exit 0——136 tests，133 passed / 3 skipped。日志见 [verify.txt](evidence/v4-value-driver-diagnostics-2026-12-25/verify.txt) 与 [e2e.txt](evidence/v4-value-driver-diagnostics-2026-12-25/e2e.txt)，结构化摘要见 [summary.json](evidence/v4-value-driver-diagnostics-2026-12-25/summary.json)。
- 二轮独立复核最终签收：**P0=0，P1=0（已关闭）**。复核者确认 above-high 推断、折现率方向、growthShare 极值读法与 1e7 上界过度声称均已修正；剩余仅已披露 P2 边界（price=0.001 的分币舍入停止）与需要谨慎理解的差额措辞。报告主体可用（本地提交 eebccd2）。
- 独立复核仍开放且未改：仍不是 Buffett owner-earnings 现金桥；ROIC/NOPAT、公司特定 cost of equity 尚未实现；本轮没有将它宣称为完整专业估值体系。

## 6. 参考链接（访问日期 2026-12-25）

1. Berkshire Hathaway, 1986 Chairman’s Letter（Owner Earnings appendix）: https://www.berkshirehathaway.com/letters/1986.html
2. Aswath Damodaran, “How much is growth worth?” (2012): https://aswathdamodaran.blogspot.com/2012/05/how-much-is-growth-worth.html
3. Aswath Damodaran, Valuation course packet（growth cap / excess returns）: https://pages.stern.nyu.edu/~adamodar/pdfiles/eqnotes/valpacket1spr22.pdf ；https://pages.stern.nyu.edu/~adamodar/pdfiles/papers/growthorigins.pdf
4. McKinsey & Company, Valuation, Chapter 4 (return and growth): http://www.mckinsey.com/ideas/books/valuation/Valuation_Ch_4.pdf
5. CFA Institute Research Foundation, “The Value of Growth” (2017): https://rpc.cfainstitute.org/sites/default/files/-/media/documents/book/rf-publication/2017/rf-v2017-n4-1-pdf.pdf
