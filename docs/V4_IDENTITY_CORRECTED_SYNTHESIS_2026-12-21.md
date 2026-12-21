# V4.3 九样本：同 CIK 身份的局部修正敏感度（2026-12-21）

状态：**sensitivity-only；不是新 gate，也不是 untouched V4.4 检验**。资产 `scripts/research/v4-option3-v43-identity-corrected-synthesis-2026-12-21.json` 由 `scripts/research/v4-identity-corrected-synthesis-2026-12-21.mjs` 从冻结的九样本 entry/outcome 重算；原 `scripts/research/v4-option3-v43-evidence-synthesis.json` 未覆盖。

## 做了什么

- 只应用了 11 个「原 entry.cik 已经是正确发行人」的 ticker/价格更正；v3/v4 的估值数值不变（同一 CIK 的冻结 facts），只把价格、ticker、v4.signal 更新，并同步 outcome.ticker 映射。candidate 定义仍是原 V4.3：v3 安全边际≥10% 且 anchored value（point 不允许时用 v3.value）安全边际≥10%。
- 价格来自交收档案或已核验的 WIKI 同日未复权收盘；这些更正的详细来源见 `v44-identity-archive-recheck-2026-12-21.json`。2013Q1 使用已经单独修正的 replay（CMCSA/BK/PRU/SLM/BHI）；这使它的 candidateSignals 从原始 32 变成 31。
- 11 个更正是：2012Q3 PFH→PRU 52.12、BNY→BK 23.94；2013 PFH→PRU 89.46；2014 PFH→PRU 84.02；2015 BNY→BK 43.91、PRH→PRU 87.49、JSM→NAVI 12.25；2015Q1 PRH→PRU 86.60；2016Q1 PRH→PRU 79.25、WTW→WLTW 128.02；2015-MDY-v2 HOS→HLX 3.28。

## 对九个样本的影响

| 样本 | candidateSignals 原→更正 | candidateResolved 原→更正 | difference 原→更正 | lower95 原→更正 |
| --- | ---: | ---: | ---: | ---: |
| 2014-mdy | 21→21 | 19→19 | .0511→.0511 | −.0588→−.0588 |
| 2015-mdy-v2 | 63→64 | 46→47 | .0422→**.0288** | −.0301→−.0406 |
| spy-2015 | 46→46 | 42→42 | .0043→.0158 | −.0650→−.0511 |
| spy-2014 | 44→43 | 39→39 | .0960→.0960 | .0143→.0143 |
| spy-2013 | 27→26 | 24→24 | .0899→.0899 | −.0048→−.0048 |
| spy-2015q1 | 31→31 | 26→26 | .0530→.0530 | −.0222→−.0222 |
| spy-2016q1 | 39→37 | 34→34 | .0648→.0648 | −.0045→−.0045 |
| spy-2012q3 | 42→42 | 37→37 | .0122→.0122 | −.0629→−.0629 |
| spy-2013q1 | 32→31 | 30→30 | .0855→.0855 | .0060→.0060 |

- 更正后仍是 9/9 样本 difference 为正，但只有 spy-2014 的 lower95 .0143 与 spy-2013q1 的 lower95 .0060 为正；其余 7 个样本单样本区间仍跨 0。naive inverse-variance pooled z 从 3.15→3.14。它不是新确认。
- 最有信息量的变化：`2015-mdy-v2` 价格更正后 **HOS→HLX** 变成一条新的 resolved candidate（基准分类 overturned），该样本 candidateResolved 46→47，candidateOverturned 17→18，difference 从 .0422 降到 .0288，lower 变差；Δ −1.34pp。这显示原输入价格对结果有实质影响。spy-2015 修正 BNY→BK 的 supported 基线后，baselineResolved 66→65，difference 从 .0043 升至 .0158；spy-2014/spy-2013/spy-2016q1 的 candidateSignals 减少（错价格造成的伪候选），但 resolved 分母未变。

## 尚未修正，别过度使用

- **未解决**：AVGO→BRCM（2012Q3、2014、2015、2015Q1，原 CIK 错）、BKR→BHI（2012Q3，原 CIK 错）、MATX→ALEX（MidCap2016，原 CIK 错）。这些行原 v3 大多 `input-missing` 或 CIK 对应错误公司，不能只改 ticker 就宣称修好；需要拉取正确 CIK 的 as-of facts 并重跑 v3Forecast/outcome。
- 只改 ticker/price 后，本敏感度的 v3/v4 数值依赖「同 CIK 的冻结 facts 和原 entry 输出」，没有再次执行完整 `v3Forecast` / 完整 outcome 生成脚本。同一 CIK 下该假设成立，但正式的新正式工件仍需全流程回放。
- 该敏感度不能替代预注册的 untouched cohort V4.4 检验；V4.4 的新阈值结果尚未重新评估。

测试：`tests/unit/v4-identity-corrected-synthesis.test.js`（2 条通过）；新脚本通过 lint。