import {NextRequest,NextResponse} from 'next/server';
import {analyticsReadAuthorized} from '@/lib/analytics/api-auth';
import {database} from '@/lib/server/database';
import {analyticsNamespace} from '@/lib/analytics/storage';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:NextRequest){
 if(!analyticsReadAuthorized(request))return NextResponse.json({error:'Owner session or scoped analytics read token required.'},{status:401});
 const event=request.nextUrl.searchParams.get('eventId');if(event&&!/^[a-zA-Z0-9_-]+$/.test(event))return NextResponse.json({error:'Invalid event ID.'},{status:400});
 try{const rows=await database().query<{id:string;assessed_at:Date;record:Record<string,unknown>}>(`SELECT id,assessed_at,record FROM analytics_v2_assessments WHERE namespace=$1 AND ($2::text IS NULL OR event_id=$2) ORDER BY assessed_at DESC LIMIT 10`,[analyticsNamespace(),event]);return NextResponse.json({schemaVersion:'simlab-analytics-read-3',scope:'analytics:read',namespace:analyticsNamespace(),assessments:rows.rows.map(r=>({id:r.id,schemaVersion:r.record.schemaVersion,assessedAt:r.assessed_at,event:r.record.event,market:r.record.market,selection:r.record.selection,marketConsensus:r.record.marketConsensus,pattern:r.record.pattern,alignment:r.record.alignment,perspectives:r.record.perspectives,finalApproval:r.record.finalApproval,gca:r.record.gca,gcm:r.record.gcm}))},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Analytics storage unavailable. Verify the reviewed migration and server connection.'},{status:503});}
}
