import 'server-only';
import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {database} from '../server/database';
type Cached<T>={kind:'VALUE';value:T}|{kind:'ERROR';reason:string};
// Transaction-scoped locks work with Supavisor transaction pooling. Admission,
// upstream fetch and positive/negative cache writes form one durable transaction.
export async function sharedProviderFetch<T>(options:{provider:string;key:string;ttlSeconds:number;credits:number;dailyLimit:number;admit?:(client:PoolClient)=>Promise<void>;load:()=>Promise<{value:T;actualCredits?:number;remainingCredits?:number}>}){
 const hash=createHash('sha256').update('v2:'+options.provider+':'+options.key).digest('hex'),client=await database().connect();
 try{await client.query('BEGIN');const lock=await client.query<{locked:boolean}>('SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked',[hash]);if(!lock.rows[0].locked)throw Error('Provider request already in progress; no duplicate allowance consumed.');
  const old=await client.query<{record:Cached<T>}>('SELECT record FROM analytics_v2_provider_cache WHERE key=$1 AND expires_at>clock_timestamp()',[hash]);if(old.rows[0]){await client.query('COMMIT');const entry=old.rows[0].record;if(entry.kind==='ERROR')throw Error(entry.reason);return entry.value;}
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[options.provider+':daily-budget']);const usage=await client.query<{used:number}>("SELECT COALESCE(sum(COALESCE(actual_credits,reserved_credits)),0)::int AS used FROM analytics_v2_provider_usage WHERE provider=$1 AND created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'",[options.provider]);if(usage.rows[0].used+options.credits>options.dailyLimit)throw Error('Shared provider daily credit budget reached.');
  await options.admit?.(client);const admitted=await client.query<{id:string}>('INSERT INTO analytics_v2_provider_usage(provider,request_hash,reserved_credits) VALUES($1,$2,$3) RETURNING id',[options.provider,hash,options.credits]);
  let entry:Cached<T>,ttl=options.ttlSeconds;
  try{const result=await options.load();entry={kind:'VALUE',value:result.value};await client.query('UPDATE analytics_v2_provider_usage SET actual_credits=$1,remaining_credits=$2 WHERE id=$3',[Number.isFinite(result.actualCredits)?result.actualCredits:options.credits,Number.isFinite(result.remainingCredits)?result.remainingCredits:null,admitted.rows[0].id]);}
  catch(e){const reason=e instanceof Error&&/^(BettingPros |The Odds API )/.test(e.message)?e.message.slice(0,240):options.provider+' returned unavailable or unverified data.';entry={kind:'ERROR',reason};ttl=60;}
  await client.query(`INSERT INTO analytics_v2_provider_cache(key,provider,expires_at,record) VALUES($1,$2,clock_timestamp()+$3*interval '1 second',$4) ON CONFLICT(key) DO UPDATE SET expires_at=EXCLUDED.expires_at,record=EXCLUDED.record`,[hash,options.provider,ttl,JSON.stringify(entry)]);await client.query('COMMIT');
  if(entry.kind==='ERROR')throw Error(entry.reason);return entry.value;
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
}
