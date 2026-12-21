> **Round-2 后续（同日）**：本文件的 stage 被门禁拦下后，SEC 最新封面股数证据已使阶段通过并安装，当前 batch `6778f4bb…`、887 valued / 85 signals。现行结果与验证见 [V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md](V4_V44_BASIS_EVIDENCE_ROUND2_2026-12-21.md)。下文保留第一轮当时的 blocked 记录。

# V4.4 证据修复第一轮：报价市值字段与跨样本身份（2026-12-21）

这是用户目标「不改变 V4.4 阈值，先修复行情/股本科比证据与跨样本身份，再做真正未触碰的预注册 V4.4 检验」的第 1 轮进度记录。结论：**取得两项实质证据，但尚未完成目标，也没有安装新的生产批次。** 工作分支从 `07486c11` 新建 `research/v44-basis-validation`。

## 1. 行情/股本科比证据：找到并验证 Tencent 回退源自己的市值字段

- 2026-12-21 的现有批次中，1018 个美股参考价来自 `tencent-kline` 回退源；其日线数组只有日期、开收高低量，所以刷新时把 `marketCap` 写成 `NaN`，773/901 个有值标的因此 `unit_unverified`。
- 同一 Tencent 响应的兄弟 `qt` 行带有：总市值 `qt[45]`（单位为 1e8 USD）、股数 `qt[62]`、价格 `qt[3]`、行情时间 `qt[30]`。全量直取 1018 个的美股响应：全部 73 列；`qt[3]` 等于日线收盘 1018/1018；`qt[30]` 日期等于日线日期 1016/1018；`qt[45]*1e8 / close` 与 `qt[62]` 的误差最大 0.000033（3.3e-5 相对）；仅 NASDAQ:TECH、NYSE:AES 两只有日线日期 12-01/12-02 而 qt 日期 12-18 的错位，按保守规则不用市值。MSFT 的 `qt[45]*1e8 = 3357753867000` 与当时 EastMoney `f116 = 3357753866686.8` 相差 313.2 美元（相对 9e-11，来自供应商四舍五入），视为同一量。
- 代码 `scripts/lib/snapshot-quotes.mjs` 在 `tencentKlineQuote` 中对美股读取市值；只接受同日、同价，且 `marketCap/price` 与 `qt[62]` 相差不超过 1e-4 的值，否则回到 `NaN`。`tests/unit/snapshot-refresh.test.js` 新增正反例（原十日线、错日、错价、错股数、非美股）。**没有改 V4.4 信号阈值。**
- 证据：`scripts/research/v4-evidence/v44-tencent-quote-marketcap-audit-2026-12-21.json`（1018 行紧凑记录及字段检查）。

### 阶段运行（没有安装）

命令：`npx vite-node scripts/snapshot.mjs --stage=tmp-v44-basis-us --cache=tmp-snapshot-cache-v44 --rates=keep --workers=24`。全部 1119 个 outcome 都完成；使用新字段后 984 个美股仍走 Tencent（34 个改由 Eastmoney 主源），0 个 quote 错误。

| 指标 | 现生产 | 阶段结果 |
| --- | ---: | ---: |
| valued | 901 | 864 |
| refused | 218 | 255 |
| V4.4 signals | 26 | 84 |
| valued 中 unit_unverified | 773 | 22 |
| SHARE_BASIS_UNVERIFIED（覆盖 warning，可重叠） | 983 | 107 |
| UNIT_UNRECONCILED | 10 | 84 |
| partial | 22 | 100 |

- **阶段结果被发布门禁拦下，不是可发布批次**：`publish.status=blocked`，`blocked: ["refused count rose by 37 (allowed 23)"]`。信号 26→84 只是在追回报价单位证据，不是模型改进或新的有效性确认。
- 37 的净增长：38 个原来 valued 的在 82 个 `share basis needs verification` 名单中，变成 refused；另有 1 个（NYSE:EQNR）从 refused 变 valued。82 个中先前 34 个为 valued/unit_unverified、4 个为 valued/historical，另 44 个本来已 refused。
- 82 个不是同一种情况：30 个比例贴近已知前向拆股因子（如 BKNG≈25、KMB≈2、MNST≈10、V≈4），7 个贴近其倒数（可能是反向拆股/ADR 比例），其余 45 个不贴任何已知整数因子（其中 CHYM 1.62、COKE7.07、DBX0.789、SYRE13.77、BCH0.005；CYTK1159.87、NTNX932.94、TEM1147.46、WMG492064、LOAR977 更像申报股数单位问题）。这些只是按 `shareRatio` 的分类，**尚未逐项判定**；不许为了恢复信号数放松安全门。
- 目前最明确的后续修复点是：EDGAR `normalizeShareUnits` 在整段历史股数都以千股填报时（如 CYTK 的 `WeightedAverageNumberOfDilutedSharesOutstanding = 120103`，而 `CommonStockSharesOutstanding=122943172`）没有参考量可缩放；另需为真实拆股/ADR 比逐项补证。改完、逐项复核后重跑阶段；本轮未改这些规则，未安装阶段数据。
- 阶段快照与计数：`scripts/research/v4-v44-basis-repair-stage-2026-12-21.json`；原始 stage 留在 `tmp-v44-basis-us`。

