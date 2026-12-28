# v4 银行 residual-income 1–3 年 outcome 的 FY2025 源字段可得性审计（2026-12-28）

状态：**入场前数据源可得性审计**。它只检查 FY2025 已完成年度报告在公开标准数据源中的字段覆盖，不读取、不评分 FY2027–FY2029 outcome；不修改已冻结的银行验证协议、十年探索性协议、30 信号、公开主张或 23 条历史现金流序列。

> **2026-12-28 后续状态：本审计所服务的银行前瞻注册已在读取任何 outcome 前撤回**（原因见 [V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md](V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md)）。本文件仅保留为入场前来源覆盖与可复现研究记录；不再有 FY2027–FY2029 采集待办。

## 1. 目的

冻结的银行验证协议要求 1–3 年普通股净利润、期初 TCE、TCE 增长、普通股现金股利、普通股回购和发行。未来三年结果必须来自 first-filed 年度报告。为提前识别采集风险和需要人工/附注提取的字段，本次用 42 个 canonical 发行人（31 美国、10 A 股、1 汇丰）最新已完成的 **FY2025** 做源字段审计。FY2025 在决策日 2026-12-28 之前，是入场前数据，不是验证 outcome。

## 2. 方法与源

- 美国 31 家：SEC companyfacts，按 2025-12-31 期间、2026 年首次提交的 10-K 选择最早 filed fact；优先直接标签，缺失时尝试明确披露的备选标签并标注 derived/requires-note。
- A 股 10 家：akshare/Eastmoney 年度资产负债表、利润表、现金流量表（2025-12-31，年报公告日多为 2026-03-21/31）。
- 汇丰（HKSE:00005）：akshare/Eastmoney 年度三表（2025-12-31）；该源 2025 资产负债表只返回部分项目。
- 状态定义：`direct` = 源中明确列示；`derived` = 由明确列示的源项目按固定算式得到；`requires-note` = 标准源没有可直接归属于协议定义的项目，必须从 first-filed 年度报告附注/权益变动表/现金流量表取得并核对。`requires-note` 不等于数据不存在，更不等于零。
- 审计对象为 42 个 issuer cluster；5 个 A/H 双重上市的 H 行与 A 行共享同一经济结果，不另作独立审计。

## 3. 覆盖结果

| 字段 | 美国 31 direct/derived/requires-note | A 股 10 direct/derived/requires-note | 汇丰 1 direct/derived/requires-note | 合计 42 direct/derived/requires-note |
| --- | ---: | ---: | ---: | ---: |
| 普通股净利润 | 29 / 1 / 1 | 0 / 0 / 10 | 1 / 0 / 0 | **30 / 1 / 11** |
| 有形普通股权益（TCE） | 0 / 21 / 10 | 0 / 7 / 3 | 0 / 0 / 1 | **0 / 28 / 14** |
| 普通股现金股利 | 18 / 1 / 12 | 0 / 0 / 10 | 0 / 0 / 1 | **18 / 1 / 23** |
| 普通股回购 | 28 / 0 / 3 | 0 / 0 / 10 | 1 / 0 / 0 | **29 / 0 / 13** |
| 普通股发行 | 9 / 5 / 17 | 0 / 0 / 10 | 1 / 0 / 0 | **10 / 5 / 27** |

- **五个字段全部可由标准源直接/派生得到：仅 4/42 个发行人**（NYSE:BNY、NYSE:COF、NYSE:MTB、NYSE:USB）；其余 **38/42 至少一个字段 requires-note**。
- 标准源覆盖表明仅靠自动化的标准数据源远不足够；但协议本来就以 first-filed 年度报告为最终来源，所以这不是“验证不能做”，而是明确了必须提前完成的附注提取工作。

## 4. 分市场缺口

### 美国（31）

- 普通股净利润：29 direct + 1 derived，CBSH 缺 preferred attribution 证据需附注。
- TCE：21 derived，10 requires-note（BOKF、CBSH、NTRS、VLY、FNB、HOMB、PNC、SSB、STT、WFC）；主要缺 preferred carrying value、商誉/无形资产组合或零值证据。
- 普通股现金股利：18 direct + 1 derived（PB 因优先股在外为 0，可用 `PaymentsOfDividends` 直接归为普通股现金股利），12 requires-note（CBSH、FCNCA、UMBF、AXP、BAC、C、FITB、JPM、KEY、SCHW、STT、WAL）；公司常只给 total dividends + 优先股股利/或仅宣告股利，需拆分实际普通股现金股利。
- 普通股回购：28 direct，HBAN、KEY、PNFP requires-note。
- 普通股发行：9 direct + 5 derived（MTB、NTRS、FITB、HOMB、SCHW 用 `ProceedsFromStockOptionsExercised` 等员工计划行），17 requires-note；PNFP 的 `ProceedsFromIssuanceOfCommonStock` 为负（−21,101,000），不计为直接可用，需先对账；缺标签不等于零，需从 10-K 现金/权益变动表确认。

