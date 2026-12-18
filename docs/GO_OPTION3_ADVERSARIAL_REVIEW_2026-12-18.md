# Option 3 anchoredCoverageV4 — adversarial review (2026-12-18)

**Verdict: the arithmetic passes under the recorded conventions, but the 'full GO ready' conclusion does not survive adversarial scrutiny as a robust, preregistered confirmation. Downgrade to conditional/provisional development readiness.**

## What survived

- 2014 audit arithmetic recomputes: 29 anchored signals, 27 resolved (5S/17O/5CD/2IE), primary 17/27=.6296 vs baseline 25/34=.7353, margin +.1057; all-resolved bootstrap 114 clusters, lower95 +.0064; all 10 booleans true under the report's convention.
- 2015 post-supplement arithmetic recomputes: 20 anchored signals, 16 resolved (1S/13O/2CD/4IE), primary 13/16=.8125 vs baseline 15/18=.8333, margin +.020833; 31-cluster bootstrap lower95 exactly 0; stage3 passes at one powered subgroup (Manufacturing, 9, regression -.0222).
- 2015's 93 CIKs do not overlap the 225 2014 quote-matched CIKs or the 128 2013 entry CIKs.
- The 2014 exchange-timezone bug is real: uppercase-basis lookup lost 67 estimates (117→184). It did not change the 117 prior rows.
- TSS's arithmetic is correct: .8101 GPN × $163.74 = $132.6458, terminal PV 86.014 plus annual PV 12.014 = 98.029 > $38.17.

## Strongest counterevidence

1. **2015 refusal denominator is inconsistent.** The gate report says estimates=63 (priced rows) but sets maximumRefusalRate=(93−74)/93=.2043. `v3Estimates` 74 includes 11 rows with price:null. On the 63 actually scored, refusal is (93−63)/93=.3226 > .25 → FAIL. 2014 has no such ambiguity (all 184 estimates have price).
2. **2015 paired-gate convention is outcome-dependent.** minimumPaired=31 counts all outcome-resolved estimates; 13 of those 31 have neither arm signalling. Signal-bearing resolved pairs are 18 < 20 → FAIL under that defensible convention. 2014 passes either way (114 total/37 signal-bearing, signal-only lower95 +.0095).
3. **TSS is pivotal and its classification is post-hoc.** TSS's 2019 all-stock merger was valued with a new `stock-merger-terminal-consideration` method even though the preregistered outcome language says explicit realized cash / documented cash claim path. Revert TSS alone to unresolved: anchored 13/15=.8667 vs baseline 15/17=.8824 → margin +.0157 < .02 → FAIL; unresolvedShare also hits .25 exactly. Treat TSS as overturned (cash-only PV 12.01): margin +.0139 → FAIL. TSS is the only supported 2015 outcome.
4. **The 2015 pass is boundary-built.** Margin +.020833 vs .02 threshold; one-sided lower95 exactly 0 under `>=0` (317/2000 replicates equal zero; only 84% of replicates strictly positive). Signal set 20 is a strict subset of raw v3's 24 (the entire margin comes from dropping two baseline-only overturned names, EOG/PPG). There is no anchored-specific 2015 preregistration and candidate status still says development-candidate-not-registered; the sample was partially used/previewed earlier for symmetricBlend and supplemented four times.
5. **2014 also only passes at the end of a repair sequence.** Before the post-outcome exchange fix, maximumRefusalRate=.48 (117/225). The quote-ready 93-row subset (78 estimates) has lower95 −.0445 and fails confidence. 2014 overlaps 2013 by 370/400; no single restored row is pivotal, but reverting the whole fix leaves readiness false. 2014 economic margin falls to +.0090 if unresolved are conservatively counted as non-overturned.
6. **Governance artifacts are ad hoc.** `v4-option3-go-readiness.mjs` only validates prewritten booleans/hashes; it does not recompute gate arithmetic; 2015 has no committed generator; 2014 comparisonCoverageSizing hard-coded observed:0 (happens to be correct). The independent review is a same-model fresh-context read-only subagent, not an external preregistered score. Both audits remain unsealed diagnostic/partial evidence.

## What this means

The fair statement is: anchoredCoverageV4 has **two encouraging, bit-reproducible diagnostics**, one moderate 2014 result and one boundary 2015 result, but **no robust all-ten-gates confirmation**. A single reasonable denominator/pairing/terminal-treatment choice flips multiple gates. The assertion 'all ten gates pass; ready:true' is true only under the chosen conventions, not as a sealed GO decision.

## Better paths, ranked

A. **Freeze and downgrade now** to conditional/provisional development readiness. Publish sensitivity table. Stop adding outcome evidence to 2015. (Recommended immediate action.)
B. If full GO is still wanted: **one fresh, preregistered, untouched cohort** with one primary estimand (e.g. issuer-cluster one-sided 95% lower bound on paired difference in overturned share among resolved signals), price-bearing refusal denominator, signal-bearing pairing, and a pre-specified terminal-consideration rule. One shot; fail = stop; no rescue.
C. If a new cohort is too slow: **prospective shadow** with the candidate registered now and fixed evaluation dates; or uncertainty-aware staged adoption rather than a binary gate.
D. Exploratory only: pool 2014+2015 all-resolved pairs (145): baseline 40/52 vs anchored 30/43, +.0716, cluster bootstrap 95% CI [.0059,.1398]. Encouraging but post-hoc.
E. Use the honest comparator **v3 + 5% hurdle** as well as raw v3. V3+5%: 2015 15/17=.8824 vs anchored .8125 (margin +.0699); 2014 .7097 vs .6296 (margin +.0801). Raw V3 is a weak strawman; but V3+5% was not registered and also depends on TSS.

Sources: two gate-audit JSONs; v4-option3-go-readiness.mjs; v4-option3-independent-review.json; 2015 supplement preview; entry replays; independent adversarial reviewer outputs (redteam-gates, redteam-evidence, alt-solutions).
