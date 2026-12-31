# V4 优先队列权益桥剩余契约缺口统一登记册（美国 8 条 + 非美国 B2 适用 13 家，2026-12-31）

状态：**候选登记册，不改变公开政策，不关闭任何缺口。** 本文件把美国 8 条 residual-income 标的与非美国 B2 适用 13 家发行人的剩余权益桥缺口统一到一份可复算机器登记册中；只读取既有候选影子、来源证据和原始年报，不写入公开 artifact、不恢复撤下估值，也不构成发布或 V4 统计验证。

机器登记册：[v4-priority-equity-gap-closure-register-2026-12-31.json](evidence/v4-priority-equity-gap-closure-register-2026-12-31.json)；负向检索审计：[v4-priority-equity-gap-search-audit-2026-12-31.json](evidence/v4-priority-equity-gap-search-audit-2026-12-31.json)；脚本：[v4-priority-equity-gap-closure-register.mjs](../scripts/research/v4-priority-equity-gap-closure-register.mjs)；测试：[v4-priority-equity-gap-closure-register.test.js](../tests/unit/v4-priority-equity-gap-closure-register.test.js)。

前序：[美国 8 条 B2 组件第四阶段](V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md)、[非美国 B2 第十三阶段](V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md)。本登记册不改变任何历史阶段记录或字节。

后续来源关闭：RNR 的商誉/无形资产 NCI 缺口已由 [美国 B2 第五阶段](V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md) 的公司 8-K 补充材料关闭。本登记册保留为阶段 4 时点快照；跨队列刷新版本将把 RNR 从 open-gap 主体中移除。

候选政策情景（另立、不改公开 v4）：[候选政策 0.1](V4_PRIORITY_EQUITY_BRIDGE_CANDIDATE_POLICY_2026-12-31.md) 在 CAS 商誉 NCI 零份额规则下关闭了 10 项非美国商誉缺口原因，但无形资产 NCI 分摊仍未决定，故本登记册的 13 个 open-gap 主体与无形资产缺口仍然有效。

## 1. 登记范围与当前状态

- **优先队列范围**：非美国 24 条挂牌（21 条 B2 适用 + 3 条 owner 为 B1-only、B2 不适用）与美国 8 条 B2 适用挂牌，合计 32 条挂牌。美国 8 条与非美国 B2 适用 13 家发行人合计 **21 家发行人 / 29 条 B2 挂牌**。
- **美国 8 条**：来源复核 8/8；`complete` 4（JXN、LNC、NLY、WAL）、`complete-with-date-disclosure` 3（AGNC、ARCC、SYF）、`book-complete-tangible-pending` 1（RNR）；候选 `pointEstimateReady` 4。AGNC、ARCC、SYF 无开放分摊缺口，但因股数日期在期末之后不可点估。
- **非美国 B2 适用 13 家 / 21 条挂牌**：来源复核 13/13；`complete` 1（平安银行）、`book-complete-tangible-pending` 12；候选 `pointEstimateReady` 1。单缺口发行人 2 家（民生银行、中国人寿，均为无形资产 NCI 分摊）；双缺口发行人 10 家。
- **合计**：`complete` 5、`complete-with-date-disclosure` 3、`book-complete-tangible-pending` 13、`incomplete` 0；候选 `pointEstimateReady` 5/21 家。开放缺口的发行人共 **13 家**：美国 RNR 加 12 家非美国 B2 发行人。
- **缺口原因计数**：`GOODWILL_NCI_ALLOCATION_UNVERIFIED` **11 家**（RNR + 10 家非美国）；`INTANGIBLES_NCI_ALLOCATION_UNVERIFIED` **13 家**（RNR + 全部 12 家非美国待分摊发行人）。3 家 owner 保持 B1-only、B2 不适用。

### 美国 8 条中的开放缺口

| 标的 | 商誉（千美元） | 无形资产（千美元） | 缺口 | 说明 |
| --- | ---: | ---: | --- | --- |
| RNR | 300,534 | 332,553 | 商誉 + 无形资产 NCI 分摊 | 可赎回 NCI 7,602,092 千美元已以 outside-parent-equity placement 放置；不存在可推断的 NCI 分摊披露 |

### 非美国 12 家开放缺口（人民币百万元）

| 发行人 | 符号 | 商誉 | 无形资产 | 开放缺口 |
| --- | --- | ---: | ---: | --- |
| 民生银行 | SHSE:600016 | 208 | 8,811 | 仅无形资产 NCI 分摊 |
| 兴业银行 | SHSE:601166 | 532 | 1,059 | 商誉 + 无形资产 |
| 浦发银行 | SHSE:600000 | 5,351 | 9,217 | 商誉 + 无形资产 |
| 招商银行 | SHSE:600036 | 9,954 | 6,000 | 商誉 + 无形资产 |
| 农业银行 | SHSE:601288 | 10,921 | 28,853 | 商誉 + 无形资产 |
| 交通银行 | SHSE:601328 | 407 | 4,820 | 商誉 + 无形资产 |
| 工商银行 | SHSE:601398 | 18,862 | 24,749 | 商誉 + 无形资产 |
| 中国银行 | SHSE:601988 | 2,757 | 32,352 | 商誉 + 无形资产 |
| 建设银行 | SHSE:601939 | 2,416 | 5,611 | 商誉 + 无形资产 |
| 中国人寿 | SHSE:601628 | 0（reported-absent） | 8,090 | 仅无形资产 NCI 分摊 |
| 中国太保 | SHSE:601601 | 1,357 | 7,257 | 商誉 + 无形资产 |
| 中国平安 | SHSE:601318 | 38,130 | 22,196 | 商誉 + 无形资产 |

