# V4 刷新与发布前复核（2026-12-21）

> **后续股本科比修复（同日）**：本文记录的是 26 信号的刷新快照。随后以 SEC 最新封面股数修复回退源市值/股数证据，安装 batch `6778f4bb…`：887 valued、232 refused、85 signals、9 valued 中 unit_unverified、publish partial 62。详见 [V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md](V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md)。

复核基于 `df6c8b6dd84921edb41476300e28ff2533f1c216` 的干净工作区。按用户当次明确授权，本轮重新检查前端文案和文档、刷新股票数据，并在修改通过验证后提交推送 `main`；推送会自动触发 Pages 部署。本报告不把尚未执行的部署写成已成功，也不把整份 V4 修复交接标成完成：§4、§6、真人三分钟试用和 §8 仍未完成。

## 结论与必须说明的变化

- 股票数据已实际刷新并安装为 **2026-12-21** 批次。`publish.status=partial`、`blocked=[]`，披露 22 个标的保留上一版基本面；结构与可复现性门通过。批次为 `4fcb68a02f507d4d85ccc7a530b9da1649c0c62f587012cfd0817cf211eff6a5`。
- 仍是 v4 政策、仍是 V4.4「可比双边际 10%」规则，但生产信号从 **52 → 26**，估值覆盖从 907 → 901（拒绝 212 → 218）。这是新快照、新价格及单位证据状态下的结果，不能解读成模型或规则被调松/调紧。
- 尤其要披露：在已估值标的中，`unit_unverified`（有值但暂不发布可比安全边际）从 **415 → 773**。主要不是新代码把原来有单位证据的标的改坏，而是本轮多数美股参考报价来自不含 marketCap 的回退源，快照在无法确认拆股/每股基数时把 `share_basis_unverified` 设为真，政策据此给 `SHARE_BASIS_UNVERIFIED` 并撤下边际。旧版没有这一轮的降级旗标。该安全降级必须随刷新一起披露。
- 前端/文档复核修正了数处会让读者理解过满的文案；验收证据、README 和数值文档中的当前批次值已更新，旧日期报告保留并标明是历史快照。自动验收通过；未读代码者三分钟试用仍未做。

## 当前发布输入（安装后实测）

| 文件 | 字节 | SHA-256 | 关键内容 |
| --- | ---: | --- | --- |
| `public/data/intrinsic/v4.json` | 3,424,317 | `314d1f2266db2f9fc2419d5ee39993df258659cce8d242f7a141c2ed82749871` | generatedAt 2026-12-21；policyHash `d4373998216b7f5f90b5c41732f0721cfe3b6385a6d537db6b3e895ce04dc152` |
| `public/data/intrinsic/v3-current.json` | 2,669,954 | `2ada5e94b23323f1b986274fbea8ab14701eb3a1908ad14f649d459576e7f916` | 同批当前快照比较臂；policyHash `5c2a3859dd7605cbdce1076d1ed58e1f362f61bfed41c859fcfca83458c9a91b` |
| `public/data/signals.json` | 53,124 | `11112f1c7fc0b0ed6538dcf22208d83fb2a1e8d31e4c4a06aad8c3858fdaf48a` | active；26 条，两臂同报价、同日期、同币种且均可比 |
| `public/data/manifest.json` | 169,155 | `6b6dc9d439aebd45762d9a03c08b047573e28edf596c9225b091c398d1a86a44` | generatedAt 2026-12-21；1123 个文件 |
| `public/data/publish.json` | 1,301 | `ad6a194b07ae1b8007a213714680ba852dd02cb54bdecabaabe6a1b318eb22d0` | partial；批次与上一批次见下 |

刷新前 v4 文件 SHA-256 为 `31a0d629…`、v3-current 为 `c3751777…`、signals 为 `5ccfc10d…`（均为 2026-12-15 数据）。冻结的 `public/data/intrinsic/v3.json` 保持原样：2,641,618 字节，`1244cdbaed5b387a0e3958ef5a8921a49b6fdfc185e2ba21e1f8f168550bce33`。`publish.previousBatch` 是 `a619fdd16b7939c5f0bb4a36fa8d341716dc8cbb17441bef93858c5699c1654c`。更早日期报告里的批次值仍在当时有效，当前值以本表为准。

覆盖拆分（已估值 901，拒绝 218）：`NO_EPS 52`、`NON_POSITIVE_EPS 76`、`NO_GROWTH 125`、`INDUSTRY_MODEL_PENDING 3`、`CASH_UNRECONCILED 52`、`UNSTABLE_BASE_REGIME 13`、`BASE_QUALITY_INSUFFICIENT 12`、`UNIT_UNRECONCILED 10`。模型 owner 1022 / residual 97；生产币种 CNY 50 / USD 1018 / HKD 51。

## 刷新过程与披露的保留项

