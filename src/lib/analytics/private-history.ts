import 'server-only';
import type {ResearchInput} from '../research-types';
import type {MarketEvent} from '../markets';
import {participantKey} from '../event-identity';
import {permanentPatternHistory} from './history-store';
export async function attachPermanentHistory(event:MarketEvent,input:ResearchInput,markets:string[]=['h2h']):Promise<ResearchInput>{
 const rows=[] as import('./types').PatternObservation[];const issues:string[]=[];
 try{
  for(const market of markets){
   const result=await permanentPatternHistory({sport:event.sport_key,market,entityIds:[event.home_team,event.away_team].filter((x):x is string=>!!x).map(n=>'team:'+event.sport_key+':'+participantKey(n)),before:new Date(Math.min(Date.now(),Date.parse(event.commence_time))).toISOString()});
   rows.push(...result.observations);if(result.conflicts)issues.push(`${market}: ${result.conflicts} conflicting historical outcomes excluded.`);
  }
  const {privatePatternReviews}=await import('./private-validation');
  return {...input,permanentPatternHistory:rows,permanentPatternReviews:await privatePatternReviews(event.sport_key),historyStorage:{status:rows.length?'AVAILABLE':'EMPTY',observations:rows.length,issues}};
 }catch{return {...input,permanentPatternHistory:[],historyStorage:{status:'UNAVAILABLE',observations:0,issues:['Private historical store unavailable or source permissions expired. Provider history remains descriptive fallback.']}};}
}
