import type {MarketEvent,MarketKey} from '../markets';
import type {GcmEvaluation} from '../research-types';
import type {GcmApproval,ApprovalGate} from '../gcm/decision-types';
import type {AnalyticsSignal,FinalApproval} from './types';

export const perspectiveNames={market:'Market Consensus Alignment (MCA)',pattern:'Pattern Recognition Alignment (PRA)',method:'Green Check Alignment (GCA)'} as const;

// The contract identifies the complete market, including both signed spread
// lines. A side's opposite selection does not become a different market.
export function alignmentTarget(event:MarketEvent,key:MarketKey){
 const reference=event.bookmakers.find(b=>b.key==='fanatics')?.markets.find(m=>m.key===key)??event.bookmakers.flatMap(b=>b.markets).find(m=>m.key===key);
 return JSON.stringify({eventId:event.id,sport:event.sport_key,market:key,period:'FULL_EVENT',outcomes:reference?.outcomes.map(o=>({selection:o.name,line:o.point??null})).sort((a,b)=>a.selection.localeCompare(b.selection))??[]});
}

export function finalApproval(selection:string|null,alignment:{qualified:boolean;opposing:string[]},gcm:GcmEvaluation|null,quoteStale:boolean,now=Date.now()):FinalApproval{
 const candidate=gcm?.approval?.candidates.find(c=>c.selection===selection);
 const checks:ApprovalGate[]=[
  {key:'analytical_alignment',status:alignment.qualified?'PASS':'MISSING',reason:alignment.qualified?'At least two independent perspectives, including validated statistical evidence, qualify.':'Qualified statistical alignment is required before final approval.'},
  {key:'contradiction_review',status:alignment.opposing.length?'MISSING':'PASS',reason:alignment.opposing.length?`Qualifying opposing perspective requires explicit review: ${alignment.opposing.join(', ')}. Two supporting votes do not dismiss that evidence.`:'No qualifying perspective opposes this selection.'},
  ...(candidate?.gates??[{key:'validated_price_risk_decision',status:'MISSING' as const,reason:'A reviewed probability/uncertainty, executable Fanatics price, compatible settlement and current risk decision are required.'}]),
 ];
 const stale=quoteStale||!!gcm&&(Date.parse(gcm.expiresAt)<=now||!!gcm.approval&&Date.parse(gcm.approval.expiresAt)<=now);
 const approved=alignment.qualified&&!alignment.opposing.length&&!stale&&candidate?.approved===true&&checks.every(g=>g.status==='PASS');
 const status=approved?'APPROVED':stale?'STALE':checks.some(g=>g.status==='FAIL')?'BLOCKED':!alignment.qualified?'NOT_ALIGNED':'INSUFFICIENT_DATA';
 return {status,approved,selection,grade:approved?candidate!.grade:null,category:approved?candidate!.category:null,reasons:[...(stale?['Executable pricing or statistical assessment is stale.']:[]),...checks.filter(g=>g.status!=='PASS').map(g=>g.reason)],gates:checks};
}
