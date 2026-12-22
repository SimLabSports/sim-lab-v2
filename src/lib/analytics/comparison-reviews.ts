import reviews from '../../../data/market-comparison-reviews.json';
import familyReviews from '../../../data/market-comparison-family-reviews.json';
import {marketComparisonScope} from './market-comparison-scope';
import {canonicalBook} from './market-consensus';
export type ComparisonReview=typeof reviews[number];
export function comparisonReviewStatus(book:string,sport:string,market:string,now=Date.now()){
 const scope=marketComparisonScope(sport,market);
 const exact=reviews.filter(r=>canonicalBook(r.book)===canonicalBook(book)&&r.sport===sport&&r.market===market);
 // Exact records (including expired ones) take precedence; family scope cannot renew them.
 const matches=exact.length?exact:scope.family?familyReviews.filter(r=>canonicalBook(r.book)===canonicalBook(book)&&r.family===scope.family&&r.market===market):[];
 const valid=matches.filter(r=>r.sourceUrl.startsWith('https://')&&Date.parse(r.reviewedAt)<=now&&Date.parse(r.expiresAt)>now);
 return {review:valid.length===1?valid[0]:null,drawRequired:scope.drawRequired,reason:scope.reason,status:valid.length>1?'AMBIGUOUS':valid.length===1?'VERIFIED':matches.length?'EXPIRED':'UNREVIEWED'} as const;
}
export function comparisonReviewHealth(now=Date.now()){
 return [...reviews,...familyReviews.map(r=>({...r,sport:'family:'+r.family}))].map(r=>({...r,status:Date.parse(r.expiresAt)<=now?'EXPIRED':Date.parse(r.expiresAt)-now<=48*3600000?'EXPIRING':'VERIFIED',hoursRemaining:Math.floor((Date.parse(r.expiresAt)-now)/3600000)}));
}
