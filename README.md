# valueprobe

Open-source, local-first stock valuation. This release deploys **public policy v4** to GitHub Pages as a research preview; CI checks that its [published claim](docs/RELEASE_CLAIM_GATE.md) is supported by the research evidence. It reports whether a valuation has enough evidence for a direct price comparison. Long-horizon validation remains incomplete. Values are estimates for research.

Default values are generated from financial data and shared, versioned rules. Coverage grows when the required data can be refreshed and the relevant valuation rule can be applied automatically.

## What you see on a stock

A stock in the covered list opens on its **ValueProbe fair value** — the published number, its margin of safety, the earnings period, quote date, release date and policy version. The page never asks you to fill in a blank calculator first.

You can still edit the price and assumptions. When a published value exists, the official value stays on the left and your calculation appears on the right; edits never change the published number or `POLICY_V1`. Nothing you type is written back to the policy, the artifact or any shared state — it applies only to the page you are looking at. 「恢复默认值」 returns to the published inputs. Stocks outside the coverage list remain available for manual calculation. A stock refused for unreconciled currency or quote units shows no automatic trial value, does not seed untrusted per-share inputs, and hides historical per-share charts until the units reconcile.

## Run

```bash
npm install
npm run dev
```

Ports live in `scripts/lib/ports.mjs`. A host that reserves 5173/4173 (Windows with Hyper-V or WSL does) can move them: `PW_PORT=4300 PW_PREVIEW_PORT=4400 npm run dev`, and set the same variables for the browser suites.

`public/data` is the published source for EPS, free cash flow, book value, growth and the ten-year rates. The deployed site does not fetch quotes. Price and valuation assumptions stay editable. A fixed 12× line shows today's earnings if they never grow; it is a cross-check, not the intrinsic value, and banks do not show it.

## Scripts

| script | what it does |
| --- | --- |
| `npm run dev` | Local dev server. |
| `npm run build` | Static build into `dist/`. |
| `npm run snapshot` | Refresh `public/data/<MARKET>-<CODE>.json`, `public/data/rates.json` and `public/data/publish.json` from the public sources. Run locally, then commit; a failed required chain leaves the release untouched. |
| `npm run intrinsic` | Write the published values `public/data/intrinsic/<POLICY_VERSION>.json`, the hash manifest `public/data/manifest.json` and a `rebuilt` publish state from the committed snapshots. |
| `npm run verify:data` | Data gate: policy hash, artifact reproducibility, publish status and batch digest, covered-symbol list and catalog agreement, manifest hashes, known codes, independent recompute. Freshness is reported as a warning and does not block. |
| `npm run refresh` | Stage and rebuild snapshots and valuation artifacts, apply the publish gate, then verify the data. |
| `npm run verify:core` | `lint → test → test:real → signals:check → verify:data`. Code/data subset, not a release gate and not a complete research-reproducibility gate; `test` includes the research unit tests. |
| `npm run verify:research` | `research:v4:prospective:check → research:v4:published-candidate:check-claim → research:v4:bank-residual-income-validation:check → research:v4:bank-residual-income-source-audit:check → research:v4:bank-residual-income-outcome-capture:check → research:v4:bank-driver-design-audit:check → research:v4:bank-driver-historical-development:check`. The seven research checks in the full verify chain; this is not `npm run research:check`. |
| `npm run verify` | `npm run verify:core → npm run verify:research → smoke:pages`, the same 13-step chain as `package.json` `verify`. Keep this full chain as the release gate; a green core or research subset is neither release approval nor research reproducibility. |
| `npm run signals` / `signals:check` | Build the V4.4 comparable both-margin-10 screen or verify `public/data/signals.json`. The rule selected 85 signals on the 2026-12-22 refreshed v4 artifact (same 85 rows as the 2026-12-21 post-evidence-repair artifact; 26 was the earlier same-day pre-repair batch and 52 the 2026-12-15 baseline), requiring both v3 and v4 to be quote-comparable on the same price, quote date and currency, with both margins at least 10% and no v3 fallback. The committed state is paused after the SPY 2011 one-shot did not confirm V4.4: 0 current signals and 85 retained reference rows. `signals:active` and `signals:pause` switch the state and keep `public/data/manifest.json` and `public/data/publish.json` in sync. `--legacy-v43` replays the frozen 138-signal V4.3 rule; `--rollback-v3` regenerates the 220-signal V3 baseline snapshot. The frozen baseline archive is `scripts/research/baseline-2026-12-20/`. |
| `npm run test:e2e` | Playwright browser suites; CI runs the full set on pull requests only. |
| `npm run test:e2e:upload` | Pre-upload browser gate on the built `dist/`; CI runs it on every push and manual deploy. |

