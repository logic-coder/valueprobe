# V4 优先队列非美国 24 条 B1 原始业务证据与候选路由影子（2026-12-31）

状态：**候选研究证据，不改变公开政策。** 本轮为港交所、上交所、深交所三地市场的全部 24 条非美国优先挂牌补齐发行人级 B1 原始业务与模型路由证据，并生成独立的候选机器影子台账。公开 policyHash、公开数值、撤下名单、信号状态以及现有 8 条港股路由证据对象均未改变；未推送、未部署。

机器影子：[v4-priority-nonus24-b1-shadow-2026-12-31.json](evidence/v4-priority-nonus24-b1-shadow-2026-12-31.json)；原始证据：[priority-nonus-b1-issuer-route-evidence-2026-12-31.json](../scripts/research/v4-evidence/priority-nonus-b1-issuer-route-evidence-2026-12-31.json)；脚本：[v4-priority-nonus24-b1-shadow.mjs](../scripts/research/v4-priority-nonus24-b1-shadow.mjs)；测试：[v4-priority-nonus24-b1-shadow.test.js](../tests/unit/v4-priority-nonus24-b1-shadow.test.js)。

## 1. 结果

- **范围**：24 条优先挂牌、16 家发行人；HKSE 8 条、SHSE 13 条、SZSE 3 条。其中 8 组 A/H 双上市共 16 条共享 8 条发行人级记录；另有 5 家 A 股独有银行和 3 条 A 股独有 owner 挂牌，共 8 条单挂牌记录。
- **候选路由**：24 条全部为 `verified-route`，`pendingModels=0`、`unresolved=0`。21 条财务业务挂牌为 `residual-income`（15 条银行、6 条保险，`financial=true`）；3 条 owner 挂牌为 `owner-funding-consistent`（`financial=false`）：SHSE:601857 中国石油、SZSE:000568 泸州老窖、SZSE:000651 格力电器。
- **与公开 v4 的边界**：公开 v4 仍只有 8 条港股带 `inputs.v4FinancialRouteEvidence`（其中 5 条 primary、3 条 secondary）；8 条 A 股 peer 和 8 条 A 股独有挂牌没有公开路由证据对象。本轮只是新增候选影子，不把这些证据写入公开 artifact，也不改变任何公开资格或数值。
- **B2 仍独立**：B2 适用于 21 条 residual-income 挂牌，3 条 owner 不适用；适用 21 条中 contract-ready 仍为 **0**。本影子的条目不含 B2 桥字段，也没有解析任何 B2 缺口。

## 2. 原始来源与选取

16 家发行人各使用一份 FY2025 中文正式年报，均来自 CNINFO 的正式公告文件。选取规则是同一发行人在 CNINFO 可取得的正式、完整中文年度报告，排除摘要和英文版本。A/H 双上市发行人使用同一份 A 股年报作为发行人级业务证据，并通过已冻结的 24 条台账 `issuerKey` 映射到两个挂牌；这不是把 A 股年报声称为 H 股专用文件。中国银行使用正式 A 股年报公告 `1225058470`，未使用 H 股公告或摘要。

每条来源记录保存 CNINFO 公告 ID、URL、PDF 页、章节位置、原文摘录、公告日期与 PDF SHA-256；`availableAt` 等于公告日期，`reviewedAt` 为 2026-12-31。公告日期统一取 CNINFO `finalpage` 正式公告日（北京时间）；临时元数据按 UTC 转换时曾比公告日早一天，最终证据已直接按正式公告 URL 的日期重取，该错误没有进入已提交文件。

| A 股代码 | 发行人 | 覆盖挂牌 | 模型判定 | 年报页 / 公告 ID | 摘录锚点 |
| --- | --- | --- | --- | --- | --- |
| 601857 | 中国石油天然气股份有限公司 | SHSE:601857 | owner-funding-consistent（financial=false） | p.4 / 1225049376 | 油气生产和销售；原油天然气勘探开发、炼化、销售与天然气业务 |
| 000568 | 泸州老窖股份有限公司 | SZSE:000568 | owner-funding-consistent（financial=false） | p.10 / 1225240660 | 白酒细分行业；主营国窖1573、泸州老窖系列白酒 |
| 000651 | 珠海格力电器股份有限公司 | SZSE:000651 | owner-funding-consistent（financial=false） | p.99 / 1225250396 | 消费电器及其配件的生产及销售 |
| 600000 | 上海浦东发展银行股份有限公司 | SHSE:600000 | residual-income（financial=true） | p.22 / 1225062336 | 经营范围：银行业务、基金托管与销售 |
| 600016 | 中国民生银行股份有限公司 | SHSE:600016 | residual-income（financial=true） | p.13 / 1225062867 | 全国性股份制商业银行 |
| 600036 | 招商银行股份有限公司 | SHSE:600036 | residual-income（financial=true） | p.108 / 1225047590 | 从事银行业及相关金融服务 |
| 601166 | 兴业银行股份有限公司 | SHSE:601166 | residual-income（financial=true） | p.201 / 1225039240 | 经营范围含吸收公众存款、贷款、结算等银行业务 |
| 000001 | 平安银行股份有限公司 | SZSE:000001 | residual-income（financial=true） | p.11 / 1225022887 | 全国性股份制商业银行；经营商业银行业务 |
| 601288 | 中国农业银行股份有限公司 | HKSE:01288, SHSE:601288 | residual-income（financial=true） | p.127 / 1225056196 | 主要业务为提供银行及相关金融服务 |
| 601328 | 交通银行股份有限公司 | HKSE:03328, SHSE:601328 | residual-income（financial=true） | p.103 / 1225047367 | 主要业务为提供银行及相关金融服务 |
| 601398 | 中国工商银行股份有限公司 | HKSE:01398, SHSE:601398 | residual-income（financial=true） | p.213 / 1225047240 | 公司金融、个人金融、资金和投资银行业务等 |
| 601939 | 中国建设银行股份有限公司 | HKSE:00939, SHSE:601939 | residual-income（financial=true） | p.46 / 1225046718 | 公司金融、个人金融、资金资管及其他业务板块 |
| 601988 | 中国银行股份有限公司 | HKSE:03988, SHSE:601988 | residual-income（financial=true） | p.2 / 1225058470 | 以公司金融、个人金融、金融市场等商业银行业务为主体 |
| 601318 | 中国平安保险（集团）股份有限公司 | HKSE:02318, SHSE:601318 | residual-income（financial=true） | p.159 / 1225038263 | 提供保险、银行、资产管理及金融赋能业务 |
| 601601 | 中国太平洋保险（集团）股份有限公司 | HKSE:02601, SHSE:601601 | residual-income（financial=true） | p.35 / 1225035569 | 通过子公司提供人身险、财险、健康险及资产管理等 |
| 601628 | 中国人寿保险股份有限公司 | HKSE:02628, SHSE:601628 | residual-income（financial=true） | p.41 / 1225030448 | 个人及团体人寿保险、意外险和健康险等 |

