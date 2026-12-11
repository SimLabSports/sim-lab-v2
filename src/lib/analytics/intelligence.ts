import 'server-only';
import {withApproval} from '../gcm/decision-server';
import {storedGcm,evaluateGcm} from '../gcm/evaluator';
import {getBook,getMarket,impliedProbability,isStale,marketFavorite,type MarketEvent,type MarketKey,type LiveEvaluation} from '../markets';
import {calculateMarketConsensus} from './market-consensus';
import {teamPatternAlignment} from './team-patterns';
import {combineAlignment} from './patterns';
import type {AnalyticsSignal} from './types';
import {persistAssessment} from './storage';
import {sourceBookmakers} from '../market-server';
const riskKeys=['event_market','event_state','source_integrity','known_risks','lineup','injuries','workload','environment','integrity','settlement','current_price'];
export async function intelligence(event:MarketEvent,key:MarketKey='h2h',runResearch=false,visitor?:string):Promise<LiveEvaluation>{
 const bookSnapshots=sourceBookmakers(event);
 const market=getMarket(event,key),fanaticsFavorite=marketFavorite(market),updated=market?.last_update??getBook(event)?.last_update,stale=isStale(updated);
 const line=market?.outcomes.find(o=>o.name===fanaticsFavorite)?.point??market?.outcomes[0]?.point??null;
 const saved=runResearch?await evaluateGcm(event,key,line,visitor):await storedGcm(event,key,line);const gcm=saved?withApproval(event,key,saved):null;
 const marketConsensus=event.marketConsensusPreview?.[key]??calculateMarketConsensus(event,key,Date.now(),{requireReviewedSettlement:true});const pattern=teamPatternAlignment(event,key,gcm?.input);
 const chosen=gcm?.approval?.candidates.find(c=>c.selection===gcm.selection)??gcm?.approval?.candidates[0],gates=chosen?.gates??[];
 const materialRisk=gates.some(g=>['known_risks','event_state','lineup','injuries','workload','environment','integrity'].includes(g.key)&&g.status==='FAIL');
 const riskClear=riskKeys.every(k=>gates.some(g=>g.key===k&&g.status==='PASS'))&&!materialRisk;
 const perspectives:AnalyticsSignal[]=[
  {key:'market',name:'Market Consensus',selection:marketConsensus.selection,available:marketConsensus.status==='AVAILABLE'&&marketConsensus.qualified,stale:!marketConsensus.oldestQuoteAt||isStale(marketConsensus.oldestQuoteAt),source:`${marketConsensus.books.length} distinct sportsbook operators`,detail:marketConsensus.reason,expiresAt:marketConsensus.oldestQuoteAt?new Date(Date.parse(marketConsensus.oldestQuoteAt)+900000).toISOString():null},
  {key:'pattern',name:'Pattern Alignment',selection:pattern.selection,available:pattern.qualified&&riskClear,stale:!!gcm&&Date.parse(gcm.expiresAt)<=Date.now(),source:'SIM LABS TPR / PPR · verified chronological outcomes',detail:pattern.reason,statisticallyValidated:pattern.qualified,modelId:typeof pattern.modelId==='string'?pattern.modelId:null,expiresAt:gcm?.approval?.expiresAt??gcm?.expiresAt??null},
  {key:'method',name:'Green Check Alignment',selection:gcm?.selection??null,available:!!gcm?.eligibleForAlignment,stale:!!gcm&&Date.parse(gcm.approval?.expiresAt??gcm.expiresAt)<=Date.now(),source:gcm?.modelVersion??'Independent GCM research/model',detail:gcm?.explanation??'Run the verified-data assessment. No current independent GCM evaluation is stored.',statisticallyValidated:!!gcm?.approval?.approved,modelId:gcm?.approval?.modelVersion??null,expiresAt:gcm?.approval?.expiresAt??gcm?.expiresAt??null},
 ];
 const alignment=combineAlignment(perspectives,{riskClear,materialRisk,now:Date.now()});const selection=alignment.selection??marketConsensus.selection??gcm?.selection??null,price=market?.outcomes.find(o=>o.name===selection),candidate=gcm?.approval?.candidates.find(c=>c.selection===selection);
 const result:LiveEvaluation={schemaVersion:'simlab-analytics-2',perspectives,selection,updated,stale,evaluated:alignment.count,aligned:alignment.qualified&&alignment.count===3,status:alignment.classification,alignmentClass:alignment.classification as import('./types').AlignmentClass,alignmentQualified:alignment.qualified,alignmentReason:alignment.reason,missingPerspectives:alignment.missing,opposingPerspectives:alignment.opposing,materialRisk,riskClear,marketConsensus,pattern,gcm,implied:price?impliedProbability(price.price):null,fanaticsSelection:fanaticsFavorite,probability:candidate?.probability??null,edgePp:candidate?.edgePp??null,uncertainty:candidate?.uncertainty??null,candidateStatus:alignment.qualified?alignment.classification:gcm?.approval?.status??'INCOMPLETE',computedAt:new Date().toISOString()};
 // Passive reads never create predictions or make paid AI requests.
 if(runResearch&&gcm&&!gcm.scanQuota&&Date.now()<Date.parse(event.commence_time)){
  try{result.tracking=await persistAssessment(event,key,{schemaVersion:result.schemaVersion,event:{id:event.id,sport:event.sport_key,start:event.commence_time,home:event.home_team,away:event.away_team},market:key,line,selection,bookmakers:bookSnapshots,marketConsensus,pattern,gcm,alignment,assessedAt:result.computedAt},`${event.sport_key}:${event.id}:${key}:${line}:${gcm.id}`);}catch{result.tracking={inserted:false,error:'Pregame paper assessment was not persisted. Apply the reviewed analytics migration and verify server database access.'};}
 }
 return result;
}
