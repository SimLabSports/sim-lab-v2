# Predictive pattern and availability repair — December 12, 2026

MCA + PRA + GCA remains active. No existing GCM model, integration, source history, schema or website styling was replaced. Work was performed on `gcm-v2-alignment-foundation`, fast-forwarded to the production source first; a pre-change Git bundle is preserved privately.

## Implemented and executed

`scripts/validate-pattern-history.mjs` now saves reproducible validation reports and can append versioned artifacts to `data/pattern-validation-results.json` with `--publish`. `scripts/validate-connected-patterns.mjs` discovers the preserved NBA/MLB datasets and prefers the NBA dataset enriched with verified historical prices. Production `team-patterns.ts` consumes these artifacts through `pattern-registry.ts`; failed results are displayed as failed validation, rather than an unexecuted placeholder. Existing curated models remain separate and intact.

The shared engine identifies candidate binary contexts of lengths 1–4, freezes selection/calibration before the final holdout, and uses only completed results available before each target. It partitions by independent games, not by two correlated team rows. Late results, duplicate/conflicting identities, future observations and unsupported markets fail closed. Context construction is cached rather than repeatedly scanning the complete corpus.

Policies are explicit in `patternPolicy`: at least 500 independent moneyline events or 1,000 events for other exact-line observations, with at least 200 independent training, 100 calibration and 100 holdout events. These are conservative engineering policies, not claimed universal statistical guarantees. Predictive support requires improvement against constant and recent-ten baselines, calibration error at most 0.05, improvement in at least three of four chronological blocks, paired weekly bootstrap support, and comparable historical-market validation. Current probabilities require adequate held-out calibration-bin support and source-backed current availability. The probability threshold remains at least 0.55. Opposing qualified candidates from one pattern engine never count as two supporting votes.

Raw historical hit prevalence, classifier accuracy and conditional statistical-candidate hit rate are different quantities. Conditional replays exclude opposing candidates and are labeled **research replay, not approved bets**. Historical availability archives are not claimed to exist. No ROI or approved betting record is manufactured.

## Actual validation results

| Dataset | Independent training / calibration / holdout | Result |
| --- | --- | --- |
| NBA, 6,138 official completed games | 3,675 / 1,217 / 1,228 | Passed provenance, baseline improvement, calibration, four-block stability and clustered uncertainty; **failed market benchmark** |
| MLB, 38,751 official completed games | 23,243 / 7,738 / 7,752 | **Failed stability, uncertainty and market benchmark**; MLB archival odds were not purchased/collected |
| Connected NHL BettingPros history, 57 team observations / 56 independent games | Insufficient for partitioning | **INSUFFICIENT DATA**; original conservative availability timestamps preserved rather than backdated |

NBA all-holdout Brier score was 0.24027, log loss 0.67337, and calibration error 0.02176. On 1,119 independent games with valid comparable archived prices, the model's Brier was **0.24088**, versus **0.19458** for the no-vig market reference; lower is better. Market coverage was **91.12%**. The paired weekly Brier-improvement interval against the market was entirely negative. Therefore the candidate remains rejected even though its thresholded, conflict-filtered statistical research replay had a 67.50% historical hit rate. The rule was not retuned after viewing this holdout.

The owner approved up to **1,650 existing Odds API credits** for NBA archival validation. A separate atomic, lifetime-limited budget was used; the ordinary live-odds cap was not raised. The ledger reserved 1,650 credits across 165 attempts. There were **163 successful dated snapshots**; timestamp-format and initial schema-handling failures were conservatively counted. Collection stopped at the ceiling, and the branch-specific Preview allowance was set back to zero for future builds. Invalid individual events/books are excluded during joining, while original snapshots are retained privately. Raw archives and credentials are not committed.

