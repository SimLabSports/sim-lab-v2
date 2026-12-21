import {createHash} from 'node:crypto';
import {z} from 'zod';
import {participantKey} from '../event-identity.ts';
import {canonicalBook} from './market-consensus.ts';
const stamp=z.string().datetime({offset:true});
const text=z.string().trim().min(1).max(240);
const url=z.string().url().startsWith('https://').max(2000);
export const historyRowSchema=z.object({
 kind:z.enum(['AGGREGATE','OUTCOME','PRICE','PROJECTION','SETTLEMENT']),
 eventId:text,sport:text,league:text,season:text,startedAt:stamp,home:text,away:text,venue:text.optional(),
 entityId:text,entity:text,entityKind:z.enum(['TEAM','PLAYER']),market:text,
 observedAt:stamp,availableAt:stamp.optional(),sourceUrl:url,
 line:z.number().finite().optional(),side:z.enum(['over','under']).optional(),selection:text.optional(),
 bookmaker:text.optional(),odds:z.number().finite().optional(),actualValue:z.number().finite().optional(),
 settlement:z.enum(['HIT','MISS','PUSH','VOID']).optional(),resultVerified:z.boolean().optional(),
 opponent:text.optional(),homeAway:z.enum(['home','away']).optional(),minutes:z.number().nonnegative().optional(),
 usage:z.number().min(0).max(100).optional(),role:text.optional(),injuryContext:text.optional(),
 opposingShotsOnGoal:z.number().nonnegative().optional(),teamShotsAllowed:z.number().nonnegative().optional(),
 projection:z.number().finite().optional(),probability:z.number().min(0).max(1).optional(),
 period:z.literal('FULL_EVENT'),completion:z.enum(['NORMAL','ABANDONED','POSTPONED','UNKNOWN']),
}).strict();
export type HistoryRow=z.infer<typeof historyRowSchema>;
export const stableJson=(x:unknown):string=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export const digest=(x:unknown)=>createHash('sha256').update(typeof x==='string'?x:stableJson(x)).digest('hex');
export const historyEntityId=(r:Pick<HistoryRow,'sport'|'entityKind'|'entity'|'entityId'>)=>r.entityKind==='TEAM'?'team:'+r.sport+':'+participantKey(r.entity):'player:'+r.sport+':'+r.entityId;
export const historyEventId=(r:HistoryRow)=>'event:'+r.sport+':'+digest([r.startedAt,participantKey(r.home),participantKey(r.away)]);
export function normalizeHistoryRow(value:unknown,now=Date.now()){
 const r=historyRowSchema.parse(value),start=Date.parse(r.startedAt),at=Date.parse(r.observedAt),available=r.availableAt?Date.parse(r.availableAt):null;
 if(at>now||start>now&&r.kind==='OUTCOME'||participantKey(r.home)===participantKey(r.away))throw Error('Future outcome/observation or conflicting event identity.');
 if(r.kind==='AGGREGATE')throw Error('Aggregate statistics are not individual historical observations.');
 if(r.entityKind==='TEAM'&&![participantKey(r.home),participantKey(r.away)].includes(participantKey(r.entity)))throw Error('Team does not match the exact event.');
 if(r.kind==='OUTCOME'&&(!r.resultVerified||r.actualValue===undefined||available===null||available<=start||available>at||r.completion!=='NORMAL'))throw Error('Verified normal-completion outcome, actual result and original result-availability timestamp are required.');
 if(['PRICE','PROJECTION'].includes(r.kind)&&(at>=start||r.kind==='PRICE'&&(!r.bookmaker||r.odds===undefined||Math.abs(r.odds)<100)))throw Error('Original pregame timestamp and valid price/projection fields are required.');
 if(r.kind==='PROJECTION'&&r.projection===undefined&&r.probability===undefined)throw Error('Projection value is absent.');
 if(r.kind==='SETTLEMENT'&&(!r.settlement||available===null||available<=start||available>at))throw Error('Attributed settlement and result-availability timestamp required.');
 return {...r,startedAt:new Date(start).toISOString(),observedAt:new Date(at).toISOString(),...(available===null?{}:{availableAt:new Date(available).toISOString()}),...(r.bookmaker?{bookmaker:canonicalBook(r.bookmaker)}:{})};
}
// RFC4180-style quoted fields; no formulas executed and no undocumented column inference.
export function parseHistoryFile(content:string,format:'csv'|'json'):unknown[]{
 if(Buffer.byteLength(content)>2_000_000)throw Error('Upload exceeds 2 MB.');
 if(format==='json'){const rows=JSON.parse(content);if(!Array.isArray(rows)||rows.length>2000)throw Error('Expected at most 2,000 explicit historical rows.');return rows;}
 const lines:string[][]=[],row:string[]=[];let field='',quoted=false;
 for(let i=0;i<content.length;i++){const c=content[i];if(c==='"'){if(quoted&&content[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(field.replace(/\r$/,''));field='';if(c==='\n'){if(row.some(Boolean))lines.push([...row]);row.length=0;}}else field+=c;}
 if(quoted)throw Error('Unclosed CSV quote.');row.push(field.replace(/\r$/,''));if(row.some(Boolean))lines.push(row);
 const header=lines.shift()?.map(h=>h.replace(/^\uFEFF/,''));if(!header||new Set(header).size!==header.length||lines.length>2000)throw Error('Unique canonical headers and at most 2,000 rows required.');
 const numbers=new Set(['line','odds','actualValue','minutes','usage','opposingShotsOnGoal','teamShotsAllowed','projection','probability']);
 return lines.map(cols=>{if(cols.length!==header.length)throw Error('CSV column count differs from header.');return Object.fromEntries(header.flatMap((key,i)=>cols[i]===''?[]:[[key,numbers.has(key)?Number(cols[i]):key==='resultVerified'?cols[i]==='true'?true:cols[i]==='false'?false:cols[i]:cols[i]]]));});
}
export function inspectHistoryRows(values:unknown[],now=Date.now()){
 const accepted:HistoryRow[]=[],acceptedRows:number[]=[],errors:{row:number;reason:string}[]=[];
 values.forEach((value,i)=>{try{accepted.push(normalizeHistoryRow(value,now));acceptedRows.push(i+1);}catch(e){errors.push({row:i+1,reason:e instanceof z.ZodError?e.issues.map(x=>x.path.join('.')+': '+x.message).join('; '):e instanceof Error?e.message:'Invalid row'});}});
 return {accepted,acceptedRows,errors};
}
