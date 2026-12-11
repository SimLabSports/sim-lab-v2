import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {sameOrigin} from '@/lib/server/admin-auth';
import {getLiveEvent} from '@/lib/market-server';
import {bettingProsProps} from '@/lib/providers/bettingpros-props';
import {admitPatternRequest} from '@/lib/analytics/request-budget';
export const runtime='nodejs';export const maxDuration=90;
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return NextResponse.json({error:'Same-origin request required.'},{status:403});const parsed=z.object({eventId:z.string().regex(/^[a-zA-Z0-9_-]+$/),sport:z.enum(['basketball_nba','icehockey_nhl']),marketId:z.union([z.literal(157),z.literal(321)])}).strict().safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Exact supported event, sport and prop market required.'},{status:400});
 try{await admitPatternRequest(request);const {event}=await getLiveEvent(parsed.data.eventId,parsed.data.sport);return NextResponse.json(await bettingProsProps(event,parsed.data.marketId,2),{headers:{'Cache-Control':'no-store'}});}catch(e){const message=e instanceof z.ZodError?'Provider prop data did not match the documented schema.':e instanceof Error?e.message:'Pattern analysis unavailable.';return NextResponse.json({error:message},{status:message.includes('limit reached')?429:503,headers:{'Cache-Control':'no-store'}});}
}