- 刷新最初按普通串行主机通道运行时很慢。最终命令接口支持 `--workers=N`（1–32）及 `--resume=1 --stage=<临时目录> --install=1`；传输层明确选择每主机 1–4 条并行通道（24 workers 时 4 条），各通道仍遵守主机节奏、重试和等待。性能优化不改变字段或安装格式，并有并发上限单测。
- 第一次全部抓取完成后在生成当前 v3 比较臂时拒绝安装：`snapshot unit metadata incomplete: NYSE:BRK.B (source unit conflict)`。原因是 EDGAR 回退解析没有读渲染报表标题的 XBRL 单位。修复为从 EPS 与现金流的渲染报表标题读取明确的 ISO 币种（实际为 `- USD ($)`），保存来源和每财年币种后重新抓取该标的，再由同一门重新生成；没有手填或覆盖估值。由此产生的临时 HTML 不属于提交内容。
- 最终 partial 的 22 个只保留上一版基本面：NASDAQ:BZ、FUTU、HTHT、NTES、ORKA、REG、TECH；NYSE:AES、CHT、HXL、KB、KIM、OSK、RDY、SKYD、SYY、TLK、UMC、VIPS、WIT、WPC、ZTO。能取得新报价的记录可更新报价并核对日期；基本面无法验证的保留项由 `publish.partial` 明示，不宣称全部更新成功。
- `npm run verify:data -- --check-lineage` 在安装后的新批次通过：政策哈希、复算、manifest 1123 个文件、当前 v3 比较臂、活动信号策略及批次谱系均一致。默认 `verify:data` 的工件日期为新当天（0 日）；它退出 0，唯一提示是 `publish partial — 22 kept/limited item(s)`。门禁摘要把各类 warning 都列在 freshness 标题下，但这里不是年龄过期，而是已披露的 partial 保留项。

## 当前可比性分布与信号变化

| 项目 | 2026-12-15 基线 | 2026-12-21 刷新 | 说明 |
| --- | ---: | ---: | --- |
| universe | 1119 | 1119 | 不变 |
| valued | 907 | 901 | 见覆盖拆分 |
| refused | 212 | 218 | 同上 |
| v3-positive（同批当前 v3） | 220 | 224 | 比较臂重新按当前快照计算 |
| 生产 V4.4 信号 | 52 | 26 | 两臂均可比且边际均至少 10% |
| 从 v3 正收益中移除 | 168 | 198 | 规则身份未改 |
| 冻结 V4.3 历史清单 | 138 | 138 | 仅历史回放 |
| 相对 V4.3 移除 / 新增 | 86 / 0 | 112 / 0 | 仍不回退到 v3 |

已估值 901 个中，`comparisonStatus`：无限制 105、`unit_unverified` 773、`historical` 22、`cash_scenario` 1。旧已估值 907 个中分别 468、415、23、1。当前最常见警告包括 `SHARE_BASIS_UNVERIFIED` 983（可按多个警告重叠计数）、`CASH_PERIOD_LAG` 750、`BASE_TREND_ADJUSTED` 601、`PAYOUT_DERIVED` 542、`REGIME_UNCERTAIN` 204、`STALE_DATA` 197、`NO_WINDOW_ZERO_START` 145、`CASH_UNAVAILABLE` 131、`GROWTH_ABOVE_RETENTION` 57。

源码链条：`scripts/snapshot.mjs` 的第 467–481 行在美股市场资本化缺失、无法验证拆股基数且旧快照有该标的时设置 `share_basis_unverified`（外国申报人则直接 `unit_unreconciled`）；`src/lib/policy.js` 第 382 行发 `SHARE_BASIS_UNVERIFIED`，第 581–584 行映射成 `unit_unverified` 并把可比边际设为 null。`marginOfSafety` 非可比时为 null，默认估值仍展示。

代表性变化：工商银行 SHSE:601398 仍为 ¥10.72，报价 ¥8.93→¥8.73（报价日 2026-12-18），默认边际 16.70%→18.56%，更严假设价值 ¥9.57、边际 6.69%→8.78%。长和 HKSE:00001 是新的首条 V4.4 信号：报价 HK$62.50，v4 评估值 HK$81.73 / 23.53%，同批 v3 HK$97.89 / 36.15%。CMCSA 现为 COMCAST CORP、$82.60 估值、$26.62 报价、`unit_unverified` 所以边际 null；MSFT $225.08 估值、$452.15 报价、同样 `unit_unverified`、边际 null（旧值 $228.55）。华润置地 HKSE:01109 情景值 HK$23.20、报价 HK$26.42；AAPL $136.65；BRK.B $118.33；这些数字仅代表本批静态输入，不是投资建议。

## 前端文案修正

