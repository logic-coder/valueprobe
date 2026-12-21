# V4.3 九样本：错证券身份修正后的敏感度（2026-12-21）

状态：**sensitivity-only；不是新 gate，也不是 untouched V4.4 检验**。资产 `scripts/research/v4-option3-v43-identity-corrected-synthesis-2026-12-21.json` 由 `scripts/research/v4-identity-corrected-synthesis-2026-12-21.mjs` 从冻结九样本重算。原 `v4-option3-v43-evidence-synthesis.json` 未覆盖；此前 2013Q1 修正、但未进入合成脚本的那份，现在用既有 corrected 文件加入。

## 做了什么

1. 对原 CIK 已是正确发行人的 11 条行，只改 ticker 与价格（同一 CIK 的冻结 facts 和估值不变）。来源：`v44-identity-archive-recheck-2026-12-21.json`。
2. 对原 CIK 错的 6 条持仓，用 SEC `data.sec.gov/api/xbrl/companyfacts` 重新拉取正确 CIK 的全部历史，按 filed<decisionAt 过滤并调用原 `v3Forecast`/`publishedValue` 回放：`AVGO→BRCM`（2012Q3、2014）、`BKR→BHI`（2012Q3）、2015 与 2015Q1 的 `AVGO` 拆回 Avago + Broadcom 两条持仓、`MATX→ALEX`（MidCap2016，不在九样本合成）。4 个新 CIK 的原始 companyfacts 压缩存于 `scripts/research/v4-evidence/v4-identity-corrected-companyfacts-2026-12-21.json.gz`；回放行与逐项 outcome 在 `scripts/research/v4-evidence/v44-identity-missing-cik-replay-2026-12-21.json`。
3. 新事实的 10 年现金 outcome 用与原来相同的 `buildTenYearOutcome` 和 `classifyTenYearCash`；BRCM 因被收购后只有 1–3 个有观测年而 still insufficient-evidence（未加 terminal claim overlay）；BHI 在 2012Q3 得到 overturned。ALEX 的 v3 因 `UNSTABLE_BASE_REGIME` refused。

## 对九样本的影响（最终）

| 样本 | candidateSignals 原→修正 | candidateResolved | difference 原→修正 | lower95 原→修正 |
| --- | ---: | ---: | ---: | ---: |
| 2014-mdy | 21→21 | 19→19 | .0511→.0511 | −.0588→−.0588 |
| 2015-mdy-v2 | 63→64 | 46→47 | .0422→.0288 | −.0301→−.0406 |
| spy-2015 | 46→46 | 42→42 | .0043→.0158 | −.0650→−.0511 |
| spy-2014 | 44→44 | 39→39 | .0960→.0960 | .0143→.0143 |
| spy-2013 | 27→26 | 24→24 | .0899→.0899 | −.0048→−.0048 |
| spy-2015q1 | 31→31 | 26→26 | .0530→.0530 | −.0222→−.0222 |
| spy-2016q1 | 39→37 | 34→34 | .0648→.0648 | −.0045→−.0045 |
| spy-2012q3 | 42→43 | 37→37 | .0122→.0220 | −.0629→−.0556 |
| spy-2013q1 | 32→31 | 30→30 | .0855→.0855 | .0060→.0060 |

- 更正后 9/9 difference 仍为正，但 **只有 spy-2014 (.0143) 与 spy-2013q1 (.0060) 的 lower95 为正**；其余 7 个跨 0。naive inverse-variance pooled z 3.15→3.21；不是新确认。
- 关键正/负变化：`2015-mdy-v2` 的 `HOS→HLX` 是新的 resolved overturned candidate（candidateResolved 46→47、candidateOverturned 17→18），样本 difference 从 .0422 跌到 .0288。`spy-2015` 的 BNY→BK 移除一个 supported 基线，baselineResolved 66→65，difference 从 .0043 升至 .0158。`spy-2012q3` 的 BRCM 新增 unresolved candidate（candidateSignals 42→43），BHI 是 resolved overturned 基线（baselineResolved 53→54、baselineOverturned 25→26），difference 从 .0122 升至 .0220。`spy-2014` 的 PFH 移除假候选、同时 BRCM 新增未决候选，candidateSignals 回到44。
- `spy-2013` 27→26、`spy-2016q1` 39→37 是 removing false candidates; resolved denominator didn't change. `2015`与`2015Q1`重新补回的 Avago/Broadcom均有估值但价格高于价值，不改变 candidateSignals；此前它们因错 CIK 根本无值。

## 尚存边界

- `MATX→ALEX` 不在九样本合成：ALEX 的 v3 在 2017-01-19 为 refused `UNSTABLE_BASE_REGIME`；之前 Matson 的 41.36 不能当作 ALEX 的估值。若将来用 MidCap2016，需要按同一 v3/v4 流程处理。
- 本文件是事后 identity-corrected sensitivity，不是预注册的 untouched V4.4 检验；V4.4 的当前信号（10% 双边际、无回退）需要另选真正未触碰的独立 cohort 做一次预注册检验，目标仍未完成。

测试：`tests/unit/v4-identity-corrected-synthesis.test.js`（2 条通过）；生成脚本通过 lint。