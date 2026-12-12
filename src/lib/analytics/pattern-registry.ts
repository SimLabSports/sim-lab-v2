import curated from '../../../data/pattern-reviewed-models.json';
import results from '../../../data/pattern-validation-results.json';
import type {PatternReview} from './types';
export type PatternValidationArtifact={id:string;engineVersion:string;inputSha256:string;createdAt:string;sport:string;market:string;line:number;selectionRule:string;status:string;reason:string;failedGates:string[];review:PatternReview|null;summary?:{scope?:{entityIds?:string[]}}};
export function applicablePatternValidation(sport:string,market:string,line:number,side:'over'|'under',entityId:string,now=Date.now()){
 const scope=(r:{sport:string;market:string;line:number|null;selectionRule:string})=>r.sport===sport&&r.market===market&&r.line===line&&r.selectionRule==='EXACT_LINE_'+side.toUpperCase();
 const artifacts=(results as unknown as PatternValidationArtifact[]).filter(scope).filter(a=>a.summary?.scope?.entityIds?.includes(entityId)??false).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 // A newer rejection supersedes an older automatic result for the same scope;
 // history remains stored, but an expired/failed revision cannot keep voting.
 const reviews=[...(curated as PatternReview[]),...artifacts.slice(0,1).filter(a=>a.status==='VALIDATED'&&a.review?.validation?.status==='VALIDATED'&&a.review.validation.inputSha256===a.inputSha256&&a.review.validation.calibrationError<=.05&&a.review.validation.marketCompared&&a.review.validation.stabilityPassed).flatMap(a=>a.review?[a.review]:[])];
 const review=reviews.find(r=>scope(r)&&r.entityScope==='TEAM'&&r.entityIds?.includes(entityId)&&Date.parse(r.expiresAt)>now);
 return {review,latest:artifacts[0]??null,reason:review?'A matching validated predictor is available.':artifacts[0]?artifacts[0].reason:'No executed validation artifact covers this exact sport, market, line and selection rule.'};
}
