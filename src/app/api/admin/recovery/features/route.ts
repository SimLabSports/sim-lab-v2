import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {getLiveEvent,getPlayerPropOdds} from '@/lib/market-server';
import {bdlRequest,BdlError} from '@/lib/providers/balldontlie-http';
import {bettingProsRequest} from '@/lib/providers/bettingpros';
import {bettingProsProps} from '@/lib/providers/bettingpros-props';
import {inspectSportsApiPro} from '@/lib/providers/sportsapipro';
export const runtime='nodejs';export const maxDuration=120;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 const parsed=z.object({provider:z.enum(['odds-props','bettingpros','balldontlie','sportsapipro']),eventId:z.string().regex(/^[a-zA-Z0-9_-]+$/).optional(),sport:z.enum(['basketball_nba','icehockey_nhl']).optional(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict().safeParse(await request.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:'Supported bounded provider probe required.'},{status:400});
 const input=parsed.data;
 try{
  if(input.provider==='balldontlie'){
   const probes=[{path:'/nba/v1/teams',params:new URLSearchParams({per_page:'1'})},{path:'/nba/v1/games',params:new URLSearchParams({'dates[]':'2025-12-12',per_page:'1'})},{path:'/nba/v1/stats',params:new URLSearchParams({'dates[]':'2025-12-12',per_page:'1'})}];const results=[];
   // Three bounded documented requests; no endpoint grid or automatic retry.
   for(const p of probes){try{const value=await bdlRequest(p.path,p.params,data=>z.object({data:z.array(z.record(z.string(),z.unknown()))}).parse(data));const first=value.data.data[0];results.push({endpoint:value.sourceUrl,status:'RETURNED',observedAt:value.observedAt,rows:value.data.data.length,requestedHistoricalDate:p.path.endsWith('/games')?'2025-12-12':null,historicalDateMatches:p.path.endsWith('/games')?typeof first?.date==='string'&&first.date.startsWith('2025-12-12'):null,firstRecordId:first?.id??null});}catch(e){results.push({endpoint:'https://api.balldontlie.io'+p.path,status:'UNAVAILABLE',httpStatus:e instanceof BdlError?e.status:null,reason:e instanceof BdlError?e.message:'Documented endpoint or response verification failed.'});}}
   return NextResponse.json({provider:'BALLDONTLIE',checkedAt:new Date().toISOString(),results,limits:'Account authorization is tested separately. Free schedule/history access does not imply paid per-player statistics access.'},{headers:{'Cache-Control':'no-store'}});
  }
  if(input.provider==='sportsapipro'){if(!input.date)return NextResponse.json({error:'Exact ISO date required.'},{status:400});const result=await inspectSportsApiPro('basketball','schedule',input.date);if(!('data'in result))throw Error('Expected schedule result.');const rows=Array.isArray(result.data?.events)?result.data.events as {id?:number;tournament?:{name?:string};startTimestamp?:number}[]:[];return NextResponse.json({provider:'SportsAPIPro',httpStatus:result.status,ok:result.ok,sourceUrl:result.sourceUrl,observedAt:result.observedAt,events:rows.length,nbaEvents:rows.filter(r=>r.tournament?.name==='NBA').map(r=>({id:r.id,startTimestamp:r.startTimestamp})),quota:result.quota,budget:result.budget,limits:'Schedule access is verified separately from lineup, injury, player-statistic and historical-model coverage.'},{headers:{'Cache-Control':'no-store'}});}
  if(!input.eventId||!input.sport)return NextResponse.json({error:'Exact event and sport required.'},{status:400});const {event}=await getLiveEvent(input.eventId,input.sport);
  if(input.provider==='odds-props')return NextResponse.json(await getPlayerPropOdds(event),{headers:{'Cache-Control':'no-store'}});
  const marketId=input.sport==='basketball_nba'?157:321,sport=input.sport==='basketball_nba'?'NBA':'NHL';const metadata=await bettingProsRequest('/markets?'+new URLSearchParams({sport,market_category:'player-props',market_period:'game'}));const markets=z.array(z.object({id:z.number(),slug:z.string(),period:z.string()}).passthrough()).parse(metadata.data.markets);const exact=markets.filter(m=>m.id===marketId);const purposeVerified=exact.length===1&&exact[0].period==='game'&&(marketId===157?/rebound/.test(exact[0].slug):/shot/.test(exact[0].slug));
  if(!purposeVerified)return NextResponse.json({provider:'BettingPros',marketId,purposeVerified:false,metadataSource:metadata.sourceUrl,matchingMarkets:exact,error:'Current provider metadata did not confirm the intended market; prop probe withheld.'},{status:422});return NextResponse.json({provider:'BettingPros',purposeVerified,marketId,metadataSource:metadata.sourceUrl,market:exact[0],props:await bettingProsProps(event,marketId,1)},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'The bounded provider feature probe failed. No unsupported access or substitute data was claimed.'},{status:503});}
}
