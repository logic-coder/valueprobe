# 上游油气样本与数据可用性盘点（2026-12-29）

状态：**诊断性盘点，不是验证，不改模型或信号。** 目的是为可能的跨周期油气现金流研究确定候选样本和首报数据边界；本轮不启动 E&P 估值，不恢复自动筛选。

## 1. 候选样本

当前 v4 工件（`public/data/intrinsic/v4.json`，generatedAt 2026-12-24）与 `scripts/watchlist.json` 中可识别的油气上游/综合公司共 17 家，全部在 v4 中：

- 用户建议的首批勘探生产商（E&P）**全部为 `ok`**：EOG、DVN、COP、FANG、OXY。
- 其余：CVX、VLO、MPC、PSX、EQNR、PR、OVV、APA、RRC、AR、SM、MTDR。
- **PSX 为 `refused`**（CAPPED_GROWTH、MODEL_CAVEAT），不是干净候选；首批不应纳入。
- 多数为 `owner` 模型；部分带 CASH_UNAVAILABLE（COP、FANG）、CASH_DIVERGENCE、MODEL_DISAGREEMENT（OXY、PR、SM、MTDR、AR）、FUNDING_ROE_LEVEL_ONLY（MPC、OXY、APA、AR）。这些是现有财务报表口径的状态，不是油气运营口径。

## 2. 当前快照里有什么、缺什么

五家软件对账用的同一类快照（`public/data/<EXCHANGE>-<TICKER>.json`）的 `financials.annual` 与 `history` 字段只有：每股收益、每股营收/营业利润/EBITDA、每股自由现金流、每股 D&A、每股 SBC、每股股利、每股账面、净利润、营业利润、每股经营现金流、每股 capex。

| 研究所需 | 当前快照是否具备 | 说明 |
| --- | --- | --- |
| 产量（production volumes） | **否** | 快照无产量字段；需新数据源（SEC XBRL 部分储量/生产标签或公司补充披露）。 |
| 实现售价（realized price） | **否** | 快照无分品种实现价；通常在 10-K 补充披露/MD&A，标准化程度低。 |
| 套保（hedging） | **否** | 快照无套保头寸/损益字段；需衍生品附注。 |
| 维持产量所需资本开支（maintenance capex） | **否（未单独识别）** | 快照只有总 capex/股；现有 `ownerCashCapexEnvelope` 用总 capex，未拆分维持性 vs 增长性。需 D&A 或储量基础分析近似。 |
| 总 capex、OCF、earnings、FCF | 是 | 现有财务报表口径已具备；edgar-xbrl 对油气单独使用 `PaymentsToAcquireOilAndGasPropertyAndEquipment` 并排除其他 capex 概念。 |

## 3. 仓库内已有但与本盘点边界相关的材料

- `scripts/research/v4-evidence/proved-reserve-runoff-2013-2015.json`：2013–2015 已消费的历史储量/runoff 研究，含证实储量未来现金流、生产成本、开发成本、PV-10 等 SEC XBRL 标签。说明仓库有油气 XBRL 标签知识，但样本旧且已被 v4 研究消费，不能当新鲜样本。
- `scripts/research/v4-fsds-intake.py`、`src/data/providers/edgar-xbrl.js`：油气 capex 概念分离逻辑已存在。
- `docs/` 内无油气专门报告。

## 4. 结论与下一步

1. **当前模型是财务报表口径，不是油气运营口径。** 现有 v4 对 E&P 用通用 owner/earnings 路径，跨周期现金流研究需要的产量、实现售价、套保、维持性资本开支在现有快照中均不可得。
2. **要做跨周期油气现金流对照，需先做新的运营数据采购**：至少覆盖候选 E&P 的逐年产量、分品种实现售价、套保损益与维持性资本开支，并锁定首报 accession 与口径。这是数据工程，不是改估值公式。
3. **本轮停在盘点**：不选定最终样本、不注册协议、不读取未来结果。若继续，先与用户确认首批 E&P（建议 EOG、DVN、COP、FANG、OXY）与数据采购范围，再冻结入场输入。
4. 与软件线一致：长期回报收敛、十年公允价精度和恢复自动筛选仍需各自独立证据；本盘点不替代它们。
