# V4 下一步：Reported-capex reinvestment envelope（2026-12-25）

状态：本地候选，已完成独立评审与复审（P0=0，P1=0）；未推送、未部署。只读内部诊断，**不改** `value` / `band` / 资格 / `marginOfSafety`，也不是新 headline。

## 为什么做这一步

上一轮的 [owner cash bridge](V4_OWNER_CASH_BRIDGE_2026-12-25.md) 用了 `OCF − D&A − SBC`，并明确说 D&A 只是**维护性资本开支的代理**。本轮把它拆成两个不同问题：

- 若按会计折旧摊销 D&A 作为维护资本开支代理：上一桥的 D&A-proxy owner cash（不是完整 owner earnings）；
- 若把**已报告的全部现金 capex** 也先扣掉再谈可分配：本轮的 reported-capex residual envelope。

这不是 Buffett owner earnings 的完成实现，也不把 capex 叫作 maintenance capex。 Buffett 1986 原文的 `(c)` 是“为维持长期竞争地位和单位销量所需资本开支的年均金额”，并明说这个数字**只能是猜的**；有些公司需要长期花得比 D&A 更多。[1] Damodaran 也把 capex 分为维持性与成长性两部分，net capex = capex − depreciation，且资本开支可能低于折旧——说明两者不是恒等关系。[2][3] 因此只把 D&A 当维护代理会漏掉高再投资；反过来把全部 capex 当维护需要则是对成长期公司的过度惩罚。

本轮新增的第二只透镜是 `inputs.ownerCashCapexEnvelope`。它回答的是：**同一三年、同一 OCF，如果把全部已报告现金资本开支和 SBC 都先扣掉，剩多少现金？** 这是 reinvestment stress lens，不是 owner earnings、不是估值基数。

## 方法与边界

- 仅挂到 `owner-funding-consistent` 有值（612 条）；并且只在上一轮 `ownerCashBridge.status = complete`（461 条）时有意义。其余 151 条为 `null`，因为前置三年 bridge 自己都不完整。
- 对 461 条，以同一 bridge 的三个财年期限为锚，要求每期 `capex_per_share` 是有限、非负数值；否则 `status: incomplete` + `missingFields: ['capex_per_share']`，**不补 0、不估算**。
- 有 41 条 bridge-complete 在至少一期缺 capex，所以 envelope 是 **420 条 complete / 41 条 incomplete**（在 461 条 bridge-complete 内；151 条则是前置 null）。
- 公式逐期：`residualCashPerShare = operatingCashFlowPerShare − capexPerShare − sbcPerShare`，然后三年算术平均（与上一桥同一组数）。OCF 已含营运资本和非现金加回：不再加 D&A、不再扣营运资本。**不把 D&A 和 capex 同时扣**；D&A 只用来算 `capexToDepreciationAmortizationRatio = 平均 capex / 平均 D&A`。
- `capex_per_share` 是 provider 按 `CAPEX_CONCEPTS` 从 EDGAR/IFRS 年报选出的已报告现金 capex：可包括 PP&E 购置、productive assets、capital improvements 及 segment/notes 里的 additions。**不能声称 clean PP&E-only 或“不含其他无形资产”**：`PaymentsToAcquireProductiveAssets` 的官方 XBRL 定义明确包括 software 与其他 intangible assets。[4] 该字段也没有另加 R&D 资本化、并购现金、租赁或养老金；这些边界同样不完整。
- `capexExcessOverDepreciationAmortizationPerShare = avg capex − avg D&A`。正数表示总 capex 高于 D&A 代理；负数时 residual 反而可以高于上一桥 owner cash（不是“上界/下界”保证）。
- 评估时保留：每期明细、三年平均 OCF/capex/D&A/SBC/residual、latest residual、earningsBase、`residualCashVsEarningsBasePct`、`residualCashYieldAtPricePct`。没有进入 `value`、`band`、资格或 margin。

### 覆盖范围是强选择，不是全市场

- **420 条 complete 全部是美国上市：NASDAQ 157 + NYSE 263；HKSE/SHSE/SZSE 为 0。** 612 条 owner 路径中 69 条非美（HKSE34/SHSE22/SZSE13）**全部为 null**；151 条前置 null = 这 69 条 + 82 条美国。
- 覆盖率：420/937 valued = **44.82%**；420/612 owner = **68.63%**；420/461 bridge-complete = **91.11%**；反过来说 41/461 = 8.89% 有 capex 缺失。
- 排除组更小：complete / incomplete-capex / prerequisite-null 的中位 E0 为 **4.4189 / 3.4624 / 2.6507**，中位现价 **123.10 / 73.14 / 50.11**（都是市值/规模代理，不是行业分类）。41 条缺 capex 全是美股，名单偏 REIT/E&P/公用事业等口径特殊的资本密集型公司（PSA、PLD、EOG、COP、NEE 等；未做系统行业分类）。
- 所以下面 1.2044、70% below 等数字是一个**美国、规模偏大、capex 可得的非随机子集**的描述；不能外推成全部 owner 路径、全部 valued 或全市场。

