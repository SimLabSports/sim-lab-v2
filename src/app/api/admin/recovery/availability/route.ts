import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {authorized,sameOrigin} from '@/lib/server/admin-auth';
import {database} from '@/lib/server/database';
import {getStatistics} from '@/lib/providers/statistics';
import {researchPatternInput} from '@/lib/analytics/pattern-source';
import {teamPatternAlignment} from '@/lib/analytics/team-patterns';
import type {GcmEvaluation} from '@/lib/research-types';
import type {MarketEvent} from '@/lib/markets';
export const runtime='nodejs';export const maxDuration=120;
export async function POST(request:NextRequest){
 if(!authorized(request)||!sameOrigin(request))return NextResponse.json({error:'Owner session and same-origin request required.'},{status:403});
 const body=z.object({eventId:z.string().regex(/^[a-zA-Z0-9_-]+$/),sport:z.string().regex(/^[a-z0-9_]+$/)}).strict().safeParse(await request.json().catch(()=>null));if(!body.success)return NextResponse.json({error:'Exact stored event and sport required.'},{status:400});
 try{
  // Reuse only the stored event identity. Every statistical/availability source
  // revalidates the schedule independently. No old quote is presented as current.
  const saved=await database().query<{record:GcmEvaluation}>('SELECT record FROM gcm_evaluations WHERE event_id=$1 AND sport=$2 ORDER BY created_at DESC LIMIT 1',[body.data.eventId,body.data.sport]);let input:{startTime:string;home:string;away:string}|undefined=saved.rows[0]?.record.input;
  if(!input){const previous=await database().query<{record:{event?:{id:string;sport:string;start:string;home:string;away:string}}}>('SELECT record FROM analytics_v2_assessments WHERE event_id=$1 AND sport=$2 ORDER BY assessed_at DESC LIMIT 1',[body.data.eventId,body.data.sport]),identity=previous.rows[0]?.record.event;if(identity?.id===body.data.eventId&&identity.sport===body.data.sport)input={startTime:identity.start,home:identity.home,away:identity.away};}
  if(!input||!Number.isFinite(Date.parse(input.startTime))||Date.parse(input.startTime)<=Date.now()||!input.home||!input.away)return NextResponse.json({error:'An independently mapped upcoming stored event is required.'},{status:422});
  const event:MarketEvent={id:body.data.eventId,sport_key:body.data.sport,sport_title:body.data.sport,commence_time:input.startTime,home_team:input.home,away_team:input.away,bookmakers:[]};
  const statistics=await getStatistics(event),history=await researchPatternInput(event,statistics),pattern=teamPatternAlignment(event,'h2h',history);
  return NextResponse.json({eventId:event.id,source:statistics.provider,pregame:statistics.pregame,availability:statistics.availability??null,availabilityGaps:statistics.gaps.filter(g=>/availability|minutes|rotation|injur|lineup|roster|starting|goalie|pitcher/i.test(g)),pattern,oddsRequested:false,openAiRequested:false,officialApproval:false},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Verified availability inspection could not complete; no clearance or approval was substituted.'},{status:503});}
}
