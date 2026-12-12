import {NextRequest,NextResponse} from 'next/server';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {analyticsReadToken} from '@/lib/analytics/api-auth';
import {admitScan} from '@/lib/gcm/scan-budget';
import {database} from '@/lib/server/database';
export const runtime='nodejs';export const maxDuration=120;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 if(process.env.VERCEL_ENV!=='production')return NextResponse.json({error:'OpenAI reaches only the public production MCP URL. Preview protocol tests use the authenticated SDK harness.'},{status:403});
 const body=await request.json().catch(()=>null);if(body?.confirm!=='VERIFY_READ_ONLY_MCP_WITH_OPENAI')return NextResponse.json({error:'Explicit bounded MCP verification confirmation required.'},{status:400});
 if(!process.env.OPENAI_API_KEY||!process.env.OPENAI_MODEL)return NextResponse.json({error:'Configured server OpenAI credentials/model are required.'},{status:503});
 try{
  await admitScan('mcp-self-test:'+new Date().toISOString().slice(0,13),'owner-mcp-self-test');
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(90000),body:JSON.stringify({model:process.env.OPENAI_MODEL,store:false,max_output_tokens:500,input:'Call the simlab get_provider_health tool exactly once and briefly report the source verification timestamp. Do not call any other tool or infer unsupported coverage.',tools:[{type:'mcp',server_label:'simlab',server_url:'https://sim-lab-v2.vercel.app/api/mcp',authorization:analyticsReadToken(),allowed_tools:['get_provider_health'],require_approval:'never'}]})});
  if(!response.ok)return NextResponse.json({verified:false,httpStatus:response.status,error:'OpenAI MCP verification request failed. No credential or provider response body was exposed.'},{status:503});
  const result=await response.json(),calls=(result.output??[]).filter((part:{type:string;name?:string;error?:unknown;output?:string})=>part.type==='mcp_call'&&part.name==='get_provider_health'&&!part.error&&typeof part.output==='string');
  const verified=result.status==='completed'&&calls.length===1&&!/"isError"\s*:\s*true/.test(calls[0].output);
  if(verified)await database().query("INSERT INTO intelligence_audit(action,record_id) VALUES('mcp_openai_verified',$1)",[String(result.id)]);
  return NextResponse.json({verified,checkedAt:new Date().toISOString(),model:process.env.OPENAI_MODEL,mcpUrl:'https://sim-lab-v2.vercel.app/api/mcp',allowedTools:['get_provider_health'],actualCalls:calls.length,readOnly:true,credentialsExposed:false},{status:verified?200:503,headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({verified:false,error:'Bounded OpenAI MCP test could not complete. Check the shared scan allowance and server connectivity.'},{status:503});}
}
