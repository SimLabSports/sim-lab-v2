import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {runProviderRecoveryHealth} from '@/lib/server/provider-recovery-health';
export const runtime='nodejs';export const maxDuration=90;
export async function POST(request:NextRequest){if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});try{return NextResponse.json(await runProviderRecoveryHealth(),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Recovery provider checks could not be stored. Verify the existing database schema; no replacement data used.'},{status:503});}}
