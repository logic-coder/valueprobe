# v4 银行 residual-income 验证：outcome 采集前置就绪（2026-12-28）

状态：**预读工程就绪、outcome 仍未读取**。本文件不是验证结果，也不改变冻结的银行验证协议、ledger、评分器、十年协议、30 信号、公开主张或 23 条历史现金流序列。它关闭的是读取日之前能完成的工程依赖：FY2025 源字段审计的确定性复现，以及未来 first-filed 年报字段的 outcome 捕获前置。

> **2026-12-28 后续状态：该银行前瞻注册已因设计缺陷撤回（outcomeRead=false、outcomesRead=0），不再需要为 2027–2029 packet 继续采集工程。** 本文件的源审计复现、捕获计划和预检工具仍作为可复用工件保留；撤回说明见 [V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md](V4_BANK_DRIVER_VALIDATION_DESIGN_AUDIT_2026-12-28.md)。

## 1. 现在已关闭的依赖

1. **源字段审计可复现**：原始 64 个来源文件（31 个 SEC companyfacts、33 个 A/H 年度报表缓存）的 SHA-256 已固化；FY2025 审计只依赖已提交的紧凑快照和构建器，`--check` 不要求未提交的 `tmp-*` 目录。
2. **获取层可重建**：US 与 A/H 的获取脚本已进入正式脚本目录；重新抓取原始缓存后可用 `--check --verify-raw` 校验哈希并重建快照。
3. **outcome 捕获已有冻结工作清单**：42 个 canonical 发行人、41 个 model-covered、38 个有 FY2025 标准源字段缺口；清单不含任何 outcome 金额，`pairedIssuersAchieved=0`、`outcomeRowsCaptured=0`。
4. **未来 packet 有强校验预检**：读取日守卫、future-year 行提前出现拒绝、first-filed 来源及验证说明、逐字段证据、派生字段公式/构成、金额类型、重复/未知发行人、claim 状态均会被检查；预检失败不进入评分。

## 2. FY2025 审计的可复现链

- 紧凑快照：`scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz`
  - 内容摘要 `83d6fdfa59568135ff4ae3b5e3fc335ed7fc16fa25ac7aba85a5b3f9dee4bb06`
  - 原始文件摘要 `90a3e7b20576cca951abdce85db5050a69d3ad4a6b2f0c2d68e09a98ebde1319`
  - 64 个原始文件：31 个 SEC FY2025 10-K facts 文件 + 30 个 A 股三表文件 + 3 个汇丰年度报表文件。
- 已更新审计证据：`docs/evidence/v4-bank-residual-income-outcome-source-audit-2025.json`（SHA-256 `86b9bcedc9532158acb43fb6a4bf6c180825f68b679ba9f086a04ea814daded8`）。除新增 `sourceSnapshot` 元数据外，内容与 `559b1e6` 的已复核审计逐项一致。
- 快照只保留 `form=10-K`、`end=2025-12-31`、`filed>=2026-01-01` 的 SEC facts，以及 `REPORT_DATE=2025-12-31` 的 A/H 年度行；不含 FY2026 基线或 FY2027–FY2029 outcome 行。
- 构建器：`scripts/research/v4-bank-residual-income-source-audit.mjs`
  - `--prepare` 从原始缓存生成快照；`--write` 生成审计；`--check` 从已提交快照确定性重建审计并逐字节比较；`--check --verify-raw` 还核对原始文件哈希和快照重建。
  - `npm run verify` 已包含 `research:v4:bank-residual-income-source-audit:check`；该检查不需要 `tmp-*`。
- 获取脚本：
  - `node scripts/research/fetch-v4-bank-residual-income-source-us.mjs`
  - `python scripts/research/fetch-v4-bank-residual-income-source-ah.py`
  - 默认原始目录为 `tmp-bank-outcome-audit/`；可用 `--out-dir` / `--force`。

## 3. outcome 捕获前置

