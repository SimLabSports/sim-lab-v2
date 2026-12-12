import type {PatternObservation,PatternReview} from './types';
import {summarizeOrderedResults} from '../gcm/alignment-v2.ts';

export function evaluatePatterns(input:{sport:string;market:string;entityId:string;entity:string;selection:string;line:number;side:'over'|'under';eventStart:string;asOf:string;observations:PatternObservation[];review?:PatternReview;contextVerified?:boolean}){
 const cutoff=Math.min(Date.parse(input.eventStart),Date.parse(input.asOf));if(!Number.isFinite(cutoff)||!Number.isFinite(input.line))throw Error('Valid pregame cutoff and exact line are required.');
 const unique=new Map<string,PatternObservation>();let excluded=0;const conflicts=new Set<string>();
 for(const row of input.observations){if(row.sport!==input.sport||row.market!==input.market||row.entityId!==input.entityId||![row.startedAt,row.settledAt,row.observedAt].every(t=>Number.isFinite(Date.parse(t)))||Date.parse(row.startedAt)>=cutoff||Date.parse(row.settledAt)>=cutoff||Date.parse(row.settledAt)<=Date.parse(row.startedAt)||Date.parse(row.observedAt)>Date.parse(input.asOf)||!row.sourceUrl.startsWith('https://')||!Number.isFinite(row.value)){excluded++;continue;}
  const old=unique.get(row.eventId);if(old&&(old.value!==row.value||old.startedAt!==row.startedAt||old.settledAt!==row.settledAt)){conflicts.add(row.eventId);continue;}if(!old||row.observedAt<old.observedAt)unique.set(row.eventId,row);
 }
 for(const id of conflicts){unique.delete(id);excluded++;}const ordered=[...unique.values()].sort((a,b)=>Date.parse(a.startedAt)-Date.parse(b.startedAt)||a.eventId.localeCompare(b.eventId));
 const summary=summarizeOrderedResults(ordered.map(r=>r.value),input.line,input.side),misses=summary.outcomes.flatMap((r,i)=>r==='MISS'?[i]:[]),missIntervals=misses.slice(1).map((index,i)=>index-misses[i]);
 const cycleCandidates=Array.from({length:Math.max(0,Math.min(8,Math.floor(summary.outcomes.length/2))-1)},(_,i)=>i+2).flatMap(period=>{const pairs=summary.outcomes.slice(period).map((r,i)=>({a:summary.outcomes[i],b:r})).filter(p=>p.a!=='PUSH'&&p.b!=='PUSH');const agreement=pairs.length?pairs.filter(p=>p.a===p.b).length/pairs.length:0;return pairs.length>=period&&agreement>=.8?[{period,pairs:pairs.length,agreement,interpretation:'DESCRIPTIVE_ONLY'}]:[];});
 const splits=(field:'homeAway'|'opponent'|'season')=>[...new Set(ordered.map(r=>r[field]).filter(Boolean))].map(value=>{const rows=ordered.filter(r=>r[field]===value),outcomes=rows.map(r=>r.value===input.line?'PUSH':(input.side==='over'?r.value>input.line:r.value<input.line)?'HIT':'MISS');const hits=outcomes.filter(r=>r==='HIT').length,decisions=outcomes.filter(r=>r!=='PUSH').length;return {value,sample:rows.length,hits,hitRate:decisions?hits/decisions:null};});
 const review=input.review,rule=review?.predictor;
 const binary=summary.outcomes.filter(r=>r!=='PUSH').map(r=>r==='HIT'?'1':'0');
 const context=rule?.kind==='FROZEN_BINARY_CONTEXT'&&Number.isInteger(rule.period)&&rule.period>=1&&rule.period<=4?binary.slice(-rule.period).join(''):null;
 const cell=context&&rule?.kind==='FROZEN_BINARY_CONTEXT'?rule.contexts[context]:null;
 const commonRule=!!rule&&[rule.calibration.intercept,rule.calibration.slope,rule.minimumProbability].every(Number.isFinite)&&rule.minimumProbability>=.55&&rule.minimumProbability<1;
 const contextValid=rule?.kind==='FROZEN_BINARY_CONTEXT'&&!!cell&&cell.n>=20&&cell.hits>=0&&cell.hits<=cell.n&&rule.shrinkage>0&&rule.prior>0&&rule.prior<1;
 const baselineValid=rule?.kind==='CALIBRATED_PERFORMANCE_BASELINE'&&review?.qualifyingBaseline===true&&rule.sample>=200&&rule.rate>0&&rule.rate<1;
 const ruleValid=commonRule&&(contextValid||baselineValid);
 const raw=!ruleValid?null:rule!.kind==='CALIBRATED_PERFORMANCE_BASELINE'?rule!.rate:(cell!.hits+rule!.shrinkage*rule!.prior)/(cell!.n+rule!.shrinkage);
 const predictiveProbability=raw===null?null:1/(1+Math.exp(-(rule!.calibration.intercept+rule!.calibration.slope*Math.log(raw/(1-raw)))));
 const validated=ruleValid&&!!review&&review.sport===input.sport&&review.entityIds?.includes(input.entityId)===true&&(review.entityIds.length===1||(review.holdoutIndependentEvents??0)>=100)&&review.market===input.market&&review.line===input.line&&review.selectionRule===`EXACT_LINE_${input.side.toUpperCase()}`&&review.trainingSamples>=200&&review.holdoutSamples>=100&&Date.parse(review.trainedBefore)<Date.parse(review.calibratedBefore)&&Date.parse(review.calibratedBefore)<Date.parse(review.holdoutThrough)&&Date.parse(review.holdoutThrough)<cutoff&&Date.parse(review.expiresAt)>Date.parse(input.asOf)&&review.brier<review.baselineBrier&&review.logLoss<review.baselineLogLoss&&(review.incrementalEvidence||baselineValid)&&review.sourceUrl.startsWith('https://');
 const bin=review?.validation&&predictiveProbability!==null?review.validation.bins.find(b=>predictiveProbability>=b.low&&(b.high===1?predictiveProbability<=1:predictiveProbability<b.high)):null;
 const uncertaintyClear=!review?.validation||!!bin&&bin.sample>=50&&bin.wilsonLow>.5;
 const qualified=validated&&uncertaintyClear&&predictiveProbability!==null&&predictiveProbability>=rule!.minimumProbability&&ordered.length>=20&&!conflicts.size&&input.contextVerified===true;
 return {kind:'PATTERN_ALIGNMENT',entity:input.entity,entityId:input.entityId,selection:qualified?input.selection:null,proposedSelection:input.selection,status:qualified?'QUALIFIED':ordered.length?'DESCRIPTIVE':'INCOMPLETE',qualified,validatedPredictiveSignal:validated,predictiveProbability:validated?predictiveProbability:null,uncertainty:validated&&bin?{low:bin.wilsonLow,high:bin.wilsonHigh,level:0.95,sample:bin.sample,method:'HELD_OUT_BIN_WILSON'}:null,modelId:validated?review!.modelId:null,asOf:input.asOf,cutoff:new Date(cutoff).toISOString(),observations:ordered,excluded,conflictingEvents:[...conflicts],summary,missIntervals,cycleCandidates,splits:{venue:splits('homeAway'),opponent:splits('opponent'),season:splits('season')},currentSeason:ordered.at(-1)?.season??null,alternationRate:summary.outcomes.length>1?summary.outcomes.slice(1).filter((r,i)=>r!==summary.outcomes[i]&&r!=='PUSH'&&summary.outcomes[i]!=='PUSH').length/(summary.outcomes.length-1):null,clusters:summary.runs.filter(r=>r.length>=2),maximumHistoricalRun:summary.runs.reduce((max,r)=>Math.max(max,r.length),0),missContext:ordered.filter((_,i)=>summary.outcomes[i]==='MISS').map(r=>({eventId:r.eventId,minutes:r.minutes??null,usage:r.usage??null,role:r.role??null,injuryContext:r.injuryContext??'Not supplied; no cause inferred.'})),reason:qualified?'Reviewed chronological incremental pattern model and current context qualify this exact selection.':!ordered.length?'No verified dated completed observations precede this event.':!validated?'Descriptive history only. No reviewed chronological holdout/incremental validation exists for this exact sport, market, line and selection rule.':!uncertaintyClear?'Current probability has insufficient held-out uncertainty support.':!input.contextVerified?'Current role/availability continuity has not been verified.':'Minimum sample, conflicting results or current-context checks failed.'};
}

