import reviews from '../../../data/market-comparison-reviews.json';
import {canonicalBook} from './market-consensus';
export type ComparisonReview=typeof reviews[number];
export function comparisonReviewStatus(book:string,sport:string,market:string,now=Date.now()){
 const matches=reviews.filter(r=>canonicalBook(r.book)===canonicalBook(book)&&r.sport===sport&&r.market===market);
 const valid=matches.filter(r=>r.sourceUrl.startsWith('https://')&&Date.parse(r.reviewedAt)<=now&&Date.parse(r.expiresAt)>now);
 return {review:valid.length===1?valid[0]:null,status:valid.length>1?'AMBIGUOUS':valid.length===1?'VERIFIED':matches.length?'EXPIRED':'UNREVIEWED'} as const;
}
export function comparisonReviewHealth(now=Date.now()){
 return reviews.map(r=>({...r,status:Date.parse(r.expiresAt)<=now?'EXPIRED':Date.parse(r.expiresAt)-now<=48*3600000?'EXPIRING':'VERIFIED',hoursRemaining:Math.floor((Date.parse(r.expiresAt)-now)/3600000)}));
}
