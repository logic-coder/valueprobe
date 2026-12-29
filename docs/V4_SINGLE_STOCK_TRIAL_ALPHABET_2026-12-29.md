# 个股试用记录 · Alphabet（GOOGL，2026-12-29）

状态：**真实使用观察（首例），不是验证；不改公开估值、policy 或信号。** 自动筛选暂停，公开主张维持 `research-preview`。

## 1. 我的问题和原判断

- 用户的疑问：**「感觉有些过于低估」**——怀疑 ValueProbe 对 Alphabet 的估值（中点 $149.52）偏低。只给了疑问，未给明确原判断。
- 使用时的产品状态（v4 工件 generatedAt 2026-12-24；报价日 2026-12-18；TTM 截至 2026-09-30）：status `ok`；value **$149.52**；band **$105.55–218.66**（extendedBand 105.55–230.49）；price **$282.49**（GOOGL）；comparability **scenario**、`pointEstimateAllowed=false`；路径 `owner-funding-consistent`；8 条 warnings（CAPPED_GROWTH、NORMALIZED_EPS、TTM_NONOPERATING、CASH_PERIOD_LAG、BASE_QUALITY_REDUCED、PAYOUT_DERIVED、BASE_TREND_ADJUSTED、FUNDING_ROE_LEVEL_ONLY）。

## 2. 关键证据

### 2.1 先查基数：TTM 19.15 不是经营盈利

- ValueProbe 的输入：`base` **8.338**；`epsLatest`（TTM）**19.15**；`latestFyEps`（FY2025）**10.81**；`epsNormalized` **7.009**。基数由官方加权 7.009 与 5 年 EPS 对数拟合 9.667 各取一半得到；7.009 的加权里 2021、2025 因 `equity_securities_fv_ni_gain_loss` 达到经营利润 10% 门槛被标 nonoperating、权重 0.25。
- **Alphabet 10-Q**（2026-09-30，提交 2026-10-29，`0001652044-26-000084`）：2026 前九个月 Other income (expense), net 为 **+$127.478B**（2025 同期 $26.604B）。管理层原文：OI&E 同比增加 $100.9B，**「primarily related to net unrealized gains on our nonmarketable equity securities largely from a private company, and SpaceX prior to its initial public offering」**。这是未实现、非经营的公允价值收益；同季 Q3 2026 OI&E 为 $-8.221B。
- **Alphabet 10-K**（FY2025，提交 2026-02-05，`0001652044-26-000018`）：收入 $402.8B（+15%）；经营利润 $129.039B；**OI&E $29.787B**；税前 $158.826B；税 $26.656B（有效税率 16.78%）；净利 $132.170B；**摊薄 EPS $10.81**；现金流量表「Loss (gain) on debt and equity securities, net」为 **$-24.620B**（收益）。
- **核对结论**：FY2025 的 $10.81 里约 **$2.03/股** 来自 OI&E（税后 $24.79B）；剔除 OI&E 后约 **$8.78/股**，与 ValueProbe 的基数 8.338 同一量级。TTM EPS 19.15 若当基数会得 343.40（高于市价），这正是「过于低估」感的来源，但原始披露不支持把它当可持续盈利。**基数 8.338 不是被压低的主因。**

### 2.2 真正可能把价值推上去的两个输入：增长上限与折现率

- **增长**：起点 15% **已经是政策上限**（`MAX_UNDERWRITTEN_GROWTH=15`；警告 CAPPED_GROWTH）；模型读到的历史为 10 年 25.57%、5 年 29.83%。近期经营增长确实强：2026 前九个月收入 $357.269B（**+23.6%**）、经营利润 $121.042B（**+30.0%**）。但用 25.57% 增长得 209.72；到 funding ROE 26.70% 也仅 217.47——**仍都低于 $282.49**。
- **折现率**：政策 10.98%（= 无风险 4.98% + 6% ERP，下限 10%）。模型自带 CAPM 诊断：观察 β 0.4917（SE 0.4506、R² 0.0201）→ Blume 0.6594，股权成本 **8.94%**；用 8.94% 得 220.79，**仍低于市价**。工件给出的市价隐含折现率为 **7.9452%**（此时正好 282.49），低于其自身 CAPM 约 1pp。

### 2.3 翻转条件（同一引擎 `fundingConsistentOwnerEarnings`，其余输入不变）

| 情景 | 价值 | 与市价 282.49 比 |
| --- | ---: | ---: |
| 现状（base 8.338、g 15、r 10.98） | 149.52 | −47% |
| base → FY2025 报告 EPS 10.81 | 193.84 | −31% |
| base → 约等于 TTM 经营利润的 10.48 | ≈187.9 | −33% |
| g → 10 年历史 25.57 | 209.72 | −26% |
| r → CAPM 8.94 | 220.79 | −22% |
| base 10.81 + g 25.57 | 271.90 | −3.7% |
| base 10.81 + g 20 + r 8.94 | 341.71 | +21% |
| base → TTM 19.15（不剔除 OI&E） | 343.40 | +22% |

- 固定 g=15、r=10.98：**base 需 $15.75** 才到市价——高于 FY2025 报告 10.81，更高于剔除 OI&E 的 8.78。
- 固定 base=8.338、g=15：**折现需 ≤7.945%** 才到市价——低于模型自身 CAPM 8.94%。
- 固定 base=8.338、r=10.98：增长在允许的自筹区间（最高 26.70%）算不出可达市价的临界值（工件 `impliedGrowthAtPrice.status = outside`、side above-high，最高边界 217.49）。

## 3. 研究动作

- **暂缓**（当前价 $282.49 高于区间上沿 $218.66，也高于 extendedBand 上沿 $230.49；且为情景值、不可点估）。
- **ValueProbe 改变了什么**：把「感觉低估」变成两个可核的假设——正常化基数要 $15.75，或折现要降到 ≤7.95%。核对披露后，TTM 的「14.8 倍市盈率」便宜感站不住：19.15 里大部分是未实现投资收益；FY2025 剔除 OI&E 后约 $8.78，与基数 8.338 同量级。
- **下一条可核实证据**：FY2026 10-K/10-Q 的**剔除 OI&E 的经营性 EPS 与增速**（当前 TTM 经营利润折算约 $10.48/股，仍低于 15.75）。只有经营性 EPS 升到约 $15–16 级别，或公司特定风险下降到值得用 ≤8% 折现，才值得重开「值得深挖」；TTM 的未实现收益不能作为依据。
- **ValueProbe 没帮上的地方**：本地 v4 工件给了隐含折现率 7.95%、8 条 warnings 与情景值标记，但没有直接给「哪个输入最关键、要到多少才翻转」的可读结果；base 需 15.75、增长在允许区间无解、CAPM 8.94 对应 220.79 等，是用引擎 `fundingConsistentOwnerEarnings` 自己算的。工件也没有显示 scenario 的具体原因（代码里是 `FUNDING_ROE_LEVEL_ONLY` 等）。

## 4. 依据与边界

- 产品数据：`public/data/intrinsic/v4.json`（GOOGL 条目，generatedAt 2026-12-24）、`public/data/NASDAQ-GOOGL.json`（as_of 2026-12-21；报价 2026-12-18）。
- 原始披露：Alphabet 10-Q（2026-09-30，0001652044-26-000084，2026-10-29）、10-K（FY2025，0001652044-26-000018，2026-02-05）；未读取 2026-12-24 之后的申报或未来结果。
- 本记录是单例真实使用观察，不是验证；不改变任何公开估值、policy 或信号；不据此调整产品。
