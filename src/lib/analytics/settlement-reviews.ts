import reviews from '../../../data/market-settlement-reviews.json';
import {comparisonReviewStatus} from './comparison-reviews';
import type {MarketEvent} from '../markets';
import {canonicalBook} from './market-consensus';
type Review={book:string;sport:string;market:string;settlementClass:string;sourceUrl:string;reviewedAt:string;expiresAt:string};
// Trusted deployment data only; API bodies, provider forecasts and AI output cannot
// register a bookmaker contract or claim that two rule sets are equivalent.
export function withReviewedMarketScopes(event:MarketEvent,now=Date.now()):MarketEvent{return {...event,bookmakers:event.bookmakers.map(b=>({...b,markets:b.markets.map(m=>{const matches=(reviews as Review[]).filter(r=>canonicalBook(r.book)===canonicalBook(b.key)&&r.sport===event.sport_key&&r.market===m.key&&r.sourceUrl.startsWith('https://')&&Date.parse(r.reviewedAt)<=now&&Date.parse(r.expiresAt)>now);return matches.length===1?{...m,settlementClass:matches[0].settlementClass,settlementSourceUrl:matches[0].sourceUrl}:m;})}))};}

export function withReviewedComparisons(event:MarketEvent,now=Date.now()):MarketEvent{return {...event,bookmakers:event.bookmakers.map(b=>({...b,markets:b.markets.map(m=>{const {review,status,drawRequired,reason}=comparisonReviewStatus(b.key,event.sport_key,m.key,now);return {...m,comparisonDrawRequired:drawRequired,comparisonReason:reason??undefined,comparisonClass:review?.comparisonClass,comparisonSourceUrl:review?.sourceUrl,comparisonExpiresAt:review?.expiresAt,comparisonReviewStatus:status};})}))};}
