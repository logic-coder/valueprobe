# Global residual-income：现金与 data-lineage 缺口（2026-12-26）

状态：**只读可行性审计**。它检查新 global residual-income 预注册所用的 95 行 snapshot 是否携带 outcome 需要的现金字段；不改门槛、不改协议、不读 outcome。结果说明**当前 snapshot 的现金字段无法支持这么宽的金融样本**；必须补数据源或把结论停在 exploratory。

## 数字

| 字段/人群 | 有至少一年值 |
| --- | ---: |
| 全95行：operating_cash_flow_per_share | 71 |
| 全95行：capex_per_share | 37 |
| 全95行：free_cash_flow_per_share | 35 |
| 全95行：dividends_per_share | 0 |
| 全95行：book_value_per_share | 95 |
| 30候选信号：OCF | **9**（仅 US） |
| 30候选信号：capex | **0** |
| 30候选信号：free cash flow | **0** |
| 30候选信号：book | 30 |

按交易所：HKSE 10行/8信号、SHSE 13行/12信号、SZSE 1行/1信号的 OCF 覆盖均为 **0**；NASDAQ 2个候选信号、NYSE 7个候选信号有 OCF，但 capex 和 FCF 仍为0。US residual 的 71行中有37行有 capex /35行有 FCF，但其中恰好不包括候选信号的30行中的任何一行。

## 含义

1. 预注册协议的 outcome 是十年 `CFO − capex` annually per fixed entry share（first-as-filed），并需可归属到入场股的 cash lineage。当前 snapshot：**30/30 候选信号没有 capex 或 FCF，21/30 连 OCF 都没有**；全部95行的 dividends 也是0。因此不能从现有 snapshot 生成本注册的十年 outcome；如果把缺值当0会伪造 FCF，绝不能这么做。
2. 这不是新的 gate 失败：pre-read 已通过，但 outcome construction 的实际数据缺口未被解决。先前的历史金融样本 47家中只有9 resolved/38 unresolved (主要 INPUT_MISSING/DATA_LINEAGE_MISSING) 与此一致；那只是旧样本背景，不是本轮结果。
3. 缺失的不只是 `capex` 字段；HK/A 的整个 OCF 序列也没进入 snapshot。因此下一步应新增/接入可追溯的 financial cash-flow 数据源（年度 as-filed CFO、capex、股数），然后在未读 outcome 前更新 snapshot/lineage 并重新审计；不能靠把缺失当0、用 EPS 代替现金流或删掉门禁。
4. 在该数据补齐前，新 registration 仍只是 outcome-unseen、exploratory；`confirmatory=false`，不构成 validated claim。

## 数据源探测（仍非补齐）

使用本机已装 `akshare 1.17.31`（仅探测、未写入 snapshot）确认：

- A 股 `stock_cash_flow_sheet_by_report_em(symbol='SH600036')` 有 `REPORT_TYPE='年报'`，并返回 `NETCASH_OPERATE`、`CONSTRUCT_LONG_ASSET`。例：FY2025 `NETCASH_OPERATE=451,457,000,000`、`CONSTRUCT_LONG_ASSET=28,141,000,000`（原始合并报表金额，读取时仍须确认币种、股数与 as-filed 期限）。
- HK `stock_financial_hk_report_em(stock='00939',symbol='现金流量表',indicator='年度')` 有年度 `经营业务现金净额`、`购建固定资产`。例：FY2025 `经营业务现金净额=2,101,242,000,000`、`购建固定资产=-23,564,000,000`（保留原符号；是否为 capex 及每股换算仍待核）。

这说明原始报表数据源存在，不能把上一节「snapshot 缺字段」误解成“完全无来源”；但到本轮为止**还未**证明 24 家非 US 均有 10 年一致、可比、可归属的 OCF/capex、股数序列，也还没有更新 snapshot 或用它生成 outcome。若要继续：写专用加载器/缓存，逐期保留 filing/form/日期/币种/单位与原始字段，按股数换每股且独立抽样复核；在未读 outcome 前单独冻结，不覆盖已注册 protocol 的口径。

## 文件

- 生成器：`scripts/research/v4-residual-income-cash-gap.mjs`
- 摘要：`docs/evidence/v4-residual-income-cash-gap-2026-12-26.json`
- 预注册 ledger：`scripts/research/v4-residual-income-global-prospective-ledger-2026-12-26.json`
- 相关协议：`scripts/research/v4-residual-income-global-prospective-protocol-2026-12-26.json`

复跑：`npm run research:v4:residual-income-cash-gap:check`；`npx vitest run tests/unit/v4-residual-income-cash-gap.test.js`。
