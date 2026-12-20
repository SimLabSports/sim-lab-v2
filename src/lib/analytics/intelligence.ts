import 'server-only';
import {reviewedPrediction} from '../gcm/reviewed-models';
import {withApproval} from '../gcm/decision-server';
import {storedGcm,evaluateGcm} from '../gcm/evaluator';
import {getBook,getMarket,impliedProbability,isStale,marketFavorite,type MarketEvent,type MarketKey,type LiveEvaluation} from '../markets';
import {calculateMarketConsensus} from './market-consensus';
import {teamPatternAlignment} from './team-patterns';
import {combineAlignment} from './patterns';
import type {AnalyticsSignal} from './types';
import {evidenceExpiry} from '../gcm/evidence-time';
import {greenCheckPerspective} from './gca';
import {alignmentTarget,perspectiveNames,finalApproval as decideFinalApproval} from './decisions';
import {bettingProsMarketBooks,storedBettingProsMarketBooks} from '../providers/bettingpros-market';
import {withReviewedComparisons} from './settlement-reviews';
import {storedPatternInput,researchPatternInput} from './pattern-source';
import {persistAssessment} from './storage';
import {attachPermanentHistory} from './private-history';
import {sourceBookmakers} from '../market-server';
const riskKeys=['event_market','event_state','source_integrity','known_risks','lineup','injuries','workload','environment','integrity','settlement','current_price'];
export async function intelligence(event:MarketEvent,key:MarketKey='h2h',runResearch=false,visitor?:string,recordPaper=runResearch):Promise<LiveEvaluation>{
 let bookSnapshots=sourceBookmakers(event,key);
 const market=getMarket(event,key),fanaticsFavorite=marketFavorite(market),updated=market?.last_update??getBook(event)?.last_update,stale=isStale(updated);
 const line=market?.outcomes.find(o=>o.name===fanaticsFavorite)?.point??market?.outcomes[0]?.point??null;
 const saved=runResearch?await evaluateGcm(event,key,line,visitor):await storedGcm(event,key,line);const gcm=saved?withApproval(event,key,saved):null;
 let supplementalMarket:Awaited<ReturnType<typeof bettingProsMarketBooks>>|null=await storedBettingProsMarketBooks(event);
 if(runResearch&&key==='h2h'&&process.env.BETTINGPROS_API_KEY){try{supplementalMarket=await bettingProsMarketBooks(event);}catch(e){supplementalMarket={bookmakers:[],observedAt:new Date().toISOString(),sourceUrl:'https://api.bettingpros.com/v3/offers',excluded:[],reason:e instanceof Error&&e.message.startsWith('BettingPros ')?e.message:'BettingPros quote response failed documented schema or timestamp verification.'};}}
 if(supplementalMarket)bookSnapshots=[...bookSnapshots,...supplementalMarket.bookmakers];
 const comparisonEvent=withReviewedComparisons({...event,bookmakers:bookSnapshots});
 const marketConsensus=calculateMarketConsensus(comparisonEvent,key,Date.now(),{requireReviewedComparison:true});
 let history=await storedPatternInput(event,key);
 if(runResearch&&!gcm?.scanQuota){try{history=await researchPatternInput(event,gcm?.input,key);}catch{/* Preserve available stored/provider evidence when history access fails. */}}
 history??=await attachPermanentHistory(event,gcm?.input??{eventId:event.id,sport:event.sport_key,startTime:event.commence_time,home:event.home_team??'',away:event.away_team??'',provider:'Private historical store',providerEventId:null,retrievedAt:new Date().toISOString(),status:'INCOMPLETE',evidence:[],gaps:['Current availability context has not been verified.'],risks:[],lineupConfirmed:false,injuriesVerified:false,pregame:Date.now()<Date.parse(event.commence_time)},[key]);
 const pattern=teamPatternAlignment(event,key,history??undefined),target=alignmentTarget(comparisonEvent,key);
 const chosen=gcm?.approval?.candidates.find(c=>c.selection===gcm.selection)??gcm?.approval?.candidates[0],gates=chosen?.gates??[];
 const materialRisk=gates.some(g=>['known_risks','event_state','lineup','injuries','workload','environment','integrity'].includes(g.key)&&g.status==='FAIL');
 const riskClear=riskKeys.every(k=>gates.some(g=>g.key===k&&g.status==='PASS'))&&!materialRisk;
 const gca=greenCheckPerspective(event,key,gcm,gcm?.approval??null,Date.now(),gcm?reviewedPrediction(gcm.input,key).expiresAt:null,e=>evidenceExpiry(e,900000));
 const marketBlocked=marketConsensus.integrityIssues?.length||gates.some(g=>['event_state','integrity'].includes(g.key)&&g.status==='FAIL');
 const perspectiveInputs:AnalyticsSignal[]=[
  {key:'market',name:perspectiveNames.market,selection:marketConsensus.selection,available:marketConsensus.status==='AVAILABLE'&&marketConsensus.qualified,stale:!!marketConsensus.oldestQuoteAt&&isStale(marketConsensus.oldestQuoteAt),status:marketBlocked?'BLOCKED':marketConsensus.qualified?'ALIGNED':'INSUFFICIENT_DATA',target,source:marketConsensus.books.length+' distinct sportsbook operators',detail:marketConsensus.reason,expiresAt:marketConsensus.oldestQuoteAt?new Date(Date.parse(marketConsensus.oldestQuoteAt)+900000).toISOString():null},
  {key:'pattern',name:perspectiveNames.pattern,selection:pattern.selection,available:pattern.qualified,stale:false,status:pattern.qualified?'ALIGNED':pattern.candidates.some(c=>'conflictingEvents'in c&&c.conflictingEvents?.length)?'BLOCKED':'INSUFFICIENT_DATA',target,source:'SIM LABS TPR / PPR · verified chronological outcomes',detail:pattern.reason,statisticallyValidated:pattern.qualified,modelId:typeof pattern.modelId==='string'?pattern.modelId:null,expiresAt:new Date(Date.parse(pattern.asOf)+300000).toISOString()},
  {...gca,target},
 ];
 const alignment=combineAlignment(perspectiveInputs,{riskClear,materialRisk,now:Date.now(),target});const perspectives=alignment.perspectives;
 const selection=alignment.selection??marketConsensus.selection??gcm?.selection??null,price=market?.outcomes.find(o=>o.name===selection),candidate=gcm?.approval?.candidates.find(c=>c.selection===selection);
 const finalApproval=decideFinalApproval(selection,alignment,gcm,!!updated&&stale);
 const marketProviderCoverage=[{provider:'The Odds API',status:bookSnapshots.some(b=>b.provider!=='BettingPros')?'FETCHED':'INCOMPLETE',usableBooks:bookSnapshots.filter(b=>b.provider!=='BettingPros').length,reason:'Original current sportsbook quotes; MCA excludes unreviewed scopes and duplicate operators.',excluded:[]},{provider:'BettingPros',status:supplementalMarket?.bookmakers.length?'FETCHED':supplementalMarket?'INCOMPLETE':'NOT_REQUESTED',usableBooks:supplementalMarket?.bookmakers.length??0,reason:supplementalMarket?.reason??'Explicit scans refresh provider offers; passive reads reuse only stored verified responses.',excluded:supplementalMarket?.excluded??[]}];
 const result:LiveEvaluation={marketProviderCoverage,schemaVersion:'simlab-analytics-3',target,finalApproval,gca,perspectives,selection,updated,stale,evaluated:alignment.count,aligned:alignment.qualified&&alignment.count===3,status:alignment.classification,alignmentClass:alignment.classification as import('./types').AlignmentClass,alignmentQualified:alignment.qualified,alignmentReason:alignment.reason,missingPerspectives:alignment.missing,opposingPerspectives:alignment.opposing,materialRisk,riskClear,marketConsensus,pattern,gcm,implied:price?impliedProbability(price.price):null,fanaticsSelection:fanaticsFavorite,probability:candidate?.probability??null,edgePp:candidate?.edgePp??null,uncertainty:candidate?.uncertainty??null,candidateStatus:finalApproval.status,computedAt:new Date().toISOString()};
 // Passive reads never create predictions or make paid AI requests.
 if(recordPaper&&!gcm?.scanQuota&&Date.now()<Date.parse(event.commence_time)){
  try{result.tracking=await persistAssessment(event,key,{schemaVersion:result.schemaVersion,event:{id:event.id,sport:event.sport_key,start:event.commence_time,home:event.home_team,away:event.away_team},market:key,line,selection,bookmakers:bookSnapshots,marketConsensus,marketProviderCoverage,supplementalMarket,pattern,gca,perspectives,finalApproval,gcm,alignment,assessedAt:result.computedAt},`v3:${event.sport_key}:${event.id}:${key}:${line}:${gcm?.id??'pra:'+history?.retrievedAt}`);}catch{result.tracking={inserted:false,error:'Pregame paper assessment was not persisted. Apply the reviewed analytics migration and verify server database access.'};}
 }
 return result;
}