- 工作清单：`scripts/research/v4-bank-residual-income-outcome-capture-plan-2026-12-28.json`
  - **已标记 `status=withdrawn-before-outcome-read`**；`outcomeRead=false`、`pairedIssuersAchieved=0`、`outcomeRowsCaptured=0`。原字段需求、来源缺口和读取日仅留档，不再采集。
  - 42 个 issuer cluster，31 US / 10 A-share / 1 HK；41 个有冻结模型路径；NASDAQ:FCNCA 仍在分母中但 model-uncovered。
  - FY2025 参考审计中标准源五字段齐全 4/42，需附注/权益变动表 38/42；这是入场前参考，不是 outcome。
- 预检器：`scripts/research/v4-bank-residual-income-outcome-capture.mjs`
  - 该注册已撤回；`--check-packet` / `--score-packet` 对已撤回 registration **无条件拒绝**，并在读取 packet 文件前退出。`--write-plan` / `--check-plan` 仍用于校验冻结工件和撤回状态。
  - 以下逐字段规则是撤回前实现的采集预检逻辑，仅作为未来新 registration 的参考，不适用于本注册。原读取日/年份行校验仍保留在库函数中。
  - 每个金额必须有 `evidence[field]`，包含 `basis`（reported/derived）、与金额一致的 `value`、非空 `locator`；派生值还必须有 `formula` 和带数值的 `components`。
  - 每行来源除冻结评分器要求的 `firstFiled/accession/form/filed` 外，预检还要求非空 `firstFiledEvidence` 说明如何确认最早申报；这是采集前置的加强要求，不改变冻结评分器。
  - 该预检不写结果、不自动抓取 outcome，也不会替代冻结的 `scoreBankValidation`；通过后才由既有读取日守卫决定哪些 horizon 可评分。
- 命令：

```powershell
npm run research:v4:bank-residual-income-outcome-capture
npm run research:v4:bank-residual-income-outcome-capture:check
 # 注册已撤回；packet check/score 会被拒绝，不要对 FY2027–FY2029 采集或评分。
```

## 4. 原计划的时间依赖（已随撤回失效）

以下是撤回前的原计划时间依赖，现在不再是待办；本次撤回未读取任何 outcome：

- FY2026 年末 TCE baseline 与 FY2027–FY2029 的 first-filed 年度报告尚未存在；没有可用 outcome，不能开始评分。
- 最早 1 年读取 **2028-05-01**（FY2027），2 年 **2029-05-01**，3 年 **2030-05-01**。
- 最低 **30 个 paired 发行人**尚未达到（当前 0 个）；不通过删除样本、补零或放宽条件来凑数。
- 以下 38 个发行人仍需要在未来年报中做附注级提取；FY2027–FY2029 的每个实际报告年都要重新按 first-filed 规则采集并附证据。

