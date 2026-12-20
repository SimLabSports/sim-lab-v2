import 'server-only';
import {database} from '../server/database';
import {digest,historyEntityId,historyEventId,inspectHistoryRows,stableJson,type HistoryRow} from './history-contract';
import type {PatternObservation} from './types';
import {comparisonReviewStatus} from './comparison-reviews';
export class HistoryPermissionError extends Error{}
export async function historyPermission(sourceId:string){
 const r=await database().query<{id:string;sports:string[];markets:string[];modeling_allowed:boolean}>(`SELECT id,sports,markets,modeling_allowed FROM simlab_history_sources WHERE id=$1 AND storage_allowed AND verified_at<=clock_timestamp() AND expires_at>clock_timestamp()`,[sourceId]);
 if(!r.rows[0])throw new HistoryPermissionError('No current reviewed storage permission for this source. Existing personal-use/export terms may qualify; a new commercial agreement is not automatically required.');return r.rows[0];
}
export async function importHistory(input:{sourceId:string;filename:string;content:string;rows:unknown[];dryRun:boolean}){
 const checked=inspectHistoryRows(input.rows),summary={rows:input.rows.length,accepted:checked.accepted.length,rejected:checked.errors.length,errors:checked.errors};
 if(input.dryRun)return {...summary,dryRun:true,stored:0,permission:'NOT_EVALUATED',note:'Inspection only; no proprietary records persisted and no predictive approval implied.'};
 const permission=await historyPermission(input.sourceId);
 if(checked.accepted.some(r=>!permission.sports.includes(r.sport)||!permission.markets.includes(r.market)))throw new HistoryPermissionError('Rows exceed the reviewed source sport/market permission scope.');
 const hash=digest(input.content),id=digest([input.sourceId,hash]),client=await database().connect();
 try{
  await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['simlab-history-import']);
  const old=await client.query<{report:Record<string,unknown>}>('SELECT report FROM simlab_history_imports WHERE id=$1',[id]);if(old.rows[0]){await client.query('COMMIT');return {...old.rows[0].report,replayed:true,stored:0};}
  await client.query(`INSERT INTO simlab_history_imports(id,source_id,file_sha256,filename,status,report) VALUES($1,$2,$3,$4,'REJECTED','{}')`,[id,input.sourceId,hash,input.filename]);
  let stored=0,duplicates=0;const conflicts:{row:number;reason:string}[]=[];
  const prepared=checked.accepted.map((r,index)=>{const eventId=historyEventId(r),entityId=historyEntityId(r);return {r,index,eventId,entityId,recordHash:digest(stableJson(r)),observationId:digest([input.sourceId,eventId,entityId,r.kind,r.market,r.observedAt,r.line??null,r.side??null,r.bookmaker??null,r.selection??null])};});
  const oldRows=await client.query<{id:string;record_sha256:string}>('SELECT id,record_sha256 FROM simlab_history_observations WHERE id=ANY($1::text[])',[prepared.map(p=>p.observationId)]);
  const oldPeople=await client.query<{id:string;name:string}>('SELECT id,name FROM simlab_history_participants WHERE id=ANY($1::text[])',[prepared.map(p=>p.entityId)]);
  const near=await client.query<{id:string}>(`SELECT DISTINCT q.id FROM jsonb_to_recordset($1::jsonb) AS q(id text,sport text,started_at timestamptz,home text,away text) JOIN simlab_history_events e ON e.sport=q.sport AND lower(e.home)=lower(q.home) AND lower(e.away)=lower(q.away) AND abs(extract(epoch FROM e.started_at-q.started_at))<21600 AND e.id<>q.id`,[JSON.stringify(prepared.map(p=>({id:p.eventId,sport:p.r.sport,started_at:p.r.startedAt,home:p.r.home,away:p.r.away})))]);
  const hashes=new Map(oldRows.rows.map(r=>[r.id,r.record_sha256])),names=new Map(oldPeople.rows.map(r=>[r.id,r.name])),nearIds=new Set(near.rows.map(r=>r.id));
  const events=new Map<string,unknown>(),people=new Map<string,unknown>(),observations:Record<string,unknown>[]=[],batchEvents=new Map<string,{id:string;at:number}[]>();
  for(const p of prepared){const key=JSON.stringify([p.r.sport,p.r.home.toLowerCase(),p.r.away.toLowerCase()]),list=batchEvents.get(key)??[];list.push({id:p.eventId,at:Date.parse(p.r.startedAt)});batchEvents.set(key,list);}
  for(const p of prepared){
   const {r,index,eventId,entityId,recordHash,observationId}=p,originalRow=checked.acceptedRows[index],key=JSON.stringify([r.sport,r.home.toLowerCase(),r.away.toLowerCase()]);
   if(nearIds.has(eventId)||batchEvents.get(key)!.some(e=>e.id!==eventId&&Math.abs(e.at-Date.parse(r.startedAt))<21600000)){conflicts.push({row:originalRow,reason:'Nearby event with conflicting start; explicit event reconciliation is required (including doubleheaders).'});continue;}
   if(hashes.has(observationId)){if(hashes.get(observationId)===recordHash)duplicates++;else conflicts.push({row:originalRow,reason:'Conflicting revision of an existing observation; original retained.'});continue;}
   if(names.has(entityId)&&names.get(entityId)!==r.entity){conflicts.push({row:originalRow,reason:'Participant ID/name conflict requires owner reconciliation.'});continue;}
   hashes.set(observationId,recordHash);names.set(entityId,r.entity);
   events.set(eventId,{id:eventId,sport:r.sport,league:r.league,season:r.season,started_at:r.startedAt,home:r.home,away:r.away,venue:r.venue??null});people.set(entityId,{id:entityId,sport:r.sport,kind:r.entityKind,name:r.entity});
   observations.push({id:observationId,import_id:id,source_id:input.sourceId,event_id:eventId,entity_id:entityId,sport:r.sport,market:r.market,kind:r.kind,observed_at:r.observedAt,available_at:r.availableAt??null,exact_line:r.line??null,direction:r.side??null,bookmaker:r.bookmaker??null,selection:r.selection??null,actual_value:r.actualValue??null,settlement:r.settlement??null,provenance_url:r.sourceUrl,record_sha256:recordHash,record:r});
  }
  await client.query(`INSERT INTO simlab_history_events(id,sport,league,season,started_at,home,away,venue) SELECT * FROM jsonb_to_recordset($1::jsonb) AS q(id text,sport text,league text,season text,started_at timestamptz,home text,away text,venue text) ON CONFLICT DO NOTHING`,[JSON.stringify([...events.values()])]);
  await client.query(`INSERT INTO simlab_history_participants(id,sport,kind,name) SELECT * FROM jsonb_to_recordset($1::jsonb) AS q(id text,sport text,kind text,name text) ON CONFLICT DO NOTHING`,[JSON.stringify([...people.values()])]);
  const inserted=await client.query(`INSERT INTO simlab_history_observations(id,import_id,source_id,event_id,entity_id,sport,market,kind,observed_at,available_at,exact_line,direction,bookmaker,selection,actual_value,settlement,provenance_url,record_sha256,record) SELECT * FROM jsonb_to_recordset($1::jsonb) AS q(id text,import_id text,source_id text,event_id text,entity_id text,sport text,market text,kind text,observed_at timestamptz,available_at timestamptz,exact_line numeric,direction text,bookmaker text,selection text,actual_value numeric,settlement text,provenance_url text,record_sha256 text,record jsonb)`,[JSON.stringify(observations)]);stored=inserted.rowCount??0;
  const report={...summary,id,dryRun:false,stored,duplicates,conflicts,importedAt:new Date().toISOString()};
  await client.query('UPDATE simlab_history_imports SET status=$2,report=$3 WHERE id=$1',[id,stored?(summary.rejected||conflicts.length?'PARTIAL':'COMPLETE'):'REJECTED',JSON.stringify(report)]);
  await client.query('COMMIT');return report;
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
export async function permanentPatternHistory(input:{sport:string;market:string;entityIds?:string[];before:string;line?:number;side?:'over'|'under';sourceId?:string}){
 const result=await database().query<{event_id:string;entity_id:string;kind:string;record:HistoryRow}>(`SELECT o.event_id,o.entity_id,o.kind,o.record FROM simlab_history_observations o JOIN simlab_history_sources s ON s.id=o.source_id WHERE s.storage_allowed AND s.modeling_allowed AND s.verified_at<=clock_timestamp() AND s.expires_at>clock_timestamp() AND o.sport=ANY(s.sports) AND o.market=ANY(s.markets) AND ($5::text IS NULL OR o.source_id=$5) AND o.sport=$1 AND o.market=$2 AND ($3::text[] IS NULL OR o.entity_id=ANY($3)) AND o.observed_at<$4 AND (o.kind='PRICE' OR o.kind='OUTCOME' AND o.available_at<$4) ORDER BY o.observed_at,o.id LIMIT 30001`,[input.sport,input.market,input.entityIds??null,input.before,input.sourceId??null]);
 if(result.rows.length>30000)throw Error('Historical query requires a narrower sport/market/entity scope; no silent corpus truncation.');
 const outcomes=new Map<string,typeof result.rows>(),prices=result.rows.filter(r=>r.kind==='PRICE');
 for(const row of result.rows.filter(r=>r.kind==='OUTCOME')){const key=row.event_id+':'+row.entity_id,list=outcomes.get(key)??[];list.push(row);outcomes.set(key,list);}
 let conflicts=0;const observations:PatternObservation[]=[];
 for(const rows of outcomes.values()){
  if(new Set(rows.map(r=>r.record.actualValue)).size!==1){conflicts++;continue;}
  const row=rows[0],r=row.record;const observation:PatternObservation={eventId:row.event_id,entityId:row.entity_id,entity:r.entity,sport:r.sport,market:r.market,value:r.actualValue!,startedAt:r.startedAt,settledAt:r.availableAt!,observedAt:r.observedAt,sourceUrl:r.sourceUrl,opponent:r.opponent,homeAway:r.homeAway,season:r.season,minutes:r.minutes,usage:r.usage,role:r.role,injuryContext:r.injuryContext};
  // Archived opposing quotes only; forecasts/aggregate probabilities never become a benchmark.
  const quotes=prices.filter(p=>p.event_id===row.event_id&&(input.market==='h2h'||p.entity_id===row.entity_id&&p.record.line===input.line&&p.record.side)&&p.record.completion==='NORMAL').sort((a,b)=>b.record.observedAt.localeCompare(a.record.observedAt));
  if(input.market==='h2h'){
   for(const q of quotes.filter(p=>p.record.selection===r.entity)){
    if(!comparisonReviewStatus(q.record.bookmaker!,input.sport,input.market,Date.parse(q.record.observedAt)).review)continue;
    const siblings=quotes.filter(p=>p.record.bookmaker===q.record.bookmaker&&p.record.observedAt===q.record.observedAt);
    const expected=[r.home,r.away,...(r.sport.startsWith('soccer_')?['Draw']:[])],group=expected.map(name=>siblings.filter(p=>p.record.selection===name));
    if(group.some(g=>!g.length||g.some(p=>p.record.odds!==g[0].record.odds))||q.record.odds===undefined)continue;
    const implied=(o:number)=>o>0?100/(100+o):-o/(100-o),sum=group.reduce((a,g)=>a+implied(g[0].record.odds!),0);
    if(sum<1||sum>1.35)continue;const chance=implied(q.record.odds)/sum;
    observation.marketReference={probability:input.side==='under'?1-chance:chance,line:input.line!,side:input.side!,observedAt:q.record.observedAt,sourceUrl:q.record.sourceUrl,comparable:true};break;
   }
  }
  for(const q of quotes.filter(q=>input.market!=='h2h'&&q.record.side===input.side)){
   const other=quotes.find(p=>p.record.bookmaker===q.record.bookmaker&&p.record.side!==q.record.side&&p.record.observedAt===q.record.observedAt);
   if(!other||q.record.odds===undefined||other.record.odds===undefined||!comparisonReviewStatus(q.record.bookmaker!,input.sport,input.market,Date.parse(q.record.observedAt)).review)continue;
   const implied=(o:number)=>o>0?100/(100+o):-o/(100-o),a=implied(q.record.odds),b=implied(other.record.odds);
   if(a+b<1||a+b>1.35)continue;
   observation.marketReference={probability:a/(a+b),line:input.line!,side:input.side!,observedAt:q.record.observedAt,sourceUrl:q.record.sourceUrl,comparable:true};break;
  }
  observations.push(observation);
 }
 return {observations:observations.sort((a,b)=>a.startedAt.localeCompare(b.startedAt)),conflicts,source:'PRIVATE_POSTGRES_HISTORY'};
}
export async function historicalStatus(){
 const [counts,imports,permissions,models]=await Promise.all([
  database().query(`SELECT o.sport,o.market,o.kind,count(*)::int AS observations,count(DISTINCT o.event_id)::int AS events,count(DISTINCT o.entity_id)::int AS participants,count(DISTINCT o.entity_id) FILTER (WHERE p.kind='PLAYER')::int AS players,count(DISTINCT o.entity_id) FILTER (WHERE p.kind='TEAM')::int AS teams,min(e.started_at) AS first_event,max(e.started_at) AS last_event FROM simlab_history_observations o JOIN simlab_history_events e ON e.id=o.event_id JOIN simlab_history_participants p ON p.id=o.entity_id GROUP BY o.sport,o.market,o.kind ORDER BY o.sport,o.market,o.kind`),
  database().query('SELECT id,filename,imported_at,status,report FROM simlab_history_imports ORDER BY imported_at DESC LIMIT 25'),
  database().query('SELECT id,provider,storage_allowed,modeling_allowed,verified_at,expires_at,sports,markets FROM simlab_history_sources'),
  database().query('SELECT id,sport,market,exact_line,status,created_at,record->>\'reason\' AS reason,record->\'review\'->>\'expiresAt\' AS expires_at FROM simlab_history_validations ORDER BY created_at DESC LIMIT 100')]);
 const last=imports.rows.find(r=>r.status==='COMPLETE'||r.status==='PARTIAL');
 return {ready:true,coverage:counts.rows,imports:imports.rows,permissions:permissions.rows,models:models.rows,lastSuccessfulImport:last?.imported_at??null,stale:!last||Date.now()-Date.parse(last.imported_at)>36*3600000};
}
