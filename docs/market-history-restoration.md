# Market consensus and private history restoration

Audit date: December 20, 2026 (America/New_York). Branch: `codex/market-history-restoration`. Production has not been changed in this phase.

## Root cause and comparison scope

The six deployed NBA/NHL comparison reviews expired December 18. `withReviewedComparisons` stopped attaching a qualifying comparison class, and MCA excluded the unreviewed quotes. Three fresh bookmaker prices alone could no longer qualify. This is independent of final Fanatics settlement approval: `data/market-settlement-reviews.json` remains empty, intentionally.

On December 20 the existing operators' authoritative Maryland rules were rechecked:

| Operator | Source | Reviewed normal-completion comparison |
| --- | --- | --- |
| Fanatics | https://sportsbook.fanatics.com/legal/md/house-rules | NBA full-game score includes overtime; NHL includes overtime/shootout. |
| FanDuel | https://policies.fanduel.com/SB/MD/2026-10-29T12-02-28.html | NBA overtime and NHL overtime/shootout final score, subject to stated exceptions. |
| theScore Bet / ESPN BET operator alias | https://thescorebethelp.zendesk.com/hc/en-us/articles/41414689578509-House-Rules-Maryland | NBA overtime; NHL full-game score includes the winning shootout goal. |

The normal-completion comparison registry now contains 18 records: three operators × NBA/NHL × moneyline/spread/total. Exact lines/outcome sets, at least three independent operators, strict majority, timestamp freshness, conventional-book overround, cross-provider operator deduplication and contradiction vetoes remain required. Reviews expire December 27; they are not automatically renewed. Abandonment, venue-change, participation and void rules are not declared equivalent. Fanatics Maryland remains the preferred execution book; reviewed MCA support does not establish executable value or final approval.

DraftKings' current public sport-rule pages did not expose usable jurisdiction-specific rule content during this check; it remains excluded rather than assigned an invented comparison review. Caesars results found were retail-specific, BetRivers material was an older third-party-hosted rules PDF, and BetMGM results did not establish the current Maryland product scope. These were not promoted into trusted reviews. No additional operator, team-total or player-prop scope is approved merely because a feed lists prices. Those need exact product/period/participation reviews and comparable original quotes.

The API distinguishes aligned, opposed, insufficient coverage, expired review, stale data and available-but-unqualified states. Current review metadata replaces old provider-supplied annotations; expired annotations are removed. The regular market-review script only reports attention items. An active daily 9 AM device automation checks review/model expiry and import freshness and requests re-verification; it does not renew reviews or deploy production.

## Archive discovery and permissions

The December 19/20 BettingPros CSVs and Outcomes ZIPs named in the brief were not available in the accessible Pages search or the local Downloads, Documents, OneDrive Documents and Codex attachment locations inspected. The existing daily cloud task **Archive BettingPros data** was found and left intact. Its prompt references Library files, but the available connector does not expose their bytes. The in-app browser's Library request was logged out. Direct Library-to-database synchronization was therefore not claimed.

One earlier local `SIM_LABS_BettingPros_Source.zip` was inspected by entry inventory. It contains application source (`worker/index.js`, scripts, README/implementation metadata), not the requested daily historical observations. No code inside it was executed.

**Predictive archive observations imported: 0.** The subsequently owner-supplied Outcomes ZIP is handled through a separate private personal-ledger import, preserving original ticket/leg/grade/recommendation/draft records without granting them model eligibility. No synthetic records, aggregate hit rates, prior unrelated corpora or test fixtures were substituted. Private archive contents, credentials, raw paid prices and database contents are excluded from Git and deployment uploads.

Personal prototyping does not automatically require buying a commercial agreement. Before an actual export import, the source registry records the existing applicable personal-use/export/storage/modeling permission and its scope. The public BettingPros terms/API information reviewed did not establish a specific grant for these unseen exports. No new agreement, subscription or API key was purchased or represented as mandatory. The original request to stop and report unresolved storage permission remains respected. Source registration is a private owner-reviewed database operation, not a public checkbox that grants arbitrary provider rights.

## Additive private storage

`migrations/003_private_history.sql` adds six tables, without modifying existing intelligence records:

- `simlab_history_sources`: provider, existing permission reference, reviewed scope, storage/modeling rights and expiry.
- `simlab_history_imports`: content hash, source, filename, import time and row-level audit/report.
- `simlab_history_events`: normalized event identity, league/season, start, participants and venue.
- `simlab_history_participants`: canonical player/team identities.
- `simlab_history_observations`: separated outcomes, pregame prices, projections and settlements, exact lines/directions, original times, role/context and provenance.
- `simlab_history_validations`: immutable executed validation artifacts, including rejected/inconclusive results and any legitimately qualified review.

All six tables use RLS, with no browser/anon/authenticated grants or policies. Observations and validation artifacts are append-only. The existing private server PostgreSQL role is used. Import transactions are serialized, file imports are idempotent, conflicting revisions are excluded and cross-source repeated outcomes cannot increase event counts. Conflicting close event starts require explicit reconciliation; doubleheaders are not guessed. Player ID namespaces and aliases require explicit source mapping, not fuzzy-name assignment.

The protected Preview migration runner applies only this reviewed additive schema. The real connected database was inspected before migration, all existing application tables were accessible, and the initial migration passed. An additional idempotent migration pass installs the append-only guards. The owner-only dashboard shows empty history honestly until an authentic import succeeds.

## Import and validation workflow

`/admin` now contains archive inspection/import, validation controls and coverage/expiry/audit panels, using the existing styling. Every history endpoint requires the existing owner session; writes also require same-origin verification. Uploaded CSV/JSON is bounded to 2 MB and 2,000 explicit rows. ZIP inspection is offline inventory only; no archive code is executed. Unknown archive columns need an inspected, explicit mapping before import.