| 发行人 | 名称 | 市场 | FY2025 参考审计中的 requires-note 字段 |
| --- | --- | --- | --- |
| HKSE:00005 | 汇丰控股 | HK | tangibleCommonEquity, commonDividends |
| NASDAQ:BOKF | BOK FINANCIAL CORP | US | tangibleCommonEquity, commonIssuance |
| NASDAQ:CBSH | COMMERCE BANCSHARES, INC. | US | netIncomeToCommon, tangibleCommonEquity, commonDividends, commonIssuance |
| NASDAQ:FCNCA | FIRST CITIZENS BANCSHARES INC /DE/ | US | commonDividends, commonIssuance |
| NASDAQ:HBAN | Huntington Bancshares Incorporated | US | commonRepurchases, commonIssuance |
| NASDAQ:NTRS | NORTHERN TRUST CORP | US | tangibleCommonEquity |
| NASDAQ:UMBF | UMB FINANCIAL CORP | US | commonDividends |
| NASDAQ:VLY | Valley National Bancorp | US | tangibleCommonEquity |
| NYSE:ALLY | Ally Financial Inc. | US | commonIssuance |
| NYSE:AXP | AMERICAN EXPRESS CO | US | commonDividends |
| NYSE:BAC | BANK OF AMERICA CORP /DE/ | US | commonDividends, commonIssuance |
| NYSE:C | Citigroup Inc | US | commonDividends, commonIssuance |
| NYSE:CFG | CITIZENS FINANCIAL GROUP INC/RI | US | commonIssuance |
| NYSE:FITB | Fifth Third Bancorp | US | commonDividends |
| NYSE:FNB | FNB CORP/PA/ | US | tangibleCommonEquity, commonIssuance |
| NYSE:HOMB | HOME BANCSHARES, INC. | US | tangibleCommonEquity |
| NYSE:JPM | JPMORGAN CHASE & CO | US | commonDividends, commonIssuance |
| NYSE:KEY | KeyCorp | US | commonDividends, commonRepurchases |
| NYSE:PB | PROSPERITY BANCSHARES, INC. | US | commonIssuance |
| NYSE:PNC | PNC Financial Services Group, Inc. | US | tangibleCommonEquity, commonIssuance |
| NYSE:PNFP | PINNACLE FINANCIAL PARTNERS, INC. | US | commonRepurchases, commonIssuance |
| NYSE:RF | Regions Financial Corporation | US | commonIssuance |
| NYSE:SCHW | SCHWAB CHARLES CORP | US | commonDividends |
| NYSE:SSB | SOUTHSTATE BANK CORP | US | tangibleCommonEquity |
| NYSE:STT | STATE STREET CORPORATION | US | tangibleCommonEquity, commonDividends, commonIssuance |
| NYSE:TFC | TRUIST FINANCIAL CORPORATION | US | commonIssuance |
| NYSE:WAL | WESTERN ALLIANCE BANCORPORATION | US | commonDividends |
| NYSE:WFC | WELLS FARGO & COMPANY/MN | US | tangibleCommonEquity, commonIssuance |
| SHSE:600000 | 浦发银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SHSE:600016 | 民生银行 | A-share | netIncomeToCommon, tangibleCommonEquity, commonDividends, commonRepurchases, commonIssuance |
| SHSE:600036 | 招商银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601166 | 兴业银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601288 | 农业银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601328 | 交通银行 | A-share | netIncomeToCommon, tangibleCommonEquity, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601398 | 工商银行 | A-share | netIncomeToCommon, tangibleCommonEquity, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601939 | 建设银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SHSE:601988 | 中国银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |
| SZSE:000001 | 平安银行 | A-share | netIncomeToCommon, commonDividends, commonRepurchases, commonIssuance |

## 5. 与冻结体系的关系

- 冻结银行协议 SHA `9c42b5c9…`、ledger SHA `0a398ad3…`、十年协议 SHA `9776e3b7…` 均未改动。
- FY2025 审计的五个字段定义、样本、`requires-note` 判定与修正后的计数均未改动；只新增可复现元数据、捕获前置和测试。
- outcome packet 预检的额外证据要求只用于正式 outcome 采集工作流，不改变冻结评分器的覆盖规则、误差指标或 public claim。
- 既有 23 条历史现金流 series 仍为维护状态，本工作不触碰。

## 6. 工件与测试

- 源快照：`scripts/research/v4-evidence/v4-bank-residual-income-source-snapshot-2025.json.gz`
- 源审计构建/检查：`scripts/research/v4-bank-residual-income-source-audit.mjs`
- 捕获计划/预检：`scripts/research/v4-bank-residual-income-outcome-capture.mjs`
- 捕获计划工件：`scripts/research/v4-bank-residual-income-outcome-capture-plan-2026-12-28.json`
- 测试：`tests/unit/v4-bank-outcome-source-audit.test.js`（6）、`tests/unit/v4-bank-outcome-capture.test.js`（5）
- outcome 预检测试只使用明确标记的 2030 合成 fixture，证明读取日、证据、来源与评分器集成；不写入任何真实 outcome。
- 独立复核 PASS（无 P0/P1）：审计计数与冻结文件未改、快照仅含 FY2025、读取日与证据缺失/错配均被拒绝；其可选 P2 的 A/H 获取脚本部分失败退出码已修。

本文件不宣称“已通过验证”；当前没有 outcome 数值，最早仍为 2028-05-01。
