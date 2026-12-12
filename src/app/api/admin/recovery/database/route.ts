import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {recoveryDatabaseReport} from '@/lib/server/recovery-diagnostics';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:NextRequest){if(!authorized(request))return NextResponse.json({error:'Owner session required.'},{status:403});return NextResponse.json(await recoveryDatabaseReport(),{headers:{'Cache-Control':'no-store'}});}
export async function POST(request:NextRequest){if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});return NextResponse.json(await recoveryDatabaseReport(),{headers:{'Cache-Control':'no-store'}});}
