import 'server-only';
import {z} from 'zod';
import {providerJson} from '../server/provider-http';
import {sportProfile} from '../sport-profiles';
import {participantKey,sameStart} from '../event-identity';
import {evaluateAvailability,availabilityStatus,type AvailabilityFact} from '../availability';
import type {MarketEvent} from '../markets';
import type {ResearchInput} from '../research-types';
import {enrichNbaGameAvailability} from './nba-game-availability';
const roster=z.object({team:z.object({id:z.string(),displayName:z.string()}),season:z.object({year:z.number()}),athletes:z.array(z.unknown())});
const athlete=z.object({id:z.string(),displayName:z.string(),status:z.object({type:z.string()}).optional()});
export async function enrichAvailability(event:MarketEvent,input:ResearchInput):Promise<ResearchInput>{
 const scope=sportProfile(event.sport_key);if(scope?.research!=='TEAM')return input;
 const official=await enrichNbaGameAvailability(event,input);
 const result:ResearchInput={...official,evidence:[...official.evidence],gaps:[...official.gaps],risks:[...official.risks],availabilityFacts:[...(official.availabilityFacts??[])]},profile=sportProfile(event.sport_key);
 const add=(fact:Omit<AvailabilityFact,'eventId'|'sport'|'evidenceId'>,metric:string,value:string|number)=>{const id='availability'+(result.evidence.length+1);result.evidence.push({id,entity:fact.team,metric,value,sourceUrl:fact.sourceUrl,observedAt:fact.publishedAt??fact.observedAt,period:fact.scope+'; no unlisted participant is assumed healthy'});result.availabilityFacts!.push({...fact,eventId:event.id,sport:event.sport_key,evidenceId:id});};
 if(profile?.espn&&profile.research==='TEAM'&&input.pregame){
  const binding=input.identity?.providerBindings.find(b=>b.provider.startsWith('ESPN')),eventId=binding?.eventId.split(':').at(-1)??(input.provider.startsWith('ESPN')?input.providerEventId?.split(':').at(-1):null);
  if(eventId&&/^\d+$/.test(eventId))try{
   const base='https://site.api.espn.com/apis/site/v2/sports/'+profile.espn+'/',url=base+'summary?event='+eventId;
   const get=async(resource:string)=>providerJson({provider:'ESPN availability',cacheKey:'availability-v1:'+resource,url:resource,ttl:300000,validate:d=>({data:z.record(z.string(),z.unknown()).parse(d),observedAt:new Date().toISOString()})});
   const summary=await get(url),header=z.object({id:z.string(),competitions:z.array(z.object({date:z.string(),competitors:z.array(z.object({homeAway:z.string(),team:z.object({id:z.string(),displayName:z.string()})}))}))}).parse(summary.data.header),competition=header.competitions[0];
   if(header.id!==eventId||header.competitions.length!==1||!sameStart(competition.date,event.commence_time)||competition.competitors.length!==2||!competition.competitors.every(t=>participantKey(t.team.displayName)===participantKey(t.homeAway==='home'?input.home:input.away)))throw Error('Availability event identity mismatch.');
   for(const team of competition.competitors){
    const name=team.homeAway==='home'?input.home:input.away,rosterUrl=base+'teams/'+team.team.id+'/roster';
    try{const response=await get(rosterUrl),parsed=roster.parse(response.data);if(parsed.team.id!==team.team.id||participantKey(parsed.team.displayName)!==participantKey(name)||![new Date(event.commence_time).getUTCFullYear(),new Date(event.commence_time).getUTCFullYear()+1].includes(parsed.season.year))throw Error('Roster team mismatch');
     // Football uses position groups; flatten only explicitly supplied athlete arrays.
     const entries=parsed.athletes.flatMap(a=>{const direct=athlete.safeParse(a);if(direct.success)return [direct.data];const group=z.object({items:z.array(athlete)}).safeParse(a);return group.success?group.data.items:[];});
     for(const a of entries)add({team:name,playerId:a.id,player:a.displayName,kind:'ROSTER',status:'REPORTED',sourceUrl:rosterUrl,observedAt:response.observedAt,scope:'TEAM_ROSTER'},'reported roster membership',a.displayName+': '+(a.status?.type??'status unavailable')+'; season '+parsed.season.year+'; not confirmed game-active');
    }catch{result.gaps.push(name+': public roster identity/shape unavailable; no active-roster clearance assumed.');}
   }
   const reports=z.array(z.object({team:z.object({id:z.string(),displayName:z.string()}),injuries:z.array(z.object({status:z.string(),date:z.string().optional(),athlete:z.object({id:z.string().optional(),displayName:z.string()})}))})).safeParse(summary.data.injuries);
   if(reports.success)for(const report of reports.data){const team=competition.competitors.find(t=>t.team.id===report.team.id&&participantKey(t.team.displayName)===participantKey(report.team.displayName));if(!team)continue;for(const i of report.injuries)add({team:team.homeAway==='home'?input.home:input.away,playerId:i.athlete.id,player:i.athlete.displayName,kind:/suspend/i.test(i.status)?'SUSPENSION':'INJURY',status:availabilityStatus(i.status),sourceUrl:url,observedAt:summary.observedAt,publishedAt:i.date,scope:'EXACT_EVENT'},'normalized reported availability',i.athlete.displayName+': '+i.status);}
   const previous=z.array(z.object({team:z.object({id:z.string()}),events:z.array(z.object({id:z.string(),gameDate:z.string()}))})).safeParse(summary.data.lastFiveGames);
   if(previous.success)for(const group of previous.data){const team=competition.competitors.find(t=>t.team.id===group.team.id);if(!team)continue;const last=group.events.filter(g=>Date.parse(g.gameDate)<Date.now()).sort((a,b)=>Date.parse(b.gameDate)-Date.parse(a.gameDate))[0];if(!last)continue;const name=team.homeAway==='home'?input.home:input.away;
    add({team:name,kind:'START_INTERVAL_HOURS',status:'REPORTED',value:(Date.parse(event.commence_time)-Date.parse(last.gameDate))/3600000,sourceUrl:url,observedAt:summary.observedAt,scope:'PRIOR_COMPLETED_EVENT'},'hours between scheduled starts',(Date.parse(event.commence_time)-Date.parse(last.gameDate))/3600000);
    try{const priorUrl=base+'summary?event='+last.id,prior=await get(priorUrl),parsed=z.object({id:z.string(),competitions:z.array(z.object({date:z.string(),status:z.object({type:z.object({completed:z.boolean()})}),competitors:z.array(z.object({team:z.object({id:z.string()})}))}))}).parse(prior.data.header),c=parsed.competitions[0];
     if(parsed.id!==last.id||parsed.competitions.length!==1||!c.status.type.completed||!sameStart(c.date,last.gameDate)||!c.competitors.some(t=>t.team.id===team.team.id)||Date.parse(c.date)>=Math.min(Date.now(),Date.parse(event.commence_time)))throw Error('Prior box score identity mismatch');
     const box=z.object({players:z.array(z.object({team:z.object({id:z.string()}),statistics:z.array(z.object({labels:z.array(z.string()),athletes:z.array(z.object({athlete:z.object({id:z.string(),displayName:z.string()}),starter:z.boolean().optional(),didNotPlay:z.boolean().optional(),stats:z.array(z.string())}))}))}))}).parse(prior.data.boxscore),record=box.players.find(t=>t.team.id===team.team.id),starters=new Set<string>();
     for(const stats of record?.statistics??[])for(const row of stats.athletes){if(row.starter)starters.add(participantKey(row.athlete.displayName));for(const [label,kind]of [['MIN','RECENT_MINUTES'],['USG%','USAGE']] as const){const index=stats.labels.indexOf(label),raw=index>=0?row.stats[index]:null;if(!raw||row.didNotPlay)continue;const value=/^\d+:\d{2}$/.test(raw)?Number(raw.split(':')[0])+Number(raw.split(':')[1])/60:/^\d+(?:\.\d+)?%?$/.test(raw)?Number(raw.replace('%','')):NaN;if(Number.isFinite(value)&&value>=0)add({team:name,playerId:row.athlete.id,player:row.athlete.displayName,kind,status:'REPORTED',value,sourceUrl:priorUrl,observedAt:prior.observedAt,scope:'PRIOR_COMPLETED_EVENT'},label==='MIN'?'verified prior-game minutes':'reported prior-game usage',value);}}
     const current=result.availabilityFacts!.filter(f=>f.team===name&&f.kind==='LINEUP'&&f.status==='CONFIRMED'),expected=event.sport_key.startsWith('basketball_')?5:event.sport_key.startsWith('soccer_')?11:null;
     if(expected&&starters.size===expected&&current.length===expected){const names=new Set(current.map(f=>participantKey(f.player??''))),changes=[...names].filter(n=>!starters.has(n)).length;add({team:name,kind:'LINEUP_CHANGE',status:'CONFIRMED',value:changes,sourceUrl:priorUrl,observedAt:prior.observedAt,scope:'EXACT_EVENT'},'confirmed starting-unit changes since prior completed game',changes);}
    }catch{result.gaps.push(name+': prior completed player minutes/starting-unit comparison unavailable; no rotation continuity inferred.');}
   }
  }catch{result.gaps.push('Event-specific public availability/roster response could not be verified. Existing provider evidence is preserved.');}
 }
 const boundFacts=result.availabilityFacts!.filter(f=>result.evidence.some(e=>e.id===f.evidenceId&&e.sourceUrl===f.sourceUrl));
 const assessment=evaluateAvailability({eventId:event.id,sport:event.sport_key,startTime:event.commence_time,home:input.home,away:input.away,facts:boundFacts});assessment.excludedFacts+=result.availabilityFacts!.length-boundFacts.length;result.availability=assessment;
 for(const gate of assessment.gates){const prior=result.verifications?.find(v=>v.kind===gate.kind);if(prior?.status!=='BLOCKED')result.verifications=[...(result.verifications??[]).filter(v=>v.kind!==gate.kind),gate];}
 result.lineupConfirmed=result.verifications?.some(v=>v.kind==='lineup'&&v.status==='CLEAR')??false;result.injuriesVerified=result.verifications?.some(v=>v.kind==='injuries'&&v.status==='CLEAR')??false;
 result.gaps.push(...assessment.gates.filter(g=>g.status!=='CLEAR').map(g=>g.reason));return result;
}
