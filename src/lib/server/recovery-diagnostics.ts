import 'server-only';
import {database,databaseFailure} from './database';
import {inspectDatabaseConfiguration} from './database-configuration';
import {reviewedModelInventory} from '../gcm/reviewed-models';

export const applicationTables=['expert_picks','gcm_evaluations','intelligence_audit','analytics_v2_assessments','analytics_v2_results','analytics_v2_quotes','analytics_v2_provider_cache','analytics_v2_provider_usage'] as const;
export async function recoveryDatabaseReport(){
 const configuration=inspectDatabaseConfiguration();
 if(configuration.issue)return {connected:false,error:databaseFailure(configuration.issue),checkedAt:new Date().toISOString()};
 // This identifier is returned only by the authenticated owner endpoint. Never
 // include the URI/password/hostname or expose identity through public health.
 const uri=new URL(process.env.DATABASE_URL!),username=decodeURIComponent(uri.username);
 const projectRef=uri.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/)?.[1]??username.match(/\.([a-z0-9]+)$/)?.[1]??null;
 try{
  const metadata=await database().query<{tablename:string;rowsecurity:boolean}>("SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public' ORDER BY tablename");
  const tables=await Promise.all(applicationTables.map(async name=>{const found=metadata.rows.find(r=>r.tablename===name);if(!found)return {name,present:false,accessible:false,rows:null,rowSecurity:false};try{const r=await database().query<{count:number}>(`SELECT count(*)::int FROM public.${name}`);return {name,present:true,accessible:true,rows:r.rows[0].count,rowSecurity:found.rowsecurity};}catch{return {name,present:true,accessible:false,rows:null,rowSecurity:found.rowsecurity};}}));
  return {connected:true,checkedAt:new Date().toISOString(),project:{reference:projectRef,expectedReferenceConfigured:configuration.details.expectedProjectConfigured,expectedReferenceMatch:configuration.details.projectMatch,displayNameVerified:false,reason:'Project reference derived from the configured database endpoint. Display name must be matched to the existing Supabase dashboard before any schema change.'},connectionMode:configuration.details.connectionMode,tables,otherPublicTableNames:metadata.rows.map(r=>r.tablename).filter(n=>!applicationTables.includes(n as typeof applicationTables[number])),applicationAuthentication:'Signed HttpOnly administrator cookie; database credentials remain private server configuration.',models:reviewedModelInventory(),migrationsRequired:tables.some(t=>!t.present),readOnlyInspection:true};
 }catch(error){return {connected:false,error:databaseFailure(error),checkedAt:new Date().toISOString()};}
}
