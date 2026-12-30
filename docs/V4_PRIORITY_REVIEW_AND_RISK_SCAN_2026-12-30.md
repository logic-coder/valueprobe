# V4 优先队列复核与全量语义风险扫描（2026-12-30）

状态：**本批为本地续作，未推送、未部署。** 公开主张仍为 `research-preview`，自动筛选保持暂停（当前 0 条）。模型代码、阈值与政策哈希未改；本批在首轮五条隔离之上，优先队列复核新增撤下 ELV、VICI、ELS 三条，当前公开批次为 **929 有值 / 190 拒估 / 8 条 `KNOWN_FACT_ISSUE_WITHHELD`**。

执行依据：[专业估值工具改进实施方案](VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md) §3.2–§4.3 与 §11 首轮交办的后半段。首轮记录见 [V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md](V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md)。

## 1. 范围、输入与方法

- **优先队列**：基线 58 条正边际（按冻结批次 `c99f1480…`）加 UBSI、IBKR，共 60 条；其中 42 条属于暂停前的 `lastQualified` 参考表。
- **全量扫描**：1,119 条全部进入；美国上市 1,018 条，非美国 101 条。SEC 主体索引覆盖 1,016 条美国条目（1,015 个 CIK、1,014 条有 10-K/20-F/40-F 年度申报），另 2 条当前 SEC 代码表无映射：NASDAQ:TECH、NYSE:AES。
- **来源**：[SEC 主体/SIC 索引](../scripts/research/v4-evidence/sec-us-identity-index-2026-12-30.json)（[SEC company_tickers](https://www.sec.gov/files/company_tickers.json) + [submissions](https://data.sec.gov/submissions/CIK##########.json)，2026-12-30 抓取）；发行主体业务判断使用最新 10-K 原文。SIC 只作筛查和定位线索，不单独当成最终业务或模型结论。
- **输出**：[60 条优先复核台账](evidence/v4-priority-review-60-2026-12-30.json)、[1,119 条主体/路由/权益风险扫描](evidence/v4-semantic-risk-scan-1119-2026-12-30.json)、[问题登记（8 条）](evidence/known-fact-issue-register-2026-12-30-priority-review.json) 与[第二批差异](evidence/publication-withholding-diff-2026-12-30-priority-review.json)。可复算脚本：[v4-semantic-risk-scan.mjs](../scripts/research/v4-semantic-risk-scan.mjs)，检查命令 `npm run research:v4:semantic-scan:check`。

## 2. 优先队列的新发现与撤下

| 证券 | SEC 业务/模型证据 | 基线路由与金额 | 本批处理 |
| --- | --- | --- | --- |
| NYSE:ELV | [2025 10-K](https://www.sec.gov/Archives/edgar/data/1156039/000115603926000013/elv-20251231.htm)（2026-02-06）：“one of the largest health insurers in the United States”，约 4,520 万医疗会员，收入来自风险保费及管理费；SIC 6324 | `owner-funding-consistent`，$390.52，边际 +0.10% | **撤下**（`ELV-ROUTE-2026-12-30`）；健康保险子类是否适用金融/剩余收益路线待确认 |
| NYSE:VICI | [2025 10-K](https://www.sec.gov/Archives/edgar/data/1705696/000170569626000034/vici-20251231.htm)（2026-02-25）：VICI is a real estate investment trust，持有 93 处体验式物业并作长期 triple-net lease；SIC 6798 | `owner-funding-consistent`，$26.37，边际 +8.04% | **撤下**（`VICI-MODEL-2026-12-30`）；REIT 行业模型与证据待补 |
| NYSE:ELS | [2025 10-K](https://www.sec.gov/Archives/edgar/data/895417/000162828026008722/els-20251231.htm)（2026-02-18）：自 1993 税年选择按 REIT 纳税，业务为持有土地并出租给房车/预制房屋客户；SIC 6798 | `owner-funding-consistent`，$30.72，边际 −107.62% | **撤下**（`ELS-MODEL-2026-12-30`）；同上 |

这三条的共同点不是“财务数据造假”，而是**业务/模型资格与发布条件不匹配**：ELV 是保险承保业务却被归入普通企业模型；VICI/ELS 是公开政策明确列入待定行业模型的股权 REIT，却因缺少行业证据落入了普通企业点估计。按方案 §3.2 的“事实已核实、模型证据有限”和 §3.3 的“未决先安全保留”，本批先撤下旧金额与默认试算，等待 B1 行业证据及独立复核。现有政策下，给 REIT 加上行业证据会得到 `INDUSTRY_MODEL_PENDING`；此前 BRX/FR 已是该状态，VICI/ELS 的缺口属于覆盖遗漏。

优先队列 60 条的机器复核分类：7 条已注册撤下（首轮 5 条 + ELV/VICI；ELS 不在 60 条内），29 条为 residual-income 的权益桥待核（B2 尚未实施），24 条没有机器路由新标记。全量扫描另发现 ELS 并纳入撤下。基线 58 条正边际中新增处置的两条是 ELV、VICI；其余正边际条目没有发现尚未处置的高优先级新点估计。

## 3. 全量扫描的主要结果

| 指标 | 数值 | 说明 |
| --- | ---: | --- |
| 条目 | 1,119 | 美国 1,018 / 非美国 101 |
| SEC 主体映射 | 1,016 / 1,018 美国 | 2 条无当前 SEC 票代码映射；1,014 条有最新年度申报 |
| 金融相关 SIC 条目 | 200 | 银行信贷、券商/资管、保险承保/代理、控股投资、REIT 等 |
| 其中仍走普通企业路线 | 124 | 大部分已因其他原因拒绝/不可比；仅 3 条保留正式点估计 |
| 高风险行 | 15 | 8 条已知撤下 + 3 条原表复核保留 + 4 条主体身份待核 |
| 高风险且有点估计 | 11 | 8 条撤下 + CME（衍生品交易所）、TW（电子市场）、TPL（土地/油气特许权） |
| 高风险且正边际 | 5 | BPOP、WTFC、ELV、RJF、VICI；全部已撤下 |
| residual-income 权益桥待核 | 95（基线）/ 94（当前有值模型） | B2 尚未建立来源级权益桥；IBKR 为已知例外 |

**保留的 3 条正式点估计（原表复核，不撤下）**：

- NASDAQ:CME：[2025 10-K](https://www.sec.gov/Archives/edgar/data/1156375/000115637526000009/cme-20251231.htm) 说明其为衍生品市场/清算业务，不是银行、保险或券商自营资产负债表业务；SIC 6200 的分类过宽，保留 `owner-funding-consistent`。
- NASDAQ:TW：[2025 10-K](https://www.sec.gov/Archives/edgar/data/1758730/000175873026000015/tw-20251231.htm) 的 business 为运营电子市场平台；保留所有者盈利路径。
- NYSE:TPL：[2025 10-K](https://www.sec.gov/Archives/edgar/data/1811074/000181107426000018/tpl-20251231.htm) 为土地与油气特许权/权益业务；SIC 6792 不能推出其是金融企业；保留所有者盈利路径。

上述三条的 SIC 只是宽口径的筛查线索。保留依据是发行主体 10-K 的主营业务描述；这不等于给它们补上了 B1 新增的行业证据行，也不改变模型政策。将证据正式写入 v4-only 路线配置并重新版本化，属于 B1 的后续实现。

## 4. 主体与股票代码变化（身份待核，不当作已清理）

- **NYSE:BEP**：快照的 `eps_source` 指向 CIK 0001533232（Brookfield Renewable Partners L.P.），2026-12-30 当前 SEC ticker BEP 映射到 CIK 0002154631（Brookfield Renewable Partners Inc.，近年申报仅 5 份）。两条主体、法律形式/申报历史不同，`SEC_ISSUER_CIK_CHANGED`；基线为拒估，当前无点估计。
- **NYSE:SYY**：快照主体 Sysco Corporation（CIK 0000096021），当前 ticker 映射到 Sysco Holdings Corp（CIK 0002134688）；`SEC_ISSUER_CIK_CHANGED`。基线为 `cash-conversion-proxy`，无正式可比边际，但公司主体不同、最新年度申报缺失，列为高优先级身份待核。
- **NASDAQ:TECH、NYSE:AES**：当前 SEC ticker 表无映射；对应 CIK 0000842023 / 0000874761 于 2026-12-14 提交 15-12G / 15-15D（[TECH](https://www.sec.gov/Archives/edgar/data/842023/000114036126047920/ef20087517_1512g.htm)、[AES](https://www.sec.gov/Archives/edgar/data/874761/000114036126047888/ef20087516_1515d.htm)），不再属于当前 SEC 票代码表。两者基线的 `pointEstimateAllowed` 均为 false，报价较旧，未进入当前正式比较；仍保留历史报价与日期，不把它们当成当前可排序证券。
- **NYSE:MOD**：同日 SEC 名称为 MODEXUS SOLUTIONS, INC.，CIK 未变（0000067347）；属于名称/申报主体证据待核，不据此撤下金额。
- **NYSE:VFC**：名称归一化后确认是 `V. F. Corporation` 与 `V F Corp` 的标点/缩写差异，初始名称不匹配为假阳性；已在扫描中修正。

## 5. 边界与下一步

- 本批完成了 60 条队列和全量 1,119 条的机器风险台账，并对所有**高风险且带点估计/正边际**的发现做了原表处置；其余 124 条普通路线金融相关 SIC 中，大量是拒估/不可比记录，未逐条补原表完成 B1，不把它们称为“已清理”。
- 没有做 B2 的 SEC XBRL 权益桥（非控股权益、优先权益、商誉/无形资产、期末股数与拆并股），因此 95 条 residual-income 条目保留 `EQUITY_BRIDGE_NOT_VERIFIED`，优先队列有 29 条为 `equity-bridge-pending`；IBKR 的已知权益问题尚未恢复。
- 没有改写任何历史研究证据或预注册；政策哈希仍 `04c9ce77…`，当前 v3 比较器摘要仍 `a261d12a…`，信号暂停且参考仍 39 条。
- 下一步按方案：B1 身份/业务证据和适用模型（含新发现的行业证据行与政策版本化），B2 权益桥，之后再处理剩余金融 SIC 候选与 6 条高风险身份待核；恢复任何金额前需要独立复核。

## 6. 验证结果

- `npm run verify` 退出 **0**：lint；**161 个文件 / 1319 项单测**；`test:real` **17/17**；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`research:kernel` **8/8**；`research:cash-path -- --check` 通过；`verify:data -- --check-lineage` 通过；`research:v4:semantic-scan:check` 通过。
- 最终构建与预检：[v4-priority-review-preflight-2026-12-30.json](evidence/v4-priority-review-preflight-2026-12-30.json) `ok=true`、`issues=[]`；release `329011a89b26e949f3ff`，批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；1,119 个 detail/summary；`eligible 189`、`scenario 653`、`nonComparable 62`、`comparisonStatus 25`、`refused 190`；暂停信号 0 当前 / 39 参考。
- `npm run test:e2e:upload` **10/10**；`npm run smoke:pages -- --built` 通过。
- 全量 Playwright（开发服务器）：**139 passed / 3 skipped**；3 个 skipped 为子路径/离线与 `rehearse:pages` 快照 variant 场景（上一批已验证 base-path 2/2，upload gate 本批在本路径 10/10 通过）。
