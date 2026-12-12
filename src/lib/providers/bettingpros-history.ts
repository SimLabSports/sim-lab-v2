import 'server-only';
import {bettingProsEventMatch,bettingProsRequest,bettingProsSport} from './bettingpros';
import {normalizeBettingProsHistory} from '../analytics/bettingpros-history';
import {sameStart} from '../event-identity';
import type {MarketEvent} from '../markets';
import type {ResearchInput} from '../research-types';

export async function enrichBettingProsHistory(event:MarketEvent,input:ResearchInput):Promise<ResearchInput>{
 const output:ResearchInput={...input,teamHistory:[...(input.teamHistory??[])],gaps:[...input.gaps],patternSources:[]};
 const seen=new Set<string>();let count=0,excluded=0,truncated=false;const sources:{url:string;observedAt:string}[]=[];
 const sport=bettingProsSport(event.sport_key);
 if(!process.env.BETTINGPROS_API_KEY||!sport){output.patternSources!.push({provider:'BettingPros',status:'UNAVAILABLE',rows:0,excluded:0,reason:'Provider credential or sport mapping unavailable.',sources:[]});return output;}
 try{
  if(!input.pregame||Date.parse(event.commence_time)<=Date.now())throw Error('BettingPros history requires a uniquely verified upcoming matchup.');
  const matched=await bettingProsEventMatch(event);
  const end=new Date(Math.min(Date.now(),Date.parse(event.commence_time))).toISOString().slice(0,10),start=new Date(Date.parse(end+'T00:00:00Z')-180*86400000).toISOString().slice(0,10);
  // Two teams, at most two pages each. The existing PostgreSQL cache, lock and
  // daily allowance govern every request; passive alignment reads never fetch.
  for(const [teamId,name]of [[matched.event.home,event.home_team],[matched.event.visitor,event.away_team]]){
   if(!teamId||!name)throw Error('BettingPros exact participant mapping is incomplete.');
   for(let page=1;page<=2;page++){
    const response=await bettingProsRequest('/events?'+new URLSearchParams({sport,team_id:teamId,start,end,direction:'desc',limit:'20',page:String(page)}));sources.push({url:response.sourceUrl,observedAt:response.observedAt});
    const result=normalizeBettingProsHistory({page:response.data,providerSport:sport,sport:event.sport_key,teamId,teamName:name,eventStart:event.commence_time,observedAt:response.observedAt,sourceUrl:response.sourceUrl,corroborating:input.teamHistory??[]});excluded+=result.excluded;
    for(const row of result.rows){const id=row.entity+':'+row.eventId;if(seen.has(id)){excluded++;continue;}const existing=output.teamHistory!.findIndex(r=>r.entity===row.entity&&sameStart(r.startedAt,row.startedAt));if(existing>=0){const old=output.teamHistory![existing];if(old.scored!==row.scored||old.allowed!==row.allowed){excluded++;output.risks=[...output.risks,'Conflicting historical provider scores require review.'];output.lineupConfirmed=false;continue;}output.teamHistory!.splice(existing,1);}if(!output.teamHistory!.some(r=>r.entity===row.entity&&r.eventId===row.eventId)){output.teamHistory!.push(row);count++;seen.add(id);}}
    const pages=result.pagination?.total_pages??1;if(page>=pages)break;if(page===2)truncated=true;
   }
  }
  output.provider+=' + BettingPros dated team history';output.patternSources!.push({provider:'BettingPros',status:count?'RETURNED':'INCOMPLETE',rows:count,excluded,reason:`Completed team results in ${start} through ${end}; ${truncated?'bounded two-page coverage per team; ':' '}only verified dated scores admitted. Observation time is a conservative availability bound, not archived pregame collection.`,sources});
  output.gaps.push('BettingPros completed scores support descriptive team patterns. Historical injury/rotation snapshots and chronological model validation are separate requirements. Undated prop recent values and projections do not qualify team history.');
 }catch(e){output.patternSources!.push({provider:'BettingPros',status:count?'INCOMPLETE':'UNAVAILABLE',rows:count,excluded,reason:e instanceof Error&&e.message.startsWith('BettingPros ')?e.message:'BettingPros historical response could not be fully verified; only already verified rows and existing independent history are preserved.',sources});}
 return output;
}
