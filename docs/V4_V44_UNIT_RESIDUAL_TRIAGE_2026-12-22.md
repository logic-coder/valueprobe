# V4.44 剩余每股量纲标志的核对 — 2026-12-22

本轮只做只读核对，没有改动工件。22 只全模式刷新后仍有 9 个 snapshots 触发旧启发式（任一历史年的每股 FCF >500 或每股收入 >5000）的阈值。它们不全都是错误：

| 符号 | v4 状态 | 最近三年的关键字段 | 判断 |
| --- | --- | --- | --- |
| NYSE:NVR | ok 8181.48 | FCF 428.82 / 405.26 / 357.37，收入 2770.71 / 3170.56 / 3363.84 | 高价、低股本，合法的每股大数 |
| NYSE:CHWY | ok 11.28 | FCF 0.79 / 1.05 / 1.32，收入 25.80 / 27.52 / 29.59 | 最近三年正常；高值只剩更早年份，待查旧行 |
| NYSE:LOAR | ok 3.03 | FCF 全为 null，2023 收入 1556259.80；2024/2025 收入 4.39 / 5.18 | 旧行仍异常；v4 金额未变，需再查历史窗口或显示 |
| NASDAQ:AMRX | refused NO_EPS | 最近三年 FCF 1.72 / 0.79 / 0.83，收入 13.59 / 9.04 / 9.29 | 最近三年正常；极值在 2016–2017 旧行 |
| NASDAQ:TEM | refused NO_GROWTH,UNIT_UNRECONCILED | FCF −3932 / −1762 / −1372，收入 8401 / 5786 / 7298 | 最近三年仍异常，待补量纲 |
| NYSE:IX | refused UNIT_UNRECONCILED | FCF 1005 / 1075 / 1156，收入 1119 / 1181 / 1343 | 最近三年仍异常，另有币种/单位拒绝 |
| NASDAQ:FOXA | refused UNIT_UNRECONCILED | 最近三年 FCF 3.11 / 6.49 / 3.34，收入 29.13 / 35.36 / 39.01 | 最近三年正常；极值为 2017 旧行 |
| NYSE:PKX | refused UNIT_UNRECONCILED | FCF 16609 / −7455 / −13278，收入 1121199 / 1015645 / 969536 | 最近三年仍异常 |
| NYSE:WF | refused UNIT_UNRECONCILED | FCF 25355 / 1982 / −8568，收入 null | 最近三年仍异常 |

结论：**9 个 flagged 中，NVR 是合法高值；CHWY/LOAR/AMRX/FOXA 的异常在旧年（最近三年正常或不影响已发布值）；TEM/IX/PKX/WF 的最近三年仍异常且都已被拒绝，故当前没有 v4 正向估值直接落在这些仍异常的最近三年数值上。** 这不等于 8 只已解决：页面历史图表仍可能显示旧异常行，单位修复的下一轮仍需处理。

可复核：`public/data/intrinsic/v4.json` 的 status/reasons 与各 snapshot 的 `financials.annual` 最近三行；本轮/上一轮刷新记录见 `scripts/research/v4-v44-unit-refresh-sweep-2026-12-22.json` 与 `docs/DEVIATIONS.md` D70。
