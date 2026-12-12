import fs from 'node:fs';
import path from 'node:path';
import {participantKey} from '../src/lib/event-identity.ts';
const [source,output]=process.argv.slice(2);if(!source||!output)throw Error('Usage: export-connected-pattern-history.mjs saved-real-pattern-response.json output-observations.json');
const response=JSON.parse(fs.readFileSync(source,'utf8')),data=response.data??response,rows=(data.pattern?.candidates??[]).flatMap(c=>c.observations??[]),unique=new Map();
for(const row of rows){if(!row.sport||!row.market||!row.entity||!row.eventId||![row.startedAt,row.settledAt,row.observedAt].every(t=>Number.isFinite(Date.parse(t)))||!Number.isFinite(row.value)||!row.sourceUrl?.startsWith('https://'))continue;const r={...row,entityId:'team:'+row.sport+':'+participantKey(row.entity)},key=r.eventId+':'+r.entityId;if(unique.has(key)&&unique.get(key).value!==r.value)throw Error('Conflicting connected historical result.');unique.set(key,r);}
if(!unique.size)throw Error('No dated verified team observations were returned; undated prop recent values are not substituted.');
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify([...unique.values()]));console.log(JSON.stringify({observations:unique.size,independentEvents:new Set([...unique.values()].map(r=>r.eventId)).size,output,originalAvailabilityTimestampsPreserved:true}));
