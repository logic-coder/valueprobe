# V4 优先队列美国 8 条 B1 候选复核（2026-12-30）

状态：**持续目标中的 B1 阶段记录。** 8 条美国标的的 B1 候选记录已建立并解析为 `verified-route` / residual-income；B2 仍没有一条达到候选可点估；目标继续进行。公开批次、政策哈希、公开数值、撤下名单和暂停信号均未改变；未推送、未部署。

前一轮机器阶段：[v4-priority-us8-b2-shadow-2026-12-30.json](evidence/v4-priority-us8-b2-shadow-2026-12-30.json)（B1 当时为 pending）。本页的 B1 结论是后续复核；B2 机器结果未变。

## 1. 输入与来源

- 8 家公司原始 10-K 业务摘录与记录：[priority-us8-issuer-route-evidence-2026-12-30.json](../scripts/research/v4-evidence/priority-us8-issuer-route-evidence-2026-12-30.json)。
- 身份和 SIC 筛查：[v4-semantic-risk-scan-1119-2026-12-30.json](evidence/v4-semantic-risk-scan-1119-2026-12-30.json) 与 SEC submissions。
- 既有行业证据：[industry.js](../src/config/industry.js)；其来源均为对应发行人最新 10-K，并已用于当前政策。历史决定见 [V4_EVIDENCE_COMPLETION_PLAN_2026-12-23.md](V4_EVIDENCE_COMPLETION_PLAN_2026-12-23.md) 的第十六、十七轮与 [RELEASE_V3.md](RELEASE_V3.md) 的保险/REIT 说明。
- 影子解析：用 B1 解析器运行这 8 条候选记录；不写回公开工件。输出：[v4-priority-us8-b1-shadow-2026-12-30.json](evidence/v4-priority-us8-b1-shadow-2026-12-30.json)。

## 2. 候选结论

| 标的 | 发行人 | 业务类别（10-K） | 既有行业证据 | 候选模型评价 | 原始 10-K |
| --- | --- | --- | --- | --- | --- |
| AGNC | AGNC Investment Corp. | mortgage-reit | mortgage-reit，financial=true | residual-income，verified | 2026-02-23，0001423689-26-000043 |
| ARCC | Ares Capital Corporation | business-development-company | financial，financial=true | residual-income，verified | 2026-02-04，0001287750-26-000006 |
| JXN | Jackson Financial Inc. | life-insurance-holding-company | life-insurance，financial=true，life=true | residual-income，verified；保留 `LIFE_BOOK_QUALITY` 提示 | 2026-02-24，0001822993-26-000022 |
| LNC | Lincoln National Corporation | life-and-annuity-insurance | life-insurance，financial=true，life=true | residual-income，verified；保留 `LIFE_BOOK_QUALITY` 提示 | 2026-02-19，0000059558-26-000016 |
| NLY | Annaly Capital Management | mortgage-reit | mortgage-reit，financial=true | residual-income，verified | 2026-02-12，0001043219-26-000013 |
| RNR | RenaissanceRe Holdings | reinsurance | insurance，financial=true | residual-income，verified | 2026-02-11，0000913144-26-000012 |
| SYF | Synchrony Financial | consumer-finance-company | consumer-finance，financial=true | residual-income，verified | 2026-02-06，0001601712-26-000006 |
| WAL | Western Alliance Bancorporation | bank-holding-company | bank，financial=true | residual-income，verified | 2026-02-23，0001628280-26-010336 |

全部 8 条 B1 影子解析为 `verified-route`、`residual-income`、`financial=true`、`modelApplicability=verified`；身份 current/snapshot CIK 和当前 ticker 一致；无同日期证据冲突。B1 计数为 **8 条 verified / 0 条 pending**。

### 业务证据要点

- **AGNC**：10-K 说明其是向美国住房市场提供私人资本的机构，主要投资 Agency residential mortgage-backed securities，并以杠杆方式投资；同时选择按 REIT 征税。既有证据行将其定为 mortgage-reit；历史 REIT 复核决定其继续使用 residual-income（与 equity REIT 的 trial-only 处理不同）。
- **ARCC**：10-K 明确其为 closed-end、non-diversified management investment company，并选择按 1940 年投资公司法注册为 business development company（BDC）。SEC submissions 没有 SIC，但业务摘录直接支持 BDC 身份与 financial=true；既有证据行将其列为 financial。
- **JXN / LNC**：原始 10-K 明确其为保险/退休业务公司，产品包括年金、寿险及封闭寿险与年金组合；既有证据行均为 life-insurance、financial=true、life=true。模型判定与既有政策一致，并保留寿险账面质量警示。
- **NLY**：10-K 说明其为按 REIT 征税的抵押 REIT，用资本和借款投资住宅抵押相关资产并赚取资产收益与融资/对冲成本的利差；既有证据行同为 mortgage-reit。
- **RNR**：10-K 明确其为再保险和保险公司，提供财产、责任及 specialty reinsurance；既有证据行为 insurance。
- **SYF**：10-K 明确其为 consumer financial services company，且为 savings and loan holding company 和 financial holding company；既有证据行为 consumer-finance。
- **WAL**：10-K 明确其为银行控股公司，通过全资银行子公司 Western Alliance Bank 提供贷款、存款和资金管理服务；既有证据行为 bank。

这些记录强化的是 B1 业务与模型适用性；不等于 B2 已补齐，也不恢复任何公开点估或撤下条目。

## 3. 边界与下一步

- B2 机器 pass 仍为：8 条中 0 条 `pointEstimateReady`，6 条 book-complete-tangible-pending、2 条 incomplete。B1 核验不解除这些 B2 缺口。
- 下一轮继续用原始 10-K 补 B2 组件：优先股、NCI、商誉/无形资产、可赎回 NCI、期末股数和 EPS；对 RNR 的 EPS 与 WAL 的合并权益差异做原表对账。
- 之后再盘点 21 条非美国挂牌优先标的的 B1/B2 数据契约缺口。
- 激活仍需要新政策版本与独立复核；本阶段不改公开政策、公开数值或筛选状态。

## 4. 验证

新增测试：[v4-priority-us8-b1-shadow.test.js](../tests/unit/v4-priority-us8-b1-shadow.test.js)（5 项）。证据摘录已与 8 份原始 10-K 核对。

- `npm run verify` 退出 **0**：lint；**167 个文件 / 1369 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective/公开主张/bank 系列检查；`smoke:pages`。
- 本批新增 **5 项** B1 测试；`npm run research:check` 退出 **0**（432 个证据文件、`issues:0`）；`npm run research:v4:priority-us8-b1-shadow:check` 与 B2 机器影子检查均通过。
- 12 个原始 10-K 摘录片段（覆盖 8 份 10-K）已逐段核对；8 条记录的原始 accession、filed 日期、CIK 与 scan 身份一致。
- 公开指纹保持不变：批次 `571bc304…`，工件 SHA-256 `7e15e767…`，manifest `47124dc3…`，signals `17d0264d…`；政策哈希仍 `04c9ce77…`；929 有值 / 190 拒估 / 8 条撤下；信号暂停（当前 0 / 参考 39）。
- 本轮未改 UI 或公开数据，未重跑 Playwright/上传门禁。