## Data contract

The method page provides company-level [historical research data](public/research), including annual valuation replays, cash forecasts and shareholder proceeds. The [reproduction scripts](scripts/research) run separately from stock valuations.

- `public/data/intrinsic/v4.json` contains the current published values. The earlier versions remain available for reproduction. The stock, watchlist, comparison and method pages read the release selected by `POLICY_VERSION`. The stock calculator starts with those assumptions and computes a local trial when assumptions are edited.
- `public/data/manifest.json` pins the artifact's policy version and hash, the covered-symbol counts, the rate rows, and the sha256 of every snapshot it was built from. An artifact that no longer matches the committed inputs fails `npm run verify:data`.
- `public/data/publish.json` records what the last refresh did: mode, scope, per-chain outcome, generated date, upstream check time, latest period and the sha256 of the exact release bytes. A blocked refresh is not installed, so the previous artifact and its date stay on disk. A partial refresh is installed and disclosed.
- `POLICY_VERSION` and `POLICY_V1_HASH` in `src/lib/policy.js` identify the policy that produced the artifact. Any change to `POLICY_V1` must update its revision field and hash, then rerun `npm run intrinsic`; bump `POLICY_VERSION` when the change breaks reading older artifacts.
- The gate fails on a hash mismatch, a non-reproducible artifact, a missing or blocked publish state, a stale batch digest, a missing rate row, a coverage-list/catalog/file disagreement, an unknown reason/warning code, incomplete snapshot currency metadata, a published value with unreconciled quote units, or executable valuation inputs exposed on a `UNIT_UNRECONCILED` refusal. An old artifact or rate row only prints a warning; the value itself carries `STALE_DATA` / `STALE_PRICE`, so the gate stays independent of the day it runs. Quote or filing failures that kept the previous record are disclosed as `partial` and do not fail the gate unless they invalidate the quote unit.
- The ten-year yields used by the artifact are `public/data/rates.json`; the bundled file is a local fallback only. A missing local yield keeps the value and carries `RATE_FALLBACK`.
- Every snapshot declares its quote currency (`currency`), enterprise `reporting_currency` with provenance, the `per_share_currency` of EPS/book/FCF fields, and an explicit `per_share_fx_to_quote` when conversion is required. Missing or conflicting metadata, or a currency mismatch without a finite positive FX rate, refuses publication as `UNIT_UNRECONCILED`; the app never guesses USD from a US listing venue.

`docs/CALCULATION.md`, `docs/POLICY.md`, `docs/RELEASE_V3.md` and `docs/DEVIATIONS.md` record the parameters and where the formulas differ from a plain finite annuity. `CONTRIBUTING.md` has the house rules.

## Deploy

Push to `main` with Pages set to GitHub Actions. The workflow is `.github/workflows/pages.yml`. A private repository on the free plan cannot enable Pages.

Run `npm run verify` before pushing. Pages serves the committed snapshots and never refreshes them during deployment. The release gate blocks on failed required chains, failed targeted symbols, large coverage loss and a missing currency yield; it does not block on age, and stale records stay in the artifact with `STALE_DATA`. Review snapshot, publish state and valuation diffs before committing a data refresh. For a code-only release, confirm `git diff HEAD -- public/data` is empty before committing.

## Docs

Start with [`docs/README.md`](docs/README.md): it lists every document and the rule for where docs live.

- `docs/POLICY.md` — public policy v3 parameters, reason/warning codes, artifact and manifest schema, refresh and checks, coverage list and replacements.
- `docs/CALCULATION.md` — models and the calculation boundaries.
- `docs/DATA_SOURCES.md` — providers, transport modes, rates and the artifact gate.
- `docs/ARCHITECTURE.md` — layers, data flow and vocabulary.
- `docs/DESIGN.md` — product/design rules and trade-offs.
- `docs/DEVIATIONS.md` — every visible behaviour difference, with its reason.
- `docs/RELEASE_V2.md` — the v2 release decision, full v1→v2 diff, evidence and rollback.
- `docs/RELEASE_V3.md` — the official v3 release decision, full v2→v3 diff, evidence and rollback.
- `docs/RELEASE_V4.md` — the v4 release decision, evidence limits and rollback.

MIT. Market data stays under its sources' terms (`ATTRIBUTION.md`).
