import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {ownerArchiveBatch} from '@/lib/analytics/owner-archive-contract';
import {storeOwnerArchive,ownerArchiveStatus} from '@/lib/analytics/owner-archive';
export const runtime='nodejs';export const maxDuration=60;
export async function GET(request:NextRequest){if(!authorized(request))return NextResponse.json({error:'Owner session required.'},{status:403});try{return NextResponse.json(await ownerArchiveStatus(),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Private owner archive storage unavailable.'},{status:503});}}
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 if(Number(request.headers.get('content-length'))>1_000_000)return NextResponse.json({error:'Archive batch too large.'},{status:413});
 const text=await request.text();if(Buffer.byteLength(text)>1_000_000)return NextResponse.json({error:'Archive batch too large.'},{status:413});
 let payload:unknown;try{payload=JSON.parse(text||'null');}catch{return NextResponse.json({error:'Invalid JSON.'},{status:400});}const b=ownerArchiveBatch.safeParse(payload);if(!b.success)return NextResponse.json({error:'Invalid owner-ledger manifest or batch; no model-eligible records are accepted here.'},{status:400});
 try{return NextResponse.json(await storeOwnerArchive(b.data),{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({error:'Archive import failed; verify migration, manifest consistency and private database access. This batch was rolled back.'},{status:409});}
}
