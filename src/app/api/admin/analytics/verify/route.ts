import {NextRequest,NextResponse} from 'next/server';
import {randomUUID,createHash} from 'node:crypto';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {database} from '@/lib/server/database';
import {analyticsStorageStatus} from '@/lib/analytics/storage';
export const runtime='nodejs';
// Owner-only Preview verification. All constraint probes roll back; no test
// assessment, result or quote is committed into the analytical record.
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request)||process.env.VERCEL_ENV!=='preview')return NextResponse.json({error:'Authorized same-origin Preview verification only.'},{status:403});
 const client=await database().connect();const checks:Record<string,boolean>={};
 try{
  await client.query('BEGIN');const id=randomUUID(),record=JSON.stringify({verificationOnly:true}),hash=createHash('sha256').update(record).digest('hex');
  const insert=`INSERT INTO analytics_v2_assessments(id,namespace,idempotency_key,event_id,sport,market,event_start,record,record_sha256) VALUES($1,'rollback-verification',$1,'rollback-verification','basketball_nba','h2h',$2,$3,$4)`;
  await client.query(insert,[id,new Date(Date.now()+3600000),record,hash]);checks.pregameInsert=true;
  const reject=async(name:string,sql:string,params:unknown[])=>{await client.query('SAVEPOINT probe');try{await client.query(sql,params);checks[name]=false;}catch{checks[name]=true;}finally{await client.query('ROLLBACK TO SAVEPOINT probe');}};
  await reject('immutableUpdate','UPDATE analytics_v2_assessments SET record=$1 WHERE id=$2',[record,id]);
  await reject('immutableDelete','DELETE FROM analytics_v2_assessments WHERE id=$1',[id]);
  await reject('postStartInsertRejected',insert,[randomUUID(),new Date(Date.now()-3600000),record,hash]);
  const rls=await client.query<{relname:string;relrowsecurity:boolean}>("SELECT relname,relrowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY($1)",[['analytics_v2_assessments','analytics_v2_results','analytics_v2_quotes','analytics_v2_provider_cache','analytics_v2_provider_usage']]);checks.rowSecurity=rls.rows.length===5&&rls.rows.every(r=>r.relrowsecurity);
  await client.query('ROLLBACK');
  const usage=await client.query("SELECT provider,count(*)::int AS requests,sum(COALESCE(actual_credits,reserved_credits))::int AS credits FROM analytics_v2_provider_usage WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' GROUP BY provider");
  return NextResponse.json({checks,passed:Object.values(checks).every(Boolean),rolledBack:true,storage:await analyticsStorageStatus(),usage:usage.rows},{headers:{'Cache-Control':'no-store'}});
 }catch{await client.query('ROLLBACK').catch(()=>{});return NextResponse.json({error:'Preview storage verification failed.',checks},{status:503});}finally{client.release();}
}
