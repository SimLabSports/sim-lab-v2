import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {validatePrivateHistory} from '@/lib/analytics/private-validation';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 const b=z.object({sourceId:z.string().min(1).max(100),sport:z.string().min(1).max(100),market:z.string().min(1).max(100),line:z.number().finite(),side:z.enum(['over','under'])}).strict().safeParse(await request.json().catch(()=>null));
 if(!b.success)return NextResponse.json({error:'Exact sport, market, line, side and licensed source required.'},{status:400});
 try{return NextResponse.json(await validatePrivateHistory(b.data),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Validation unavailable. Verify source modeling permission and eligible private historical records.'},{status:409});}
}
