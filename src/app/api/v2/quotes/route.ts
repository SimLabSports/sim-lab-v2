import {NextRequest,NextResponse} from 'next/server';
import {analyticsReadAuthorized} from '@/lib/analytics/api-auth';
import {quoteHistory} from '@/lib/analytics/storage';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:NextRequest){
 if(!analyticsReadAuthorized(request))return NextResponse.json({error:'Owner session or scoped analytics read token required.'},{status:401});
 const event=request.nextUrl.searchParams.get('eventId')??'',sport=request.nextUrl.searchParams.get('sport')??'',market=request.nextUrl.searchParams.get('market')??'h2h';
 if(!/^[a-zA-Z0-9_-]+$/.test(event)||!/^[a-z0-9_]+$/.test(sport)||!['h2h','spreads','totals'].includes(market))return NextResponse.json({error:'Exact event, sport and supported market required.'},{status:400});
 try{return NextResponse.json(await quoteHistory(event,sport,market),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Quote history storage unavailable.'},{status:503});}
}