例：JPM 的 FY2025 TCE 可由 parent common equity − goodwill − intangibles 派生，但 `PaymentsOfDividends` 未直接拆分普通/优先现金股利，且无普通股发行现金标签，因此这两个字段 requires-note。

### A 股（10）

- TCE 可由 `TOTAL_PARENT_EQUITY − OTHER_EQUITY_TOOL − GOODWILL − INTANGIBLE_ASSET` 得到的有 7 家；600016、601328、601398 的 GOODWILL/INTANGIBLE 标签缺失，requires-note。
- 普通股净利润：`PARENT_NETPROFIT` 都有，但其他权益工具（优先股/永续债）持有者分配需从年报附注取得，全部 10 家 requires-note。
- 普通股股利：年度源只有 `ASSIGN_DIVIDEND_PORFIT`（分配股利、利润或偿付利息的合并口径），无法分离普通股现金股利，10 家 requires-note。
- 普通股回购、发行：标准年度三表无可用直接现金行，10 家 requires-note；`TREASURY_SHARES`、`RECEIVE_ADD_EQUITY` 多为空，不能填零。

### 汇丰（1）

- 2025 年源有 `股东应占溢利`（= 148,321,737,600 HKD；`除税后溢利` 162,583,172,800 = 股东应占溢利 148,321,737,600 + 永久资本证券持有人应占溢利 8,315,070,400 + 少数股东损益 5,946,364,800），因此普通股净利润为 **direct**，不能再减一次永久资本证券。
- TCE 与普通股现金股利仍 requires-note：2025 年标准源缺 `其他权益工具`、`无形资产`、`商誉`，且 `已付股息(融资)` 未拆分优先/普通；需用 first-filed 20-F/港交所年报核对。普通股回购/发行为 direct。

## 5. 对冻结协议的影响

- **不改变** outcome 定义、样本、最小 30 家、读取日或任何冻结协议；本次没有读取或评分任何 FY2027–FY2029 outcome。
- 结论是执行风险：若只依赖标准数据源，42 个发行人只有 4 个五字段齐全；剩下 38 个需要 first-filed 年报/附注人工或半自动提取。按协议规定，如果附注也无法证实任一成分，该 horizon 仍必须 unresolved，不能零填。
- （原计划，已随撤回失效）需要在 2028-05-01 第一次读取前完成 FY2026 基线 + 至少 30 个 paired 发行人的 FY2027–FY2029 outcome 提取；本项不再执行。
- （原计划，已随撤回失效）原建议的 pre-outcome 采集顺序仅留作来源覆盖记录，不再作为采集指令。

### 5.1 可复现构建链

- 已提交紧凑快照 `scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz`：保留本审计实际使用的 FY2025 SEC 10-K facts 与 A/H 年度报表行；不包含 FY2026–FY2029 的 outcome 窗口。
- 快照固化原始 64 个来源文件的 SHA-256（31 个 US companyfacts + 33 个 A/H 年度报表缓存）；获取脚本、构建器和 `--check` 已进入正式脚本目录，不再依赖未提交的 `tmp-*` 目录才能重建审计。
- 构建/校验命令：

```powershell
node scripts/research/v4-bank-residual-income-source-audit.mjs --check
node scripts/research/v4-bank-residual-income-source-audit.mjs --check --verify-raw
```

- 已使用原始缓存验证：`--check --verify-raw` 退出 0，64 个来源文件哈希、快照重建和审计重建全部一致。去除新增的 `sourceSnapshot` 元数据后，本版审计内容与 `559b1e6` 逐项一致；字段计数和结论未变。
- outcome 采集前置（捕获工作清单、读取日守卫、逐字段证据与 first-filed 核验）见 [V4_BANK_RESIDUAL_INCOME_CAPTURE_READINESS_2026-12-28.md](V4_BANK_RESIDUAL_INCOME_CAPTURE_READINESS_2026-12-28.md)。

## 6. 文件

- 审计 evidence：`docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json`（42 个发行人逐字段状态、方法、可用值/证据）
- 冻结银行验证报告：`docs/V4_BANK_RESIDUAL_INCOME_INDEPENDENT_VALIDATION_2026-12-28.md`
- 冻结协议：`scripts/research/v4-bank-residual-income-validation-protocol-2026-12-28.json`

本审计不读取/评分结果期 outcome；当前没有“比简单基准好多少”或“最差一成有多差”的数值，最早仍为 2028-05-01。
