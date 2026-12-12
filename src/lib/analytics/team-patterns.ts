import 'server-only';
import registry from '../../../data/pattern-reviewed-models.json';
import {evaluatePatterns} from './patterns';
import type {PatternObservation,PatternReview} from './types';
import type {MarketEvent,MarketKey} from '../markets';
import {getMarket} from '../markets';
import type {ResearchInput} from '../research-types';
export function teamPatternAlignment(event:MarketEvent,market:MarketKey,input?:ResearchInput){
 const contextClear=!!input?.lineupConfirmed&&!!input?.injuriesVerified&&['lineup','injuries','workload','integrity'].every(kind=>input.verifications?.some(v=>v.kind===kind&&v.status==='CLEAR'&&Date.parse(v.observedAt)<=Date.now()&&Date.now()-Date.parse(v.observedAt)<=900000&&v.evidenceIds.length>0&&v.evidenceIds.every(id=>input.evidence.some(e=>e.id===id&&e.sourceUrl.startsWith('https://')))));
 const now=new Date().toISOString(),history=input?.teamHistory??[];const quote=getMarket(event,market);const candidates=[event.home_team,event.away_team].filter((n):n is string=>!!n).flatMap(name=>(market==='totals'?['over','under'] as const:['over'] as const).map(side=>{
  const result=quote?.outcomes.find(o=>o.name===name),line=market==='h2h'?.5:market==='spreads'?-(result?.point??NaN):quote?.outcomes[0]?.point??NaN;
  const rows:PatternObservation[]=history.filter(r=>r.entity===name).map(r=>({...r,market,value:market==='h2h'?r.scored===r.allowed?(event.sport_key.startsWith('soccer_')?0:.5):Number(r.scored>r.allowed):market==='spreads'?r.scored-r.allowed:r.scored+r.allowed}));
  const review=(registry as PatternReview[]).find(r=>r.sport===event.sport_key&&r.market===market&&r.line===line&&r.entityScope==='TEAM'&&r.selectionRule==='EXACT_LINE_'+side.toUpperCase());
  if(!Number.isFinite(line))return {entity:name,status:'INCOMPLETE',qualified:false,selection:null,reason:'An exact current market line is missing.',observations:[]};
  return evaluatePatterns({sport:event.sport_key,market,entityId:rows[0]?.entityId??name,entity:name,selection:market==='totals'?(side==='over'?'Over':'Under'):name,line,side,eventStart:event.commence_time,asOf:now,observations:rows,review,contextVerified:contextClear});
 }));
 const qualified=candidates.filter(c=>c.qualified),outcomes=[...new Set(qualified.map(c=>c.selection))];return {kind:'TPR',status:outcomes.length===1?'QUALIFIED':candidates.some(c=>c.observations.length)?'DESCRIPTIVE':'INCOMPLETE',qualified:outcomes.length===1,selection:outcomes.length===1?qualified[0].selection:null,modelId:outcomes.length===1&&'modelId'in qualified[0]?qualified[0].modelId:null,asOf:now,candidates,sources:input?.patternSources??[],reason:outcomes.length===1?'Exact reviewed team pattern and current context qualify.':'Dated team patterns are descriptive until exact-market chronological/incremental validation and current roster context are complete.',limits:['Current-line margin/total replays are not historical closing-line ATS records.','A streak does not imply an outcome is due.','Pattern outputs are not sent to the independent GCM research/model as additional votes.']};
}
