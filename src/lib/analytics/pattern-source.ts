import 'server-only';
import {attachPermanentHistory} from './private-history';
import {createHash} from 'node:crypto';
import {database} from '../server/database';
import {getStatistics} from '../providers/statistics';
import {enrichBettingProsHistory} from '../providers/bettingpros-history';
import type {MarketEvent} from '../markets';
import type {ResearchInput} from '../research-types';
const cacheKey=(e:MarketEvent)=>createHash('sha256').update('pra-history-v3:'+JSON.stringify([e.id,e.sport_key,e.commence_time,e.home_team,e.away_team])).digest('hex');
const pending=new Map<string,Promise<ResearchInput>>();
export async function storedPatternInput(event:MarketEvent,market:string='h2h'){
 try{const result=await database().query<{record:ResearchInput}>('SELECT record FROM analytics_v2_provider_cache WHERE key=$1 AND expires_at>clock_timestamp()',[cacheKey(event)]);return result.rows[0]?.record?await attachPermanentHistory(event,result.rows[0].record,[market]):null;}catch{return null;}
}
export async function researchPatternInput(event:MarketEvent,verifiedInput?:ResearchInput,market:string='h2h'){
 const existing=await storedPatternInput(event,market);if(existing)return existing;const key=cacheKey(event),task=pending.get(key);if(task)return task;
 const work=(async()=>{const input=await enrichBettingProsHistory(event,verifiedInput??await getStatistics(event));await database().query(`INSERT INTO analytics_v2_provider_cache(key,provider,expires_at,record) VALUES($1,'PRA verified team history',clock_timestamp()+interval '5 minutes',$2) ON CONFLICT(key) DO UPDATE SET expires_at=EXCLUDED.expires_at,record=EXCLUDED.record`,[key,JSON.stringify(input)]);return attachPermanentHistory(event,input,[market]);})();pending.set(key,work);try{return await work;}finally{pending.delete(key);}
}