- 现金上调条件不再说成「最近三个连续年度全为正」：现金证据是最新三个连续财年有非空每股自由现金流观察，并且它们的中位数为正。中英文同步。
- 英文 `basis_line` 不再把混合后的起点叫做 EPS：显示「Per-share base …」，对应实际传入的混合基数；中文原本就是中性。
- 终值描述区分报告币种：已发布默认值 CNY 3%、USD/HKD 4%，并受折现率减 2 百分点上限；v4 在 `REGIME_UNCERTAIN` 且起始增长为 0% 时使用 0% 终值。`NO_WINDOW_ZERO_START` 和 `dcf_terminal_desc` 不再把人民币/美元港币写成同一个默认终值。
- 信号证据说明补上 2013Q1 五条身份错配和同日 WIKI 的暂定修正下界 +0.5997pp（仍待交收原件），并保留原始预注册 +0.0060 的历史含义；没有把暂定修正说成已结案。
- 图表定义按来源实际口径显示 A 股 FCFF、A 股仅经营现金流、港股投资现金流、港股缺现金序列、SEC 与未知六类；不把全部 EPS 叫扣非或全部现金叫自由现金流。该修正及逐来源回归测试来自提交 `df6c8b6`。
- `tests/unit/copy-policy.test.js` 新增文案防过满断言；中英文键仍一一对应并由 locale-usage 检查。

## 文档复核与修订

- [UI 验收报告](V4_UI_ACCEPTANCE_2026-12-20.md) 用 2026-12-21 重新采集的数据重写数值、表格、哈希与验证范围；保留「自动化通过、真人试用待做」。
- 已检查并修正旧报告：UI 验收的生成时 HEAD 与 dirty 状态（此前误写 39f308b）；被修订的截图数量（3 张，尺寸并非都没变）；信号报告把 v3-current 的 policyHash 当成文件 SHA（分别 5c2a… 与 c375…，刷新后分别 5c2a… 与 2ada…）；资格报告和 DEVIATIONS 把历史 v4 文件 SHA 写成 9024a0cd…（当时实际 31a0d629…）；信号字节数 55,710→当时 56,075；把 previousBatch f7c6… 当成重建 batch（当日 batch 实为 a619…）。
- 日期为 2026-12-20 的资格、信号政策与身份勘误报告保留当时的原始数值作为历史记录；顶部标明基线/已提交状态并指向本报告。本轮没有改写历史研究哈希或冻结基线归档。
- README 当前信号改为 26（2026-12-21 刷新），旧的 52 标为 2026-12-15 基线。旧报告里「尚未推送」只表示其写就时的状态。
- 当前状态：改动与刷新数据随本报告一并提交并推送 `main`；推送由用户明确授权，走 `main` 的 Pages 自动部署路径。未推送到其他分支、未修改 GitHub 环境变量、未手工重新部署。报告写就时尚未生成提交哈希，实际结果以远端历史与交付消息为准。

## 验证范围与仍未完成

- 首次推送后的远端 `npm run test` 仅 `tests/unit/v4-identity-rescore.test.js` 失败：本地 Windows 工作副本中两份输入 JSON 是 CRLF，摘要把原始字节哈希写进了 LF 的 Git 内容，Linux 检出因此不一致。已让 `scripts/research/v4-identity-rescore-summary.mjs` 的 `fileSha` 把换行统一为 LF 后哈希，并重算摘要中 `wiki`、`correctedQuotes` 两条哈希；`npm run research:v4:identity-rescore:check` 返回 `ok:true`，定向单测 5 条及 lint 通过。这是校验的跨平台修正，不改任何研究结论或原始证据。
- 最终源码与刷新数据的自动验证已跑完：`npm run verify`（环境 `PW_PREVIEW_PORT=14173`、`VITE_BASE=/valueprobe/`）退出 0，含 lint、104 文件 / 1050 条单元测试、17 条 `test:real`、`signals:check` 活动 26、`verify:data --check-lineage` 及 partial 提示、生产构建与静态 smoke；全量 Playwright 126 通过、3 跳过（预构建预览用例）、0 失败。默认预览端口 4173 本机 `listen EACCES`，换允许端口后同样的 smoke 全通过。`npm run acceptance:ui` 为 `pass-automated`；详细证据见 [UI 验收报告](V4_UI_ACCEPTANCE_2026-12-20.md)，已运行过的不等于已经证明全量交接完成。
- UI 验收仍是 mock API 下 Chromium 自动采集；缩放通过 CDP 等效视口与 DPR，不是原生快捷键；没有真实屏幕阅读器。
- **尚未执行未读代码者的三分钟可读性试用**：需要真人用首屏回答当前价要求什么、更严假设后是否仍有折价、试算后如何恢复，并记录卡点。这是一项待办，不是自动化通过所能替代。
- 整份本地交接 `eval/V4_REMEDIATION_HANDOFF.md`（审计留在本地，未随仓库发布）的 §4 身份/统计证据、§6 会计现金与行业、§8 M1–M4 模型实验仍未完成。本轮提交是刷新与发布前文案/文档复核，不是宣称这些研究已完成。
