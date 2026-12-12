import {NextRequest,NextResponse} from 'next/server';
import {analyticsReadAuthorized} from '@/lib/analytics/api-auth';
import {paperPerformance} from '@/lib/analytics/tracking';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:NextRequest){if(!analyticsReadAuthorized(request))return NextResponse.json({error:'Owner session or scoped analytics read token required.'},{status:401});try{return NextResponse.json(await paperPerformance(),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Paper performance unavailable; verify migration and database access.'},{status:503});}}
