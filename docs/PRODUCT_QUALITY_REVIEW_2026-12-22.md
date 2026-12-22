# ValueProbe 专业完成度复核 — 2026-12-22

## 参照标准

professional 投资研究工具的共识不是“只有一个便宜价”，而是**把估计、证据、边界和不确定性分开**：

- Morningstar 的 equity research 方法用 fair value estimate 配合 uncertainty rating，并要求分析师至少考虑 base / bull / bear 三种情景；其 margin of safety 会随不确定性变宽。[Morningstar equity research](https://www.morningstar.com/content/dam/marketing/apac/au/pdfs/Legal/Morningstar-Equity-Research.pdf)
- CFA Institute 的估值流程把 **sensitivity analysis**（输入变化如何影响结果）和 situational adjustments 作为从预测走向结论的必要步骤。[CFA Institute, Equity Valuation: Applications and Processes](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/equity-valuation-applications-and-processes)
- Damodaran 也强调 safety margin 不应是固定数，应反映估值的不确定性。[Damodaran, valuation slides](https://pages.stern.nyu.edu/~adamodar/pdfiles/country/val3day14.pdf)

对应到 ValueProbe：**估值数字可以只有一个中值，但不能只有一个无来源的轴标；比较资格、日期、币种、来源和不确定的边界必须处处一致。** 本轮先修那些“页面自己说的和数字不一致”的地方，而不是改公式。

## 复审方法与画面

- 用 Chromium 在 1440×1000 与 390×844（2×）打开首页、股票页（SHSE:601398）、LOAR、Signals、Method；用全页截图和局部元素截图放大检查。截图保存在 [evidence](evidence/v4-quality-2026-12-22/)。
- 对照上一次 UX 复审保存的必改/应改清单，逐条重查源码与渲染结果；不是只读代码。
- 还扫描了英文模式所有主要路由的可见文字（只看中文残留），并补了浏览器级回归。

## 已修的高价值问题

| 问题 | 证据 | 修复 |
| --- | --- | --- |
| Paused Signals 标题仍说 2026-12-21 工件，页头却显示 2026-12-22 | [修复前截图](evidence/v4-quality-2026-12-22/before/signals-desktop-2026-12-22.png) | `signals_lead_paused` / `signals_reference_note` 使用 `{date}`，由 `lastQualified.generatedAt` 填充；日期不再硬编码 |
| LOAR 的 2023 EPS −22,620.18 把整张图压成一条线，也被当作普通年度 EPS | [修复后图](evidence/v4-quality-2026-12-22/after/loar-earnings-chart.png) | 确认它是 IPO 前 **net loss per common unit** 而不是 common-share EPS：从普通股每股序列中排除 2023 并保留 2024–25，normalized base 0.24→0.495，值 3.03→6.26（仍 non-comparable；新增 BASE_HISTORY_SHORT） |
| 显示货币切到 USD 后，图表标题仍写 CNY、数值仍为原币 | [修复后](evidence/v4-quality-2026-12-22/after/icbc-usd-charts.png) | 桥图、年度 EPS/现金图、轴刻度、数值表、aria-label 都走 `useMoney`，带 `≈`；图表区域加一次折算说明 |
| 手机 Signals 卡片没有页头的排序控件 | [修复后](evidence/v4-quality-2026-12-22/after/signals-mobile-sort.png) | 卡片区新增可访问的 select + 方向切换，字段与桌面表一致 |
| 英文首页/搜索/未找到页的示例仍为中文 | [English mobile](evidence/v4-quality-2026-12-22/after/home-mobile-en.png) | 示例名改走 i18n；空查询、搜索候选和 404 示例均本地化 |
| 英文页出现 `：`、`、`、全角括号，以及中文的首页 aria-label | 只读扫描与新增 e2e | 新增 locale-aware `labelSeparator` / 括号 helper；`officialReason` 用 `listSeparator`；品牌 aria-label 本地化 |
| 英文手机原币选择器出现 “Nat…” | [English mobile](evidence/v4-quality-2026-12-22/after/home-mobile-en.png) | 手机端宽度 64→86px，保留 44px 触控高度 |
| 旧 ECharts 图表链已完全无引用，却还拖着一个大依赖 | 全文 grep / `npm uninstall echarts` | 删除 `FinancialChart.vue`、`LazyFinancialChart.vue`、`DateSelector.vue`、`lib/ranges.js` 及其测试；移除 echarts 依赖 |

## 验证

- 新 e2e 断言覆盖：信号动态日期、390px 卡片排序（含可访问名称和升降序）、USD 图表标签/数值表/aria、英文示例与标点、LOAR 图仅 2024–25。
- `npm run verify`（lint → 单元 → real → signals:check → data gate → smoke）与 `npm run test:e2e` 通过；具体数字见 `progress.md`。
- 没有改估值阈值或 V4.4 信号规则；公共覆盖仍 898 valued / 221 refused。

## 剩余事项

- LOAR 的正确处理是“口径不可比要排除”，不是把 −22,620 强行除以某个倍率；同类的 IPO/双类别每单位口径还需逐家检查。
- 43 条 UNIT_UNRECONCILED 的审计已保存；本轮未把猜测的 ADS 比例写进 verified 列表。
- 深色模式的 axe、键盘完整路径和 320px 断点由现有 e2e 套件回归；本轮主观判断主要基于浅色截图。
