# Green Check 2.0 — private development upgrade

Branch: `gcm-v2-alignment-foundation`. Draft PR: https://github.com/SimLabSports/sim-lab-v2/pull/2. This replaces the older mandatory expert-vote architecture. After Preview verification, the owner explicitly requested publishing verified changes live. Unverified analytical approvals remain disabled. The draft PR is not merged automatically.

## Implementation

The central `src/lib/analytics/intelligence.ts` service supplies the existing website and versioned read API. It combines Market Consensus, Pattern Alignment and Green Check Alignment. Expert records/admin import remain optional legacy capabilities; they are not requested or counted by the new alignment engine. No parallel ChatGPT analytics service was introduced.

Market Consensus retrieves all eligible conventional US books available in the authorized The Odds API response (`us,us2`). Each complete outcome set has its own margin removed before equal operator weighting. Duplicate operators across provider keys collapse, exact lines/outcomes and source times must match, and a strict majority among at least three operators is required. Exchanges, DFS, stale, malformed and contradictory contracts are excluded. Fanatics execution prices remain separate. Soccer draws retain all three outcomes. Futures are incomplete pending complete-field/dead-heat support. We do not claim that a multi-book market reference is an independent win model or positive value.

Settlement equivalence is deployment-reviewed data in `data/market-settlement-reviews.json`, currently empty. Accordingly real prices and no-vig shares display, but unreviewed market contracts do not receive a qualified vote. Different interruption/void rules cannot be treated as identical merely because both include overtime. The existing Fanatics Maryland GCM adapter remains authoritative for its narrower reviewed scope, and provider retrieval failures remain visible.

TPR uses actual dated completed team scores from the statistical adapter. Exact current-line spread margins/totals are explicitly replays, not historical closing-line ATS results. Features include 5/10/15/20 windows, streaks, transitions, repeated cycles, miss intervals, venue/opponent/season splits and missing context. A recurring sequence never implies an outcome is due. Player PPR starts with NBA rebounds (157) and NHL shots on goal (321), verifies the exact event and bookmaker identity, retains actual pagination and handles book 0 as a consensus reference rather than executable Fanatics pricing. It does not use provider projections/market probabilities as independent GCM evidence.

BettingPros event-day lookups now use America/New_York, fixing evening events mapped to the next UTC date. Empty exact-event prop responses remain explicit. A bounded consensus-book reference lookup can expose descriptive history when Fanatics has none; it cannot fabricate Fanatics availability. The documented individual `recent` array is newest-first, capped at ten and undated. It cannot prove historical pregame cutoffs or support fabricated 15/20-game histories. Actual values are reversed only for descriptive chronology; their absent event IDs/dates remain absent.

Pattern prediction is fail-closed. `data/pattern-reviewed-models.json` is empty. To qualify, a trusted exact sport/market/line/side rule requires a frozen executable context model, calibrated prediction, sufficient context samples, disjoint training/calibration/holdout cutoffs, improved Brier and log loss, incremental validation and current roster/role continuity. Review metadata alone cannot turn a historical rate green. The offline `scripts/validate-pattern-history.mjs` selects a context length using calibration data and evaluates untouched chronological holdout against constant and recent-10 baselines. It never publishes approval; professional source/calibration/prospective review remains necessary.

Independent GCM retains sport-specific evidence, both-side AI research and the existing model/price/availability/settlement gates. Market and pattern outputs are not sent to OpenAI as extra votes. The AI cannot supply a modeled probability. Expired reviews remain expired. Qualified 2/3 requires independent validated statistical support and cleared risk/availability/price gates. Duplicate perspective or statistical-model identities are rejected. Unknown/missing evidence and actual opposing evidence are separate. All three checks require comparable support, not decorative badges.

## Storage, paper testing and budgets