Historical data came from the documented [historical odds endpoint](https://the-odds-api.com/liveapi/guides/v4/#get-historical-odds). Decimal prices were de-vigged per independent operator. Matching requires exact normalized participants, sport, game date, start-time tolerance, full-game two-outcome scope, authentic archived timestamps, and feature availability no later than the benchmark snapshot. Today's prices never substitute for historical prices.

## Automated availability pipeline

`getStatistics` now runs source-specific collection followed by shared availability normalization and deterministic gate evaluation. It handles roster membership, exact-game active/inactive status, confirmed/projected starters, injuries, suspensions, actual recent minutes/usage where returned, starting-unit changes, schedule start intervals, and sport-specific goalie/pitcher requirements. NBA/WNBA/NCAA basketball, football, soccer, hockey and baseball use distinct starting-unit requirements. Existing individual-sport integrations are preserved; team-roster formulas are not applied to tennis, MMA or golf.

- ESPN exact-event summaries and current-season rosters are identity checked. Verified previous completed box scores supply actual minutes and any supplied usage; prior/current confirmed starting units can be compared. A roster marked Active does not imply confirmed participation in this game.
- SportsAPIPro lineups are normalized for supported team sports, with confirmed/projected status preserved. NHL requires a confirmed goalie; MLB requires a confirmed pitcher as well as the batting unit. Missing-player and suspension concerns cannot be overridden by a generic lineup count.
- The official NBA injury report retains its actual publication time. Unsubmitted/stale reports and unlisted players do not become healthy-player clearances.
- Official NBA schedule matching and exact-game box-score roster retrieval are integrated. The upcoming game's roster endpoint currently returned HTTP 403, while a completed-game box-score response was successfully verified. The adapter waits for verifiable current data; it does not ask for a nonexistent CDN key or assume the future roster is final.
- Conflicting confirmed participation and unavailability block approval. Every accepted fact must match the event, sport, participant, time window and cited evidence. Recent actual minutes never become a fabricated confirmed forecast of future minutes. No medical diagnosis or calibrated injury-impact adjustment is invented.

The real NBA Preview scan accepted 68 normalized availability facts and excluded seven nonqualifying facts. Both teams' rosters, reported statuses, recent actual minutes and schedule context were retrieved. Starting fives, final game-active coverage and expected minutes were not verified, so lineup/injury/workload gates correctly remained unknown. The owner verification route uses stored event identity and fresh independent schedule checks, consuming no Odds API or OpenAI scan credits.

## Remaining blockers before an official vote

1. **PRA:** this tested NBA rule failed the measured market benchmark. A genuinely better rule needs a new frozen development process and untouched future holdout or prospective evaluation. Changing the threshold or reusing this holdout to select an improved rule would not establish validation. No additional API key can make this failed test pass.
2. **Current availability:** confirmed starting units and complete exact-game active/inactive reporting must actually be published. Relevant endpoints include SportsAPIPro `/v2/basketball/match/{id}/lineups`, `/v2/hockey/match/{id}/lineups`, and NBA `https://cdn.nba.com/static/json/liveData/boxscore/boxscore_{gameId}.json`. Current access yielded unconfirmed/incomplete lineups or HTTP 403 for the upcoming official roster. Waiting for publication may resolve this; access is not guaranteed by a successful schedule response.
3. **Workload:** current expected minutes/restrictions and verified rotation continuity are not supplied by the successful basic roster/history endpoints. A verifiable current source or separately validated playing-time model is required. BALLDONTLIE `/nba/v1/stats` previously returned 401 under the existing Free entitlement; a new key alone does not change that entitlement. No subscription was bought.
4. **Other sports/markets:** the common validator accepts exact-market observation arrays, but reliable dated training corpora, archived comparable prices and sport-specific availability coverage are still required. Ten undated BettingPros prop results cannot validate chronological player patterns. No NFL, soccer, tennis, MMA or prop approval was inferred from NBA/MLB results.
5. **Other GCA/final gates:** existing reviewed-model expiry, injury-impact, pricing and settlement requirements remain in force. The ordinary live-odds daily cap was independently exhausted during earlier checks; archive authorization does not disable it. Fresh market reads resume at its UTC reset unless the owner separately changes that allocation.

## Verification and reproduction

TypeScript and 41 tests pass, including chronology, future-data perturbation, exact-event availability, staleness, contradiction and goalie/pitcher checks. Local and protected Preview builds pass. Preview responses already proved the runtime reads the executed artifact IDs and their failed gates. No database migration is required.

```powershell
node --experimental-strip-types scripts/validate-connected-patterns.mjs
node scripts/collect-pattern-market-history.mjs
```

The collector defaults to a dry run. Real collection additionally requires `--execute`, a private administrator session configuration and an explicitly enabled approved server allowance. Protected Preview transport can use the already-authenticated Vercel CLI through `--vercel-cli`. All paid requests retain cache, atomic budget and ceiling protection.