1. Inspect actual archive files using `scripts/inspect-history-archive.mjs` or the owner upload's default dry run.
2. Map genuine individual rows to the canonical contract. Required fields include kind, eventId, sport, league, season, startedAt, home/away, entityId/entity/entityKind, market, observedAt, sourceUrl, full-event period and completion status.
3. Outcomes additionally require an actual value, result verification and original result-availability time. Prices and projections must have original pregame timestamps. Settlements preserve hit/miss/push/void evidence separately. Imported time is never substituted for an original prediction timestamp. Aggregate statistics are rejected as individual observations.
4. Confirm the source's applicable existing permission in the private registry, then import. Missing permission, invalid fields, duplicates and contradictory revisions are reported.
5. Run `/api/admin/history/validate` for the exact licensed sport, market, line and direction. It invokes the existing `validatePatternHistory` engine; it does not train an alternative system or invent a probability.
6. Persist the resulting artifact privately. Only a legitimately validated, current review can be consumed by live PRA. Live roster/role/availability requirements still apply.

The permanent store is queried automatically by team PRA and the existing mapped NBA rebounds/NHL shots-on-goal prop path. Private outcome rows are not serialized into public pattern responses; derived summaries retain counts. Provider history is a clearly identified fallback when the private store is empty/unavailable. Both validated private reviews and existing deployment reviews remain independent of GCA. Models cannot vote twice under the same ID.

Descriptive summaries retain last 5/10/15/20 windows, pushes, season/venue/opponent splits, sequence/run context and supplied workload information. Archive schema also preserves goalie-save, opponent-shot and team-shots-allowed data where actually supplied. A save model or live goalie-prop feed is **not** claimed: no verified saves market mapping, confirmed current goalie, sufficient dated individual dataset or approved goalie probability model was supplied. Team totals and additional sports can use the storage/validation contract but are not declared live-qualified without their real data and reviews.

Historical moneyline benchmarks use original same-event, same-time two-sided/three-sided book prices, de-vigged per operator. Generic exact-threshold benchmarks require opposing prices at the same line. A comparison review must actually cover the quote's timestamp. Current prices and today's review cannot silently certify a years-old contract. The unchanged chronological engine requires sufficient independent events, subsequent calibration and untouched holdout, baseline improvement, calibration/stability and an appropriate archived market benchmark. Recurring sequences and high raw hit rates alone never qualify.

## Verification and remaining blockers

Protected Preview at https://sim-lab-v2-9ej10bgjh-sim-lab-sports-projects.vercel.app passed the initial build/database/provider/MCA audit. At approximately 21:07 UTC, real feeds contained 10 NBA and 12 NHL events, with 8 and 6 MCA-qualified respectively; exclusions remained effective. These are observed test results, not guaranteed future counts. The Odds API, BettingPros, BALLDONTLIE access metadata and SportsAPIPro bounded health checks verified. OpenAI's report was configuration plus a previous saved LEAN_ONLY result; no new billable research scan was performed or claimed.

45 automated tests and TypeScript checks passed, including archive field/time rejection and separate expired/stale/coverage states. Local production build passed. A subsequent protected Preview at https://sim-lab-v2-kuwjektcj-sim-lab-sports-projects.vercel.app also passed: the idempotent migration returned 200, aggregate dry run rejected the test row without storage, an unregistered-source write returned 409, the owner dashboard returned 200 with zero imports, and actual NBA spreads/NHL totals qualified on 2/7 events respectively. No fixture data was committed. Final source Preview verification is recorded in the completion report. No new approved model exists from this phase because no eligible December archive rows were accessible. Prior actual NBA, MLB and NHL validation artifacts remain unchanged: NBA failed the market benchmark; MLB failed stability/uncertainty and lacked a comparable price benchmark; NHL lacked sufficient independent games.

To complete predictive ingestion and archive-specific validation, the separate BettingPros CSVs or another genuine dated game/player corpus are still needed, with applicable existing personal-use/export permission. The provided personal Outcomes ZIP is archived separately. Individual outcomes, original dates, market identities and historical prices must actually be present. Current player/goalie participation and independently verified workload remain separate live requirements. The daily local check cannot directly download another cloud task's Library files and runs only while this device is available.

Production deployment remains paused. Review the final protected Preview and these limitations before authorizing a production release.

## Owner-supplied personal outcomes archives

The owner subsequently provided the Outcomes ZIP. Its file manifest and SQLite integrity were verified without executing archived HTML, scripts or document instructions. The owner ledger contains retrospective and unresolved records, source-linked stat grades, revisions and drafts; original date/time fields retain their verification status. Such personal selections are not an unbiased game/player corpus and are not silently converted into market observations or live predictions.

Migration `004_owner_outcome_archives.sql` adds three private RLS-protected tables for archive manifests, immutable source records and cross-version links. The database enforces `model_eligible=false` for these records. Content hashes and original row identities prevent repeat imports from inflating counts; changed versions are retained separately. This stores the owner's supplied personal records and does not claim a broader BettingPros dataset license. Raw contents remain outside Git and deployment artifacts.

`/api/admin/history/archive` requires the existing owner session and same-origin protection for writes. The owner dashboard reports archive completion separately from model-eligible history. `scripts/prepare-owner-outcomes.py` inspects the known SQLite schema and produces bounded private batches; `scripts/import-owner-archive.mjs` defaults to a dry run and supports authenticated protected Preview transport with `--execute --vercel-cli --origin <owned-preview>`. Neither operation invents sportsbook settlement, profits, event identities or prediction timestamps. Import counts and validation details are retained in the private owner report. Production remains unchanged.
