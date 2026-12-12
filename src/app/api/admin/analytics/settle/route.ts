import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {settleGameAssessments} from '@/lib/analytics/tracking';
export const runtime='nodejs';export const maxDuration=90;
export async function POST(request:NextRequest){if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Administrator session and same-origin request required.'},{status:403});const body=await request.json().catch(()=>null);if(typeof body?.sport!=='string'||!/^[a-z0-9_]+$/.test(body.sport))return NextResponse.json({error:'A supported sport key is required.'},{status:400});try{return NextResponse.json(await settleGameAssessments(body.sport),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Verified result collection failed; no outcome was invented or overwritten.'},{status:503});}}
