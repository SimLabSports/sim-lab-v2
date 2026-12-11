import {NextRequest,NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {database} from '@/lib/server/database';
import {analyticsStorageStatus} from '@/lib/analytics/storage';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Administrator session and same-origin request required.'},{status:403});
 if(process.env.VERCEL_ENV==='production')return NextResponse.json({error:'Preview-only migration runner. Production schema changes require a reviewed deployment procedure.'},{status:403});
 const body=await request.json().catch(()=>null);if(body?.confirm!=='APPLY_002_ADDITIVE_ANALYTICS_SCHEMA')return NextResponse.json({error:'The specific additive migration must be confirmed.'},{status:400});
 const client=await database().connect();try{await client.query(await readFile(path.join(process.cwd(),'migrations/002_analytics_v2.sql'),'utf8'));return NextResponse.json({migration:'002_analytics_v2',...await analyticsStorageStatus()},{headers:{'Cache-Control':'no-store'}});}catch{await client.query('ROLLBACK').catch(()=>{});return NextResponse.json({error:'Additive analytics migration failed; inspect server database permissions and the reviewed SQL.'},{status:503});}finally{client.release();}
}
