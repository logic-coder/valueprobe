# ValueProbe v4 专业内容升级：本地关闭审计（2026-12-25）

状态：本地完成，未推送、未部署。本文件不作新的模型变更；它把本轮目标下的交付物、验证边界和仍未实现的模型工作分清，并给出关闭证据。

## 结论

本轮目标要求的完整循环已执行并留痕：**研究权威估值实践 → 诊断/实现 → 自审 → 全新独立子代理挑剔评审 → 按 P0/P1 修订 → 重建工件/哈希 → 单元、真实公司、数据门、页面 smoke 与 e2e 验证 → 本地报告和证据**。本轮目标下共交付五层诊断（value drivers、owner cash、CAPM beta、capex envelope、triangulation），均有最终 P0=0、P1=0 的独立签收或等效修订关闭记录。

没有改变 v4 headline 估值：仍是 **937 valued / 182 refused / 190 comparable / 190 point / 187 margin**。这些新增层是**诊断和证据披露**，不是用未验证的假设替换估值。

## 当前工件

- `policyHash`: `dece54a8c987e6477f6daa81b378b4dbf9b0eabe94a5bbbbe29d79f05256aa3d`
- `public/data/intrinsic/v4.json` SHA-256: `b60cffabd277da66b97531d1b18713e73f6e6904d7fe66ae046e17ded4cb858a`
- publish batch: `b79ea1a12dc0f91480a1b30d7d18833a65ff3a1bd4ffc879cfd5a1ead5bbe608`
- manifest: `cf2dd1b8f7ac0bca5b05c0725f93b01b78ed9460f76506a19839acce7c7466a1`
- signals: `9c594b26938317fe8da8d789e8bcf828fe62f8925fb7497d1e9a4f1faed782ee`
- v3 control: `bea6d5d8f9215714184afae082922527767a989895fcb36610d0a6b1375169f7`（未变）
- commit: `4c5d01a`（上一轮 `e5b1aaf`、`6e3e67a`、`4c80289` 继续保留在历史）

## 五层诊断的交付清单

| 层 | `inputs` 字段 | 覆盖 | 报告 |
|---|---|---|---|
| 价值驱动 / 现价隐含 | `valueDrivers` | 612 owner；439 implied discount solved，173 无解 | [V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md](V4_VALUE_DRIVER_DIAGNOSTICS_2026-12-25.md) |
| D&A 维护代理 owner cash | `ownerCashBridge` | 612 owner；461 complete /151 incomplete | [V4_OWNER_CASH_BRIDGE_2026-12-25.md](V4_OWNER_CASH_BRIDGE_2026-12-25.md) |
| CAPM beta cost | `costOfEquityDiagnostic` | 937 valued；914 条正 cost；898 complete/16 partial/22 insufficient/1 non-positive-beta | [V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md](V4_COST_OF_EQUITY_DIAGNOSTIC_2026-12-25.md) |
| Reported-capex envelope | `ownerCashCapexEnvelope` | 420 complete / 41 capex 缺失 / 151 前置 null；全为美股 | [V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md](V4_OWNER_CASH_CAPEX_ENVELOPE_2026-12-25.md) |
| Cost-of-equity triangulation | `costOfEquityTriangulation` | 432/612 owner complete；291 implied<CAPM /141>；USD/HKD/CNY 分层 | [V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md](V4_COST_OF_EQUITY_TRIANGULATION_2026-12-25.md) |

共同边界：这些字段没有进入 `value`、`band`、comparability、`marginOfSafety` 或信号资格；所有 headline 数字逐字段复核未变。

## 验证与证据

- `npm run verify` exit 0：**129 个测试文件 / 1169 tests**；`test:real` 17/17；`signals:check` paused，retained39；`verify:data` 全部通过；`pages smoke` 全部通过。
- `npm run test:e2e` exit 0：136 tests，133 passed / 3 skipped。
- 五层诊断（value driver、owner cash、CAPM beta、capex envelope、triangulation）均有独立 summary、可复算 `--check` 与评审修订记录。最新：[summary.json](evidence/v4-cost-of-equity-triangulation-2026-12-25/summary.json)、[verify.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/verify.txt)、[e2e.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/e2e.txt)、[checks.txt](evidence/v4-cost-of-equity-triangulation-2026-12-25/checks.txt)。
- 历史证据目录继续保留：[v4-value-driver-diagnostics-2026-12-25](evidence/v4-value-driver-diagnostics-2026-12-25/summary.json)、[v4-owner-cash-bridge-2026-12-25](evidence/v4-owner-cash-bridge-2026-12-25/summary.json)、[v4-cost-of-equity-2026-12-25](evidence/v4-cost-of-equity-2026-12-25/summary.json)、[v4-capex-envelope-2026-12-25](evidence/v4-capex-envelope-2026-12-25/summary.json)。

## 科学边界与未解决项（未掩盖）

- **不是完整 Buffett owner earnings**：D&A 只是维护 capex 代理；另用 reported total capex 的压力透镜。两者都不是实际维护 capex。没有逐项 working capital、R&D 资本化、租赁、养老金、并购或完整周期。
- **没有真正的 ROIC/NOPAT、WACC、债务成本**；CAPM beta 与 60 个月 OLS 的 SE/R² 噪声明显，只有有限证据质量；没有行业/国家/规模/流动性调整。
- **不是独立多法验证**：policy、CAPM、implied discount 共享同参数族，三角只是同一模型的机械比较；不能当市场 beta、预期回报或买入信号。
- 选样偏差和覆盖限制已逐报告披露：owner cash 151 missing、capex envelope 420全美、triangulation 180 missing全为 price>value。没有把这些子集外推成全量。

这些是下一步可继续研究的**扩展项**，不是本轮已实现或已签署的能力。本轮目标以已交付且验证的上述五层、评审闭环和限制披露为界；不主张完整专业估值体系已建成。

## 复现入口

1. `npm run verify`；`npm run test:e2e`。
2. `npx vite-node --script scripts/research/v4-cost-of-equity-beta.mjs --check`
3. `npx vite-node --script scripts/research/v4-cost-of-equity-beta-robustness.mjs --check`
4. `npx vite-node --script scripts/research/v4-cost-of-equity-summary.mjs --check`
5. `npx vite-node --script scripts/research/v4-owner-cash-capex-summary.mjs --check`
6. `npx vite-node --script scripts/research/v4-cost-of-equity-triangulation-summary.mjs --check`