## 2. 缺口关闭条件与缺失输入

- **`GOODWILL_NCI_ALLOCATION_UNVERIFIED`**：缺失桥输入 `nciShareOfGoodwill`，影响 11 家。关闭条件为取得经审计 FY2025 附注或等效原始来源，明确商誉中归属于 NCI 持有人的金额，或明确建立母公司范围（零 NCI 份额）的范围证据；不得以缺省零或推断替代。
- **`INTANGIBLES_NCI_ALLOCATION_UNVERIFIED`**：缺失桥输入 `nciShareOfIntangibles`，影响 13 家。关闭条件为取得经审计 FY2025 附注或等效原始来源，明确无形资产中归属于 NCI 持有人的金额，或明确建立母公司范围的范围证据；不得以缺省零或推断替代。
- 单一缺口发行人（民生银行、中国人寿）当前只剩无形资产 NCI 分摊；美国 RNR 与十家非美国发行人同时缺商誉和无形资产两项。
- `goodwillDeduction` / `intangibleDeduction` 在 13 个 open-gap 主体均为 null；Ping An Bank、JXN、LNC、NLY、WAL 等已关闭主体的扣减额保持不变。
- 本登记册不在会计年度之间、不同发行人或母公司/集团口径之间搬用数据，不改变任何既有桥值。

## 3. 非美国年报负向检索审计（本轮新增）

对 12 家非美国待分摊发行人的 FY2025 CNINFO 年报进行全文邻近检索：空白归一化后，在同一页中检测“商誉”或“无形资产”出现前后（前 180 / 后 320 字符）的“少数股东”或“非控股”。共 12 份年报、11 个命中页、0 个明确的 NCI 分摊披露；覆盖 22 个开放缺口原因。

命中页分类：会计政策 3 页、监管资本扣除 4 页、资本管理叙述 1 页、企业合并附注但无商誉 NCI 分摊 1 页、非经常性计量页面 1 页、现金流量表“子公司吸收少数股东投资”无关页面 1 页。所有命中均未提供可用的 `nciShareOfGoodwill` 或 `nciShareOfIntangibles`；没有一家因本轮检索关闭缺口。

检索范围固定为 12 家待分摊发行人的年报；平安银行（已完成）不在负向检索范围。每家的 PDF SHA-256、命中页、分类与结论保存在 [负向检索审计](evidence/v4-priority-equity-gap-search-audit-2026-12-31.json)。

## 4. 与桥缺口分开的政策备忘项

机器登记册另列 6 项不构成 `gapReasons`、但在任何激活前必须政策复核的事项：

- **建设银行**：单独列示的土地使用权集团 11,548 百万元 / 母行 11,036 百万元，未映射进桥的 `intangibles` 槽位；是否纳入有形普通股权益扣除仍待复核。
- **中国人寿**：精确总股数 28,264,705,000 已确认，但年报只按百万元列示 A 股 20,824m / H 股 7,441m，机器证据使用合并普通股类别，不推断未四舍五入的 A/H 拆分。
- **中国太保**：NCI 内含太保寿险永续债 20,134 百万元，扣除后剩余 NCI 11,947 百万元；2025 年零息 H 股可转债潜在转换 398,463,114 股 H 股，年末未转换。
- **中国平安**：NCI 内永续债仅有定性披露（未量化完整余额）；2024 年美元与 2025 年港元可转债均未转换、2025 年反稀释而未计入稀释 EPS，合计潜在 H 股 892,793,807 股。

## 5. 公开边界与验证

- 本登记册与负向检索审计均 `candidateOnly=true`、`writesPublicArtifact=false`、`publicValuesChanged=false`。
- 公开政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；公开批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- `npm run verify` 退出 **0**：lint；**188 个测试文件 / 1511 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。测试阶段 Duration 52.19 秒。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；源事实归档有效，104 个文件，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 新增 **6 项**登记册测试；统一登记册 `--check` 退出 0；阶段 1–13 历史影子测试保持通过。
- 公开指纹保持不变：批次 `571bc30409ea82b41c732bbc27dc598534b3248faf6bb2a4382236b3b0960538`；政策哈希仍为 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`；929 有值 / 190 拒估 / 8 条撤下；信号 paused、当前 0 行、参考清单 39 条。
- 未改 `public/` 或 UI，未重跑 Playwright/上传门禁；未推送、未部署。
- 未改 `public/` 或 UI，未推送、未部署。

## 6. 后续

1. 优先来源请求：民生银行与中国人寿只需无形资产 NCI 分摊即可关闭唯一桥缺口；美国 RNR 需要商誉与无形资产两项可赎回 NCI 分摊。
2. 为其余十家双缺口发行人寻找商誉与无形资产的 NCI 分摊原始披露；为中国平安量化 NCI 内永续债余额。
3. 取得来源后重新运行对应桥与阶段影子，保留历史阶段字节不变；在政策复核和公开之前不激活任何候选点估。