## 结果

420 条 complete 的 `residualCashPerShare`：

- 对 V4 earnings base E0：**294 条 below、126 条 above、0 equal，45 条 residual 为负**。
- 同一 420 条用上一桥 D&A 代理时是 256 below / 164 above：转成 **73 条 above→below、35 条 below→above**（净 38 条向下）；不是一面倒的“全都变差”。
- `capexToDepreciationAmortizationRatio`：中位约 **1.20**（线性插值中位 1.20435，n=420；IQR 0.8418–1.7268）。268 条 >1、75 条 >2；最高 23.16（NYSE:VG，capex 是 D&A 的 23 倍，典型高再投资/早年烧钱）。样本选择见上，不要把四位小数当作总体估计。
- residual 对 E0 的中位差 **−18.56%**；同一批上一桥 owner cash 对 E0 的中位差是 **−7.02%**。

Top 10（所有有 capex 的 9 只都 complete；AVGO 走 cash-conversion-proxy、无 owner bridge；不硬造）：

| 公司 | D&A 代理 owner-cash/股 $ | 三年平均 capex/股 $ | capex/D&A | reported-capex residual/股 $ | 对 E0 |
|---|---:|---:|---:|---:|---:|
| 苹果 | 6.6582 | 0.6916 | 0.8524 | 6.7781 | −16.93% |
| Alphabet | 7.3328 | 4.7444 | 3.6521 | 3.8876 | −53.37% |
| 英伟达 | 2.3735 | 0.1400 | 2.2581 | 2.2955 | −46.83% |
| 微软 | 14.7891 | 10.0531 | 3.1467 | 7.9308 | −50.79% |
| 亚马逊 | 3.3380 | 8.3141 | 1.5952 | 0.2358 | −96.01% |
| Meta | 23.3022 | 17.2049 | 2.9642 | 11.9016 | −48.46% |
| 特斯拉 | 2.2663 | 2.7376 | 2.3077 | 0.7150 | −64.66% |
| 沃尔玛 | 2.7366 | 2.9352 | 1.8202 | 1.4140 | −45.31% |
| 美光 | 25.3901 | 16.1552 | 2.1353 | 16.8006 | −37.18% |
| 博通 | — | — | — | — | — |

读法：**不是“苹果以外全都变坏”**。AAPL 的 capex/D&A=0.85，所以总 capex 口径反而比 D&A 代理多 $0.12/股 的 residual（6.78 vs 6.66）；它的 E0 8.16 仍高于两个数。GOOGL 7.33→3.89、MSFT 14.79→7.93、AMZN 3.34→0.24、META 23.30→11.90、MU 25.39→16.80：这些高 capex 期，**“D&A=维护” 很可能借入了未来增长**。同一 420 条中，低于 E0 的比例从 256/420=61.0% 升到 294/420=70.0%。反过来 35 条在 capex < D&A 时从 below 转 above，说明这不是 bound。

Top 10 的 E0 都高于 reported-capex residual（AAPL 也是）；这不提供价格判断。AVGO 仍是 cash-conversion-proxy，`ownerCashCapexEnvelope: null`。

## 自审

- 实际 41 条 incomplete **全部是 `capex_per_share` 为 null**（34 条三期全 null、4 条两期、3 条一期，共 113 个 null 期）；没有本批的负数/空串/非有限值。代码仍防御性拒绝这些值；测试里的 blank/negative/Infinity 是合成反例。全部 41 条都只缺 `capex_per_share`，缺失不按 0 补。
- **没有把 D&A 和 capex 同时扣**；residual 公式只用 OCF、capex、SBC。`capexExcessOverDepreciationAmortizationPerShare` 只作比率把两者的差说清楚。
- 逐条 identity：`avg OCF − avg capex − avg SBC = avg residual`，420 条全部 |误差|<0.0002。
- 自审时发现旧字段 `reductionFromMaintenanceProxyPerShare` 与 `capexExcess...` 因四舍五入差 0.0001，已删掉重复字段，避免两份“差”看起来不一致。
- 上一桥 D&A owner cash 及所有原有字段、所有 headline 未改。
- 新增 [tests/unit/owner-cash-capex-envelope.test.js](../../tests/unit/owner-cash-capex-envelope.test.js)：4 tests——合成三年 residual 逐期验证、missing/blank/negative/Infinity、bridge incomplete 前置 null、420/41/151 覆盖、294/126/45/268/75 计数与 top10 pin。

## 独立评审与修订

全新独立评审（`capex-critic`）复算后：**P0=0，P1=3**，三个 P1 均已修复并复审关闭：

