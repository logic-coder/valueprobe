# V4 下一步：Owner Cash Bridge（OCF 口径，2026-12-25）

状态：本地候选，未推送、未部署。内部诊断，不改 headline value；不是 Buffett owner earnings 的完整实现。

## 为什么做这一步

上一轮两组独立评审都把同一缺口列为最大 professional-content 缺口：v4 的 `owner-funding-consistent` 用的基数是 trend-adjusted `inputs.eps`（E0），不是从现金流表出发的 owner cash；对 `inputs.epsNormalized` 的独立值不作混用；`noGrowthValue` 只是 E0/r，不能假称 Buffett owner earnings。v5 之前，最少应先有一个**透明、可复核的现金流桥**，把 EPS 和可从公司拿走的现金之间的差额暴露出来。

## 公式与边界（不假装完整）

对每条 owner 有值记录，取最近三个完整财年的 annual 数据：

`ownerCash_t = operating_cash_flow_per_share_t − depreciation_amortization_per_share_t − share_based_comp_per_share_t`

`ownerCashPerShare = mean(ownerCash_t)`（最近三年）。

- OCF 已包含营运资本变动与非现金项目的加回；**不再另加 D&A、也不再单独扣一次营运资本**，避免重复计算。
- D&A 用作**维护性资本开支的代理**（沿用 v4 原有 `maintenanceCapexProxy` 口径）。这是代理，不是经核实的 maintenance capex。
- **SBC 要扣**：GAAP 每股收益已经费用化 SBC，但 OCF 把它加回；如果不从现金里再减掉，会把补偿当自由现金。
- 最近三年中即使只有一个所需字段缺失，返回 `status: incomplete`、`missingFields`、`periods`；**不以 0 代替**，不估算。没有 owner bridge 的现金转换代理（如 AVGO）字段为 null。
- 这不是完整 Buffett owner-earnings：没有直接逐项重构 D&A / 维护资本开支 / 运营资本；三年平均也不是完整周期；R&D、租赁、养老金、非经常项未单独处理。它是第一层**红旗检查**，不是新的 valuation base。

## Top 10 结果

| 公司 | 三年平均 OCF/股 | −D&A 代理 | −SBC | = Owner cash/股 | V4 earnings base E0 | Owner cash vs E0 | Owner cash yield @现价 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 苹果 | 8.32 | 0.81 | 0.85 | 6.66 | 8.16 | -18.4% | 1.97% |
| Alphabet | 10.51 | 1.30 | 1.88 | 7.33 | 8.34 | -12.1% | 2.60% |
| 英伟达 | 2.63 | 0.06 | 0.20 | 2.37 | 4.32 | -45.0% | 1.68% |
| 微软 | 19.55 | 3.19 | 1.57 | 14.79 | 16.12 | -8.2% | 3.27% |
| 亚马逊 | 10.60 | 5.21 | 2.05 | 3.34 | 5.91 | -43.5% | 1.26% |
| Meta | 35.66 | 5.80 | 6.55 | 23.30 | 23.09 | 0.9% | 3.27% |
| 特斯拉 | 4.08 | 1.19 | 0.63 | 2.27 | 2.02 | 12.0% | 0.58% |
| 沃尔玛 | 4.70 | 1.61 | 0.35 | 2.74 | 2.59 | 5.8% | 2.25% |
| 美光 | 33.88 | 7.57 | 0.93 | 25.39 | 26.75 | -5.1% | 3.15% |
| 博通 | — | — | — | — | — | — | cash proxy，无 owner bridge |

（AVGO 是 `cash-conversion-proxy`，不是 owner-funding-consistent，无 bridge；不得用 ROE 公式硬造。）

读法：苹果 V4 earnings base E0 8.16，三年平均 owner cash 6.66（−18.4%）；GOOGL 7.33 vs 8.34（−12.1%）；NVDA 2.37 vs 4.32（−45.0%）；AMZN 3.34 vs 5.91（−43.5%）。META、TSLA、WMT 的 owner cash 略高于 V4 earnings base，MU 低 5.1%。`ownerCashYieldAtPricePct` 只是现金回报率的静态参考，不是股息率，也不是估值判断。

## 全量覆盖与发现

