> Historical implementation/audit record. The current private-development architecture, verification and limitations are in [analytics-v2-upgrade.md](analytics-v2-upgrade.md). Earlier model reviews and provider checks are not renewed by this note.

# Green Check 2.0 — development foundation (December 11, 2026)

Agreed target: Market Consensus + Pattern Alignment + Green Check Alignment; expert opinions are optional, never a required vote. Fanatics remains the execution-price reference, not the sole source of market context. Preserve the existing UI and production infrastructure.

## This draft
- Adds a research-only market consensus calculator and exposes its aggregate result as `marketConsensusPreview` on an event when the opt-in server variable `GCM_MARKET_CONSENSUS_REGIONS` is configured. With the variable unset, current behavior is unchanged. No secret is needed.
- Initial preview scope: US regions `us,us2` for pregame full-game moneyline, spread and total. The source must include Fanatics; non-Fanatics raw quotes are not returned to the client. Other regions require review of settlement comparability, coverage, and quota. Exchanges and DFS are not conventional sportsbooks.
- Require fresh matching outcome sets and identical lines, at least three distinct eligible book keys, a strict majority, and no ties. Collapse known Hard Rock state variants. Equal-weight no-vig mean is a market reference, not a forecast; whole-number markets are conditional on no push. Distinct keys are not proof of independent ownership; extend canonical mapping before production.
- Adds descriptive exact-line pattern features and regression tests. Does not yet fetch dated player or team logs or mark pattern alignment green. Never infer a hit is due from a streak.
- Current UI and production GCM behavior remain unchanged. Do not promote this draft until full integration and validation.

## Remaining integration and acceptance criteria
1. Verify the current OpenAI endpoint with an actual fresh pregame research scan. Record credential-safe evidence; do not rely on key presence.
2. Expand preview source coverage and track odds request credits. The Odds API charges by region and market; review budget before enabling on Vercel Preview only. Preserve explicit Fanatics pricing and settlement checks. Add timestamped snapshots for movement and source lineage. Never double-count identical books across BettingPros and The Odds API.
3. Connect BettingPros props through the existing server-only adapter, shared request budget and cache. Use verified NHL SOG (321) and NBA rebounds (157) first. Explicitly paginate, validate event/player/market identity, recompute exact-line results from raw scores. Current consumer export contains up to ten individual recent values and 15/20 summaries; do not invent dated records or longer sequences. Verify chronological direction and pregame cutoffs. Fetch dated team/game results via existing official adapters. Store permitted history and provenance in Supabase; avoid settled-event leakage. No persistence of credentials.
4. Test pattern hypotheses against simple season/recent baselines using chronological holdouts and prospective paper evaluations, including sample size, streak/transition stability, role changes, injuries and uncertainty. No green pattern vote before review. Do not double-count market-derived projections or pattern evidence as independent support.
5. Update server intelligence, client freshness handling, matchup/board labels, and GCM explanation. Three independent fresh qualifying signals agreeing at the exact market are full alignment. Conditional 2/3 requires statistically supported evidence, another independent signal and all material risk gates; distinguish absent from opposing evidence. No missing data treated as agreement. Preserve existing calibrated model, integrity, phase, availability and price gates. Expert consensus may be displayed separately.
6. Expand player prop routes and UI, then game-level markets as source coverage and settlement rules are verified. Persist versioned pregame predictions, offered price and eventual outcomes for simulated performance tracking; evaluate calibration and paper ROI against baselines. Never claim profitability from agreement or hit rate alone.
7. Run unit tests, typecheck, build, preview end-to-end scans and verify data integrity before merging or production deployment. Keep current app design and secrets intact.

Official market documentation: https://the-odds-api.com/liveapi/guides/v4/
