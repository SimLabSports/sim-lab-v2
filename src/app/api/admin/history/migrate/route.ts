import {NextRequest,NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {database} from '@/lib/server/database';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 if(process.env.VERCEL_ENV==='production')return NextResponse.json({error:'Apply reviewed additive migrations in protected Preview first.'},{status:403});
 if((await request.json().catch(()=>null))?.confirm!=='APPLY_003_PRIVATE_HISTORY')return NextResponse.json({error:'Exact additive migration confirmation required.'},{status:400});
 const client=await database().connect();try{await client.query(await readFile(path.join(process.cwd(),'migrations/003_private_history.sql'),'utf8'));return NextResponse.json({migration:'003_private_history',applied:true},{headers:{'Cache-Control':'no-store'}});}catch{await client.query('ROLLBACK').catch(()=>{});return NextResponse.json({error:'Private history migration failed; no existing tables were altered.'},{status:503});}finally{client.release();}
}
