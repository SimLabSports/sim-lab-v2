import type {MarketEvent,MarketKey} from '../markets';
import type {GcmEvaluation} from '../research-types';
import type {GcmApproval} from '../gcm/decision-types';
import type {AnalyticsSignal} from './types';
import {alignmentTarget,perspectiveNames} from './decisions.ts';
// Pricing, expected value and bookmaker-action settlement belong to final
// approval. They cannot create or erase independent statistical support.
const statisticalGateKeys=['event_state','research','source_integrity','data_completeness','known_risks','model_validation','lineup','injuries','workload','environment','integrity','supporting_evidence','sport_performance','calibrated_estimate'];
export function greenCheckPerspective(event:MarketEvent,key:MarketKey,research:GcmEvaluation|null,approval:GcmApproval|null,now=Date.now(),modelExpiresAt?:string|null,expiryForEvidence=(e:import('../research-types').Evidence)=>Date.parse(e.observedAt)+900000):AnalyticsSignal{
 const base={key:'method' as const,name:perspectiveNames.method,selection:research?.selection??null,source:research?.modelVersion??'Independent sport-specific GCM',target:alignmentTarget(event,key)};
 if(!research||!approval)return {...base,available:false,stale:false,status:'INSUFFICIENT_DATA',detail:'No current independently researched statistical assessment is stored.'};
 const candidate=approval.candidates.find(c=>c.selection===research.selection);
 const gates=candidate?.gates.filter(g=>statisticalGateKeys.includes(g.key))??[];
 const identity=research.eventId===event.id&&research.sport===event.sport_key&&research.input.startTime===event.commence_time&&research.market===key&&key==='h2h'&&research.line===null&&research.input.home===event.home_team&&research.input.away===event.away_team&&!event.sport_key.startsWith('soccer_');
 const statisticalEvidence=research.input.evidence.filter(e=>!research.input.verifications?.some(v=>v.kind==='settlement'&&v.evidenceIds.includes(e.id)));
 const expiry=Math.min(Date.parse(research.expiresAt),Date.parse(research.input.retrievedAt)+900000,modelExpiresAt?Date.parse(modelExpiresAt):Infinity,...statisticalEvidence.map(expiryForEvidence),...(research.input.verifications??[]).filter(v=>v.kind!=='settlement').map(v=>Date.parse(v.observedAt)+900000));
 const expiresAt=new Date(Number.isFinite(expiry)?expiry:now).toISOString();
 const stale=Date.parse(expiresAt)<=now||now>=Date.parse(event.commence_time);
 const blocked=gates.some(g=>g.status==='FAIL')||research.status==='ERROR';
 const qualified=identity&&!stale&&!blocked&&statisticalGateKeys.every(k=>gates.some(g=>g.key===k&&g.status==='PASS'));
 const failures=gates.filter(g=>g.status!=='PASS').map(g=>g.reason);
 return {...base,available:qualified,stale,status:stale?'STALE':blocked?'BLOCKED':qualified?'ALIGNED':'INSUFFICIENT_DATA',detail:qualified?'Reviewed independent model, both-side evidence and current statistical/risk gates support this outcome. Fanatics price/value approval is evaluated separately.':(!identity?'Exact reviewed statistical event/market mapping is unavailable. ': '')+(failures.slice(0,3).join(' ')||research.explanation),statisticallyValidated:qualified,modelId:qualified?candidate?.modelVersion:null,expiresAt};
}