- **P1-1 pinned 账本/测试过期**：新增字段改变 v4 bytes、batch 与 policyHash，第一次全量测试有 4 个旧 hash pin 红。重建后补跑 root-cause/evidence-gap ledger、unit-audit hash 和 pin；最终 `npm run verify` 绿。
- **P1-2 没有披露 420 全是美国上市的选择偏差**：新增上面的覆盖范围小节、`summary.coverage` 与测试（420=NASDAQ157+NYSE263; 非美 owner 全 null; 420/937 44.82%、420/612 68.63%、420/461 91.11%；排除组 med E0/price 等）。420 不是随机样本，不能外推到全部 owner 或全市场。
- **P1-3 capex 口径说错**：实际 `PaymentsToAcquireProductiveAssets` 的 XBRL 定义包含 software and other intangible assets，其他概念还包括 segment/note additions。已删去“不含其他无形资产”的断言，并新增 SEC XBRL 参考 [4]；不把字段说成 clean PP&E-only。

首轮 P2 也处理了：41 条缺 capex **实际全为 null**（34 条三期 +4 条两期 +3 条一期 = 113 个 null 期），代码防御性拒绝 blank/负数/非有限值，但本批没有这些；测试新增 73/35 的 above↔below 转移、AAPL residual 高于上桥、NVDA 2.2955、US-only 与 headline counts；ratio 以约 1.20（插值中位 1.20435、n=420、IQR 0.8418–1.7268）报告；表头改称 D&A 代理 owner-cash。

复审：**P0=0、P1=0，可签收**。仍在的只是非阻断 P2（例如测试锁定 35 below→above 但没额外断言全部 35 条同时 capex<D&A；headline 是计数锁定而非和 HEAD 的逐字段 diff——该逐字段 diff 已由我们另行验证“仅加新字段”）。不影响数据与口径。

## 最终工件与验证

- `policyHash` = `dece54a88e3cd636d86d475d95d04f9019619c3efc5e28246ed607c01d6a7185`；`v4.json` SHA-256 `b60cffab8c321e69150cba414be4a92a972f8ad9f96a238524082c2ce622e7b6`；manifest `cf2dd1b8f54dad279f85db4302eeeab6144a30073338db6b4a8d29ca8793c3a1`；signals `9c594b263cd7292e2f2ac7af54a44e13ae7ec1105ea96177bfa5d673e748e8f7`；publish batch `b79ea1a158fb03d1bc3b67490e8f833ebfadb813c6864d0769ebdcc5a3f8c968`；v3 `bea6d5d8…`。
- `npm run verify` exit 0：**128 测试文件 / 1165 tests**，test:real 17/17，signals:check paused retained39，verify:data 与 pages smoke 全过。第二次完整 `npm run test:e2e` exit 0：**136 tests，133 passed / 3 skipped**。
- 解释：第一次全量 e2e 在并行高负载下出现 2 个等待超时/flake（axe compare 在 async 数据加载前检到初始空态的 link-in-text-block；D6b 的等待超时）。D6b 单独重跑通过；随后完整 e2e 通过。这里公开记录，不把它当作已消失的确定性缺陷。
- 可复跑：`npx vite-node --script scripts/research/v4-owner-cash-capex-summary.mjs --check`；另外 `v4-cost-of-equity-beta.mjs --check`、`...-robustness.mjs --check`、`...-cost-of-equity-summary.mjs --check` 仍全过。证据：[summary.json](evidence/v4-capex-envelope-2026-12-25/summary.json)、[verify.txt](evidence/v4-capex-envelope-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-capex-envelope-2026-12-25/e2e.txt)、[checks.txt](evidence/v4-capex-envelope-2026-12-25/checks.txt)。

## 仍未解决

维护性 capex 仍没有独立数据；D&A 代理和总 capex 只是一对透镜。没有逐项营运资本、R&D 资本化、租赁、养老金、非经常项、并购与周期均值；这不是完整 Buffett owner earnings，也不是公司特定 reinvestment 或 ROIC/NOPAT 模型。这些限制在报告里保留。

## 参考

1. Berkshire Hathaway 1986 Chairman’s Letter（Owner Earnings appendix）: https://www.berkshirehathaway.com/letters/1986.html
2. Aswath Damodaran, *Investment Valuation* instruction manual（capex: growth vs maintenance）: https://pages.stern.nyu.edu/~adamodar/pdfiles/acf4E/instrmanual.pdf
3. Aswath Damodaran, DCF valuation notes（net capex = capex − depreciation；capex may be below depreciation）: https://pages.stern.nyu.edu/adamodar/pdfiles/eqnotes/valenhdcf.pdf
4. SEC XBRL definition display for `us-gaap:PaymentsToAcquireProductiveAssets`（“property, plant and equipment (capital expenditures), software, and other intangible assets”）: https://www.sec.gov/Archives/edgar/data/1385867/000156459020028639/R7.htm
