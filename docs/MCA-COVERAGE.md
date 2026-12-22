# Full-event Market Consensus Alignment

MCA evaluates Moneyline, Spread and Total using current quotes. Qualification requires at least three distinct source-reviewed operators, exact participants and thresholds, fresh timestamps, per-book no-vig normalization, a strict same-selection majority and no material quote conflict. This is market support, not a validated statistical win probability or final bet approval.

The reviewed Maryland operator set is Fanatics, FanDuel and theScore Bet (provider key `espnbet`). Exact NBA/NHL reviews retain their original expiry; family records never renew an expired exact review. All reviews expire and require a new source check. `node scripts/review-market-comparisons.mjs` monitors both registries without renewing them.

| Competition scope | Moneyline | Spread | Total |
| --- | --- | --- | --- |
| NFL, NCAA football, CFL, UFL | Full game with OT | Same | Same |
| NBA, WNBA, NCAA and other regular basketball | Full game with OT | Same | Same |
| MLB | Full game with extra innings | Same | Same |
| NHL, AHL, PWHL | OT/shootout; winning shootout goal | Same | Same |
| Regular soccer | Regulation plus stoppage; draw required | Regulation, exact line | Regulation, exact line |
| ATP/WTA tennis | Normally completed full match | Blocked: game/set units unverified | Blocked: game/set units unverified |
| MMA/boxing | Normally completed fight, two-way winner | Blocked: scoring definition | Blocked: exact half-round boundary differs |
| Handball | Regulation, draw required | Regulation | Regulation |
| Rugby | Blocked: two-way extra-time scope | Regulation, exact line | Blocked: extra-time scope |
| Cricket | Blocked: format and draw/tie scope | Blocked: innings scope | Blocked: innings scope |
| Australian rules | Blocked: regulation/extra time differs | Same | Same |
| Golf | Field futures unqualified | No normalized feed product | No normalized feed product |

“Reviewed” means eligibility for normally completed full-event directional comparison. It does not guarantee that three books currently offer the same line. Offseason, unsupported products, missing books and stale prices remain incomplete. Partial-event, split quarter-line, virtual and specialized competition products are outside this review. Player availability, exceptional action/void rules, execution price/value, PRA and GCA are unchanged independent requirements.

Sources checked for the deployed registry:

- [Fanatics Maryland rules](https://sportsbook.fanatics.com/legal/md/house-rules)
- [FanDuel Maryland rules](https://policies.fanduel.com/SB/MD/2026-10-29T12-02-28.html)
- [theScore Maryland rules](https://thescorebethelp.zendesk.com/hc/en-us/articles/41414689578509-House-Rules-Maryland)
- [The Odds API market definitions](https://the-odds-api.com/sports-odds-data/betting-markets.html)

Only the selected active league/market refreshes. Catalog-driven categories no longer fall back to an inert all-sports cache, and no bulk all-league polling or budget increase is introduced.
