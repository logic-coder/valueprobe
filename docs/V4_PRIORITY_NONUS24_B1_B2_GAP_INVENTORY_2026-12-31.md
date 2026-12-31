# V4 优先队列非美国 24 条 B1/B2 数据契约缺口盘点（当前范围，2026-12-31）

状态：**当前非美国范围已扩为港交所、上交所、深交所三地市场的全部 24 条优先挂牌。** 本文件是当前范围；此前 [21 条台账](V4_PRIORITY_NONUS21_B1_B2_GAP_INVENTORY_2026-12-30.md) 保留为 residual-income 的历史子集。未抓取新的原始申报、未重算估值；公开 policyHash、公开数值、撤下名单和信号状态均未改变，未推送、未部署。

机器可读当前台账：[v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json](evidence/v4-priority-nonus24-b1-b2-gap-inventory-2026-12-31.json)；脚本：[v4-priority-nonus24-b1-b2-gap-inventory.mjs](../scripts/research/v4-priority-nonus24-b1-b2-gap-inventory.mjs)；测试：[v4-priority-nonus24-b1-b2-gap-inventory.test.js](../tests/unit/v4-priority-nonus24-b1-b2-gap-inventory.test.js)。

后续阶段（2026-12-31）：已为全部 24 条挂牌补充发行人级 B1 原始证据与候选影子，24/24 候选 `verified-route`；见 [非美国 24 条 B1 原始证据与候选路由影子](V4_PRIORITY_NONUS24_B1_EVIDENCE_2026-12-31.md)。非美国 B2 首个发行人级试点（SZSE:000001 平安银行）见 [非美国 B2 试点报告](V4_PRIORITY_NONUS_B2_PILOT_PING_AN_BANK_2026-12-31.md)；阶段 2 新增民生银行（SHSE:600016），见 [非美国 B2 阶段 2 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE2_2026-12-31.md)；阶段 3 新增兴业银行（SHSE:601166），见 [非美国 B2 阶段 3 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE3_2026-12-31.md)；阶段 4 新增浦发银行（SHSE:600000），见 [非美国 B2 阶段 4 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE4_2026-12-31.md)；阶段 5 新增招商银行（SHSE:600036），见 [非美国 B2 阶段 5 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE5_2026-12-31.md)；阶段 6 新增首个 A/H 发行人农业银行（HKSE:01288 / SHSE:601288），见 [非美国 B2 阶段 6 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE6_2026-12-31.md)；阶段 7 新增第二个 A/H 发行人交通银行（HKSE:03328 / SHSE:601328），见 [非美国 B2 阶段 7 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE7_2026-12-31.md)；阶段 8 新增第三个 A/H 发行人工商银行（HKSE:01398 / SHSE:601398），见 [非美国 B2 阶段 8 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE8_2026-12-31.md)；阶段 9 新增第四个 A/H 发行人中国银行（HKSE:03988 / SHSE:601988），见 [非美国 B2 阶段 9 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE9_2026-12-31.md)；阶段 10 新增第五个 A/H 发行人建设银行（HKSE:00939 / SHSE:601939），见 [非美国 B2 阶段 10 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE10_2026-12-31.md)；阶段 11 新增第六个 A/H 发行人中国人寿（HKSE:02628 / SHSE:601628），见 [非美国 B2 阶段 11 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE11_2026-12-31.md)；阶段 12 新增第七个 A/H 发行人中国太保（HKSE:02601 / SHSE:601601），见 [非美国 B2 阶段 12 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE12_2026-12-31.md)；当前阶段 13 新增第八个 A/H 发行人中国平安（HKSE:02318 / SHSE:601318），B2 适用 13 家发行人 / 21 条挂牌现已全部进入候选来源批次，见 [非美国 B2 阶段 13 报告](V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md)。本文件保留为 B1 之前的范围与缺口基线；B2 结果以阶段报告与本文件基线分别说明。

## 1. 范围变化

优先队列中非美国挂牌共 24 条，原 21 条台账只覆盖 `equity-bridge-pending` 子集，未纳入的 SHSE:601857（中国石油）、SZSE:000568（泸州老窖）、SZSE:000651（格力电器）同样是三地优先挂牌，现在全部纳入。当前计数：**24 条挂牌、16 家发行主体**；HKSE 8、SHSE 13、SZSE 3；其中 8 组 A/H 双上市共 16 条，A 股独有 8 条。

