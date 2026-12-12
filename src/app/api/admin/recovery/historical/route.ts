import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {fetchPatternHistoricalOdds} from '@/lib/providers/pattern-historical-odds';
export const runtime='nodejs';export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 const body=z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),confirm:z.literal('FETCH_ONE_APPROVED_NBA_HISTORICAL_SNAPSHOT')}).strict().safeParse(await request.json().catch(()=>null));if(!body.success)return NextResponse.json({error:'An approved historical date and explicit single-snapshot confirmation are required.'},{status:400});
 try{return NextResponse.json(await fetchPatternHistoricalOdds(body.data.date),{headers:{'Cache-Control':'no-store'}});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Verified historical archive unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
