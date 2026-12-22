# V4.44 年度 EPS 证据恢复 — 2026-12-22

> 承接 [231 refused 第一性原理基线](V4_REFUSAL_FIRST_PRINCIPLES_2026-12-22.md) 的第 2 步：先补“真正缺年度 EPS”的提取，不调阈值。公开覆盖 **888→898 valued / 231→221 refused**；`pointEstimateAllowed` 638→644；信号仍 paused，保留的 85 行未变。

## 改了什么

- `src/data/providers/edgar-xbrl.js`：把**有实际申报证据的持续经营每股收益标签**（`IncomeLossFromContinuingOperationsPer…Share`、IFRS `…EarningsLossPerShareFromContinuingOperations`）作为标准 `EarningsPerShare*` 的受控后备。只有标准序列缺失，或标准序列较旧且没有更新的 trailing 10-Q 时才采用；不会用利润/股本去算 EPS。
- `scripts/lib/sec-filing-fallback.mjs`：修复普通发行人 `Common stock` 标题后的 EPS 行被当成 unknown member 而漏掉的问题；接受 “Statements of Operations” 和裸 “Basic/Diluted” 行标签；`mergeFilingEps` 把 10-K 报表中按年申报的 EPS **按财年合并**到已有 companyfacts 行，保留原有净利、经营利润、质量标记、现金和费用证据，并重算 EPS 增速与 TTM。
- `scripts/snapshot.mjs`：只在 companyfacts 未给出任何年度 EPS 时调用 10-K 报表后备，先把 EPS 与已有质量证据合并；普通路径不改变。

没有改：任何折现率、增长率、盈利基数权重、现金核对阈值、可比性门槛或 signal rule。

## 从 11 个缺 EPS 到 3 个

- 原 11 个 `NO_EPS` 中 **8 个恢复年度 EPS**：`NASDAQ:ABNB`、`NYSE:HSY`、`NYSE:KKR`、`NYSE:MGY`、`NYSE:PJT`、`NYSE:RYAN`、`NYSE:TS`、`NYSE:UHAL`。
- 其中 **6 个变为 valued**：ABNB、HSY、KKR、MGY、TS、UHAL；RYAN 与 PJT 恢复 EPS 后进入 `CASH_UNRECONCILED`，仍未出值。
- 仍没有年度 EPS 的 3 个：`NASDAQ:WMG`、`NYSE:BEPC`、`NYSE:MPLX`。WMG 的 EPS 已能从 Class A 10-K 读出，但重取时 share-basis 核对未过（latest-annual weighted average 只有报价隐含股数约 0.49 倍），因此未安装；BEPC 与 MPLX 需要专门的 20-F / MLP 每单位披露解析。
- 按修复前 blockers：NO_EPS 11→3，NON_POSITIVE_EPS 68→67，NO_GROWTH 125→116，CASH_UNRECONCILED 45→44；UNIT_UNRECONCILED 仍 43，其他两类不变。`NO_GROWTH` 116 全部与其他原因并存。

## 覆盖与重新定价

- 恢复后有 **10 个新 valued**：`NASDAQ:ABNB`、`NYSE:HAL`、`NYSE:HSY`、`NYSE:HXL`、`NYSE:KKR`、`NYSE:MGY`、`NYSE:OSK`、`NYSE:STAG`、`NYSE:TS`、`NYSE:UHAL`。
- 其中 **5 个新增可点估**：HAL、HSY、HXL、OSK、STAG；FCX 从 scenario 变 comparable，`pointEstimateAllowed` 总数 638→644（没有已可点估的变成不可点估）。
- **9 个原有 valued 的数值变化**：CHDN 69.7→66、EXC 23.18→32.01、MNST 22.53→14.79、REG 4.27→3.99、VRSN 136.53→179.4、FCX 8.83→12.15、KIM 4.27→6.33、WPC 11.52→21.55、LOAR 3.03→6.26（另见下方）。其余 3 个已 valued 只有 TTM/年度 EPS 输入或披露变化，头条不变（PDD、CX、PBR）。AMX、IX 仍在 UNIT 状态。
- 这一次共刷新 25 个快照/条目（20 个由持续经营 EPS 后备触发，5 个由 10-K 报表后备触发）；没有重新估值其他 1094 条。两个候选未安装：`NASDAQ:ORKA`（latest filing is older than the saved filing）和 `NYSE:EDU`（share basis needs verification (latest-dei-cover)），保持原快照。
- 之后结果仍受 v4 原有 warnings 约束（例如新 valued 的 SHORT_HISTORY、STALE_DATA、REGIME_UNCERTAIN 等）；“valued”不等于可点估。信号仍 paused，当前 0 / retained 85，`lastQualified.rows` 逐行未变；因为 valued/v3Positive summary 改为 898/224，文件哈希变了。

## 证据位置与验证

- 变更记录：[v4-v44-eps-recovery-2026-12-22.json](../scripts/research/v4-v44-eps-recovery-2026-12-22.json)；根因账本和探针已按 898/221 重算：[v4-refused-root-cause-2026-12-22.json](../scripts/research/v4-refused-root-cause-2026-12-22.json)。
- [DEVIATIONS.md](DEVIATIONS.md) D72；代码：`src/data/providers/edgar-xbrl.js`、`scripts/lib/sec-filing-fallback.mjs`、`scripts/snapshot.mjs`；测试：`tests/unit/sec-filing-fallback.test.js`、`tests/unit/refusal-semantics.test.js`、`tests/unit/v4-refused-root-cause.test.js`、`tests/unit/signal-policy.test.js`、`tests/unit/v44-spy2011-one-shot.test.js`。
- 所有更新都来自 SEC companyfacts 的申报标签或 SEC 10-K 的已申报每股收益；没有用净利润/股本猜 EPS，没有更改 v4 公式。下一步是补剩余 3 个 EPS（WMG 的股数口径、BEPC 的 20-F、MPLX 的每单位披露），以及 43 个 share-basis 未核验。

### 同日补记：LOAR 的 2023 common-unit EPS 不是普通股 EPS

`NYSE:LOAR` 2023 年的 `eps_without_nri=-22620.18` 是 IPO 前 **net loss per common unit**（申报的加权 average common units 只有 204），与 2024/2025 的 common-share EPS 0.24/0.75 不同口径；把它硬混入会把图表压成一条线，也让 normalised base 只能 median-fallback 到 0.24。现将该年 EPS 置空（同时删掉 history 的 2023 点），保留其它年度指标；归一化基础只用 2024–2025 的 0.495，值 3.03→6.26，仍为 `non-comparable`，新增 `BASE_HISTORY_SHORT`。这也纠正了“2023 不是量纲错误、而是呈报单位不同”的旧判断。
