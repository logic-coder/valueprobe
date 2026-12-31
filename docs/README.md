# 文档索引

本仓库只有两层说明文档，规则如下。

## 放哪里

- **根目录**只放会被 GitHub、包管理器或法务直接识别的入口与声明：`README.md`、`LICENSE`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md`、`SECURITY.md`、`ATTRIBUTION.md`。
- **`docs/`** 放产品与工程的说明文档（下表）。新增说明文档一律进 `docs/`，根目录不再增加新的说明文件。
- **内部工作稿与交接笔记**（临时方案、个人评审、`HANDOVER.md` 交接稿）不进仓库：留在本机，用 `.git/info/exclude` 或仓库外目录。`docs/` 里只保留能长期维护、对读者负责的内容。
- **引用路径**：根目录文档引用说明文档写 `docs/<文件名>.md`；`docs/` 内部互相引用写同目录文件名；代码注释引用写 `docs/<文件名>.md`。

## 索引

方法页提供[逐公司历史研究数据](../public/research)，包括估值回放、逐年现金和股东权益记录。研究结论、原始档案与 `eval/` 审计留在本地，不随仓库发布。维护者用的预测检验工具及其输出在 `scripts/research/` 和 [FORECAST_VALIDATION.md](FORECAST_VALIDATION.md)，不作为站点数据发布。

| 文档 | 内容 | 主要读者 |
| --- | --- | --- |
| [VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md](VALUEPROBE_PROFESSIONAL_IMPROVEMENT_PLAN.md) | 线上 v4 专业评审实施方案：事实纠错、估值解释、港股资本开支、银行风险情景、独立验证与发布验收 | 负责产品、工程、财务复核和发布的人 |
| [V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md](V4_PROFESSIONAL_ISOLATION_BATCH_2026-12-30.md) | 专业改进首轮隔离批次：冻结 36c005f9 基线，五例 SEC 证据与撤下规则，主区间/现金文案，参考表 42→39，回归与本地发布预检；不推送不部署 | 复核首轮隔离与本地预检的人 |
| [V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md](V4_PRIORITY_REVIEW_AND_RISK_SCAN_2026-12-30.md) | 60 条优先队列与 1,119 条全量语义扫描：SEC 主体/SIC 索引、ELV/VICI/ELS 新增撤下、身份变化与保留决定；当前 8 条撤下、929 有值/190 拒估 | 复核优先队列、主体映射与下一轮 B1/B2 的人 |
| [V4_B1_B2_CANDIDATE_2026-12-30.md](V4_B1_B2_CANDIDATE_2026-12-30.md) | B1/B2 候选实现：11 条发行人/业务/模型证据、IBKR 首报权益桥与五类反例、四家银行影子结果；未接入政策、公开数值不变 | 复核 B1 证据、B2 权益桥与影子台账的人 |
| [V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md](V4_B2_BANK_EQUITY_EVIDENCE_2026-12-30.md) | B2 银行补证：BPOP/WTFC/UBSI 的优先股、NCI、无形资产与期末股数来源；RJF/IBKR 仍待 NCI 分摊，新增 3 条 B2 候选可出值但未发布 | 复核银行权益桥、原表证据和下一轮政策版本的人 |
| [V4_PRIORITY_US8_B2_MACHINE_PASS_2026-12-30.md](V4_PRIORITY_US8_B2_MACHINE_PASS_2026-12-30.md) | 优先队列 8 条美国 residual-income 标的的 B2 机器首轮：0 条可点估、6 条有形待核、2 条不完整；B1 原文复核与缺口原表后续进行 | 继续处理 B2 缺口与 B1 发行人业务证据的人 |
| [V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md](V4_PRIORITY_US8_B1_REVIEW_2026-12-30.md) | 优先队列美国 8 条 B1 候选复核：原始 10-K 业务证据与既有行业证据一致，8 条 verified residual-income；B2 缺口仍开放 | 复核 B1 业务/模型证据和 B2 下一步的人 |
| [V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_2026-12-30.md) | B2 来源组件推进：ARCC、JXN、SYF 已按原文 10-K 补组件；JXN 候选 complete，ARCC/SYF 受封面股数日期限制；其余 5 家待核 | 复核 B2 组件、点估候选边界和下一轮对账的人 |
| [V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE2_2026-12-30.md) | B2 来源组件第二阶段：AGNC 补入优先股/商誉/无 NCI/无无形资产与封面股数；保留账面与清算优先权口径问题，8 条中 4 条已复核 | 继续核对剩余 LNC、NLY、RNR、WAL 的人 |
| [V4_PRIORITY_US8_B2_COMPONENTS_STAGE3_2026-12-30.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE3_2026-12-30.md) | B2 来源组件第三阶段：LNC、NLY、RNR、WAL 原文证据，8 条全部来源复核；3 条候选可出值，WAL 舍入对账与 RNR NCI/EPS 契约缺口清单 | 复核美国 8 条 B2 全量覆盖及下一轮桥契约的人 |
| [V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE4_2026-12-31.md) | B2 来源覆写第四阶段：WAL 以 0.1 百万美元股东权益表值消除 100 千美元对账差并成为候选可出值；RNR 消费可赎回 NCI placement 与 EPS 参与股分配，仍待商誉/无形资产 NCI 分摊 | 复核 B2 来源覆写、WAL/RNR 候选状态和后续缺口的人；后续见阶段 5 |
| [V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md](V4_PRIORITY_US8_B2_COMPONENTS_STAGE5_2026-12-31.md) | B2 来源闭合第五阶段：RNR 以 Q4 2025 财务补充材料有形账面价值调节确认完整商誉/无形资产扣除，NCI 份额为 0，成为候选可出值；美国 8 条 complete 5、日期披露 3、待分摊 0、候选可点估 5 | 复核 RNR 来源、8-K 补充材料与全面板状态的人 |
| [V4_PRIORITY_NONUS21_B1_B2_GAP_INVENTORY_2026-12-30.md](V4_PRIORITY_NONUS21_B1_B2_GAP_INVENTORY_2026-12-30.md) | 历史 21 条 residual-income 子集的 B1/B2 缺口盘点：21/21 尚无 B2 reviewed components；保留股本证据、已撤回银行协议原始快照限制与逐条缺口 | 复核历史 21 条子集的人 |
| [V4_PRIORITY_NONUS24_B1_B2_GAP_INVENTORY_2026-12-31.md](V4_PRIORITY_NONUS24_B1_B2_GAP_INVENTORY_2026-12-31.md) | **三地市场 24 条范围（B1 之前的基线）**：全部 24 条非美国优先挂牌；3 条 owner 模型（B1-only、B2 不适用），原 21 条 residual-income 保留 B1+B2 缺口；B2 缺口基线，发行人级候选试点见后十三条，剩余缺口见统一缺口登记册 | 复核当前非美国 24 条范围与 B2 缺口基线的人 |
| [V4_PRIORITY_NONUS24_B1_EVIDENCE_2026-12-31.md](V4_PRIORITY_NONUS24_B1_EVIDENCE_2026-12-31.md) | **非美国 24 条 B1 候选阶段**：16 家发行人 FY2025 年报原始摘录，8 组 A/H 共享发行人级证据；24/24 候选 verified-route（21 residual-income、3 owner）；B2 未解析 | 复核三地市场 B1 原始来源、A/H 映射与候选影子的人 |
| [V4_PRIORITY_NONUS_B2_PILOT_PING_AN_BANK_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOT_PING_AN_BANK_2026-12-31.md) | **非美国 B2 首个发行人级试点**：平安银行（SZSE:000001）FY2025 年报原始摘录与候选桥；普通股权益 451,231 百万元、有形权益 437,903 百万元、EPS 对账；1/21 挂牌，后续见阶段 2 | 复核非美国 B2 来源、桥映射和政策边界的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE2_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE2_2026-12-31.md) | **非美国 B2 阶段 2**：平安银行保持候选完整；新增民生银行（SHSE:600016），账面可对但 NCI 对无形资产的分摊未披露；2 家发行人，后续见阶段 3 | 复核民生银行 NCI 缺口、阶段 B2 覆盖与政策边界的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE3_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE3_2026-12-31.md) | **非美国 B2 阶段 3**：新增兴业银行（SHSE:601166），普通股权益 821,716 百万元、EPS 基本 3.46 / 稀释 3.21 对账；可转债权益成分不作优先扣除；商誉和无形资产 NCI 分摊待补；3 家发行人，后续见阶段 4 | 复核兴业银行映射、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE4_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE4_2026-12-31.md) | **非美国 B2 阶段 4**：新增浦发银行（SHSE:600000），普通股权益 736,995 百万元、账面 22.13 元/股、EPS 基本 1.52 / 稀释 1.42 对账；全部其他权益工具作优先索取权；商誉和无形资产 NCI 分摊待补；4 家发行人，后续见阶段 5 | 复核浦发银行映射、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE5_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE5_2026-12-31.md) | **非美国 B2 阶段 5**：新增招商银行（SHSE:600036），普通股权益 1,095,418 百万元、账面 43.43 元/股、EPS 基本/稀释 5.70 对账；商誉和无形资产 NCI 分摊待补；5 家发行人，A 股独有银行全部进入候选批次，后续见阶段 6 | 复核招商银行映射、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE6_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE6_2026-12-31.md) | **非美国 B2 阶段 6（首个 A/H）**：农业银行一份 A 股年报覆盖 HKSE:01288 + SHSE:601288；普通股权益 2,767,182 百万元、账面 7.91 元/股、EPS 0.78 对账；商誉与无形资产 NCI 分摊待补；6 家发行人 / 7 条挂牌，后续见阶段 7 | 复核首个 A/H 共享证据、农业银行映射与覆盖统计的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE7_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE7_2026-12-31.md) | **非美国 B2 阶段 7（第二个 A/H）**：交通银行一份 A 股年报覆盖 HKSE:03328 + SHSE:601328；普通股权益 1,142,782 百万元、账面 12.93 元/股、EPS 1.08 对账；商誉和无形资产 NCI 分摊待补；7 家发行人 / 9 条挂牌，后续见阶段 8 | 复核交通银行 A/H 共享证据、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE8_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE8_2026-12-31.md) | **非美国 B2 阶段 8（第三个 A/H）**：工商银行一份 A 股年报覆盖 HKSE:01398 + SHSE:601398；普通股权益 3,859,602 百万元、账面 10.83 元/股、EPS 1.00 对账；商誉和无形资产 NCI 分摊待补；8 家发行人 / 11 条挂牌，后续见阶段 9 | 复核工商银行 A/H 共享证据、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE9_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE9_2026-12-31.md) | **非美国 B2 阶段 9（第四个 A/H）**：中国银行一份 A 股年报覆盖 HKSE:03988 + SHSE:601988；普通股权益 2,694,091 百万元、账面 8.36 元/股、EPS 0.74 对账；商誉和无形资产 NCI 分摊待补；9 家发行人 / 13 条挂牌，后续见阶段 10 | 复核中国银行 A/H 共享证据、NCI 缺口与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE10_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE10_2026-12-31.md) | **非美国 B2 阶段 10（第五个 A/H）**：建设银行一份 A 股年报覆盖 HKSE:00939 + SHSE:601939；普通股权益 3,463,434 百万元、账面 13.24 元/股、EPS 1.30 对账；单独列示土地使用权 11,548 百万元仅入影子备忘；商誉和无形资产 NCI 分摊待补；10 家发行人 / 15 条挂牌，后续见阶段 11 | 复核建设银行 A/H 共享证据、NCI 缺口、土地列示与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE11_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE11_2026-12-31.md) | **非美国 B2 阶段 11（第六个 A/H）**：中国人寿一份 A 股年报覆盖 HKSE:02628 + SHSE:601628；无其他权益工具、无商誉，普通股权益 595,205 百万元、账面 21.06 元/股、EPS 5.45 对账；仅无形资产 8,090 百万元 NCI 分摊待补；11 家发行人 / 17 条挂牌，后续见阶段 12 | 复核中国人寿 A/H 共享证据、reported-absent 成分与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE12_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE12_2026-12-31.md) | **非美国 B2 阶段 12（第七个 A/H）**：中国太保一份 A 股年报覆盖 HKSE:02601 + SHSE:601601；母公司无其他权益工具，普通股权益 302,143 百万元、账面 31.41 元/股、EPS 基本 5.56 / 稀释 5.54 对账；NCI 32,081 百万元含太保寿险永续债 20,134 百万元；商誉与无形资产 NCI 分摊待补；12 家发行人 / 19 条挂牌，后续见阶段 13 | 复核中国太保 A/H 共享证据、NCI 内永续债、可转债稀释与阶段 B2 覆盖的人 |
| [V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md](V4_PRIORITY_NONUS_B2_PILOTS_STAGE13_2026-12-31.md) | **非美国 B2 阶段 13（第八个 A/H，B2 适用范围候选来源覆盖完成）**：中国平安一份 A 股年报覆盖 HKSE:02318 + SHSE:601318；母公司无其他权益工具，普通股权益 1,000,419 百万元、账面 55.25 元/股、EPS 基本 7.68 / 稀释 7.44 对账；NCI 415,569 百万元，内含永续债金额未量化；商誉与无形资产 NCI 分摊待补；13 家发行人 / 21 条挂牌全部进入候选批次 | 复核中国平安 A/H 共享证据、可转债反稀释、NCI 永续债缺口与全量覆盖的人 |
| [V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md](V4_PRIORITY_EQUITY_GAP_CLOSURE_REGISTER_2026-12-31.md) | **优先队列权益桥剩余缺口统一登记册（修订 2）**：美国 8 条 + 非美国 B2 适用 13 家（21 家 / 29 条挂牌）；12 个 open-gap 主体（全部为非美国），商誉缺口 10 / 无形资产缺口 12；RNR 由 US8 阶段 5 关闭；12 家非美国年报负向检索未发现 NCI 分摊；候选可点估 6/21 | 复核优先队列全部剩余契约缺口、关闭条件与负向来源检索的人 |
| [V4_PRIORITY_EQUITY_BRIDGE_CANDIDATE_POLICY_2026-12-31.md](V4_PRIORITY_EQUITY_BRIDGE_CANDIDATE_POLICY_2026-12-31.md) | **候选政策 0.1（情景修订 2）**：CAS 商誉 NCI 份额=0，关闭 10 项非美国商誉缺口原因；无形资产 NCI 仍未决定，12 个 open-gap 主体和 6/21 家候选可点估；RNR 已由 US8 阶段 5 来源关闭；单独列示土地使用权纳入建设银行扣除；不改变公开 v4 | 复核候选政策规则、CAS 商誉依据与无形资产 NCI 未决边界的人 |
| [GIT_HISTORY_HYGIENE_2026-12-30.md](GIT_HISTORY_HYGIENE_2026-12-30.md) | Git 卫生复核：规划笔记取消跟踪、根目录脚本与文档归位、文档链接修正、CSV BOM、`.gz` 二进制标记；LFS/历史重写留在后续决策 | 复核仓库体积、归档规则与后续迁移方案的人 |
| [V4_PROFESSIONAL_CONTENT_PROGRAM_CLOSEOUT_2026-12-25.md](V4_PROFESSIONAL_CONTENT_PROGRAM_CLOSEOUT_2026-12-25.md) | 2026-12-25 专业内容升级关闭审计：五层诊断、契约边界、最终工件/验证与未解决项 | 读整体交付与剩余风险的人 |
| [V4_CURRENT_CANDIDATE_PROSPECTIVE_PREREGISTRATION_2026-12-25.md](V4_CURRENT_CANDIDATE_PROSPECTIVE_PREREGISTRATION_2026-12-25.md) | 当前候选的新前瞻预注册：1010 条未读结果样本，比较覆盖预读 −608（门限 −39），停止而非通过 | 复核发布边界的人 |
| [V4_COVERAGE_GAP_2026-12-25.md](V4_COVERAGE_GAP_2026-12-25.md) | 比较覆盖缺口上限审计：全样本 164/733 不可由数据修补；但 residual-income 金融子模型 71 行预读门通过，需另立子模型协议 | 评审候选设计的人 |
| [V4_RESIDUAL_INCOME_PROSPECTIVE_PREREGISTRATION_2026-12-25.md](V4_RESIDUAL_INCOME_PROSPECTIVE_PREREGISTRATION_2026-12-25.md) | residual-income 金融子模型 post-hoc 探索性前瞻计划（非确认）：71 行、预读全过、未读结果；不代表全候选通过 | 复核窄范围验证的人 |
| [V4_HK_FINANCIAL_ROUTE_EVIDENCE_2026-12-26.md](V4_HK_FINANCIAL_ROUTE_EVIDENCE_2026-12-26.md) | v4-only HK 金融路线证据改革：10 行走 residual-income 路径，comparable 190→200、residual comp70→80、signals22→30；旧预注册 superseded | 复核策略改动与重新预注册的人 |
| [V4_RESIDUAL_INCOME_GLOBAL_PROSPECTIVE_PREREGISTRATION_2026-12-26.md](V4_RESIDUAL_INCOME_GLOBAL_PROSPECTIVE_PREREGISTRATION_2026-12-26.md) | 新 policyHash 下全球 residual-income 探索性预注册：95行、comp80/80、30 vs28信号、预读过、未读结果、非确认；23/30 derived cash series（非outcome）、最早正式读取 2036-12-25，正式读取前 outcome-blind 守卫 | 复核新预注册与验证资格的人 |
| [V4_BANK_RESIDUAL_INCOME_INDEPENDENT_VALIDATION_2026-12-28.md](V4_BANK_RESIDUAL_INCOME_INDEPENDENT_VALIDATION_2026-12-28.md) | **已撤回（outcome 未读）**：银行 driver 1–3 年前瞻设计因 H1 恒等、fade 权重过小、模型/结果年份错位撤回；原件留审计，公开主张不变 | 复核银行模型验证设计的人 |
| [V4_BANK_RESIDUAL_INCOME_FY2025_SOURCE_FIELD_AUDIT_2026-12-28.md](V4_BANK_RESIDUAL_INCOME_FY2025_SOURCE_FIELD_AUDIT_2026-12-28.md) | **已撤回协议下的入场前参考审计**：42 个发行人、标准源五字段齐全 4/42、38/42 需附注；不读 FY2027–29 outcome，不再作为采集依据 | 复核未来 outcome 采集可行性的人 |
| [V4_BANK_RESIDUAL_INCOME_CAPTURE_READINESS_2026-12-28.md](V4_BANK_RESIDUAL_INCOME_CAPTURE_READINESS_2026-12-28.md) | **已撤回协议的采集前置（休眠）**：源审计可复现、42 发行人清单、读取日/逐字段证据预检；0 outcome、最低 30 未达成，不再采集 | 复核读取日前工程依赖与未来采集流程的人 |
| [V4_BANK_FIRST_FILED_SHARE_RECONCILIATION_2026-12-28.md](V4_BANK_FIRST_FILED_SHARE_RECONCILIATION_2026-12-28.md) | 9 家历史银行的首次申报锁定与每股/总额口径对账：CBSH FY2013 实例、SNV TCE 修正、股数桥、回购/并购/拆股及模型误差翻转；开发性，不是验证 | 复核首报口径与银行历史误差来源的人 |
| [V4_BANK_DESIGN_PRECHECK_2026-12-28.md](V4_BANK_DESIGN_PRECHECK_2026-12-28.md) | 入场前设计预检：H1 模型=基准、H3 差异低于 ROE 噪声、基数差中位 0.75–0.87pp、无未使用独立样本；结论不注册新验证 | 决定是否开新验证的人 |
| [V4_PREVIEW_RELEASE_PREFLIGHT_AND_UI_CONSISTENCY_2026-12-28.md](V4_PREVIEW_RELEASE_PREFLIGHT_AND_UI_CONSISTENCY_2026-12-28.md) | 研究预览发布预检（research-preview，releaseAllowed=true 但无匹配验证）+ 个股/自选/对比页可比、情景、拒估与安全边际条件核对及修复 | 复核研究预览发布文案与页面状态的人 |
| [V4_PREVIEW_ACCEPTANCE_2026-12-29.md](V4_PREVIEW_ACCEPTANCE_2026-12-29.md) | 拟发布 v4 研究预览首轮本地验收：折现率说明按版本、暂停筛选参考条数、报价日期/状态一致性预检；因首轮验收日报价全部超过 7 天暂缓推送，已被发布收尾批次替代（保留为历史） | 决定是否推送本批研究预览的人 |
| [V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md](V4_PREVIEW_RELEASE_WRAPUP_2026-12-29.md) | v4 研究预览发布收尾：历史验证/2015 发布样本冻结回放、当前政策诊断另存；报价/利率刷新为新批次 `c99f1480…`、dist 预检、上传门与完整门禁；按 `research-preview` 替换线上，自动筛选保持暂停 | 复核本批发布收尾的人 |
| [V4_BANK_FIRST_FILED_SCORING_PROVENANCE_2026-12-29.md](V4_BANK_FIRST_FILED_SCORING_PROVENANCE_2026-12-29.md) | CBSH/BNY/PB 五类银行评分字段与期末股数的首报来源、换算公式、同日期实际股数 BVPS；更正 PB 回购合计，并发现 CBSH XBRL 股数错位；冻结预检输入 | 扩展银行历史取数前复核来源与口径的人 |
| [V4_BANK_EARNINGS_SAMPLE_INVENTORY_2026-12-29.md](V4_BANK_EARNINGS_SAMPLE_INVENTORY_2026-12-29.md) | 银行下一财年 EPS 预测的未使用成熟样本盘点与样本量：仓库内合格新样本 0；0.5pp MMI 对上一财年约需 119 家；结论是不冻结、不评分，当前信号仍暂停 | 决定是否开下一轮银行验证的人 |
| [V4_SOFTWARE_FIRST_FILED_RECONCILIATION_2026-12-29.md](V4_SOFTWARE_FIRST_FILED_RECONCILIATION_2026-12-29.md) | 成熟软件五家首报对账：FCF/股权激励/股数/资本化软件/并购现金；解释可比值与情景值来源，单一口径敏感性显示 SBC 口径会换掉唯一可比公司但不增点估覆盖；不建议现在做软件专用模型 | 决定下一轮模型修复顺序的人 |
| [V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md](V4_OILGAS_DATA_AVAILABILITY_INVENTORY_2026-12-29.md) | 上游油气样本与数据可用性盘点：17 家候选（首批 EOG/DVN/COP/FANG/OXY 均 ok，PSX refused）；现有快照只有财务报表字段，缺产量/实现售价/套保/维持性资本开支；结论是需先做运营数据采购，本轮停在盘点 | 决定是否启动跨周期油气现金流研究的人 |
| [V4_SBC_CASH_SHADOW_2026-12-29.md](V4_SBC_CASH_SHADOW_2026-12-29.md) | 跨行业 SBC 现金口径影子评估：857 家所有者路径，扣 SBC 后 71 家估值下降（无上升）、28 家可比资格翻转；变化由路径与 payout 封顶决定而非 SBC 大小；说明扣 SBC 与未来稀释不重复计入；仅诊断不改模型 | 决定是否就扣 SBC 口径提正式提案的人 |
| [V4_OILGAS_TRIAL_COLLECTION_2026-12-29.md](V4_OILGAS_TRIAL_COLLECTION_2026-12-29.md) | 上游油气公开数据小批量试采 setup：EOG/DVN/FANG 身份核验（纠正 FANG CIK 误指 NMI）、FY2014 高/FY2016 低首份 10-K 定位与哈希冻结、四类数据点口径与维持性资本开支政策 | 推进跨周期油气现金流数据采购的人 |
| [WATCHLIST_COMPARISON_SAMPLE_AND_FREEZE_2026-12-29.md](WATCHLIST_COMPARISON_SAMPLE_AND_FREEZE_2026-12-29.md) | **准备材料；正式对照已暂停**：12 只 6 对样本与冻结证据保留为候选与页面回归材料；样本来自项目覆盖示例、未经用户确认为真实自选，且两侧估值状态分布不同，结果难以归因给工具；等用户发来一只股票与真实问题再做个股试用 | 查阅候选素材与页面回归材料的人 |
| [WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md](WATCHLIST_COMPARISON_RECORDING_RULES_2026-12-29.md) | 真实自选股对照试验记录规则 v0.2（**保留为可选记录模板；12 只正式对照已暂停**）：可计算翻转条件与证据触发条件分开记、EOG 练习例、12 只 6 对单人配对主试验、10 分钟首轮截点；记录 DVN/FANG 已核实口径修正 | 需要可选记录模板的人 |
| [V4_SINGLE_STOCK_TRIAL_ALPHABET_2026-12-29.md](V4_SINGLE_STOCK_TRIAL_ALPHABET_2026-12-29.md) | 个股试用记录（首例，已按复核修订并收口）：Alphabet「感觉过于低估」→ 报告 TTM EPS 19.15 与经营利润折算 10.48 差 $8.67（约45%）；单项临界值 base 15.75 / 折现 7.945% 仅为诊断，组合 25.57%+8.94% 达 415.76；补非经营资产粗算约 $22.36/股与 9M 2026 OCF−capex −$4.804B；下一条证据：增量经营现金流能否跟上 | 想看首个真实使用记录的人 |
| [V4_OILGAS_TRIAL_EXTRACTION_2026-12-29.md](V4_OILGAS_TRIAL_EXTRACTION_2026-12-29.md) | 上游油气试采四类数据点提取：6 份首份 10-K 的分品种产量、套保前实现售价、套保结算损益、总资本开支，逐项记录来源/单位/口径；维持性 capex 归为 unavailable-without-model；标注 FANG/DVN capex 口径缺口与 EOG 单位切换；交叉核对通过 | 推进跨周期油气现金流数据采购的人 |
| [V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md](V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md) | 银行 driver 1–3 年验证设计审计：在 outcome 未读时撤回；H1 恒等、fade 权重过小、模型/结果年份错位、等待不值得；含已消费 cohort 的开发性诊断 | 复核验证设计、撤回边界与后续路线的人 |
| [V4_RESIDUAL_INCOME_CASH_GAP_2026-12-26.md](V4_RESIDUAL_INCOME_CASH_GAP_2026-12-26.md) | global residual-income 现金流与 lineage：经评审接受 ALLY operating-lease 与 NLY direct-MSR capex 两项 one-issuer extensions → counted derived series 23/30、230年度行；WAL net-of-proceeds rejected sensitivity only；尚未写snapshot/未读outcome | 复核金融现金流数据改革与下一步封锁的人 |
| [POLICY.md](POLICY.md) | 公开口径 v3（线上 GitHub Pages 现行口径）：参数、拒绝/警告码、发布值文件与 manifest 结构、刷新与数据校验、覆盖清单替换 | 改发布值的人 |
| [CALCULATION.md](CALCULATION.md) | 模型、度量口径与计算边界（含公开口径对计算的影响） | 改公式/度量的实现者 |
| [DATA_SOURCES.md](DATA_SOURCES.md) | 数据源、传输模式、利率、快照与发布值生成 | 改数据层的实现者 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 分层、依赖方向、数据流与词汇表 | 第一次读代码的人 |
| [DESIGN.md](DESIGN.md) | 界面与交互的设计原则、实现约束、已知取舍 | 改 UI/视觉的人 |
| [DEVIATIONS.md](DEVIATIONS.md) | 每条用户可见的行为差异与理由（编号不复用） | 评审可见变更的人 |
| [PRODUCT_QUALITY_REVIEW_2026-12-22.md](PRODUCT_QUALITY_REVIEW_2026-12-22.md) | 专业工具参照下的质量复核、修复与修复后证据 | 评审成品质量的人 |
| [V4_UI_ACCEPTANCE_2026-12-20.md](V4_UI_ACCEPTANCE_2026-12-20.md) | §7.2 首屏、图表、手机卡片的自动验收、改前/改后证据与仍待做的真人试用 | 复核界面可读性的人 |
| [V4_REFRESH_RELEASE_REVIEW_2026-12-21.md](V4_REFRESH_RELEASE_REVIEW_2026-12-21.md) | 2026-12-21 刷新批次、安全降级、文案修订与发布前复核范围 | 复核本次发布的人 |
| [RELEASE_V2.md](RELEASE_V2.md) | v2 相对冻结 v1 的发布决定、全量差异、审计证据与回滚 | 发布与复核 v2 的人 |
| [RELEASE_V3.md](RELEASE_V3.md) | 官方 v3：相对冻结 v2 的发布决定、全量差异、审计证据与回滚 | 发布与复核 v3 的人 |
| [RELEASE_V4.md](RELEASE_V4.md) | v4 实验发布层：全量差异、七年检验结果、已知缺口与回滚 | 发布与复核 v4 的人 |
| [RELEASE_CLAIM_GATE.md](RELEASE_CLAIM_GATE.md) | 发布主张门：工程可发布性、实证门禁、独立复核与公开主张分层；2026-12-28 起 research-preview 在无当前政策匹配验证报告时可如实通过，validated 仍须同政策完整且全过证据 | 改发布门或对外表述的人 |
| [V4_MODEL_REPAIR_2026-12-23.md](V4_MODEL_REPAIR_2026-12-23.md) | v4 增长-派息恒等式、现金交叉核对与终值修复；上一轮前后对比 | 复核历史变更的人 |
| [V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_PLAN_2026-12-24.md) | 第二份独立评审后的修复实施方案（修订）：契约与路线分派、不变式、门禁、版本/证据治理及 W1–W5 验收 | 负责产品可靠性/数据契约修复的人 |
| [V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md](V4_PRODUCT_INTEGRATION_REPAIR_RESULT_2026-12-24.md) | W1–W5 本地实施结果：前后计数、哈希、币种变更台账、验证与边界 | 复核本地候选的人 |
| [V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md](V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md) | 下一步：policy r / CAPM cost / 现价隐含 discount 三角；432 owner complete，291 implied<CAPM，implied beta中位0.6369 vs Blume0.9252 | 复核风险定价/现价预期差异的人 |
| [V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md](V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md) | 下一步：用已报告总 capex 加一层 reinvestment 压力透镜；420 complete、294/126 below/above E0、capex/D&A中位1.20；不是 owner earnings | 复核 reinvestment/capex 证据的人 |
| [V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md](V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md) | 下一步：5年月度收益的 CAPM beta 与 V4 统一折现率对照；914条正 cost、377/537 高/低、总回报 ETF 稳健性 | 复核资本成本证据的人 |
| [V4_OWNER_CASH_BRIDGE_2026-12-25.md](V4_OWNER_CASH_BRIDGE_2026-12-25.md) | 下一步：OCF 口径的三年 owner cash bridge、SBC/维护资本开支扣减、top10对比与461/151覆盖 | 复核现金流质量的人 |
| [V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md](V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md) | 2026-12-25 内部专业内容升级：零增长价值、盈利增长占比、现价隐含增速/回报、边界自审与引用 | 复核估值专业度的人 |
| [V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md](V4_FUNDING_CONSISTENCY_REPAIR_RESULT_2026-12-25.md) | 2026-12-25 第一性原理复核：fundingRoe 封顶修复负终值、SMIC A/H 诊断、正 margin 假设说明、最终哈希与验证 | 复核本轮模型修复的人 |
| [V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md](V4_INDEPENDENT_REVIEW_REPAIR_RESULT_2026-12-24.md) | 独立复核发现的问题逐项修复：bundle 强约束、单一路径、实际估值币种、v3 恢复冻结、W5 e2e 与最终验证 | 复核最终候选的人 |
| [V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md](V4_INDEPENDENT_REVIEW_REPAIR_2026-12-23.md) | 4dc1f9a 独立评审修复：单位、回报率/折现率分离、再投资时点、共享内核、资格与现金证据 | 复核本轮模型修复的人 |
| [APPROVAL_V4.md](APPROVAL_V4.md) | v4 独立复核与批准包：冻结哈希、要看的点、复现命令、签署方式 | 独立复核者 |
| [FORECAST_VALIDATION.md](FORECAST_VALIDATION.md) | 维护者用的预测检验工具：怎么跑、历史研究跑数与官方口径跑数如何区分；n=4、不含终值的结果不能当作改官方口径的依据 | 复核或改官方口径的人 |

## 术语表

面向读者的词（内在价值、安全边际、折现率、终值、剩余收益、覆盖清单、快照、情景等）在产品方法页 `#/method` 的「术语表」里用日常语言解释。这里是维护者会遇到的内部用词：

