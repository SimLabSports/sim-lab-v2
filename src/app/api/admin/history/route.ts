import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {z} from 'zod';
import {historicalStatus,importHistory,HistoryPermissionError} from '@/lib/analytics/history-store';
import {parseHistoryFile} from '@/lib/analytics/history-contract';
import {comparisonReviewHealth} from '@/lib/analytics/comparison-reviews';
import artifacts from '../../../../../data/pattern-validation-results.json';
import {ownerArchiveStatus} from '@/lib/analytics/owner-archive';
import {storedProviderRecoveryHealth} from '@/lib/server/provider-recovery-health';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function GET(request:NextRequest){
 if(!authorized(request))return NextResponse.json({error:'Owner session required.'},{status:403});
 try{const health=await storedProviderRecoveryHealth() as {checkedAt?:string;providers?:Record<string,unknown>};return NextResponse.json({...await historicalStatus(),ownerArchive:await ownerArchiveStatus().catch(()=>({archives:[],sections:[],modelEligible:0,status:'NOT_MIGRATED'})),comparisonReviews:comparisonReviewHealth(),deployedValidations:artifacts.map(a=>({id:a.id,sport:a.sport,market:a.market,status:a.status,reason:a.reason,createdAt:a.createdAt,expiresAt:(a.review as {expiresAt?:string}|null)?.expiresAt??null})),providerHealthCheckedAt:health.checkedAt??null,providers:Object.entries(health.providers??{}).map(([provider,result])=>({provider,result})),configuration:['ODDS_API_KEY','BETTINGPROS_API_KEY','SPORTSAPIPRO_API_KEY','OPENAI_API_KEY'].map(name=>({name,configured:!!process.env[name],status:'Configuration only; not a connection health claim.'}))},{headers:{'Cache-Control':'no-store'}});}catch{return NextResponse.json({ready:false,error:'Private history schema/database unavailable. Apply reviewed migration 003 and verify database access.',comparisonReviews:comparisonReviewHealth()},{status:503,headers:{'Cache-Control':'no-store'}});}
}
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 if(Number(request.headers.get('content-length'))>2_100_000)return NextResponse.json({error:'Upload exceeds 2 MB.'},{status:413});
 const raw=await request.text();if(Buffer.byteLength(raw)>2_100_000)return NextResponse.json({error:'Upload exceeds 2 MB.'},{status:413});
 try{const b=z.object({sourceId:z.string().min(1).max(100),filename:z.string().min(1).max(240).regex(/^[^/\\]+\.(csv|json)$/i),format:z.enum(['csv','json']),content:z.string().max(2_000_000),dryRun:z.boolean()}).strict().parse(JSON.parse(raw));
  return NextResponse.json(await importHistory({...b,rows:parseHistoryFile(b.content,b.format)}),{headers:{'Cache-Control':'no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof HistoryPermissionError?e.message:e instanceof z.ZodError?'Invalid import envelope or unsupported fields.':e instanceof SyntaxError?'Invalid JSON.':'Import failed. Inspect canonical fields, source permission and database/schema availability. No existing history was overwritten.'},{status:e instanceof HistoryPermissionError?409:400,headers:{'Cache-Control':'no-store'}});}
}