新增 3 条当前 v4 的 `valuationPath=owner-funding-consistent`，不是 residual-income。按当前 B2 候选契约，B2 母公司普通股权益桥只适用于 residual-income 候选，因此它们记入 **B1-only**：需要补 B1 业务/模型路由证据，但不记为 B2 缺口。原 21 条保持 residual-income 的 B1+B2 口径。

## 2. 当前 B1 结果

- 直接 V4 路由证据仍为 8 条港股（5 条 primary、3 条 secondary）；8 条 A 股 peer 仍只能经冻结 v4.crossListing 的发行主体映射关联港股证据；无路由证据从 5 条增加到 **8 条**（新增 3 条 owner）。
- 24 条都没有 US8 式的已来源复核 B1 业务/模型证据记录。新增的 3 条 owner 挂牌当前 v4 仍显示 comparable，但没有 industryEvidence 或 `inputs.v4FinancialRouteEvidence`，需要从原始年报补 B1，以证明其 owner 路线。
- 对应机器缺口：`B1_PRIMARY_SOURCE_BUSINESS_EVIDENCE_MISSING` 24、`B1_DIRECT_SYMBOL_ROUTE_EVIDENCE_MISSING` 16、`B1_ISSUER_ROUTE_EVIDENCE_MISSING` 8、`B1_ROUTE_EVIDENCE_SECONDARY_SOURCE` 6、`B1_OWNER_ROUTE_EVIDENCE_MISSING` 3。

## 3. 当前 B2 结果

B2 适用 21 条 residual-income 挂牌，不适用 3 条 owner 挂牌；**21 条中目前仍为 0 条 contract-ready**，B2 缺口计数与 21 条历史台账一致（23 个缺口码，详见机器台账及[历史 21 条报告](V4_PRIORITY_NONUS21_B1_B2_GAP_INVENTORY_2026-12-30.md)）。

保留的 B2 现状事实：15 条银行挂牌（10 家 A 股银行发行主体）有已撤回银行协议的 FY2025 原始余额快照，6 条保险挂牌无对应余额快照；21 条公共记录只有每股 `tangible_book`、年度 `book_value_per_share`、`ttm_eps`；股本覆盖仍是 2026-09-30 的 21 条（原始 FY2025 行齐全），普通股本数值与 FY2025 一致，但仍是金额行当股数、优先股为金额、treasury 缺失且 8 条港股股数需与 H 股申报交叉核。当前没有 CAS/IFRS 非美国 B2 source adapter，也没有任何已 source-reviewed、可判定的 B2 组件。

新增的 3 条 owner 挂牌不记 B2 缺口；它们也没有被纳入 21 条股本覆盖或银行快照，本文件不将其计为 B2 缺失。若未来 B1 复核将其改判为 residual-income，需重新启用 B2 盘点。

## 4. 新增 3 条所有者模型挂牌的信息

- **SHSE:601857 中国石油**：owner-funding-consistent，9 个年度公共每股记录；当前 v4 `comparable`，但没有 V4 路由证据输入。B1 证据缺失；B2 不适用。
- **SZSE:000568 泸州老窖**：owner-funding-consistent，9 个年度公共每股记录；当前 v4 `comparable`，但没有 V4 路由证据输入。B1 证据缺失；B2 不适用。
- **SZSE:000651 格力电器**：owner-funding-consistent，9 个年度公共每股记录；当前 v4 `comparable`，但没有 V4 路由证据输入。B1 证据缺失；B2 不适用。

## 5. 24 条挂牌逐条清单

下表是当前三地完整范围；“区分性缺口”之外，所有 24 条还共同缺 B1 原始业务证据；B2 共同缺口只针对适用 B2 的 21 条 residual-income 挂牌。