Migration `002_analytics_v2.sql` adds assessment/result/observed-quote/cache/usage tables to the existing database; it does not change legacy data. Assessment, quote and result evidence is append-only. Database time and a pregame insert trigger prevent backdated/post-start predictions; request idempotency preserves the original assessment. RLS has no browser/anonymous policies. Preview assessments/quotes are isolated as `preview:gcm-v2`; production uses `production`. Provider cache/usage is intentionally shared across deployments because provider allowances are shared.

An explicit assessment stores the actual source book snapshots, GCM evidence/version, pattern and consensus state, risks, available probability/uncertainty and alignment decision. Passive reads do not create predictions or billable AI requests. The owner settlement endpoint matches actual completed scores by exact provider event/sport/teams/start and records an analytical final. No bookmaker injury-void/abandonment settlement is inferred. Priced ROI is withheld until bookmaker settlement is verified; no opening/closing line is fabricated. The reporting core supports hit/miss/push/void, first pregame component cohorts, accuracy, Brier/bins, simulated one-unit returns, drawdown, sport/market/model splits and exact-line verified closing-price CLV. Empty cohorts stay empty. Prop grading/exceptional bookmaker settlement ingestion and automated settlement scheduling remain unfinished; manual owner settlement currently covers completed game markets only.

Provider requests use shared PostgreSQL positive/negative cache and transaction-scoped locks compatible with Supavisor transaction pooling. Concurrent duplicates do not reserve another call. Failures retain admission usage and receive a 60-second negative cache. BettingPros retains its existing 90/day UTC audit budget plus the shared cache. Odds reserves region × market credits and captures actual provider credit headers, defaulting conservatively when absent; cap defaults to 180 credits/day. Existing AI limits remain 20/hour, 50/day and 5/visitor/hour. The public prop action adds 5/visitor/hour. Caps are protections, not promises of complete coverage.

## Backend reuse and owner operations

- `GET /api/v2/analytics?eventId=...`: latest ten persisted assessments, no paid calls.
- `GET /api/v2/performance`: settled independent component cohorts, paper only.
- `GET /api/v2/quotes?eventId=...&sport=...&market=h2h`: observed history, not invented opening/closing prices.
- `POST /api/v2/props`: same-origin bounded descriptive prop inspection.
- `POST /api/admin/analytics/props`: owner-only, bounded 1–5 pages.
- `POST /api/admin/analytics/settle`: owner-only actual completed game scores.
- `POST /api/admin/analytics/token`: owner-only issuance of a derived read-only bearer token. It is not the administrator secret and cannot trigger research or mutations.
- `POST /api/admin/analytics/migrate`: owner-only specific additive migration, unavailable in production.
- `POST /api/admin/analytics/verify`: owner-only Preview constraint probes; all probe records roll back.

Use the existing `/admin` sign-in, then same-origin owner requests. Server credentials stay in secret storage; never use `NEXT_PUBLIC_`. An authorized future mobile client or the existing ChatGPT bridge can read the same versioned API with the scoped token. No ChatGPT connection or bridge deployment is claimed by this upgrade. Protected previews additionally require Vercel deployment access. Read tokens should not be published or placed in URLs.

## Verified December 11, 2026

- Fresh Preview NBA request: Celtics vs Spurs, Odds event `dbacd94b21acb42d8ed42a76ed0f7a73`. OpenAI completed two independent assessments from 127 source evidence items; result persisted as a research lean. Team histories contained 24 and 25 dated observations. Probability/edge were not invented.
- Repeating the request returned the same GCM ID, the same paper assessment ID (`inserted:false`) and one stored assessment, not a second prediction. AI admitted usage remained 1/20 hourly, 1/50 daily and 1/5 administrator-hourly.
- Real NBA/NHL identity lookup now matches BettingPros events 29185 and 16853 respectively. Exact Fanatics and documented consensus-reference prop queries returned HTTP 200 with zero rows on these tested events. HTTP 200 is not represented as successful history coverage.
- Database verification passed pregame insert, rejected immutable update/delete and post-start insert, and confirmed RLS on all five tables. Probe records rolled back. Empty performance report returned null ROI/CLV rather than a claim of measured success.
- TypeScript and 22 focused tests passed. Unauthenticated analytics reads returned 401, mutations 403; a scoped read token returned 200 for reads and 403 for mutations. Repeated cached BettingPros queries did not increment its shared request usage. Vercel built the production bundle successfully on Next 15.5.29. Local Windows build initially encountered a filesystem EPERM; retry with authorized output-folder access passed, as did the Vercel cloud production build. Compatible Next/PostCSS security fixes produced zero known npm audit vulnerabilities. No major framework upgrade.