## 2. 跨样本身份：取回全部交收档案，确认原先的缺失档案；额外找到错误的映射

本轮重新从 SEC FOIA 档案 URL 下载了 10 个冻结组的交收 ZIP，全部 SHA-256 与各自预注册/证据文件一致。此前 2013-06-03 的 `cnsfails201306a.zip` 返回 403，本次返回 200；1,313,666 字节，SHA-256 `bced5f9c…897c8` 与预注册完全相同。

- 对 2013Q1 的原五个更正：`20030N101 CMCSA` 官方行 40.15（此前 WIKI 40.165，不同）、`064058100 BK` 30.06（相同）、`744320102 PRU` 68.97（相同）；`SLM 78442P106` 与 `BHI 057224107` 当日官方交收表无普通行。也就是说原先五条更正有 3 条可升级为官方原件、2 条仍需同日 WIKI。CMCSA 40.165→40.15 不改变任何 v3/v4 值、阈值或结果分类（v4.3 signal 仍是）；尚未重跑/改写原 provisional 重算工件。
- 其余 34 条 flagged（2013Q1 之外的 SPY/MidCap 组）：17 条是真正错证券候选，17 条只是标点/缩写/改名。17 条错证券中，12 条在同日官方档案中找到了正确普通股的带价行；另 5 条（SPY2015 BNY→BK、SPY2015 AVGO 对应的 BRCM、2016Q1 PRH→PRU、2016Q1 WTW→WLTW、MidCap2015 HOS→HLX）在官方当日表无行，但已用恢复并哈希核验的 WIKI 未复权同日收盘价补齐（43.91 / 55.08 / 79.25 / 128.02 / 3.28）。
- 典型更正候选：2012Q3 `BKR`=Baker Michael 19.45→`BHI` 43.15、`PFH`→`PRU`52.12、`BNY`→`BK`23.94、`AVGO`=Avago 35.10→`BRCM`32.38；2014 `AVGO`→`BRCM`34.84、`PFH`→`PRU`84.02；2015 `JSM`（债）→`NAVI`12.25、`PRH`→`PRU`87.49；2015Q1 `AVGO`→`BRCM`54.22、`PRH`→`PRU`86.60；MidCap2016 `MATX`（Matson）→`ALEX`43.74。完整带 CUSIP/描述/价格的表在 `scripts/research/v4-evidence/v44-identity-archive-recheck-2026-12-21.json`。
- **对既有九样本证据的影响不是一笔，必须按 V4.3 的定义重算**：17 条错证券中有 8 条当前是 v3-positive（会影响 baseline），其中 **5 条也是 V4.3 candidate signal**：SPY2012Q3 PFH、SPY2013 PFH、SPY2014 PFH、SPY2016Q1 PRH、SPY2016Q1 WTW。按现有 `outcome-preview` 这 5 条都是 `insufficient-evidence`，所以它们目前只进 candidateSignals/未决数，不进已算出的 primary denominator；但用正确 ticker/CIK 重放 outcome 后，PRU/Helix 等可能有 10 年结果，可能变成 resolved，故不能只删 WTW。其余 3 条 v3-positive 是 SPY2015 BNY（supported）、MidCap2015 HOS（overturned）、MidCap2016 MATX（insufficient-evidence）。典型错误：SPY2016Q1 的 `WTW` 实际是 Weight Watchers 的 15.16 美元，lead 却是 Willis Towers Watson（cik1140536）；正确 ticker 为 `WLTW`（同日 WIKI 128.02），v4.value=54.61 的 signal 将消失。MidCap2015 `HOS` 是 Hornbeck 的 7.36，但持有 lead 是 Helix Energy（cik866829，当时 `HLX`，同日 WIKI 3.28）；2015Q1 同时持有 Avago 和 Broadcom，原 `AVGO` 报价属于 Avago，不能整体改成 BRCM。完整逐行暴露见审计 JSON。
- 17 条疑似只是别名（FIS 等）及全部错配候选都**尚未应用**到 entry replay、outcome 或 evidence 合成；不能把清单计数当作修正后的统计。
- 身份证据：`scripts/research/v4-evidence/v44-identity-archive-recheck-2026-12-21.json`；此前审计：`scripts/research/v4-evidence/spy-500-2013q1-identity-audit-2026-12-20.json`。

## 3. 下一轮（不在本轮宣称完成）

1. 先处理 82 个 share-basis review 的来源：修 EDGAR 千股单位归一化，逐项确认拆股/ADR 比例；不改变 V4.4 10% 阈值，重跑 stage，争取通过 refused 增长门。只有通过后才安装并重算 V4.4。
2. 用新取回的档案逐组回放错误身份（先 WTW 2016Q1、HOS MidCap2015、AVGO/Broadcom 多期），5 个官方缺行已用同日 WIKI 收盘价补齐，需按原协议重放；之后才能重新看 V4.3→V4.4 证据。
3. 在数据修复完成前，**不要**声称找到真未触碰 cohort 或预注册检验完成；目前仍未进行该一步。
