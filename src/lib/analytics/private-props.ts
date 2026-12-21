import 'server-only';
import {permanentPatternHistory} from './history-store';
import {privatePatternReviews} from './private-validation';
import {evaluatePatterns} from './patterns';
import {propAlignment} from './prop-alignment';
import type {MarketEvent} from '../markets';
import {storedPatternInput} from './pattern-source';
import {participantKey} from '../event-identity';
export async function privatePropPattern(event:MarketEvent,playerId:string,entity:string,marketId:number,line:number,side:'over'|'under'){
 // Provider market identifiers are explicitly mapped; unknown IDs never inherit a different stat.
 const market=marketId===321&&event.sport_key==='icehockey_nhl'?'player_shots_on_goal':marketId===157&&event.sport_key==='basketball_nba'?'player_rebounds':null;
 if(!market)return null;
 try{const entityId='player:'+event.sport_key+':'+playerId,{observations,conflicts}=await permanentPatternHistory({sport:event.sport_key,market,entityIds:[entityId],before:new Date(Math.min(Date.now(),Date.parse(event.commence_time))).toISOString(),line,side});
 const reviews=await privatePatternReviews(event.sport_key),review=reviews.find(r=>r.entityScope==='PLAYER'&&r.market===market&&r.line===line&&r.selectionRule==='EXACT_LINE_'+side.toUpperCase()&&r.entityIds?.includes(entityId));
 const context=await storedPatternInput(event),now=Date.now();
 const playerFacts=context?.availabilityFacts?.filter(f=>f.scope==='EXACT_EVENT'&&f.eventId===event.id&&f.sport===event.sport_key&&participantKey(f.player??'')===participantKey(entity)&&Date.parse(f.observedAt)<=now&&now-Date.parse(f.observedAt)<=900000&&context.evidence.some(e=>e.id===f.evidenceId&&e.sourceUrl===f.sourceUrl))??[];
 const contextVerified=context?.availability?.status==='CLEAR'&&['lineup','injuries','workload','integrity'].every(kind=>context.verifications?.some(v=>v.kind===kind&&v.status==='CLEAR'&&now-Date.parse(v.observedAt)<=900000&&Date.parse(v.observedAt)<=now&&v.evidenceIds.length>0))&&playerFacts.some(f=>f.kind==='GAME_ACTIVE'&&f.status==='AVAILABLE')&&playerFacts.some(f=>f.kind==='EXPECTED_MINUTES'&&f.status==='CONFIRMED');
 const pattern=evaluatePatterns({sport:event.sport_key,market,entityId,entity,selection:side==='over'?'Over':'Under',line,side,eventStart:event.commence_time,asOf:new Date().toISOString(),observations,review,contextVerified});
 return {source:'PRIVATE_POSTGRES_HISTORY',observations:observations.length,conflicts,pattern:{...pattern,observations:[],missContext:[],observationCount:pattern.observations.length},alignment:propAlignment({eventId:event.id,sport:event.sport_key,playerId,marketId,line,side,historyCount:observations.length,datedHistory:true,pattern}),availabilityReason:'Exact-player current role, workload and availability clearance must be independently verified. Archive history cannot clear current participation.'};
 }catch{return {source:'PRIVATE_POSTGRES_HISTORY',observations:0,error:'Private historical coverage or source permission unavailable.'};}
}
