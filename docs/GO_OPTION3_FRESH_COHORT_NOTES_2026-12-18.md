# Option 3 — after adversarial review: fresh-cohort search notes (2026-12-18)

The adversarial review concluded that 2015 select-sector is a boundary-conditioned, post-hoc ledger and cannot serve as a fresh confirmation. This note records the search for an untouched replacement cohort.

## Candidates reviewed

- 2016 diagnostic / final-holdout panels (`scripts/research/v4-diagnostic-panel-2016.json`, `v4-final-holdout-panel-2016.json`): 36 companies, previously used for the V4 diagnostic/final holdout. Applying the anchored fallback to the 2016 diagnostic effectiveness rows yields only 5 anchored signals (1 overturned, 4 insufficient-evidence) → fails minimumResolvedSignals=7. Not viable as the fresh primary confirmation.
- 2018 DIA research holdout (`scripts/research/v4-research-holdout-2018.json`): 30 companies, already consumed by previous symmetricBlend holdout validation and contains v3 forecasts only (five decision dates per issuer); V4 candidate values would need reconstruction. Not an untouched fresh cohort.
- 2015 official release sample: previously scored for symmetricBlend; anchored overlay has 31 signals/23 unresolved → not a fresh confirmation.
- 2014 MidCap: 370/400 issuer overlap with 2013 → temporal replication only.
- 2015 select-sector: zero CIK overlap with 2013/2014, but previously previewed for symmetricBlend and supplemented after scoring → issuer-independent only, not fresh.

## Conclusion

No untouched, adequately powered cohort is currently present in the repository. The next full-GO step requires a genuinely new roster/decision date (or a new sealed outcome set), with one pre-registered primary estimand. Re-slicing 2015 again is not a substitute.

The 2015 diagnostic remains an encouraging but conditional result; the readiness script's ready:true is a claim-ledger result, not an independent sealed GO.


## Round 13 follow-up

- The 2018 DIA holdout has 30 issuers and five v3 forecasts per issuer (decision dates across 2017-2018); it contains no production V4 candidate values. Rebuilding symmetricBlend values would be required, and the panel was already used for the prior V4 research holdout, so it is not an untouched confirmation cohort.
- The 2016 diagnostic effectiveness sample (36 issuers) gave only 5 anchored signals after fallback; `minimumResolvedSignals=7` cannot pass.
- No new untouched adequate cohort is present; the goal remains active pending a new roster/decision date and outcome collection.
