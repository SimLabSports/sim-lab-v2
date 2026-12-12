import 'server-only';
import {createHmac} from 'node:crypto';
import type {NextRequest} from 'next/server';
import {database} from '../server/database';
export async function admitPatternRequest(request:NextRequest){
 if(!process.env.SIMLAB_ADMIN_TOKEN)throw Error('Server request protection is not configured.');const visitor=createHmac('sha256',process.env.SIMLAB_ADMIN_TOKEN).update('pattern:'+ (request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()??'local')).digest('hex');const client=await database().connect();
 try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[visitor]);const r=await client.query<{count:number}>("SELECT count(*)::int FROM intelligence_audit WHERE action='pattern_request' AND record_id=$1 AND created_at>now()-interval '1 hour'",[visitor]);if(r.rows[0].count>=5)throw Error('Pattern request limit reached (5 per visitor/hour). Cached provider data does not require another upstream call.');await client.query("INSERT INTO intelligence_audit(action,record_id) VALUES('pattern_request',$1)",[visitor]);await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