| 词 | 含义 | 出现位置 |
| --- | --- | --- |
| 覆盖清单（universe） | 产品公开覆盖、随数据提交的股票列表，快照、搜索目录和发布值必须与 `scripts/watchlist.json` 一致 | POLICY、DATA_SOURCES |
| 发布值文件（artifact） | `public/data/intrinsic/v3.json`：自选 / 对比 / 方法页只读的发布数值；代码路径与字段名保留英文 artifact；v2 冻结保留复现 | POLICY、DATA_SOURCES、RELEASE_V3 |
| 校验 / 门禁（gate） | `npm run verify` 与 CI 的自动检查；发布值的专用检查是 `npm run verify:data` | 全部 |
| 公开口径（policy） | 决定发布值的固定参数与规则，带版本号；代码在 `src/lib/policy.js` | POLICY |
| 快照（snapshot） | 某天抓取并提交的季度基本面数据（`public/data/<MARKET>-<CODE>.json`） | DATA_SOURCES |
| 内核（kernel） | `src/lib/dcf.js` 的公式函数；`calGr2fv` 已冻结（frozen），不再改 | ARCHITECTURE、CONTRIBUTING |
| 红线 / 护栏 | 不可越过的项目约定：内核冻结、只改显示边界、可见差异必须写 DEVIATIONS | CONTRIBUTING |
| 契约（contract） | 模块之间、或测试与代码之间约定的行为与字段 | ARCHITECTURE |
| 兜底（fallback） | 首选来源/输入不可用时的次选值；发布值里缺失利率的 10% 是明确标注的兜底 | CALCULATION、DATA_SOURCES |
| 熔断 / 限流 / 令牌桶 | 数据层防止连续失败与超频的内部机制（circuit breaker / rate limiter / token bucket） | DATA_SOURCES |
| 夹具（fixture） | 测试里使用的固定数据文件 | CONTRIBUTING |
| 扣非 / 拆股重述 | 金融数据术语：扣除非经常性损益后的每股收益；把历史每股数字按后来的拆股口径重算 | DATA_SOURCES |

写作约定：面向读者的文案用第一列的日常说法（「覆盖清单」「发布值文件」）；英文技术词只保留在代码、路径和字段名里，正文首次出现时用括号注明一次。

## 维护约定

- 用户可见行为变化 → `DEVIATIONS.md` 加一条（带理由与位置）。
- 发布口径参数、代码、发布值文件结构 → `POLICY.md`；改 `POLICY_V1` 必须同时升版本与 hash，并重跑 `npm run intrinsic`。
- 升版发布 → 在同一冻结数据上做全量前后差异，写 `RELEASE_V<版本>.md`，归档上一版工件。
- 数据结构、来源与降级 → `DATA_SOURCES.md`。
- 分层、词表与依赖方向 → `ARCHITECTURE.md`。
- 计算边界与度量 → `CALCULATION.md`；设计规范与取舍 → `DESIGN.md`。
- 合入前跑 `npm run verify`；改 UI 再跑 `npm run test:e2e`。文档只改路径/措辞时也跑一次，确保 README 里的门禁链没被改坏。