- 612 条 owner-funding-consistent 有值记录中：**461 条 complete，151 条 incomplete**。incomplete 的字段缺口：operating_cash_flow_per_share 71，share_based_comp_per_share 130，depreciation_amortization_per_share 32，consecutive_fiscal_years 3，period_date_after_or_unknown_as_of 2（一条可有多个缺口）。不做 replace-zero 补齐。
- 461 条 complete 中：**278 条 owner cash 低于 V4 earnings base，182 条高于，1 条相等**；中位差 −6.5868%，最小 −10384% 与最大 +5108% 是 earnings base 接近 0 的百分比病态极值，应看金额差而不是百分比。15 条 owner cash 为负。
- 这说明 V4 earnings base 不能自动等同于 owner cash：尤其 AMZN、NVDA 的 owner cash 比 earnings base 低四成以上；这比“再给个看涨价”更像 professional 的质疑。
- 该 bridge **没有**进入 `value` / `band` / `margin`；不改 value 937、refused182、comparable190、point190、margin187。

## 验证

- 新增 `tests/unit/owner-cash-bridge.test.js` 4 tests：合成三年桥（OCF 10,11,12、D&A2、SBC1 → 7,8,9，平均8）；缺失 SBC / D&A 非法 / 少于三年 → incomplete；全量 461 complete + 151 incomplete；top10 值 pin。
- 最终验证 `npm run verify` exit 0：126 个测试文件 / 1,155 tests，test:real 17/17，signals:check（paused, retained39）、verify:data、pages smoke 全过；`npm run test:e2e` exit 0：136 tests，133 passed / 3 skipped。证据：[summary.json](evidence/v4-owner-cash-bridge-2026-12-25/summary.json)、[verify.txt](evidence/v4-owner-cash-bridge-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-owner-cash-bridge-2026-12-25/e2e.txt)。
- 最终 policyHash `dece54a88e3cd636d86d475d95d04f9019619c3efc5e28246ed607c01d6a7185`，v4 SHA `b60cffab8c321e69150cba414be4a92a972f8ad9f96a238524082c2ce622e7b6`，manifest `cf2dd1b8f54dad279f85db4302eeeab6144a30073338db6b4a8d29ca8793c3a1`，signals `9c594b263cd7292e2f2ac7af54a44e13ae7ec1105ea96177bfa5d673e748e8f7`，publish batch `b79ea1a158fb03d1bc3b67490e8f833ebfadb813c6864d0769ebdcc5a3f8c968`，v3 `bea6d5d8…`。


## 评审后的 P1 修正

- 字段 `normalizedEps` 易与 v4 的 `epsNormalized` 混淆。实际用于对比的是 V4 valuation base E0（`inputs.eps`，after trend adjustment）——已改名为 `earningsBase` / `ownerCashVsEarningsBasePct`，表头也改为 V4 earnings base E0。
- 初版：`usable` 用原始值判，缺字段却用 round4 后值判，极端 -0.00001 的 D&A 会 round 成 0 再被当合法，且空白字符串 `Number(" ")=0`。现已全部按原始值判，任何一期缺失/负值即 incomplete；补了这些测试。
- 初版只验证财年间隔，没有验证财年期末不能晚于 `asOf`。现已逐期把月末/日期与 `asOf` 比，晚于或未知 → `period_date_after_or_unknown_as_of`。EDU（annual date 2026-12 但 asOf 2026-12-21）与 UHAL 因此从 complete 变 incomplete；complete 462→461、incomplete 150→151，below/above/equal 278/182/1，中位差 −6.5868%。
- 缺失项计数：operating_cash_flow_per_share 71、share_based_comp_per_share 130、depreciation_amortization_per_share 32、consecutive_fiscal_years 3、period_date_after_or_unknown_as_of 2（可重叠）。
- 独立评审 P1 之前无 P0；上述 P1 全部修正后复审：**最终 P0=0、P1=0，可签收**。复核确认 612 条无旧 normalized 键、461 条 complete 的 earningsBase 全部等于 inputs.eps、-0.00001 D&A/SBC 及空白值实测 incomplete、612 条 asOf 均有效且调用已传参、EDU/UHAL 命中日期 flag。残余仅非阻断 P2（asOf 省略时跳过日期检查；EDU 期间标签仍是占位月），不影响本轮结论。

## 参考

- Berkshire 1986 Owner Earnings：reported earnings + D&A + other non-cash charges − average annual maintenance capex ± working capital. https://www.berkshirehathaway.com/letters/1986.html
- 该定义不包含“把 SBC 加回”的许可；本 bridge 因此从 OCF 中再扣 SBC。
