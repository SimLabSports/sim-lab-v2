import 'server-only';
import {oddsAccess} from '../market-server';
import {bettingProsAccess} from '../providers/bettingpros';
import {bdlAccess} from '../providers/balldontlie-http';
import {sportsApiProAccess} from '../providers/sportsapipro';
import {database} from './database';
import type {GcmEvaluation} from '../research-types';
const cacheKey='simlab-provider-health-recovery-v1';
export async function runProviderRecoveryHealth(){
 const checks=await Promise.allSettled([oddsAccess(),bettingProsAccess(),bdlAccess(),sportsApiProAccess()]);
 const names=['odds','bettingPros','ballDontLie','sportsApiPro'];const providers:Record<string,unknown>={};checks.forEach((result,i)=>{providers[names[i]]=result.status==='fulfilled'?result.value:{status:'UNAVAILABLE',reason:'The bounded provider verification did not complete.'};});
 const stored=await database().query<{record:GcmEvaluation}>('SELECT record FROM gcm_evaluations ORDER BY created_at DESC LIMIT 1');const latest=stored.rows[0]?.record;
 providers.openAi={configured:!!process.env.OPENAI_API_KEY&&!!process.env.OPENAI_MODEL,modelConfigured:!!process.env.OPENAI_MODEL,lastAttemptAt:latest?.createdAt??null,lastResult:latest?.status??null,lastGroundedModel:latest?.modelVersion??null,actualBothSideAssessments:latest?.sideAssessments?.length??0,reason:'Configuration and historical persisted result only. A new explicit current-event GCM scan must verify fresh OpenAI execution.'};
 const report={checkedAt:new Date().toISOString(),providers,credentialsExposed:false,notes:['Authentication/subscription checks are separate from feature coverage.','Cached provider timestamps remain original; stale checks are not reported as new tests.','No models, data or credentials were replaced by these probes.']};
 await database().query("INSERT INTO analytics_v2_provider_cache(key,provider,expires_at,record) VALUES($1,'Operational provider health',clock_timestamp()+interval '24 hours',$2) ON CONFLICT(key) DO UPDATE SET expires_at=EXCLUDED.expires_at,record=EXCLUDED.record",[cacheKey,JSON.stringify(report)]);return report;
}
export async function storedProviderRecoveryHealth(){const result=await database().query<{record:Record<string,unknown>}>('SELECT record FROM analytics_v2_provider_cache WHERE key=$1',[cacheKey]);return result.rows[0]?.record??{checkedAt:null,status:'NOT_VERIFIED',reason:'Owner has not run the recovery health probe. No successful connectivity is inferred from credential presence.'};}