完整摘录、章节和公告 URL 均在上表所列原始证据文件中，摘要不替代原文。

## 3. 候选非美国路由解析

本阶段在影子脚本内使用独立的非美国解析器，不复用依赖 SEC CIK/ticker 的 `src/lib/issuerRouteResolution.js`，以免把 SEC 身份语义误套到 CNINFO 发行人。每条挂牌的解析检查包括：

1. **身份与覆盖**：原始证据的 `issuerKey` 与 24 条台账一致，挂牌 symbol 被该发行人记录的 `symbols` 覆盖，且 24 个 symbol 各有且只有一条解析条目。
2. **主要来源**：记录必须是 CNINFO 年报（`type=cninfo-annual-report`、`form=annual-report`、`periodEnd=2025-12-31`），公告 ID 与 URL 一致，PDF SHA-256 为 64 位十六进制，含有效页号与不少于 20 字的摘录，且所有来源均在复核日之前可用。
3. **业务与模型**：业务类别、描述和 `financial` 标志必须存在；`financial=true` 只能对应 `residual-income`，`financial=false` 只能对应 `owner-funding-consistent`，财务业务不得落到 owner 路线。
4. **公开只读对照**：候选路由必须与当前公开 v4 的 `inputs.valuationPath` 和模型一致；若公开 v4 已带行业路由证据，该对象的 `financial` 与行业必须和年报业务证据一致。A/H 发行人的历史行业证据（如存在）必须与港股当前公开路由来源、行业和 `financial` 一致。

上述检查只验证候选 B1 证据和既有公开路由的内部一致性，不构成新的发布政策、估值或审计意见。

## 4. B2、缺口基线与公开边界

- 本阶段只补 B1，不改变 [24 条 B1/B2 缺口盘点](V4_PRIORITY_NONUS24_B1_B2_GAP_INVENTORY_2026-12-31.md) 的 B2 结果：21 条适用、0 条 contract-ready、3 条 owner 不适用。B2 仍需非美国 CAS/IFRS 来源适配、权益与商誉/无形资产/NCI 分摊、EPS 分子与精确股数等原始来源。
- 24 条缺口台账保留为 B1 之前的基线，其 B1 缺口计数不会被本影子篡改；当前候选 B1 状态以新的影子台账为准。
- 已撤回银行协议下的原始余额快照仅作字段盘点，不作为本阶段 B1 证据、B2 证据或估值证据；本影子只引用正式年报。
- 美国 8 条的 B1/B2 与机器影子保持不变，仍在本目标范围内。现有 B2 第四阶段候选可出值为 4 条（JXN、LNC、NLY、WAL）；RNR 仍待合并商誉/无形资产对可赎回 NCI 持有人的分摊来源。

## 5. 验证

- `npm run verify` 退出 **0**：lint；**174 个测试文件 / 1415 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；源事实归档有效，104 个文件，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **7 项** B1 影子测试；24 条缺口台账与新的 B1 影子 `--check` 均退出 0。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- 未改 `public/` 或 UI，未重跑 Playwright/上传门禁；未推送、未部署。

## 6. 后续

1. 非美国 B1 候选阶段已覆盖 24/24；后续如需进入公开政策，必须另立 policy 版本、复核来源并重建公开工件，不能直接激活本影子。
2. B2 继续优先为非美国 21 条 residual-income 挂牌建立可追溯的 CAS/IFRS 来源适配与 reviewed components；3 条 owner 保持 B1-only、B2 不适用。
3. 美国 8 条继续补齐 RNR 的剩余商誉/无形资产 NCI 分摊缺口，并保留其 B1/B2 与既有影子台账。