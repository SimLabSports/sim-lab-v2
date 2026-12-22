import {participantKey,sameStart} from '../event-identity.ts';
import type {MarketEvent} from '../markets';
import type {ResearchInput} from '../research-types';

// A fresh verification cannot refresh the timestamps of its underlying evidence.
export function patternContextStatus(event:MarketEvent,input?:ResearchInput,now=Date.now()){
 const fresh=(at:string)=>Number.isFinite(Date.parse(at))&&Date.parse(at)<=now&&now-Date.parse(at)<=900000;
 const identity=!!input&&input.eventId===event.id&&input.sport===event.sport_key&&sameStart(input.startTime,event.commence_time)&&participantKey(input.home)===participantKey(event.home_team??'')&&participantKey(input.away)===participantKey(event.away_team??'')&&!!event.home_team&&!!event.away_team&&input.pregame&&now<Date.parse(event.commence_time);
 const gates=['lineup','injuries','workload','integrity'].map(kind=>{
  const records=input?.verifications?.filter(v=>v.kind===kind)??[];
  const verified=records.length===1&&records[0].status==='CLEAR'&&fresh(records[0].observedAt)&&records[0].evidenceIds.length>0&&records[0].evidenceIds.every(id=>{const matches=input?.evidence.filter(e=>e.id===id)??[];return matches.length===1&&matches[0].sourceUrl.startsWith('https://')&&fresh(matches[0].observedAt);});
  return {kind,clear:!!verified,reason:verified?'Fresh source-backed verification.':records.find(v=>v.status!=='CLEAR')?.reason??'Missing, stale, duplicate or unbound '+kind+' verification.'};
 });
 const missing=[...(!identity?['event identity / pregame state']:[]),...(!input?.lineupConfirmed?['confirmed lineup']:[]),...(!input?.injuriesVerified?['verified injuries']:[]),...gates.filter(g=>!g.clear).map(g=>g.kind)];
 return {qualified:missing.length===0,identityVerified:!!identity,gates,missing};
}