## Remaining dependencies before production approval

1. Current dated player game logs with stable game/player identity and verified minutes/usage/role/injury context; ten undated BettingPros values are insufficient for chronological predictive validation. Existing endpoint responses cannot manufacture the missing data. Verify whether existing licensed history/archive access supplies these fields before buying anything.
2. A reviewed current-season independent NBA model plus updated out-of-time calibration and supported current feature ranges. Old historical audit numbers do not renew an expired review. Current official NBA season/roster retrieval and final availability remain incomplete in the actual scan.
3. Exact current lineup/availability/workload confirmation for both sides, risk resolution and source freshness. A working API key does not prove these fields exist in a given response.
4. Reviewed cross-book market settlement scopes (including exceptional interruption/void rules), and verified bookmaker action/void settlement before priced paper ROI. The actual scan's Fanatics Maryland rules retrieval returned HTTP 403; this is not silently cleared.
5. Verified closing quotes and sufficient settled prospective samples before CLV/performance claims; none exist yet. Prop result ingestion and scheduled settlement need additional implementation/source verification.
6. Provider terms covering storage, display, redistribution and commercial use before launch. Existing paid access does not by itself grant all rights. No new subscription is requested by this phase.

Owner action: review this Preview/PR and obtain written clarification from the existing providers for dated player-history fields and storage/display permissions where your current plan documentation is unclear. Do not purchase another key solely to change the alignment count. The owner subsequently authorized the limited research-only application upgrade to go live. No green approval is authorized by that deployment request.

Final application Preview: https://sim-lab-v2-d3yg68rbv-sim-lab-sports-projects.vercel.app (Vercel authentication protected). Browser inspection of this Preview stopped at Vercel login; authenticated CLI/API tests succeeded. Existing CSS was not redesigned.

## Live release verification

Owner-authorized production deployment completed December 11, 2026: https://sim-lab-v2.vercel.app, deployment dpl_Dq9b4APGoQfUGzD9Le1jZ2xGirjk, source commit 7b5e8124ec5d321cc7e610eb3588faea6a27d97f. This is a limited research/analysis upgrade; it does not certify any missing model or approval.

Live markets, GCM request, persisted assessment readback and quote-history endpoints returned HTTP 200. The tested NBA response had the three new perspective names, two AI side assessments and 127 source evidence items. It persisted assessment 5147a5c8-e1ce-49bc-a2a3-0ca75d0887c3 in the production namespace; observed quote history contained 19 bookmaker histories. The Preview-only verification endpoint correctly returned 403 in production. No additional AI attempt was needed because the existing fresh grounded result was reused.

The live Board and NBA Matchup/Analysis screens were inspected in the browser. Branding, stadium imagery, real team logos and premium panel layout remain intact. Eighteen eligible books contributed to the displayed NBA market reference; it remained unqualified pending settlement review. Team patterns remained descriptive and GCM displayed RESEARCH LEAN with its explicit missing gates. No 2/3 or 3/3 is claimed. Protected Preview browser login did not block this subsequent production UI review.

The draft PR remains open for review and remaining analytical work; main has not been merged. Production currently runs the explicitly authorized development-branch release. A future deployment from older main would replace it, so future releases must use the verified upgrade branch or an approved merge containing it.
