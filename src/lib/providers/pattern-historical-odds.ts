import 'server-only';
import {z} from 'zod';
import plan from '../../../data/pattern-historical-plan.json';
import {sharedProviderFetch} from '../analytics/provider-cache';
// Preserve the source snapshot for audit; individual events/books are verified
// and quarantined by the joining stage, never coerced into valid probabilities.
const schema=z.object({timestamp:z.string(),data:z.array(z.unknown())});
export async function fetchPatternHistoricalOdds(date:string){
 const entry=plan.snapshots.find(s=>s.date===date),limit=Math.min(plan.maximumCredits,Number(process.env.ODDS_HISTORICAL_VALIDATION_LIMIT)||0);
 if(!entry||limit<=0)throw Error('Approved NBA historical batch allowance is not configured for this deployment.');
 if(!process.env.ODDS_API_KEY)throw Error('The existing Odds API credential is unavailable.');
 const path='/v4/historical/sports/basketball_nba/odds?'+new URLSearchParams({regions:'us',markets:'h2h',oddsFormat:'decimal',dateFormat:'iso',date:entry.asOf}),provider='The Odds API NBA validation '+plan.batchId.slice(0,12);
 return sharedProviderFetch({provider,key:path,ttlSeconds:31536000,credits:10,dailyLimit:limit,admit:async client=>{await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[provider+':approved-lifetime-budget']);const used=await client.query<{used:number}>('SELECT COALESCE(sum(COALESCE(actual_credits,reserved_credits)),0)::int AS used FROM analytics_v2_provider_usage WHERE provider=$1',[provider]);if(used.rows[0].used+10>limit)throw Error('Approved historical validation lifetime allowance reached.');},load:async()=>{
  const response=await fetch('https://api.the-odds-api.com'+path,{headers:{'x-api-key':process.env.ODDS_API_KEY!},cache:'no-store',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('The Odds API historical access returned HTTP '+response.status+'. No replacement archive used.');const data=schema.parse(await response.json());if(!Number.isFinite(Date.parse(data.timestamp))||Date.parse(data.timestamp)>Date.parse(entry.asOf))throw Error('Historical snapshot timestamp does not precede the approved request.');
  return {value:{batchId:plan.batchId,date,asOf:entry.asOf,sourceUrl:'https://api.the-odds-api.com'+path,retrievedAt:new Date().toISOString(),...data},actualCredits:Number(response.headers.get('x-requests-last')??10),remainingCredits:response.headers.get('x-requests-remaining')===null?undefined:Number(response.headers.get('x-requests-remaining'))};
 }});
}
