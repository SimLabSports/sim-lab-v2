# BettingPros historical data in PRA

PRA now retrieves BettingPros completed team-event history through the documented `GET https://api.bettingpros.com/v3/events` endpoint. The current official specification was verified at `https://api.bettingpros.com/docs/consumer.d8379d48bb45.yaml` on December 12, 2026.

An upcoming event must first match the provider's sport, both participants and scheduled start uniquely. The historical request uses the corresponding provider `team_id`, an explicit 180-day start/end range, descending order, page size 20 and at most two pages per team. Every request uses the existing PostgreSQL cache, daily budget and duplicate-request protection. Ordinary Board reads do not trigger history downloads. Explicit team-history refresh and actual GCM research refresh the PRA packet; no extra OpenAI call is needed for PRA.

Only closed/complete event outcomes with matched participants, consistent winners and numeric final scores preceding the upcoming event are admitted. Timezone-less timestamps need independently matching dated results; no timezone is invented. Duplicate cross-provider games do not increase samples. Observed time is a conservative availability bound, never a fabricated game-end timestamp or historical pregame archive. Historical scores do not clear current injury, lineup or workload requirements. Provider projections, expert counts and odds are excluded from pattern inputs.

The existing algorithm calculates exact-selection win/loss sequences, 5/10/15/20-game windows, streaks, transitions, cycles, venue/opponent/season splits and descriptive dispersion. An official PRA vote remains conditional on an independently reviewed exact-sport/market/line predictor with disjoint chronological training, calibration and holdout evidence, adequate samples, predictive thresholds and verified current context. A successful historical request or high recent hit rate alone cannot make the second check green. Current-line spread/total replays are not historical closing-line ATS records. Player-prop records remain separate and are never transferred to a team moneyline vote.

Actual protected Preview verification returned HTTP 200 for both sports:

- Milwaukee–Memphis NBA: 50 BettingPros team-result observations, 25 per team, with original source URLs and observation times. Eleven nonqualifying records excluded.
- Winnipeg–Minnesota NHL: 57 observations, 28 and 29 per team. Thirteen nonqualifying records excluded.

Both tests remained `DESCRIPTIVE` / PRA `INSUFFICIENT_DATA`: no reviewed chronological predictive artifact exists for those exact selections. This is a validation blocker, not a missing BettingPros key. Current context is evaluated separately. The matcher and historical adapter reuse the common provider mappings across supported team sports; NBA and NHL are the sports verified in this release.

The existing Analysis panel displays history-source coverage and reasons using its existing styling. Its refresh response immediately updates the shared alignment state. GCM/market price and settlement gates are preserved independently. Historical records are cached in existing tables; no database migration or model publication is performed.

Production NBA verification also succeeded. The first NHL production recheck hit The Odds API's application daily budget (176 used, 180 allowed, with the old six-credit request exceeding the remaining four); BettingPros usage was only 23 of 90. Market requests now fetch the selected market rather than always fetching moneylines, spreads and totals together. In the default two-region configuration a moneyline read reserves two credits instead of six; spreads and totals are fetched when selected, with separately keyed caches. The daily caps remain unchanged. A depleted daily allowance still requires the UTC reset or an owner-approved budget adjustment; the provider's monthly balance does not automatically override application cost protections.