| 挂牌 | 名称 | 模型 | 角色 | B1 路由证据 | B2 适用性 / 既有原始字段 | 区分性缺口（共同缺口见正文） |
| --- | --- | --- | --- | --- | --- | --- |
| HKSE:00939 | 建设银行 | residual-income | H（A/H） | 直接·primary | 适用；银行原始快照+股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:01288 | 农业银行 | residual-income | H（A/H） | 直接·primary | 适用；银行原始快照+股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:01398 | 工商银行 | residual-income | H（A/H） | 直接·primary | 适用；银行原始快照+股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:02318 | 中国平安 | residual-income | H（A/H） | 直接·secondary | 适用；仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:02601 | 中国太保 | residual-income | H（A/H） | 直接·secondary | 适用；仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:02628 | 中国人寿 | residual-income | H（A/H） | 直接·secondary | 适用；仅股本/每股 | 路由来源为次要；H股数需与H股申报交叉核；保险无原始余额快照；币种证据为次要来源 |
| HKSE:03328 | 交通银行 | residual-income | H（A/H） | 直接·primary | 适用；银行原始快照+股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| HKSE:03988 | 中国银行 | residual-income | H（A/H） | 直接·primary | 适用；银行原始快照+股本/每股 | 银行仅原始余额快照；H股数需与H股申报交叉核；其他权益工具口径未定；优先股金额单位未核 |
| SHSE:600000 | 浦发银行 | residual-income | A-only | 无 | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:600016 | 民生银行 | residual-income | A-only | 无 | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:600036 | 招商银行 | residual-income | A-only | 无 | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:601166 | 兴业银行 | residual-income | A-only | 无 | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SHSE:601288 | 农业银行 | residual-income | A（A/H） | 经 HKSE:01288·primary | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601318 | 中国平安 | residual-income | A（A/H） | 经 HKSE:02318·secondary | 适用；仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601328 | 交通银行 | residual-income | A（A/H） | 经 HKSE:03328·primary | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601398 | 工商银行 | residual-income | A（A/H） | 经 HKSE:01398·primary | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601601 | 中国太保 | residual-income | A（A/H） | 经 HKSE:02601·secondary | 适用；仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601628 | 中国人寿 | residual-income | A（A/H） | 经 HKSE:02628·secondary | 适用；仅股本/每股 | 本挂牌无直接路由；路由来源为次要；保险无原始余额快照；本挂牌币种证据缺失；币种证据为次要来源 |
| SHSE:601857 | 中国石油 | owner-funding-consistent | A-only | 无 | 不适用（B1-only） | 本挂牌无直接路由；发行主体无路由；owner 模型路由证据缺失 |
| SHSE:601939 | 建设银行 | residual-income | A（A/H） | 经 HKSE:00939·primary | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SHSE:601988 | 中国银行 | residual-income | A（A/H） | 经 HKSE:03988·primary | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失 |
| SZSE:000001 | 平安银行 | residual-income | A-only | 无 | 适用；银行原始快照+股本/每股 | 本挂牌无直接路由；发行主体无路由；银行仅原始余额快照；其他权益工具口径未定；优先股金额单位未核；本挂牌币种证据缺失；发行主体币种证据缺失 |
| SZSE:000568 | 泸州老窖 | owner-funding-consistent | A-only | 无 | 不适用（B1-only） | 本挂牌无直接路由；发行主体无路由；owner 模型路由证据缺失 |
| SZSE:000651 | 格力电器 | owner-funding-consistent | A-only | 无 | 不适用（B1-only） | 本挂牌无直接路由；发行主体无路由；owner 模型路由证据缺失 |

## 6. 下一步

1. 为新增 3 条 owner 挂牌获取首报年度报告并建立 B1 业务/模型证据；同时补 5 家 A 股独有银行和 8 条 A 股 peer 的 B1 证据。
2. 对 B2 适用的 21 条 residual-income 挂牌，按现有缺口清单获取首报 FY2025 年报并建立 CAS/IFRS 映射、权益组件、股本与 EPS 来源。
3. 美国 8 条一侧继续保留当前 B1/B2 与机器影子桥，待补 RNR 的商誉/无形资产 NCI 分摊来源。
4. 全程保持公开 policyHash、公开数值、撤下名单和信号不变；不恢复撤下估值，不推送。

## 7. 验证

- `npm run verify` 退出 **0**：lint；**173 个文件 / 1408 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；104 个源事实文件恢复，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **6 项** 24 条范围测试；旧 21 条台账与新增 24 条台账的 `--check` 均退出 0，旧 21 条记录保持不变（仅为新范围附加 `b2.applicable=true`）。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号保持 paused、当前 0 行。
- 冻结验证报告 SHA-256 仍为 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`；本轮未抓取新的原始申报、未改公开数据或 UI、未重跑 Playwright/上传门禁。