export function combineAlignment(signals:import('./types').AnalyticsSignal[],context:{riskClear:boolean;materialRisk:boolean;now:number;target?:string;selection?:string|null}){
 const invalidIdentity=signals.length!==3||new Set(signals.map(s=>s.key)).size!==3;
 const modelIds=signals.filter(s=>s.available&&!s.stale&&s.statisticallyValidated).map(s=>s.modelId);
 const repeatedModels=new Set(modelIds.filter((id,i)=>!id||modelIds.indexOf(id)!==i));
 const evaluated=signals.map(s=>{
  const stale=s.stale||!!s.expiresAt&&(!Number.isFinite(Date.parse(s.expiresAt))||Date.parse(s.expiresAt)<=context.now);
  const blocked=invalidIdentity||s.status==='BLOCKED'||!!context.target&&s.target!==context.target||!!s.statisticallyValidated&&(!s.modelId||repeatedModels.has(s.modelId));
  return {...s,stale,available:!stale&&!blocked&&s.available&&!!s.selection,status:stale?'STALE' as const:blocked?'BLOCKED' as const:s.available&&s.selection?'ALIGNED' as const:'INSUFFICIENT_DATA' as const,detail:blocked?(invalidIdentity?'Duplicate or missing perspective identities.':context.target&&s.target!==context.target?'The event, market, entity, period or exact line differs from the proposed selection.':'The perspective is blocked by validation, material risk or a reused statistical model.')+' '+s.detail:s.detail};
 });
 const valid=evaluated.filter(s=>s.available);
 const groups=[...new Set(valid.map(s=>s.selection))].map(selection=>({selection,signals:valid.filter(s=>s.selection===selection)})).sort((a,b)=>b.signals.length-a.signals.length);
 const top=groups[0],tied=!!top&&groups.length>1&&groups[1].signals.length===top.signals.length;
 const chosen=context.selection?groups.find(g=>g.selection===context.selection):tied?groups.find(g=>g.selection===valid.find(s=>s.key==='market')?.selection)??top:top;
 const selection=context.selection??chosen?.selection??null,count=chosen?.signals.length??0;
 const strong=!!chosen?.signals.some(s=>s.key!=='market'&&s.statisticallyValidated);
 const qualification=count>=2&&strong;
 // Agreement and final approval are separate: a bad price or missing final
 // contract cannot erase independently qualified analytical support.
 const classification=qualification?(count===3?'FULL_ALIGNMENT':'CONDITIONAL_ALIGNMENT'):count?'INSUFFICIENT_ALIGNMENT':'NO_ALIGNMENT';
 const qualified=qualification&&!context.materialRisk;
 const perspectives=evaluated.map(s=>({...s,status:s.available?(s.selection===selection?'ALIGNED' as const:'OPPOSED' as const):s.status}));
 const opposing=perspectives.filter(s=>s.status==='OPPOSED').map(s=>s.key);
 return {selection,count,qualified,classification,perspectives,missing:perspectives.filter(s=>!s.available).map(s=>s.key),opposing,requiresContradictionReview:opposing.length>0,finalGatesClear:context.riskClear&&!context.materialRisk,reason:context.materialRisk?'Supporting agreement is retained, but a material-risk veto prevents conditional/final qualification.':qualification?opposing.length?'Conditional analytical agreement; qualifying opposition requires explicit review before final approval.':'Independent qualifying analytical agreement. Fanatics pricing, value and final risk approval are separate.':count>=2&&!strong?'No independently validated statistical perspective supports this agreement.':'Insufficient qualifying independent support.'};
}
