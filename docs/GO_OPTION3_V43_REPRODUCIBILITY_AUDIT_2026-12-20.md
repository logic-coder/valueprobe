# V4.3 evidence reproducibility audit — 2026-12-20

**One-command audit:** `npm run research:v4:v43-audit` (or `node scripts/research/v4-option3-v43-evidence-audit.mjs`).
The audit returned `ok:true` and verifies simultaneously:
- sealed release manifest digest (fbeb6984…78861b5) and all 12 listed artifact hashes plus semantic gate/review counts;
- deterministic rebuild of the active V4.3 signal artifact;
- forward-shadow ledger against its hashes/counts and the status file `awaiting-outcomes`;
- monitor status `green` and its policy file;
- live cutover record says `productionCutoverExecuted:true` (the old sealed manifest predates cutover and therefore still says false by design).

**Known non-claims.** The monitor has zero resolved outcomes; the registration is not a blind untouched confirmation; the supplemental 2013 MidCap re-read failed; independent review is subagent, not external human.

Coverage: unit tests assert the signal generator (5 tests), release verifier (3), forward ledger (5), monitor (2), power report (2), MidCap supplemental score (3), evidence audit (1). CI's `npm run test` picks them up; `npm run verify` includes `signals:check`.
