import {z} from 'zod';
import type {TeamHistoryRow} from '../research-types';
import {sameStart} from '../event-identity.ts';
const participant=z.object({id:z.union([z.string(),z.number()]).nullable(),name:z.string().nullable()}).passthrough();
export const bettingProsHistoryPage=z.object({_pagination:z.object({page:z.number().int(),total_pages:z.number().int(),total_items:z.number().int(),limit:z.number().int()}).optional(),events:z.array(z.object({id:z.number().int(),sport:z.string(),scheduled:z.string(),season:z.union([z.string(),z.number()]),status:z.string(),home:z.string().nullable(),visitor:z.string().nullable(),participants:z.array(participant),results:z.object({outcomes:z.array(z.object({label:z.string(),winner:z.string().nullable(),scores:z.array(z.object({participant:z.string(),score:z.union([z.number().finite(),z.string()])}))}))}).nullable().optional()}))});
// No final whistle is inferred from scheduled time. observedAt is a conservative
// availability bound, never an archived pregame observation or actual end time.
export function normalizeBettingProsHistory(input:{page:unknown;providerSport:string;sport:string;teamId:string;teamName:string;eventStart:string;observedAt:string;sourceUrl:string;corroborating:TeamHistoryRow[]}){
 if(![input.eventStart,input.observedAt].every(t=>Number.isFinite(Date.parse(t))))throw Error('Verified historical observation and pregame timestamps required.');
 const parsed=bettingProsHistoryPage.parse(input.page),rows:TeamHistoryRow[]=[];let excluded=0;const seen=new Set<number>();
 for(const e of parsed.events){
  const zoned=/Z$|[+-]\d{2}:\d{2}$/.test(e.scheduled),start=zoned?e.scheduled:e.scheduled.replace(' ','T')+'Z',home=e.home===input.teamId,away=e.visitor===input.teamId;
  const outcome=e.results?.outcomes.filter(o=>o.label==='event'),scores=outcome?.length===1?outcome[0].scores:[],own=scores.filter(s=>s.participant===input.teamId),opponent=e.participants.find(p=>String(p.id)===(home?e.visitor:e.home));
  const other=scores.filter(s=>s.participant===(home?e.visitor:e.home));
  const corroborated=input.corroborating.find(r=>r.entity===input.teamName&&sameStart(r.startedAt,start)&&own.length===1&&other.length===1&&r.scored===own[0].score&&r.allowed===other[0].score);
  if(seen.has(e.id)||e.sport!==input.providerSport||!['closed','complete'].includes(e.status)||home===away||e.participants.filter(p=>String(p.id)===input.teamId).length!==1||!opponent?.name||!Number.isFinite(Date.parse(start))||Date.parse(start)>=Date.parse(input.eventStart)||Date.parse(input.observedAt)>=Date.parse(input.eventStart)||Date.parse(start)>=Date.parse(input.observedAt)||(!zoned&&!corroborated)||own.length!==1||other.length!==1||scores.length!==2||typeof own[0].score!=='number'||typeof other[0].score!=='number'||own[0].score<0||other[0].score<0||!input.sourceUrl.startsWith('https://api.bettingpros.com/v3/events?')){excluded++;continue;}
  const scored=own[0].score,allowed=other[0].score,winner=outcome![0].winner;
  if(!Number.isInteger(scored)||!Number.isInteger(allowed)||(scored===allowed?winner!==null:winner!==(scored>allowed?input.teamId:String(opponent.id)))){excluded++;continue;}
  seen.add(e.id);rows.push({eventId:'bettingpros:'+e.id,entityId:corroborated?.entityId??'bettingpros:'+input.teamId,entity:input.teamName,sport:input.sport,market:'h2h',value:scored>allowed?1:scored===allowed?.5:0,scored,allowed,startedAt:zoned?start:corroborated!.startedAt,settledAt:input.observedAt,observedAt:input.observedAt,sourceUrl:input.sourceUrl,homeAway:home?'home':'away',opponent:opponent.name,season:String(e.season)});
 }
 return {rows,excluded,pagination:parsed._pagination};
}
