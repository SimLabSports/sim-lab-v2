import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {getLiveEvent} from '@/lib/market-server';
import {bettingProsProps} from '@/lib/providers/bettingpros-props';
export const runtime='nodejs';export const maxDuration=90;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Administrator session and same-origin request required.'},{status:403});
 const parsed=z.object({eventId:z.string().regex(/^[a-zA-Z0-9_-]+$/),sport:z.enum(['basketball_nba','icehockey_nhl']),marketId:z.union([z.literal(157),z.literal(321)]),maxPages:z.number().int().min(1).max(5).default(1)}).strict().safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'A real supported event, sport and market ID are required.'},{status:400});
 try{const {event}=await getLiveEvent(parsed.data.eventId,parsed.data.sport);return NextResponse.json(await bettingProsProps(event,parsed.data.marketId,parsed.data.maxPages),{headers:{'Cache-Control':'no-store'}});}catch(error){return NextResponse.json({error:error instanceof z.ZodError?'BettingPros response schema differs from the documented consumer contract.':error instanceof Error?error.message:'Prop analysis unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
