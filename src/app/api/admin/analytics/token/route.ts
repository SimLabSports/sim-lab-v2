import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {analyticsReadToken} from '@/lib/analytics/api-auth';
export const runtime='nodejs';
export async function POST(request:NextRequest){if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Administrator session and same-origin request required.'},{status:403});return NextResponse.json({token:analyticsReadToken(),scope:'analytics:read',endpoints:['/api/v2/analytics','/api/v2/performance'],limits:'Cannot run AI, change records, import picks, read credentials, apply migrations or settle outcomes.'},{headers:{'Cache-Control':'no-store'}});}
