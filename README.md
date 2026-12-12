# Sim Lab 2.0 — Sports Intelligence

Existing Next.js App Router, React, TypeScript, Tailwind and Lucide application. The premium Home, Board and Matchup design is preserved.

The current private development architecture is **Market Consensus · Pattern Alignment · Green Check Alignment**. Expert Consensus is an optional legacy service and no longer a required vote. See [the implementation, real verification results, owner operations and remaining blockers](docs/analytics-v2-upgrade.md). Changes were verified in a protected Preview before the owner authorized the limited research-only upgrade to go live. Draft PR #2 remains the review record; incomplete analytical approval requirements remain disabled.

## Run

Install with npm install, configure private server variables from .env.example, then npm run dev. Local address: http://localhost:3000. Use npm run typecheck, npm test and npm run build for verification. Secrets must never use NEXT_PUBLIC_ or enter Git.

## Architecture

The shared analytics backend serves the existing app and authorized versioned read endpoints for future mobile/ChatGPT reuse. It calculates per-book no-vig consensus, exact chronological team patterns and bounded NBA rebounds/NHL shots player-history inspection. Independent GCM uses verified sport-specific statistics and OpenAI evidence interpretation; probability comes only from reviewed calibrated models. Qualified conditional 2/3 and full 3/3 require statistical independence and all applicable risk, price and settlement checks.

Missing evidence remains INCOMPLETE. No fabricated games, player histories, experts, probabilities or approvals are introduced. Unreviewed market settlement equivalence and unvalidated patterns cannot light a check. Ten undated provider results cannot become twenty dated observations. The Odds API and preferred Fanatics execution pricing remain connected separately.

## Persistence and protection

Apply migrations/001_live_intelligence.sql followed by the additive migrations/002_analytics_v2.sql through the authorized migration process. The latter was applied to the connected database during Preview testing. Evidence records are immutable and pregame-only; Preview paper records are namespaced. PostgreSQL shared budgets/caches prevent cross-worker duplicate provider usage. AI research remains explicitly requested and quota-limited; passive reads do not trigger it.

Paper reporting exposes independent component cohorts and honest empty states. Actual completed scores can grade analytical game outcomes; bookmaker settlement, verified closing lines, prop settlement ingestion and sufficient prospective samples remain required before ROI/CLV or performance claims.

## Operations

See docs/analytics-v2-upgrade.md for exact API paths, owner sign-in, read-only token use, Preview verification, limitations and manual actions. Provider access must include storage/display rights before commercial launch. Historical documents describe earlier architecture or dated audits and are not current connection/model-clearance claims.
