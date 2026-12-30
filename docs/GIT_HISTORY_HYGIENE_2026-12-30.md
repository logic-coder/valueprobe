# Git 历史复核与仓库卫生清理（2026-12-30）

状态：依据《Git 历史全面复核报告》完成低风险仓库卫生修复。只做本地提交，**未推送、未部署、未重写 Git 历史、未接入 Git LFS**。公开估值政策、公开数值、撤下名单和信号状态保持不变。

## 1. 处理结果

| 项目 | 本轮处理 |
| --- | --- |
| 根目录规划过程文件 | `findings.md`、`progress.md`、`task_plan.md` 已 `git rm --cached`，本地副本保留；根目录 `/findings.md`、`/progress.md`、`/task_plan.md` 加入 `.gitignore`，避免再次误提交。 |
| 放错位置的脚本与文档 | 三个 Python quote-evidence 脚本与 `ValueProbe-4dc1f9a-audit.js` 经 `git mv` 移至 `scripts/research/`；两份中文文档经 `git mv` 移至 `docs/`。文件内容不改。 |
| 命令与链接 | 修复因文件移动而失效的文档相对链接（第二轮复核 → 评审文档）。历史复核文档、公共验证报告与风险预算中的审计命令保持原样；脚本现位于 `scripts/research/ValueProbe-4dc1f9a-audit.js`，当前命令为 `node scripts/research/ValueProbe-4dc1f9a-audit.js`。冻结报告不做任何字节改动。 |
| `.gitattributes` | 增加 `*.gz binary`。不把所有 `.json` 标为 binary，保留研究文本的逐行差异。 |
| CSV 编码 | `docs/NASDAQ_TOP10_V4_VALUATION_2026-12-25.csv` 原本就是合法 UTF-8，中文“苹果”“英伟达”“微软”等可正常解码；报告中的乱码不是文件内容损坏。现已加 UTF-8 BOM，数据行与换行未改，便于默认按本地编码打开文件的软件识别。 |
| 历史叙述中的规划笔记 | `docs/DEVIATIONS.md` 与 `docs/PRODUCT_QUALITY_REVIEW_2026-12-22.md` 以历史叙述方式提到 `progress.md`；本次不改写历史正文，只让该文件不再被 Git 跟踪。 |

冻结与历史证据的边界：`public/research/v4-research-validation.json` 的 SHA-256 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9` 被当前政策诊断、证据缺口账本和多份复核文档引用，风险预算也记录了同一组独立复核命令。把这些文件里的旧命令文本改成新路径会改变冻结报告哈希，并触发 `v4-research-validation-version-binding` 的版本绑定测试；因此验证报告、风险预算和三份历史复核文档中的旧命令文本均保留不改，只修复了实际失效的相对链接。脚本当前的位置与命令见本记录。

报告“已确认无问题”的项目（`node_modules/`、`dist/`、环境变量文件、临时产物、日志、敏感信息等）在本轮复核中未发现需要处理的新项。

## 2. 度量对账

下表的“清理前”与“清理后”为本次在同一工作区实测；“复核报告值”保留报告原始数字，未强行合并不同时间点的统计口径。

| 指标 | 清理前实测 | 清理后实测（暂存） | 复核报告值 |
| --- | ---: | ---: | ---: |
| Git 跟踪文件数 | 3,075 | 3,073 | 3,070 |
| 跟踪文件工作区总字节数 | 694,430,797 | 694,396,681 | 662 MB（约） |
| `.gz` 文件数 / 字节数 | 540 / 280,523,363 | 540 / 280,523,363 | 540 / 267.5 MB |
| >1 MB 的 JSON 文件数 / 字节数 | 37 / 331,590,526 | 37 / 331,590,526 | 37 / 约 250 MB |
| `.git/objects/pack` 字节数 | 341,968,299 | 341,968,299 | 325 MB |
| 根目录放错位置的特殊文件 | 9 | 0 | 9 |

说明：清理后跟踪文件数为 3,075 − 取消跟踪的 3 份规划笔记 + 本清理记录 1 = 3,073。总字节数还包含同一轮文档链接修正、CSV BOM 与新增记录的少量增减。`.gz` 与巨大 JSON 在本轮未动；`.git/objects/pack` 在暂存阶段不变，因为本次没有重写历史。旧提交中的这些 blob 仍在对象库中。

## 3. 未执行的 P2 / P3

以下项目本次有意未处理：

- 未将 540 个 `.gz`、37 个大于 1 MB 的 JSON 迁移到外部存储或 Git LFS；
- 未删除 `v4-release-outcome-panel-2015.json` 或任何 repaired / 原始研究面板；
- 未添加 `scripts/research/*-panel-*.json`、`*.gz` 等宽泛忽略规则；
- 未重写 Git 历史。

原因：这些文件与研究检查、SHA-256 清单和离线复现流程相关，移动或取消跟踪会改变现有门禁的输入；删除原始面板或合并 repaired 版本需要先确认哪一份是权威产物、哪些下游测试还引用旧文件；Git LFS 会影响所有克隆与离线运行；历史重写会改变提交哈希，而仓库内的冻结证据和审计记录大量引用这些哈希。报告对这些问题给的是中期/长期评估建议，不是立即删除授权。仅增加忽略规则既不能卸载已经跟踪的文件，也可能掩盖今后必须保留的研究产物。

后续若继续处理，建议按以下顺序单独立项：

1. 建立数据产物清单：记录用途、消费者脚本/测试、SHA-256、是否可由外部源重建、是否保留历史版本；
2. 对 SEC raw snapshots 评估“获取脚本 + SHA-256 清单 + 离线缓存”方案，先证明门禁可在不依赖仓库二进制的前提下复算；
3. 对原始/repaired 面板做权威性决策与引用清理，再把不再需要 Git 跟踪的产物迁出；
4. 若必须缩小现有对象库，另做带明确授权的历史重写方案和哈希引用迁移；不在本分支静默执行。

## 4. 验证

- `npm run verify` 退出 **0**：lint；**169 个文件 / 1380 项测试**；`test:real` 17/17；`signals:check`；`verify:data`；prospective / published-claim / bank 系列检查；`smoke:pages`。
- `npm run research:check` 退出 **0**：432 个证据文件、`issues:0`；104 个源事实文件恢复，解压字节 412,964,277，清单 SHA-256 `7808c0e063639e2da69694b110e88df1afd328f4462a65e12994bba9545a2f7c`。
- 三个移位的 Python 脚本通过 `python -m py_compile`；`git diff --check` 退出 0；`git ls-files` 不再包含根目录 9 个特殊文件；三份规划笔记被新增的忽略规则命中。
- 冻结验证报告 SHA-256 仍为 `ead25c26aca36e7b1e786b2b5196de3b01e26dbabd2080079c0bb279a304ead9`；`npm run research:v4:published-candidate:check-claim` 退出 0，当前政策哈希仍 `04c9ce7719231358738ca61b12d69c196af325e1617569d114110a711d528be4`，公开主张仍为 `research-preview`；`public/data/` 与信号工件未修改。
- 历史审计脚本的兼容性：它是针对固定提交的只读基线诊断，不是本轮发布门禁。当前 Node 22.22 直接运行时，因既有 `src/lib/valuationV4.js` 的 JSON import 缺少 import attribute 而退出 1；改用 `npx vite-node` 能加载数据，但在当前 `publishedValue` 的 bundle 参数约定处退出 1。本轮只移动位置，不修改这一历史诊断及其 API 兼容性。
