import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {sameOrigin} from '@/lib/server/admin-auth';
import {getLiveEvent} from '@/lib/market-server';
import {admitPatternRequest} from '@/lib/analytics/request-budget';
import {researchPatternInput} from '@/lib/analytics/pattern-source';
import {intelligence} from '@/lib/server/intelligence';
import {teamPatternAlignment} from '@/lib/analytics/team-patterns';
import {getStatistics} from '@/lib/providers/statistics';
export const runtime='nodejs';export const maxDuration=90;
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return NextResponse.json({error:'Same-origin request required.'},{status:403});
 const body=z.object({eventId:z.string().regex(/^[a-zA-Z0-9_-]+$/),sport:z.string().regex(/^[a-z0-9_]+$/),market:z.enum(['h2h','spreads','totals'])}).strict().safeParse(await request.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Exact event, sport and supported team market required.'},{status:400});
 try{await admitPatternRequest(request);const {event}=await getLiveEvent(body.data.eventId,body.data.sport,body.data.market);const input=await researchPatternInput(event,await getStatistics(event));const evaluation=await intelligence(event,body.data.market,false,undefined,true);return NextResponse.json({evaluation,pattern:evaluation.pattern??teamPatternAlignment(event,body.data.market,input),source:input.provider,retrievedAt:input.retrievedAt,openAiRequested:false},{headers:{'Cache-Control':'no-store'}});}catch(e){const message=e instanceof Error?e.message:'Verified team history unavailable.',limited=message.startsWith('Pattern request limit reached');return NextResponse.json({error:message},{status:limited?429:503,headers:limited?{'Retry-After':'3600'}:{}});}
}
